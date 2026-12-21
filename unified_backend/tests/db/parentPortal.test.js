/**
 * Phase 3 step 5 — parent portal (docs/api/parent.md).
 *
 * Linked (and enrolled / on-leave) children only, re-checked every request;
 * unlinking, a child leaving, or the parent being suspended takes effect on
 * the next call; the student's read-only view with the same Q4 gate; no CR
 * data and no staff contact details.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

test('parent portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const child = a.student.libraryId;
    const other = a.section.students[1]; // classmate, not linked
    const juChild = a.otherSection.students[0];
    const { parentId } = a.parent;
    await sql(`INSERT INTO student_parents (student_id, parent_id, relationship) VALUES ($1, $2, 'Father')`, [juChild, parentId]);
    await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, 18, 16)', [child, a.section.classId]);
    await sql(`INSERT INTO cr_assignments (student_id, section_id, academic_year, is_active) VALUES ($1, $2, $3, TRUE)`,
      [child, a.section.sectionId, a.section.year]);

    const tok = await login(http, sql, 'parent', a.parent.login, a.PASSWORD);
    const get = (path, token = tok) => http('GET', `/parent${path}`, { token });

    await t.test('access: parent-portal sessions only', async () => {
      assert.equal((await get('/dashboard', null)).status, 401);
      for (const [portal, acct] of [['student', a.student], ['faculty', a.classTeacher], ['admin', a.admin]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await get('/dashboard', o)).status, 403, portal);
      }
      // The parent's own account holding another portal's role: that session gets 403 here.
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'dean')");
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.parent.userId]);
      const username = (await sql('SELECT username FROM users WHERE user_id = $1', [a.parent.userId])).rows[0].username;
      const deanSession = await login(http, sql, 'dean', username, a.PASSWORD);
      assert.equal((await get('/dashboard', deanSession)).status, 403);
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, FALSE)", [a.parent.userId]);
    });

    await t.test('dashboard: all linked children, masked phone, no staff contact details', async () => {
      const res = await get('/dashboard');
      assert.equal(res.status, 200, res.text);
      const d = res.body.data;
      assert.equal(d.parent.phone, '90xxxxxx22');
      assert.deepEqual(d.children.map((c) => c.studentId).sort(), [child, juChild].sort());
      const c = d.children.find((x) => x.studentId === child);
      assert.deepEqual(c.classTeacher, { name: 'JT-CT' });
      assert.equal(c.cie.subjectsFinal, 0);
      assert.equal(c.eligibility.result, 'Marks pending');
      const text = JSON.stringify(d);
      assert.ok(!/@test\.invalid|isCR|9000011122/.test(text), text);
    });

    await t.test('child endpoints: linked child only; others 404', async () => {
      // The classmate is linked — to a different parent.
      const otherParent = (await sql(`INSERT INTO parents (name, phone, status) VALUES ('Other parent', '9000099999', 'active') RETURNING parent_id`)).rows[0].parent_id;
      await sql(`INSERT INTO student_parents (student_id, parent_id, relationship) VALUES ($1, $2, 'Mother')`, [other, otherParent]);
      for (const p of ['summary', 'attendance', 'marks', 'results', 'eligibility']) {
        assert.equal((await get(`/children/${child}/${p}`)).status, 200, p);
        assert.equal((await get(`/children/${other}/${p}`)).status, 404, `unlinked ${p}`);
        assert.equal((await get(`/children/NO-SUCH/${p}`)).status, 404, `missing ${p}`);
      }
    });

    await t.test('the same Q4 gate as the student; no CR data in the summary', async () => {
      const m = (await get(`/children/${child}/marks`)).body.data.subjects[0];
      assert.equal(m.status, 'Pending');
      assert.equal(m.cie, null);
      assert.equal(m.ia1, null);
      const s = (await get(`/children/${child}/summary`)).body.data;
      assert.ok(!('isCR' in s.student));
      assert.equal(s.cie.subjects[0].cie, null);
    });

    await t.test('requests about the child count in the summary', async () => {
      const typeId = (await sql("SELECT request_type_id FROM request_types WHERE type_name = 'Parent Concern'")).rows[0].request_type_id;
      const r = await http('POST', '/requests', { token: tok, body: { requestTypeId: Number(typeId), subject: 'Attendance query', aboutStudentId: child } });
      assert.equal(r.status, 201, r.text);
      assert.equal((await get(`/children/${child}/summary`)).body.data.openRequests, 1);
    });

    await t.test('a child who left is no longer visible', async () => {
      await sql("UPDATE students SET status = 'Transferred' WHERE library_id = $1", [juChild]);
      assert.equal((await get(`/children/${juChild}/summary`)).status, 404);
      assert.deepEqual((await get('/dashboard')).body.data.children.map((c) => c.studentId), [child]);
    });

    await t.test('unlinking takes effect on the next request', async () => {
      await sql('DELETE FROM student_parents WHERE parent_id = $1 AND student_id = $2', [parentId, juChild]);
      assert.equal((await get(`/children/${child}/marks`)).status, 200);
      await sql('DELETE FROM student_parents WHERE parent_id = $1 AND student_id = $2', [parentId, child]);
      const res = await get(`/children/${child}/marks`);
      assert.equal(res.status, 401, 'no linked child left: the parent portal closes');
    });

    await t.test('an inactive parent is logged out on the next request', async () => {
      await sql(`INSERT INTO student_parents (student_id, parent_id, relationship) VALUES ($1, $2, 'Father')`, [child, parentId]);
      const fresh = await login(http, sql, 'parent', a.parent.login, a.PASSWORD);
      assert.equal((await get('/dashboard', fresh)).status, 200);
      await sql("UPDATE parents SET status = 'inactive' WHERE parent_id = $1", [parentId]);
      assert.equal((await get('/dashboard', fresh)).status, 401);
    });
  });
});
