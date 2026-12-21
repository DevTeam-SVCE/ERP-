/**
 * Phase 3 step 4 — CR features inside the student portal (docs/api/cr.md).
 *
 * Only an active CR of the student's current section; revoking takes effect
 * on the next call; class requests always for the CR's own section; co-CRs
 * see each other's section requests; no other student's data.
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

test('CR features', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const jt = a.section.sectionId;
    const ju = a.otherSection.sectionId;
    const typeId = async (name) => Number((await sql('SELECT request_type_id FROM request_types WHERE type_name = $1', [name])).rows[0].request_type_id);
    const appoint = (libraryId, section = jt) => sql(
      `INSERT INTO cr_assignments (student_id, section_id, academic_year, is_active) VALUES ($1, $2, $3, TRUE) RETURNING cr_id`,
      [libraryId, section, a.section.year],
    ).then((r) => r.rows[0].cr_id);

    // Non-CR classmate (JT-S3) with a login.
    await sql(`INSERT INTO users (username, email, password_hash, student_id, status)
               SELECT 'jt_student3', 'jt.student3@test.invalid', password_hash, $1, 'active' FROM users WHERE username = 'jt_student'`,
    [a.section.students[2]]);
    const crId = await appoint(a.student.libraryId);
    await appoint(a.studentNoUsn.libraryId); // co-CR
    const ann = (title, section, dept) => sql(
      `INSERT INTO announcements (title, body, section_id, department_id, author_user_id) VALUES ($1, 'x', $2, $3, $4)`,
      [title, section, dept, a.admin.userId],
    );
    await ann('JT only', jt, null);
    await ann('Department', null, a.section.departmentId);
    await ann('College', null, null);

    const tok = {
      cr: await login(http, sql, 'student', a.student.login, a.PASSWORD),
      coCr: await login(http, sql, 'student', a.studentNoUsn.login, a.PASSWORD),
      classmate: await login(http, sql, 'student', 'JTUSN3', a.PASSWORD),
    };
    const as = (who, method, path, body) => http(method, path, { token: tok[who], body });

    await t.test('access: CRs only; classmates, faculty and parents 403', async () => {
      assert.equal((await as('cr', 'GET', '/cr/dashboard')).status, 200);
      assert.equal((await as('classmate', 'GET', '/cr/dashboard')).status, 403);
      for (const [portal, acct] of [['faculty', a.classTeacher], ['parent', a.parent], ['admin', a.admin]]) {
        const other = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await http('GET', '/cr/dashboard', { token: other })).status, 403, portal);
      }
      assert.equal((await http('GET', '/cr/dashboard', {})).status, 401);
    });

    let requestId;
    await t.test('class request: always for the CR\'s own section; only section request types', async () => {
      const res = await as('cr', 'POST', '/cr/requests', {
        requestTypeId: await typeId('Class Request'), subject: 'Extra DBMS lab slot', onBehalfOfSectionId: ju,
      });
      assert.equal(res.status, 201, res.text);
      requestId = res.body.data.requestId;
      assert.equal(res.body.data.onBehalfOfSectionId, Number(jt), 'section from the role, not the body');
      assert.equal(res.body.data.current.approverRole, 'class_teacher');
      const leave = await as('cr', 'POST', '/cr/requests', {
        requestTypeId: await typeId('Leave'), subject: 'Leave for all', fromDate: '2026-09-01',
      });
      assert.equal(leave.status, 400, 'not a section request type');
      // The same rule through the generic endpoint.
      const generic = await as('cr', 'POST', '/requests', {
        requestTypeId: await typeId('Bonafide'), subject: 'Bonafide for all', onBehalfOfSectionId: jt,
      });
      assert.equal(generic.status, 400);
    });

    await t.test('co-CR sees the section\'s requests and their detail; a classmate does not', async () => {
      const list = await as('coCr', 'GET', '/cr/requests');
      assert.equal(list.status, 200);
      assert.deepEqual(list.body.data.map((r) => r.requestId), [requestId]);
      assert.equal(list.body.data[0].currentApprover, 'Class teacher');
      assert.equal((await as('coCr', 'GET', `/requests/${requestId}`)).status, 200);
      assert.equal((await as('classmate', 'GET', `/requests/${requestId}`)).status, 404);
      assert.equal((await as('coCr', 'POST', `/requests/${requestId}/cancel`)).status, 403, 'only the requester withdraws');
    });

    await t.test('dashboard: section facts only — no other student\'s data', async () => {
      const d = (await as('cr', 'GET', '/cr/dashboard')).body.data;
      assert.equal(d.section.studentCount, 3);
      assert.equal(d.section.classTeacher, 'JT-CT');
      assert.equal(d.section.hod, 'JT HOD');
      assert.deepEqual(d.section.coCRs, [a.studentNoUsn.libraryId]);
      assert.equal(d.requests.open, 1);
      assert.equal(d.requests.recent[0].requestId, requestId);
      assert.deepEqual(d.announcements.map((x) => x.title), ['JT only']);
      const text = JSON.stringify(d);
      for (const leak of ['JTUSN3', 'jt.student', '@test.invalid', '"attendance"', '"cie"', 'phone']) {
        assert.ok(!text.includes(leak), leak);
      }
    });

    await t.test('announcements are section-only; timetable is the section\'s', async () => {
      const res = await as('cr', 'GET', '/cr/announcements');
      assert.deepEqual(res.body.data.map((x) => x.title), ['JT only']);
      const tt = await as('cr', 'GET', '/cr/timetable');
      assert.equal(tt.status, 200);
      assert.equal(tt.body.data.section, 'JTA');
    });

    await t.test('a CR of another section sees nothing of JT', async () => {
      await sql(`INSERT INTO users (username, email, password_hash, student_id, status)
                 SELECT 'ju_student', 'ju.student@test.invalid', password_hash, $1, 'active' FROM users WHERE username = 'jt_student'`,
      [a.otherSection.students[0]]);
      await appoint(a.otherSection.students[0], ju);
      const juCr = await login(http, sql, 'student', 'JUUSN1', a.PASSWORD);
      const list = await http('GET', '/cr/requests', { token: juCr });
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 0);
      assert.equal((await http('GET', `/requests/${requestId}`, { token: juCr })).status, 404);
    });

    await t.test('revoking the CR takes effect on the next call', async () => {
      await sql('UPDATE cr_assignments SET is_active = FALSE, end_date = CURRENT_DATE WHERE cr_id = $1', [crId]);
      assert.equal((await as('cr', 'GET', '/cr/dashboard')).status, 403);
      assert.equal((await as('cr', 'GET', '/student/dashboard')).status, 200, 'still a student');
      assert.equal((await as('cr', 'GET', `/requests/${requestId}`)).status, 200, 'still the requester');
    });

    await t.test('a CR moved to another section loses CR access there', async () => {
      assert.equal((await as('coCr', 'GET', '/cr/dashboard')).status, 200);
      await sql('UPDATE students SET section_id = $2, department_id = $3 WHERE library_id = $1',
        [a.studentNoUsn.libraryId, ju, a.otherSection.departmentId]);
      assert.equal((await as('coCr', 'GET', '/cr/dashboard')).status, 403);
    });
  });
});
