/**
 * z_040 — which departments offer a program, and programs.total_semesters.
 *
 * A student's program must be offered by the student's department, checked on
 * create, import, transfer, and on update only when program or department
 * changes. A program with no pairs listed yet is not checked (the pairs are
 * filled after the owner's approval). A pair in use cannot be removed.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

test('program must be offered by the student\'s department', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    const admin = (await http('POST', '/auth/login', { body: { portal: 'admin', identifier: a.admin.login, password: a.PASSWORD, client: 'app' } })).body.data.accessToken;
    const S = a.section;          // department TJT
    const U = a.otherSection;     // department TJU
    const T = Number(S.departmentId);
    const UD = Number(U.departmentId);
    const [s1] = S.students;
    const sem = Number((await one('SELECT sem.semester_number FROM sections sec JOIN semesters sem USING (semester_id) WHERE sec.section_id = $1', [S.sectionId])).semester_number);
    const prog = Number((await one(
      "INSERT INTO programs (program_name, program_code, department_id) VALUES ('Test Programme', 'TPRG', $1) RETURNING program_id", [T])).program_id);
    const body = (libraryId, over = {}) => ({
      libraryId, name: 'Program Rule', gender: 'Male', academicYear: '2026-27',
      programId: prog, departmentId: T, semester: sem, sectionId: Number(S.sectionId), ...over,
    });
    const pairs = (ids) => http('PUT', `/admin/programs/${prog}/departments`, { token: admin, body: { departmentIds: ids } });
    const pairRows = async () => (await sql('SELECT department_id FROM program_departments WHERE program_id = $1 ORDER BY 1', [prog])).rows.map((r) => Number(r.department_id));

    await t.test('migration: semester counts set, pairs empty, CHECK 1–12', async () => {
      const { rows } = await sql("SELECT upper(program_code) AS c, total_semesters AS n FROM programs WHERE upper(program_code) IN ('BE','MTECH','MCA','MBA')");
      const got = Object.fromEntries(rows.map((r) => [r.c, Number(r.n)]));
      for (const [c, n] of Object.entries({ BE: 8, MTECH: 4, MCA: 4, MBA: 4 })) if (c in got) assert.equal(got[c], n, c);
      assert.equal(Number((await one('SELECT COUNT(*) AS n FROM program_departments WHERE program_id <> $1', [prog])).n), 0,
        'no pairs filled by the migration');
      await assert.rejects(sql('UPDATE programs SET total_semesters = 13 WHERE program_id = $1', [prog]), (e) => e.constraint === 'chk_programs_total_semesters');
    });

    await t.test('no pairs listed yet: not checked (as before)', async () => {
      const r = await http('POST', '/students', { token: admin, body: body('PRG-0', { departmentId: UD, sectionId: Number(U.sectionId) }) });
      assert.equal(r.status, 201, r.text);
    });

    await t.test('set pairs: validation, in-use refusal, audit', async () => {
      assert.equal((await pairs([])).status, 400, 'empty list');
      const unknown = await pairs([T, 99999999]);
      assert.equal(unknown.status, 400, unknown.text);
      assert.deepEqual(unknown.body.details.unknown, [99999999]);
      const inUse = await pairs([T]);                       // PRG-0 is in TJU
      assert.equal(inUse.status, 409, inUse.text);
      assert.equal(inUse.body.error.code, 'PROGRAM_DEPARTMENT_IN_USE');
      assert.deepEqual(inUse.body.details.students.map((s) => s.departmentCode), ['TJU']);
      assert.deepEqual(await pairRows(), [], 'nothing changed');
      await sql("DELETE FROM students WHERE library_id = 'PRG-0'");
      const ok = await pairs([T, T]);
      assert.equal(ok.status, 200, ok.text);
      assert.deepEqual(ok.body.data.departmentIds, [T]);
      assert.deepEqual(await pairRows(), [T]);
      const log = await one("SELECT new_value FROM audit_logs WHERE action = 'PROGRAM_DEPARTMENTS_SET' AND record_id = $1::text ORDER BY audit_id DESC LIMIT 1", [prog]);
      assert.ok(log, 'audited');
      const m = await http('GET', `/admin/master/programs?departmentId=${T}`, { token: admin });
      const row = m.body.data.find((x) => Number(x.id) === prog);
      assert.deepEqual(row.offered_by_department_ids.map(Number), [T]);
    });

    await t.test('create: program not offered by the department → 400; offered → 201', async () => {
      const bad = await http('POST', '/students', { token: admin, body: body('PRG-1', { departmentId: UD, sectionId: Number(U.sectionId) }) });
      assert.equal(bad.status, 400, bad.text);
      assert.equal(bad.body.error.code, 'PROGRAM_NOT_IN_DEPARTMENT');
      assert.equal(bad.body.details.field, 'programId');
      assert.equal(await one("SELECT 1 FROM students WHERE library_id = 'PRG-1'"), undefined);
      assert.equal((await http('POST', '/students', { token: admin, body: body('PRG-1') })).status, 201);
    });

    await t.test('update: checked only when program or department changes', async () => {
      const move = await http('PUT', '/students/PRG-1', { token: admin, body: { departmentId: UD, sectionId: Number(U.sectionId) } });
      assert.equal(move.body.error.code, 'PROGRAM_NOT_IN_DEPARTMENT', move.text);
      const other = Number((await one('SELECT program_id FROM students WHERE library_id = $1', [s1])).program_id);
      const toProg = await http('PUT', `/students/${s1}`, { token: admin, body: { programId: prog } });
      assert.equal(toProg.status, 200, `${s1} is in TJT, which offers TPRG: ${toProg.text}`);
      await http('PUT', `/students/${s1}`, { token: admin, body: { programId: other } });
      const elsewhere = Number((await one("INSERT INTO programs (program_name, program_code, department_id) VALUES ('Only TJU', 'TONLY', $1) RETURNING program_id", [T])).program_id);
      await sql('INSERT INTO program_departments (program_id, department_id) VALUES ($1, $2)', [elsewhere, UD]);
      const progChange = await http('PUT', '/students/PRG-1', { token: admin, body: { programId: elsewhere } });
      assert.equal(progChange.status, 400, progChange.text);
      assert.equal(progChange.body.error.code, 'PROGRAM_NOT_IN_DEPARTMENT');
      assert.equal(progChange.body.details.field, 'programId', 'checked by the backend, not only by the trigger');
      // Older row that breaks the rule: unrelated updates still work.
      await sql('ALTER TABLE students DISABLE TRIGGER trg_students_program_department');
      await sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                 SELECT 'PRG-OLD', 'Legacy', gender, $1, $2, semester_id, $3, academic_year FROM students WHERE library_id = 'PRG-1'`,
      [prog, UD, U.sectionId]);
      await sql('ALTER TABLE students ENABLE TRIGGER trg_students_program_department');
      const rename = await http('PUT', '/students/PRG-OLD', { token: admin, body: { name: 'Legacy renamed', programId: prog, departmentId: UD } });
      assert.equal(rename.status, 200, `same program and department sent again: ${rename.text}`);
    });

    await t.test('database trigger: insert, change, removing a pair in use', async () => {
      const ins = sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                       SELECT 'PRG-DB', 'DB', gender, $1, $2, semester_id, $3, academic_year FROM students WHERE library_id = 'PRG-1'`,
      [prog, UD, U.sectionId]);
      await assert.rejects(ins, (e) => e.code === 'EPRG1' && /TPRG is not offered by department TJU/.test(e.message));
      await assert.rejects(sql('DELETE FROM program_departments WHERE program_id = $1 AND department_id = $2', [prog, T]),
        (e) => e.code === 'EPRG1', 'PRG-1 uses the pair');
    });

    await t.test('import: program not offered by the department is a row error', async () => {
      const row = { libraryId: 'PRG-IMP', name: 'Imp', gender: 'Male', programCode: 'TPRG', departmentCode: 'TJU', semester: sem,
        section: (await one('SELECT section_name FROM sections WHERE section_id = $1', [U.sectionId])).section_name, academicYear: '2026-27' };
      const r = await http('POST', '/admin/imports/students?dryRun=true', { token: admin, body: { rows: [row] } });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.body.data.errorList.map((e) => e.field), ['programCode']);
    });

    await t.test('transfer: target program must be offered by the target department', async () => {
      const transfer = require('../../src/services/transferService');
      await assert.rejects(
        transfer.transferStudent({ studentId: 'PRG-1', newProgramId: prog, newDepartmentId: UD, newSemester: sem,
          newSectionId: Number(U.sectionId), remarks: 'test' }, a.admin.userId),
        (e) => e.statusCode === 400 && e.code === 'PROGRAM_NOT_IN_DEPARTMENT',
      );
    });

    await t.test('HOD programs: listed pairs, else the owning department', async () => {
      await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
      const hod = (await http('POST', '/auth/login', { body: { portal: 'hod', identifier: a.hod.login, password: a.PASSWORD, client: 'app' } })).body.data.accessToken;
      const owned = Number((await one("INSERT INTO programs (program_name, program_code, department_id) VALUES ('Owned by TJU', 'TOWN', $1) RETURNING program_id", [UD])).program_id);
      const plain = Number((await one("INSERT INTO programs (program_name, program_code, department_id) VALUES ('TJT, no pairs', 'TPLN', $1) RETURNING program_id", [T])).program_id);
      const list = async () => (await http('GET', `/hod/academic/options/${sem}`, { token: hod })).body.data.programs.map((x) => Number(x.id));
      let ids = await list();
      assert.ok(ids.includes(prog) && ids.includes(plain) && !ids.includes(owned), JSON.stringify(ids));
      await sql('INSERT INTO program_departments (program_id, department_id) VALUES ($1, $2)', [owned, T]);
      await sql('INSERT INTO program_departments (program_id, department_id) VALUES ($1, $2)', [plain, UD]);
      ids = await list();
      assert.ok(ids.includes(owned), 'owned by TJU, offered by TJT → listed');
      assert.ok(!ids.includes(plain), 'owned by TJT, offered only by TJU → not listed');
    });

    await t.test('readers: departments dropdown lists the pairs; totalSemesters editable', async () => {
      const d = await http('GET', `/dropdown/departments/${prog}`, { token: admin });
      assert.equal(d.status, 200, d.text);
      assert.deepEqual(d.body.data.map((x) => Number(x.id)), [T]);
      const owned = Number((await one("SELECT program_id FROM programs WHERE program_code = 'TOWN'")).program_id);
      const o = await http('GET', `/dropdown/departments/${owned}`, { token: admin });
      assert.deepEqual(o.body.data.map((x) => Number(x.id)), [T], 'owned by TJU, listed for TJT only → the pairs, not the owner');
      const up = await http('PUT', `/admin/master/programs/${prog}`, { token: admin, body: { totalSemesters: 6 } });
      assert.equal(up.status, 200, up.text);
      assert.equal(Number(up.body.data.total_semesters), 6);
      assert.equal((await http('PUT', `/admin/master/programs/${prog}`, { token: admin, body: { totalSemesters: 13 } })).status, 400);
    });
  });
});
