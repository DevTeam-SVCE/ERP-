/**
 * z_039 — a student's section must belong to the student's department.
 *
 * Enforced on create, on import, on transfer, and on update only when the
 * section or department changes; unrelated updates to an older mismatched
 * row keep working. The DB trigger covers any other path, and a section with
 * students cannot move to another department.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

test('section must belong to the student\'s department', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    const admin = (await http('POST', '/auth/login', { body: { portal: 'admin', identifier: a.admin.login, password: a.PASSWORD, client: 'app' } })).body.data.accessToken;
    const S = a.section;          // department TJT
    const U = a.otherSection;     // department TJU
    const [s1] = S.students;
    const sem = Number((await one('SELECT sem.semester_number FROM sections sec JOIN semesters sem USING (semester_id) WHERE sec.section_id = $1', [S.sectionId])).semester_number);
    const prog = Number((await one('SELECT program_id FROM students WHERE library_id = $1', [s1])).program_id);
    const body = (libraryId, over = {}) => ({
      libraryId, name: 'Section Rule', gender: 'Male', academicYear: '2026-27',
      programId: prog, departmentId: Number(S.departmentId), semester: sem, sectionId: Number(S.sectionId), ...over,
    });
    const placed = async (id) => one('SELECT section_id, department_id, name FROM students WHERE library_id = $1', [id]);

    await t.test('create: section of another department → 400, nothing created; matching → 201', async () => {
      const bad = await http('POST', '/students', { token: admin, body: body('SEC-1', { sectionId: Number(U.sectionId) }) });
      assert.equal(bad.status, 400, bad.text);
      assert.equal(bad.body.error.code, 'SECTION_DEPARTMENT_MISMATCH');
      assert.equal(bad.body.details.field, 'sectionId');
      assert.equal(await placed('SEC-1'), undefined);
      assert.equal((await http('POST', '/students', { token: admin, body: body('SEC-1') })).status, 201);
    });

    await t.test('update: checked only when section or department changes', async () => {
      const toOther = await http('PUT', '/students/SEC-1', { token: admin, body: { sectionId: Number(U.sectionId) } });
      assert.equal(toOther.body.error.code, 'SECTION_DEPARTMENT_MISMATCH', 'section of another department');
      const deptOnly = await http('PUT', '/students/SEC-1', { token: admin, body: { departmentId: Number(U.departmentId) } });
      assert.equal(deptOnly.body.error.code, 'SECTION_DEPARTMENT_MISMATCH', 'department changed, section kept');
      const both = await http('PUT', '/students/SEC-1', { token: admin, body: { departmentId: Number(U.departmentId), sectionId: Number(U.sectionId) } });
      assert.equal(both.status, 200, both.text);
      assert.deepEqual(Object.values(await placed('SEC-1')).slice(0, 2).map(Number), [Number(U.sectionId), Number(U.departmentId)]);
    });

    await t.test('older mismatched row: unrelated updates still work, a real change is checked', async () => {
      // A legacy row as found in the data (inserted with the trigger off, inside this rolled-back test).
      await sql('ALTER TABLE students DISABLE TRIGGER trg_students_section_department');
      await sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                 SELECT 'SEC-OLD', 'Legacy', gender, program_id, $1, semester_id, section_id, academic_year FROM students WHERE library_id = $2`,
      [U.departmentId, s1]);
      await sql('ALTER TABLE students ENABLE TRIGGER trg_students_section_department');
      assert.equal((await http('PUT', '/students/SEC-OLD', { token: admin, body: { name: 'Legacy renamed' } })).status, 200);
      const resend = await http('PUT', '/students/SEC-OLD', { token: admin,
        body: { name: 'Legacy again', departmentId: Number(U.departmentId), sectionId: Number(S.sectionId) } });
      assert.equal(resend.status, 200, `same section and department sent again (full form): ${resend.text}`);
      await sql("UPDATE students SET phone = '9000000001' WHERE library_id = 'SEC-OLD'");   // DB: unrelated column
      const moved = await http('PUT', '/students/SEC-OLD', { token: admin, body: { semester: sem, sectionId: Number(S.sectionId), departmentId: Number(S.departmentId) } });
      assert.equal(moved.status, 200, 'fixing it to a matching pair works');
    });

    await t.test('database trigger: insert, change of section / department, moving a section', async () => {
      const ins = sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                       SELECT 'SEC-DB', 'DB', gender, program_id, $1, semester_id, section_id, academic_year FROM students WHERE library_id = $2`,
      [U.departmentId, s1]);
      await assert.rejects(ins, (e) => e.code === 'ESEC1' && /not a section of the student's department \(TJU\)/.test(e.message));
      await assert.rejects(sql('UPDATE students SET department_id = $1 WHERE library_id = $2', [U.departmentId, s1]), (e) => e.code === 'ESEC1');
      await assert.rejects(sql('UPDATE sections SET department_id = $1 WHERE section_id = $2', [U.departmentId, S.sectionId]), (e) => e.code === 'ESEC1',
        'a section with students cannot move');
      const empty = (await one(`INSERT INTO sections (section_name, semester_id, department_id)
                                SELECT 'ZZ', semester_id, department_id FROM sections WHERE section_id = $1 RETURNING section_id`, [S.sectionId])).section_id;
      await sql('UPDATE sections SET department_id = $1 WHERE section_id = $2', [U.departmentId, empty]);   // empty section: allowed
    });

    await t.test('import: a section name found only in another department is an error', async () => {
      const semId = (await one('SELECT semester_id FROM sections WHERE section_id = $1', [S.sectionId])).semester_id;
      await sql("INSERT INTO sections (section_name, semester_id, department_id) VALUES ('QQ', $1, $2)", [semId, U.departmentId]);
      const prog2 = (await one('SELECT program_code FROM programs WHERE program_id = $1', [prog])).program_code;
      const row = { libraryId: 'SEC-IMP', name: 'Imp', gender: 'Male', programCode: prog2, departmentCode: 'TJT', semester: sem, section: 'QQ', academicYear: '2026-27' };
      const r = await http('POST', '/admin/imports/students?dryRun=true', { token: admin, body: { rows: [row] } });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.body.data.errorList.map((e) => e.field), ['section']);
      const ok = await http('POST', '/admin/imports/students?dryRun=true', { token: admin, body: { rows: [{ ...row, departmentCode: 'TJU' }] } });
      assert.deepEqual(ok.body.data.errorList, [], 'the same name in its own department is fine');
    });

    await t.test('sections dropdown: ?departmentId= filters (student form); without it unchanged', async () => {
      const semId = Number((await one('SELECT semester_id FROM sections WHERE section_id = $1', [S.sectionId])).semester_id);
      const get = (q) => http('GET', `/dropdown/sections/${semId}${q}`, { token: admin });
      const ids = (r) => r.body.data.map((x) => Number(x.id));
      const forU = await get(`?departmentId=${U.departmentId}`);
      assert.equal(forU.status, 200, forU.text);
      const expectU = (await sql('SELECT section_id FROM sections WHERE semester_id = $1 AND department_id = $2', [semId, U.departmentId])).rows.map((r) => Number(r.section_id));
      assert.deepEqual(ids(forU).sort(), expectU.sort());
      assert.ok(!ids(forU).includes(Number(S.sectionId)), 'no section of another department');
      const all = ids(await get(''));
      assert.ok(all.includes(Number(S.sectionId)) && expectU.every((x) => all.includes(x)), 'no filter: every department, as before');
      const none = await one("INSERT INTO departments (department_name, department_code) VALUES ('No Sections Dept', 'TNS') RETURNING department_id");
      assert.deepEqual((await get(`?departmentId=${none.department_id}`)).body.data, [], 'department without sections → empty list');
      assert.equal((await get('?departmentId=abc')).status, 400);
    });

    await t.test('transfer: target section must be in the target department', async () => {
      const transfer = require('../../src/services/transferService');
      await assert.rejects(
        transfer.transferStudent({ studentId: s1, newProgramId: prog, newDepartmentId: Number(U.departmentId), newSemester: sem,
          newSectionId: Number(S.sectionId), remarks: 'test' }, a.admin.userId),
        (e) => e.statusCode === 400 && e.code === 'SECTION_DEPARTMENT_MISMATCH',
      );
      assert.equal(Number((await placed(s1)).department_id), Number(S.departmentId), 'not moved');
    });
  });
});
