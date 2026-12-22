/**
 * Student create / update validation.
 *
 * Regression: updateStudentRules used to be built by calling .optional() on
 * the create chains, which express-validator mutates in place — so every
 * required create field became optional too. Each required field missing
 * (or empty) on create must answer 400 naming that field, and create nothing.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const REQUIRED = ['libraryId', 'name', 'gender', 'academicYear', 'programId', 'departmentId', 'semester', 'sectionId'];

test('student validation: create requires every field; update is partial', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
    const admin = (await http('POST', '/auth/login', { body: { portal: 'admin', identifier: a.admin.login, password: a.PASSWORD, client: 'app' } })).body.data.accessToken;
    const S = a.section;
    const [s1] = S.students;
    const sem = (await one('SELECT sem.semester_number FROM sections sec JOIN semesters sem ON sem.semester_id = sec.semester_id WHERE sec.section_id = $1', [S.sectionId])).semester_number;
    const prog = (await one('SELECT program_id FROM students WHERE library_id = $1', [s1])).program_id;
    const full = (libraryId) => ({
      libraryId, name: 'Validation Student', gender: 'Female', academicYear: '2026-27',
      programId: Number(prog), departmentId: Number(S.departmentId), semester: Number(sem), sectionId: Number(S.sectionId),
    });

    await t.test('create: each required field missing or empty → 400 naming it, nothing created', async () => {
      for (const field of REQUIRED) {
        for (const mode of ['missing', 'empty']) {
          const id = `VAL-${field}-${mode}`;
          const body = full(id);
          if (mode === 'missing') delete body[field]; else body[field] = '';
          const r = await http('POST', '/students', { token: admin, body });
          assert.equal(r.status, 400, `${field} ${mode}: ${r.text}`);
          const fields = (r.body.details || []).map((d) => d.field);
          assert.ok(fields.includes(field), `${field} ${mode}: validator names it (${fields.join(', ')})`);
          assert.equal(await one('SELECT 1 FROM students WHERE library_id = $1', [id]), undefined, `${field} ${mode}: not created`);
        }
      }
    });

    await t.test('create with every field → 201', async () => {
      const r = await http('POST', '/students', { token: admin, body: full('VAL-OK') });
      assert.equal(r.status, 201, r.text);
    });

    await t.test('update: partial bodies allowed, given fields still validated', async () => {
      const r = await http('PUT', '/students/VAL-OK', { token: admin, body: { name: 'Renamed' } });
      assert.equal(r.status, 200, r.text);
      assert.equal((await one("SELECT name FROM students WHERE library_id = 'VAL-OK'")).name, 'Renamed');
      const bad = await http('PUT', '/students/VAL-OK', { token: admin, body: { gender: 'X', semester: 9 } });
      assert.equal(bad.status, 400);
      assert.deepEqual(bad.body.details.map((d) => d.field).sort(), ['gender', 'semester']);
      assert.equal((await http('PUT', '/students/VAL-OK', { token: admin, body: { libraryId: '' } })).status, 400, 'libraryId validated when sent');
      // Still required on create after the update rules have run (the old bug: shared chains).
      const again = full('VAL-AFTER');
      delete again.name;
      assert.equal((await http('POST', '/students', { token: admin, body: again })).status, 400);
    });

    await t.test('update: library_id cannot change (same value fine) — service and repository', async () => {
      const same = await http('PUT', '/students/VAL-OK', { token: admin, body: { libraryId: 'VAL-OK', name: 'Same id' } });
      assert.equal(same.status, 200, same.text);
      assert.equal((await http('PUT', '/students/VAL-OK', { token: admin, body: { libraryId: '  VAL-OK ' } })).status, 200, 'trimmed: same');
      const diff = await http('PUT', '/students/VAL-OK', { token: admin, body: { libraryId: 'VAL-NEW', name: 'Moved' } });
      assert.equal(diff.status, 400, diff.text);
      assert.equal(diff.body.error.code, 'LIBRARY_ID_IMMUTABLE');
      assert.equal((await http('PUT', '/students/VAL-OK', { token: admin, body: { libraryId: 'val-ok' } })).body.error.code, 'LIBRARY_ID_IMMUTABLE', 'case matters');
      assert.equal(await one("SELECT 1 FROM students WHERE library_id = 'VAL-NEW'"), undefined, 'no new key');
      assert.equal((await one("SELECT name FROM students WHERE library_id = 'VAL-OK'")).name, 'Same id', 'nothing else changed either');
      // The repository refuses it on its own (any other caller).
      const repo = require('../../src/repositories/studentRepository');
      await assert.rejects(repo.update('VAL-OK', { libraryId: 'VAL-NEW' }), (e) => e.statusCode === 400 && e.code === 'LIBRARY_ID_IMMUTABLE');
      assert.equal(await one("SELECT 1 FROM students WHERE library_id = 'VAL-NEW'"), undefined);
      const padded = await repo.update('VAL-OK', { libraryId: ' VAL-OK ', name: 'Repo same id' });
      assert.equal(padded.libraryId, 'VAL-OK', 'repository: same id with spaces is fine');
    });
  });
});
