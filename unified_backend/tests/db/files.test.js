/**
 * A10 — uploaded files are no longer public. Only staff photos are served
 * statically; meeting, faculty and transfer documents are downloaded through
 * /api/files/<kind>/<id> with an access check (404 when not allowed), and new
 * meeting / transfer uploads get random names.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SKIP, srcRequire, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

const created = [];
function putFile(folder, name, content) {
  const { folderPath } = srcRequire('services/fileService');
  const full = path.join(folderPath(folder), name);
  fs.writeFileSync(full, content);
  created.push(full);
  return full;
}
test.after(() => created.forEach((f) => fs.rmSync(f, { force: true })));

async function login(http, sql, portal, acct, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier: acct.login, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

test('A10: protected downloads', { skip: SKIP }, async (t) => {
  await withApp(async ({ base, http, sql }) => {
    const a = await makeAccounts(sql);
    const tok = {};
    for (const [k, portal, acct] of [['teacher', 'faculty', a.teacher], ['ct', 'faculty', a.classTeacher],
      ['hod', 'hod', a.hod], ['admin', 'admin', a.admin], ['student', 'student', a.student], ['dean', 'dean', a.dean]]) {
      tok[k] = await login(http, sql, portal, acct, a.PASSWORD);
    }
    // A JU-department faculty member (another department) with a login.
    await sql("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'jt_ct'), must_change_password = FALSE WHERE username = 'ju_t1'");
    tok.otherDept = await login(http, sql, 'faculty', { login: 'ju_t1' }, a.PASSWORD);
    // HOD of the other (JU) department.
    await sql("UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'jt_ct'), must_change_password = FALSE WHERE username = 'ju_ct'");
    await sql("SELECT fn_set_user_role((SELECT user_id FROM users WHERE username = 'ju_ct'), 'hod', $1, NULL, NULL, TRUE)", [a.otherSection.departmentId]);
    tok.otherHod = await login(http, sql, 'hod', { login: 'ju_ct' }, a.PASSWORD);
    const raw = (p, token) => fetch(base.replace(/\/api$/, '') + p, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    const get = async (p, token) => {
      const res = await raw(`/api${p}`, token);
      return { status: res.status, text: await res.text(), headers: res.headers };
    };

    const tag = crypto.randomUUID();
    const teacherEmp = (await sql('SELECT employee_id FROM faculty WHERE faculty_id = $1', [a.teacher.facultyId])).rows[0].employee_id;

    await t.test('/uploads serves photos only', async () => {
      putFile('photos', `photo_${tag}.png`, 'PNGDATA');
      putFile('documents', `doc_${tag}.pdf`, 'SECRET');
      putFile('meeting-documents', `1700000000000-${tag}.pdf`, 'SECRET');
      assert.equal((await raw(`/uploads/photos/photo_${tag}.png`)).status, 200);
      for (const p of [`/uploads/documents/doc_${tag}.pdf`, `/uploads/meeting-documents/1700000000000-${tag}.pdf`,
        '/uploads/exports/.gitkeep', '/uploads/photos/../documents/x.pdf']) {
        const res = await raw(p, tok.admin);
        assert.equal(res.status, 404, p);
        assert.ok(!(await res.text()).includes('SECRET'), p);
      }
    });

    await t.test('faculty documents: owner, HOD of the department, admin', async () => {
      const id = (await sql(
        `INSERT INTO faculty_documents (employee_id, document_name, file_path, file_type, file_size)
         VALUES ($1, 'Aadhaar scan.pdf', $2, 'application/pdf', 6) RETURNING document_id`,
        [teacherEmp, `/uploads/documents/doc_${tag}.pdf`],
      )).rows[0].document_id;
      const url = `/files/faculty-documents/${id}`;
      for (const who of ['teacher', 'hod', 'admin']) {
        const res = await get(url, tok[who]);
        assert.equal(res.status, 200, who);
        assert.equal(res.text, 'SECRET');
        assert.equal(res.headers.get('content-type'), 'application/pdf');
        assert.match(res.headers.get('content-disposition'), /^inline; filename="Aadhaar scan.pdf"/);
        assert.equal(res.headers.get('cache-control'), 'private, no-store');
      }
      assert.equal((await get(url, tok.ct)).status, 404, 'another faculty of the same department');
      assert.equal((await get(url, tok.otherDept)).status, 404, 'another department');
      assert.equal((await get(url, tok.otherHod)).status, 404, 'HOD of another department');
      assert.equal((await get(url, tok.student)).status, 403);
      assert.equal((await get(url)).status, 401);
      // The list carries the link.
      const list = await http('GET', '/faculty/me/documents', { token: tok.teacher });
      assert.ok(list.body.data.some((d) => d.downloadUrl === `/api${url}`), list.text);
    });

    await t.test('meeting documents: creator, participant, admin, meeting department', async () => {
      const m = (await sql(
        `INSERT INTO meetings (title, requester_user_id, department_id, meeting_date, start_time, duration_minutes)
         VALUES ('Board', $1, $2, CURRENT_DATE + 3, '10:00', 30) RETURNING meeting_id`,
        [a.hod.userId, a.section.departmentId],
      )).rows[0].meeting_id;
      await sql(`INSERT INTO meeting_participants (meeting_id, participant_user_id, participant_name) VALUES ($1, $2, 'Dean')`,
        [m, a.dean.userId]);
      const id = (await sql(
        `INSERT INTO meeting_documents (meeting_id, original_filename, stored_filename, file_path, file_size, mime_type, uploaded_by_user_id)
         VALUES ($1, 'Agenda.pdf', $2, $3, 6, 'application/pdf', $4) RETURNING document_id`,
        [m, `1700000000000-${tag}.pdf`, `meeting-documents/1700000000000-${tag}.pdf`, a.hod.userId],
      )).rows[0].document_id;
      const url = `/files/meeting-documents/${id}`;
      for (const who of ['hod', 'dean', 'admin', 'teacher']) {
        assert.equal((await get(url, tok[who])).status, 200, who);
      }
      assert.equal((await get(url, tok.otherDept)).status, 404, 'other department, not invited');
      await sql("UPDATE meetings SET status = 'deleted', deleted_at = NOW() WHERE meeting_id = $1", [m]);
      assert.equal((await get(url, tok.hod)).status, 404, 'deleted meeting');
    });

    await t.test('transfer documents: admin only; stored paths cannot escape the upload root', async () => {
      putFile('transfers', `trf_${tag}.pdf`, 'SECRET');
      const st = a.section.students[2];
      const s = (await sql('SELECT program_id, department_id, semester_id, section_id FROM students WHERE library_id = $1', [st])).rows[0];
      const ins = (doc) => sql(
        `INSERT INTO student_transfers (student_id, new_program_id, new_department_id, new_semester_id, new_section_id, document_url)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING transfer_id`,
        [st, s.program_id, s.department_id, s.semester_id, s.section_id, doc],
      ).then((r) => r.rows[0].transfer_id);
      const ok = await ins(`/uploads/transfers/trf_${tag}.pdf`);
      assert.equal((await get(`/files/transfers/${ok}`, tok.admin)).status, 200);
      assert.equal((await get(`/files/transfers/${ok}`, tok.hod)).status, 403);
      for (const evil of ['/uploads/../package.json', '../../package.json', 'https://evil.example/x.pdf']) {
        const id = await ins(evil);
        assert.equal((await get(`/files/transfers/${id}`, tok.admin)).status, 404, evil);
      }
    });

    await t.test('faculty document upload → download link works; original name kept', async () => {
      const form = new FormData();
      form.append('document', new Blob(['%PDF-1.4 hello'], { type: 'application/pdf' }), 'My Degree.pdf');
      const up = await fetch(`${base}/faculty/me/documents`, {
        method: 'POST', headers: { Authorization: `Bearer ${tok.teacher}` }, body: form,
      });
      const body = await up.json();
      assert.equal(up.status, 201, JSON.stringify(body));
      created.push(path.join(srcRequire('services/fileService').UPLOAD_ROOT, body.data.filePath.replace(/^\/uploads\//, '')));
      const res = await get(body.data.downloadUrl.replace(/^\/api/, ''), tok.teacher);
      assert.equal(res.status, 200);
      assert.equal(res.text, '%PDF-1.4 hello');
    });

    await t.test('new meeting uploads get a random name', async () => {
      const m = (await sql(
        `INSERT INTO meetings (title, requester_user_id, department_id, meeting_date, start_time, duration_minutes)
         VALUES ('Review', $1, $2, CURRENT_DATE + 3, '11:00', 30) RETURNING meeting_id`,
        [a.admin.userId, a.section.departmentId],
      )).rows[0].meeting_id;
      const form = new FormData();
      form.append('document', new Blob(['%PDF-1.4 minutes'], { type: 'application/pdf' }), 'Minutes final.pdf');
      const up = await fetch(`${base}/meetings/${m}/documents`, {
        method: 'POST', headers: { Authorization: `Bearer ${tok.admin}` }, body: form,
      });
      const body = await up.json();
      assert.equal(up.status, 201, JSON.stringify(body));
      const row = (await sql('SELECT stored_filename, original_filename, file_path FROM meeting_documents WHERE meeting_id = $1', [m])).rows[0];
      created.push(path.join(srcRequire('services/fileService').UPLOAD_ROOT, row.file_path));
      assert.match(row.stored_filename, /^mtg_[0-9a-f-]{36}\.pdf$/);
      assert.equal(row.original_filename, 'Minutes final.pdf');
      const list = await http('GET', `/meetings/${m}/documents`, { token: tok.admin });
      const res = await get(list.body.data[0].download_url.replace(/^\/api/, ''), tok.admin);
      assert.equal(res.text, '%PDF-1.4 minutes');
      assert.equal((await raw(`/uploads/${row.file_path}`, tok.admin)).status, 404);
    });
  });
});
