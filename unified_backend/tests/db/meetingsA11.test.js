/**
 * A11 — meeting documents, minutes, action items and participants work for
 * faculty and HOD sessions (the session's users.user_id is used, never the
 * employee id); and no server error ever sends a raw database / driver error
 * to the client (generic body + request id, details only in the server log).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { SKIP, srcRequire, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const created = [];
test.after(() => created.forEach((f) => fs.rmSync(f, { force: true })));

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

test('A11: meetings with faculty and HOD sessions', { skip: SKIP }, async (t) => {
  await withApp(async ({ base, http, sql }) => {
    const a = await makeAccounts(sql);
    await sql("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'jt_ct'), must_change_password = FALSE WHERE username = 'ju_t1'");
    const tok = {
      hod: await login(http, sql, 'hod', a.hod.login, a.PASSWORD),
      teacher: await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD),
      classTeacher: await login(http, sql, 'faculty', a.classTeacher.login, a.PASSWORD),
      outsider: await login(http, sql, 'faculty', 'ju_t1', a.PASSWORD),
    };
    const m = (await sql(
      `INSERT INTO meetings (title, requester_user_id, department_id, meeting_date, start_time, duration_minutes)
       VALUES ('Dept meeting', $1, $2, CURRENT_DATE + 3, '10:00', 30) RETURNING meeting_id`,
      [a.hod.userId, a.section.departmentId],
    )).rows[0].meeting_id;
    await sql(`INSERT INTO meeting_participants (meeting_id, participant_user_id, participant_name) VALUES ($1, $2, 'T1')`,
      [m, a.teacher.userId]);
    const upload = async (token, name) => {
      const form = new FormData();
      form.append('document', new Blob(['%PDF-1.4 x'], { type: 'application/pdf' }), name);
      const res = await fetch(`${base}/meetings/${m}/documents`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form });
      const body = await res.json();
      if (res.status === 201) {
        const row = (await sql('SELECT file_path FROM meeting_documents WHERE document_id = $1', [body.data.document_id])).rows[0];
        created.push(path.join(srcRequire('services/fileService').UPLOAD_ROOT, row.file_path));
      }
      return { status: res.status, body };
    };

    await t.test('documents: HOD (creator) and faculty (participant) list and upload; recorded with user ids', async () => {
      for (const who of ['hod', 'teacher']) {
        const res = await http('GET', `/meetings/${m}/documents`, { token: tok[who] });
        assert.equal(res.status, 200, `${who}: ${res.text}`);
      }
      const up = await upload(tok.teacher, 'Notes.pdf');
      assert.equal(up.status, 201, JSON.stringify(up.body));
      const row = (await sql('SELECT uploaded_by_user_id FROM meeting_documents WHERE document_id = $1', [up.body.data.document_id])).rows[0];
      assert.equal(Number(row.uploaded_by_user_id), Number(a.teacher.userId));
      assert.equal((await http('GET', `/meetings/${m}/documents`, { token: tok.outsider })).status, 403, 'other department, not invited');
      // Only the uploader, the creator or an admin may delete.
      assert.equal((await http('DELETE', `/meetings/${m}/documents/${up.body.data.document_id}`, { token: tok.classTeacher })).status, 403);
      assert.equal((await http('DELETE', `/meetings/${m}/documents/${up.body.data.document_id}`, { token: tok.teacher })).status, 200);
    });

    await t.test('minutes: the HOD who created the meeting saves them; a participant reads but cannot write', async () => {
      const save = await http('POST', `/meetings/${m}/minutes`, { token: tok.hod, body: { content: 'Agreed on the lab schedule.' } });
      assert.ok([200, 201].includes(save.status), save.text);
      const row = (await sql('SELECT recorded_by_user_id FROM meeting_minutes WHERE meeting_id = $1', [m])).rows[0];
      assert.equal(Number(row.recorded_by_user_id), Number(a.hod.userId));
      assert.equal((await http('GET', `/meetings/${m}/minutes`, { token: tok.teacher })).status, 200);
      assert.equal((await http('POST', `/meetings/${m}/minutes`, { token: tok.teacher, body: { content: 'x' } })).status, 403);
    });

    await t.test('action items: HOD assigns, the assignee faculty updates, another faculty cannot', async () => {
      const emp = (await sql('SELECT employee_id FROM faculty WHERE faculty_id = $1', [a.teacher.facultyId])).rows[0].employee_id;
      const item = await http('POST', `/meetings/${m}/action-items`, {
        token: tok.hod, body: { description: 'Book the lab', assigned_to: emp, due_date: '2027-01-15' },
      });
      assert.equal(item.status, 201, item.text);
      const itemId = (await sql('SELECT action_id FROM meeting_action_items WHERE meeting_id = $1', [m])).rows[0].action_id;
      assert.equal((await http('PUT', `/meetings/${m}/action-items/${itemId}`, { token: tok.classTeacher, body: { status: 'in_progress' } })).status, 403);
      const upd = await http('PUT', `/meetings/${m}/action-items/${itemId}`, { token: tok.teacher, body: { status: 'in_progress' } });
      assert.equal(upd.status, 200, upd.text);
    });

    await t.test('participants: creator and participant list them; outsider 403; only the creator adds', async () => {
      assert.equal((await http('GET', `/meetings/${m}/participants`, { token: tok.hod })).status, 200);
      assert.equal((await http('GET', `/meetings/${m}/participants`, { token: tok.teacher })).status, 200);
      assert.equal((await http('GET', `/meetings/${m}/participants`, { token: tok.outsider })).status, 403);
      const add = await http('POST', `/meetings/${m}/participants`, { token: tok.teacher, body: { participant_id: a.classTeacher.userId } });
      assert.equal(add.status, 403);
    });
  });
});

test('A11: server errors never reach the client', { skip: SKIP }, async (t) => {
  await withApp(async ({ base, http, sql }) => {
    const a = await makeAccounts(sql);
    const { logger } = srcRequire('utils/logger');
    const logged = [];
    const orig = logger.error;
    logger.error = (msg, meta) => { logged.push({ msg, meta }); };
    t.after(() => { logger.error = orig; });
    const raw = /does not exist|relation|syntax|column|stack|at \w+ \(|pg|sql/i;

    await t.test('error handler path (asyncHandler → errorHandler)', async () => {
      const tok = await login(http, sql, 'student', a.student.login, a.PASSWORD);
      await sql('ALTER TABLE student_parents RENAME TO student_parents_gone');
      const res = await http('GET', '/student/profile', { token: tok });
      await sql('ALTER TABLE student_parents_gone RENAME TO student_parents');
      assert.equal(res.status, 500);
      assert.equal(res.body.message, 'Internal Server Error');
      assert.equal(res.body.error.code, 'INTERNAL');
      assert.ok(!raw.test(JSON.stringify(res.body)), res.text);
      assert.ok(!('stack' in res.body));
      const id = res.headers.get('x-request-id');
      assert.ok(id && res.body.error.requestId === id);
      assert.ok(logged.some((l) => l.meta && l.meta.requestId === id && /student_parents/.test(l.msg)), 'details logged server side');
    });

    await t.test('a legacy controller that answers 500 with err.message itself', async () => {
      const tok = await login(http, sql, 'hod', a.hod.login, a.PASSWORD);
      await sql('ALTER TABLE meetings RENAME TO meetings_gone');
      const res = await http('GET', '/meetings', { token: tok, headers: { 'X-Request-Id': 'test-req-0001' } });
      await sql('ALTER TABLE meetings_gone RENAME TO meetings');
      assert.equal(res.status, 500);
      assert.ok(!raw.test(JSON.stringify(res.body)), res.text);
      assert.equal(res.body.error.requestId, 'test-req-0001', 'a well-formed incoming id is kept');
      assert.ok(logged.some((l) => l.meta && l.meta.requestId === 'test-req-0001' && /meetings/.test(String(l.meta.error))));
    });

    await t.test('malformed JSON: 400 without the parser message', async () => {
      const res = await fetch(`${base}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"portal": "student",',
      });
      const body = await res.json();
      assert.equal(res.status, 400);
      assert.equal(body.message, 'Malformed JSON body');
      assert.ok(!/Unexpected|position|JSON at/i.test(JSON.stringify(body)));
    });
  });
});
