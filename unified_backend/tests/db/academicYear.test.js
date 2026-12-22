/**
 * z_038 — students.academic_year normalised to "YYYY-YY" and kept that way.
 *
 * The migration's rules on legacy values (applied, recorded for undo, manual
 * ones left alone, rerun changes nothing); the NOT VALID CHECK on new
 * writes; the API normalising on create / update and refusing values with
 * no single reading; a legacy row that cannot be read gets a clear 400.
 */

const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const MIGRATION = fs.readFileSync(
  path.join(__dirname, '..', '..', '..', 'database', 'migrations', 'z_038_normalise_student_academic_year.sql'), 'utf8',
);

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

test('academic_year: z_038 and the student API', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const [s1] = a.section.students;
    const copy = (id, year) => sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                                    SELECT $1, 'AY test', gender, program_id, department_id, semester_id, section_id, $2 FROM students WHERE library_id = $3`,
    [id, year, s1]);

    await t.test('the CHECK guards new writes (NOT VALID: legacy rows stay until fixed)', async () => {
      const c = await one("SELECT convalidated FROM pg_constraint WHERE conname = 'chk_students_academic_year_format'");
      assert.equal(c.convalidated, false);
      await assert.rejects(copy('AY-X1', '2024-2025'), (e) => e.code === '23514');
      await copy('AY-X2', '2026-27');
    });

    await t.test('migration rules on legacy values; rerun changes nothing', async () => {
      // Legacy rows as before z_038 (constraint dropped inside this rolled-back test).
      await sql('ALTER TABLE students DROP CONSTRAINT chk_students_academic_year_format');
      const legacy = { 'AY-L1': ['2024-2025', '2024-25'], 'AY-L2': ['26-27', '2026-27'], 'AY-L3': ['2024/25', '2024-25'],
        'AY-L4': ['555', '555'], 'AY-L5': ['26', '26'], 'AY-L6': ['2026-28', '2026-28'] };
      for (const [id, [v]] of Object.entries(legacy)) await copy(id, v);
      const before = Number((await one('SELECT COUNT(*) AS n FROM student_academic_year_fixes')).n);
      await sql(MIGRATION);
      for (const [id, [, want]] of Object.entries(legacy)) {
        assert.equal((await one('SELECT academic_year FROM students WHERE library_id = $1', [id])).academic_year, want, id);
      }
      const fixes = (await sql("SELECT library_id, old_value, new_value FROM student_academic_year_fixes WHERE library_id LIKE 'AY-L%' ORDER BY library_id")).rows;
      assert.deepEqual(fixes.map((f) => [f.library_id, f.old_value, f.new_value]),
        [['AY-L1', '2024-2025', '2024-25'], ['AY-L2', '26-27', '2026-27'], ['AY-L3', '2024/25', '2024-25']]);
      assert.ok(await one("SELECT 1 FROM pg_constraint WHERE conname = 'chk_students_academic_year_format'"), 'CHECK added again');
      await sql(MIGRATION);
      assert.equal(Number((await one('SELECT COUNT(*) AS n FROM student_academic_year_fixes')).n), before + 3, 'rerun: nothing more');
    });

    const admin = await login(http, sql, 'admin', a.admin.login, a.PASSWORD);
    const S = a.section;
    const sem = (await one('SELECT sem.semester_number FROM sections sec JOIN semesters sem ON sem.semester_id = sec.semester_id WHERE sec.section_id = $1', [S.sectionId])).semester_number;
    const prog = (await one('SELECT program_id FROM students WHERE library_id = $1', [s1])).program_id;
    const body = (libraryId, academicYear) => ({
      libraryId, name: 'AY Student', gender: 'Female', academicYear,
      programId: Number(prog), departmentId: Number(S.departmentId), semester: Number(sem), sectionId: Number(S.sectionId),
    });
    const stored = async (id) => (await one('SELECT academic_year FROM students WHERE library_id = $1', [id])).academic_year;

    await t.test('API create / update normalise; no single reading → 400', async () => {
      for (const [id, sent, want] of [['AY-A1', '2024-2025', '2024-25'], ['AY-A2', '26-27', '2026-27'], ['AY-A3', '2024/25', '2024-25'], ['AY-A4', '2026-27', '2026-27']]) {
        const r = await http('POST', '/students', { token: admin, body: body(id, sent) });
        assert.equal(r.status, 201, r.text);
        assert.equal(await stored(id), want, sent);
      }
      for (const bad of ['555', '26', '2026-28']) {
        const r = await http('POST', '/students', { token: admin, body: body(`AY-B${bad}`, bad) });
        assert.equal(r.status, 400, bad);
        assert.equal(await one('SELECT 1 FROM students WHERE library_id = $1', [`AY-B${bad}`]), undefined);
      }
      let r = await http('PUT', '/students/AY-A4', { token: admin, body: { academicYear: '2025/2026' } });
      assert.equal(r.status, 200, r.text);
      assert.equal(await stored('AY-A4'), '2025-26');
      r = await http('PUT', '/students/AY-A4', { token: admin, body: { academicYear: '2025-27' } });
      assert.equal(r.status, 400);
      assert.equal(await stored('AY-A4'), '2025-26');
      r = await http('PUT', '/students/AY-A4', { token: admin, body: { name: 'Renamed' } });
      assert.equal(r.status, 200, 'other fields alone: fine');
    });

    await t.test('a legacy row that needs a person: clear 400 until its year is given', async () => {
      // AY-L4 ("555") from the migration case above.
      let r = await http('PUT', '/students/AY-L4', { token: admin, body: { name: 'Renamed' } });
      assert.equal(r.status, 400, r.text);
      assert.equal(r.body.error.code, 'ACADEMIC_YEAR_INVALID');
      assert.match(r.body.error.message, /"555"/);
      r = await http('PUT', '/students/AY-L4', { token: admin, body: { name: 'Renamed', academicYear: '2026-27' } });
      assert.equal(r.status, 200, r.text);
      assert.equal(await stored('AY-L4'), '2026-27');
      // Any other write path hits the CHECK: mapped to the same code.
      const { mapDbError } = require('../../src/utils/dbErrors');
      const e = await sql("UPDATE students SET status = status WHERE library_id = 'AY-L5'").catch((x) => x);
      assert.equal(mapDbError(e).code, 'ACADEMIC_YEAR_INVALID');
    });

    await t.test('list filter accepts the same spellings', async () => {
      const r = await http('GET', '/students/list?academicYear=2024-2025&pageSize=100', { token: admin });
      assert.equal(r.status, 200, r.text);
      const ids = JSON.stringify(r.body);
      assert.ok(ids.includes('AY-A1') && ids.includes('AY-A3'), 'stored as 2024-25, found with 2024-2025');
      assert.ok(!ids.includes('AY-A2'));
    });
  });
});
