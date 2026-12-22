/**
 * Phase 3 step 13 — admin portal (docs/api/admin.md).
 *
 * Admin-portal sessions only; accounts (temporary password shown once and
 * never stored in the audit log; reset / deactivation effective on the next
 * request; expired temporary password refused); role hand-overs and grants
 * (exclusive roles → 409, admin roles need super_admin, last super_admin
 * kept, roles managed elsewhere refused); parents; labs; academic settings
 * (DB rules → 400); master data; request routing rules; intake; imports
 * (dry run, all-or-nothing, CSV upload, exam results via admin_import);
 * audit log. No response carries a password hash.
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
const tryLogin = async (http, sql, portal, identifier, password) => {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  return http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
};

test('admin portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql, base }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const S = a.section;
    const U = a.otherSection;
    const tok = await login(http, sql, 'admin', a.admin.login, a.PASSWORD);
    const texts = [];
    const as = async (method, path, body, token = tok) => {
      const r = await http(method, `/admin${path}`, { token, body });
      texts.push(r.text);
      return r;
    };
    const audits = async (action) => Number((await one('SELECT COUNT(*) AS n FROM audit_logs WHERE action = $1', [action])).n);

    // A super admin (only one active for these tests).
    await sql("UPDATE user_roles SET is_active = FALSE WHERE is_active AND role_id = (SELECT role_id FROM roles WHERE role_name = 'super_admin')");
    const hash = (await one('SELECT password_hash FROM users WHERE user_id = $1', [a.admin.userId])).password_hash;
    const sup = Number((await one(`INSERT INTO users (username, email, password_hash, status) VALUES ('jt_super', 'jt.super@test.invalid', $1, 'active')
                            RETURNING user_id`, [hash])).user_id);
    await sql("SELECT fn_set_user_role($1, 'super_admin', NULL, NULL, NULL, TRUE)", [sup]);
    const supTok = await login(http, sql, 'admin', 'jt_super', a.PASSWORD);

    await t.test('access: admin-portal sessions only', async () => {
      assert.equal((await http('GET', '/admin/dashboard')).status, 401);
      for (const [portal, acct] of [['principal', a.principal], ['dean', a.dean], ['md', a.md], ['hod', a.hod], ['faculty', a.teacher],
        ['student', a.student], ['parent', a.parent], ['lab', a.lab]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await http('GET', '/admin/dashboard', { token: o })).status, 403, portal);
        assert.equal((await http('POST', '/admin/accounts', { token: o, body: { kind: 'officer', username: 'x_y', email: 'x@y.invalid' } })).status, 403, portal);
      }
      const d = await as('GET', '/dashboard');
      assert.equal(d.status, 200, d.text);
      assert.equal(d.body.data.roles.dean, 'jt_dean');
      assert.ok(Array.isArray(d.body.data.roles.hodsMissing) && d.body.data.roles.hodsMissing.includes('TJU'));
      // Legacy admin routes still answer.
      assert.equal((await http('GET', '/admin/faculty', { token: tok })).status, 200);
    });

    await t.test('accounts: create with a temporary password shown once', async () => {
      const f = await one(`INSERT INTO faculty (employee_id, name, email, designation, department_id, username)
                           VALUES ('JT-NEW', 'JT New', 'jt.new@test.invalid', 'Assistant Professor', $1, 'jt_new') RETURNING faculty_id`, [S.departmentId]);
      // Faculty get a login on insert (trigger) → 409; a legacy faculty row without one gets it here.
      assert.equal((await as('POST', '/accounts', { kind: 'faculty', facultyId: Number(f.faculty_id) })).body.error.code, 'ACCOUNT_EXISTS');
      await sql('DELETE FROM users WHERE faculty_id = $1', [f.faculty_id]);
      const r = await as('POST', '/accounts', { kind: 'faculty', facultyId: Number(f.faculty_id) });
      assert.equal(r.status, 201, r.text);
      const { account, temporaryPassword } = r.body.data;
      assert.equal(account.username, 'jt_new');
      assert.equal(account.mustChangePassword, true);
      assert.ok(account.roles.includes('faculty'));
      assert.match(temporaryPassword, /^(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{12}$/);
      const o = await tryLogin(http, sql, 'faculty', 'jt_new', temporaryPassword);
      assert.equal(o.status, 200);
      assert.equal(o.body.data.user.mustChangePassword, true);
      // Never stored in the audit log.
      const logged = await one("SELECT new_value::text AS v FROM audit_logs WHERE action = 'ACCOUNT_CREATED' ORDER BY audit_id DESC LIMIT 1");
      assert.ok(!logged.v.includes(temporaryPassword));

      const s3 = S.students[2];
      const st = await as('POST', '/accounts', { kind: 'student', studentId: s3 });
      assert.equal(st.status, 201, st.text);
      assert.equal(st.body.data.account.studentId, s3);
      assert.ok(st.body.data.account.roles.includes('student'));
      const pr = await one("INSERT INTO parents (name, phone, status) VALUES ('JT Parent 3', '+91 90000 33333', 'active') RETURNING parent_id");
      const pa = await as('POST', '/accounts', { kind: 'parent', parentId: Number(pr.parent_id) });
      assert.equal(pa.status, 201, pa.text);
      assert.equal(Number((await one('SELECT user_id FROM parents WHERE parent_id = $1', [pr.parent_id])).user_id), pa.body.data.account.userId);
      const off = await as('POST', '/accounts', { kind: 'officer', username: 'jt_registrar', email: 'registrar@test.invalid' });
      assert.equal(off.status, 201, off.text);
      assert.equal(off.body.data.account.kind, 'officer');
      assert.equal((await as('POST', '/accounts', { kind: 'officer', username: 'jt_registrar', email: 'other@test.invalid' })).status, 409);
      assert.equal((await as('POST', '/accounts', { kind: 'student' })).status, 400, 'studentId required');
      assert.equal((await as('POST', '/accounts', { kind: 'student', studentId: 'NOPE' })).status, 404);

      const list = await as('GET', '/accounts?kind=officer&search=jt_');
      assert.ok(list.body.data.items.some((x) => x.username === 'jt_registrar'));
      assert.ok(list.body.data.items.every((x) => x.kind === 'officer'));
      const upd = await as('PATCH', `/accounts/${off.body.data.account.userId}`, { email: 'registrar2@test.invalid' });
      assert.equal(upd.status, 200, upd.text);
      assert.equal(upd.body.data.email, 'registrar2@test.invalid');
    });

    await t.test('reset password and status: effective on the next request', async () => {
      const victim = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await http('GET', '/auth/me', { token: victim })).status, 200);
      const r = await as('POST', `/accounts/${a.teacher.userId}/reset-password`);
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.sessionsRevoked, true);
      assert.equal((await http('GET', '/auth/me', { token: victim })).status, 401, 'old session gone');
      assert.equal((await tryLogin(http, sql, 'faculty', a.teacher.login, a.PASSWORD)).status, 401, 'old password gone');
      assert.equal((await tryLogin(http, sql, 'faculty', a.teacher.login, r.body.data.temporaryPassword)).status, 200);
      const logged = await one("SELECT new_value::text AS v FROM audit_logs WHERE action = 'PASSWORD_RESET' ORDER BY audit_id DESC LIMIT 1");
      assert.ok(!logged.v.includes(r.body.data.temporaryPassword));

      // Expired temporary password → refused with its own code.
      await sql("UPDATE users SET temp_password_expires_at = NOW() - interval '1 minute' WHERE user_id = $1", [a.teacher.userId]);
      const exp = await tryLogin(http, sql, 'faculty', a.teacher.login, r.body.data.temporaryPassword);
      assert.equal(exp.status, 401);
      assert.equal(exp.body.error.code, 'TEMP_PASSWORD_EXPIRED');
      assert.equal((await tryLogin(http, sql, 'faculty', a.teacher.login, 'wrong-Passw0rd')).body.error.code, 'INVALID_CREDENTIALS');

      const ct = await login(http, sql, 'faculty', a.classTeacher.login, a.PASSWORD);
      assert.equal((await as('PATCH', `/accounts/${a.classTeacher.userId}/status`, { status: 'inactive' })).status, 200);
      assert.equal((await http('GET', '/auth/me', { token: ct })).status, 401, 'deactivated: next request refused');
      assert.equal((await tryLogin(http, sql, 'faculty', a.classTeacher.login, a.PASSWORD)).status, 401);
      assert.equal((await as('PATCH', `/accounts/${a.classTeacher.userId}/status`, { status: 'active' })).status, 200);
      assert.equal((await tryLogin(http, sql, 'faculty', a.classTeacher.login, a.PASSWORD)).status, 200);
      assert.equal((await as('PATCH', `/accounts/${a.admin.userId}/status`, { status: 'inactive' })).body.error.code, 'OWN_ACCOUNT');
      // Admin accounts: super admin only.
      assert.equal((await as('POST', `/accounts/${sup}/reset-password`)).status, 403);
      const own = await as('PATCH', `/accounts/${sup}/status`, { status: 'inactive' }, supTok);
      assert.equal(own.body.error.code, 'OWN_ACCOUNT', own.text);
      assert.ok(await audits('ACCOUNT_STATUS') >= 2);
    });

    await t.test('roles: hand-overs, exclusive roles, grants', async () => {
      const deanTok = await login(http, sql, 'dean', a.dean.login, a.PASSWORD);
      assert.equal((await http('GET', '/dean/dashboard', { token: deanTok })).status, 200);
      const nd = (await as('POST', '/accounts', { kind: 'officer', username: 'jt_dean2', email: 'dean2@test.invalid' })).body.data;
      // Exclusive: a second dean through a grant → 409.
      const g = await as('POST', '/roles/grants', { userId: nd.account.userId, role: 'dean' });
      assert.equal(g.status, 409);
      assert.equal(g.body.error.code, 'ROLE_EXCLUSIVE');
      const h = await as('PUT', '/roles/college/dean', { userId: nd.account.userId });
      assert.equal(h.status, 200, h.text);
      assert.deepEqual(h.body.data.previous, [a.dean.userId]);
      assert.ok([401, 403].includes((await http('GET', '/dean/dashboard', { token: deanTok })).status), 'old dean: next request refused');
      assert.equal((await one("SELECT COUNT(*)::int AS n FROM user_roles ur JOIN roles r USING (role_id) WHERE r.role_name = 'dean' AND ur.is_active")).n, 1);
      assert.equal((await as('PUT', '/roles/college/dean', { userId: nd.account.userId })).body.data.changed, false);
      assert.equal((await as('PUT', '/roles/college/dean', { userId: a.student.userId })).status, 400, 'students cannot');
      assert.equal((await as('PUT', '/roles/college/hod', { userId: nd.account.userId })).status, 400);

      // HOD hand-over: JT HOD → JT class teacher.
      const hodTok = await login(http, sql, 'hod', a.hod.login, a.PASSWORD);
      const r = await as('PUT', `/roles/hod/${S.departmentId}`, { facultyId: Number(a.classTeacher.facultyId) });
      assert.equal(r.status, 200, r.text);
      assert.ok([401, 403].includes((await http('GET', '/hod-portal/dashboard', { token: hodTok })).status), 'old HOD: next request refused');
      assert.equal(Number((await one('SELECT fn_wf_hod_user($1) AS u', [S.departmentId])).u), Number(a.classTeacher.userId));
      assert.equal(Number((await one('SELECT hod_faculty_id FROM departments WHERE department_id = $1', [S.departmentId])).hod_faculty_id),
        Number(a.classTeacher.facultyId), 'cache follows');
      assert.equal((await as('PUT', `/roles/hod/${U.departmentId}`, { facultyId: Number(a.teacher.facultyId) })).body.error.code, 'WRONG_DEPARTMENT');
      const noLogin = await one(`INSERT INTO faculty (employee_id, name, email, designation, department_id, username)
                                 VALUES ('JU-NL', 'JU No Login', 'ju.nl@test.invalid', 'Professor', $1, 'ju_nl') RETURNING faculty_id`, [U.departmentId]);
      await sql('DELETE FROM users WHERE faculty_id = $1', [noLogin.faculty_id]);
      assert.equal((await as('PUT', `/roles/hod/${U.departmentId}`, { facultyId: Number(noLogin.faculty_id) })).body.error.code, 'NO_LOGIN');
      assert.equal((await as('POST', '/roles/grants', { userId: a.teacher.userId, role: 'hod', departmentId: Number(S.departmentId) })).body.error.code, 'ROLE_EXCLUSIVE');

      assert.equal((await as('POST', '/roles/grants', { userId: nd.account.userId, role: 'hod', departmentId: Number(U.departmentId) })).body.error.code, 'WRONG_DEPARTMENT');
      const juHod = await as('POST', '/roles/grants', { userId: Number(U.teacher.user_id), role: 'hod', departmentId: Number(U.departmentId) });
      assert.equal(juHod.status, 201, juHod.text);
      assert.equal((await as('DELETE', '/roles/grants', { userId: Number(U.teacher.user_id), role: 'hod', departmentId: Number(U.departmentId) })).body.data.changed, true);
      // Coordinators (faculty, department scope), managed-elsewhere roles, admin roles.
      const c = await as('POST', '/roles/grants', { userId: a.teacher.userId, role: 'exam_coordinator', departmentId: Number(S.departmentId) });
      assert.equal(c.status, 201, c.text);
      assert.equal(c.body.data.active, true);
      assert.ok(await one(`SELECT 1 FROM coordinator_assignments ca JOIN roles r USING (role_id) WHERE ca.faculty_id = $1 AND r.role_name = 'exam_coordinator'`, [a.teacher.facultyId]));
      assert.equal((await as('DELETE', '/roles/grants', { userId: a.teacher.userId, role: 'exam_coordinator', departmentId: Number(S.departmentId) })).body.data.active, false);
      assert.equal((await as('POST', '/roles/grants', { userId: a.teacher.userId, role: 'exam_coordinator' })).body.error.code, 'DEPARTMENT_REQUIRED');
      assert.equal((await as('POST', '/roles/grants', { userId: a.teacher.userId, role: 'class_teacher' })).body.error.code, 'ROLE_MANAGED_ELSEWHERE');
      assert.equal((await as('POST', '/roles/grants', { userId: nd.account.userId, role: 'admin' })).status, 403, 'admin roles: super admin only');
      const ga = await as('POST', '/roles/grants', { userId: nd.account.userId, role: 'admin' }, supTok);
      assert.equal(ga.status, 201, ga.text);
      assert.equal((await as('DELETE', '/roles/grants', { userId: sup, role: 'super_admin' }, supTok)).body.error.code, 'OWN_ACCOUNT');
      const sup2 = (await as('POST', '/accounts', { kind: 'officer', username: 'jt_super2', email: 'super2@test.invalid' })).body.data.account.userId;
      assert.equal((await as('POST', '/roles/grants', { userId: sup2, role: 'super_admin' }, supTok)).status, 201);
      assert.equal((await as('DELETE', '/roles/grants', { userId: sup2, role: 'super_admin' }, supTok)).status, 200);
      const list = (await as('GET', '/roles/assignments?role=dean')).body.data;
      assert.deepEqual(list.map((x) => x.userId), [nd.account.userId]);
      assert.ok(await audits('ROLE_HANDOVER') >= 2 && await audits('ROLE_GRANTED') >= 2 && await audits('ROLE_REVOKED') >= 2);
    });

    await t.test('parents and children; labs and technicians', async () => {
      const p = await as('POST', '/parents', { name: 'JU Parent', phone: '9000099999', email: 'ju.parent@test.invalid', children: [{ studentId: U.students[0], relationship: 'Mother' }] });
      assert.equal(p.status, 201, p.text);
      assert.equal((await as('POST', '/parents', { name: 'Same phone', phone: '+91 90000 99999' })).status, 409);
      const pid = p.body.data.parentId;
      assert.equal((await as('PUT', `/parents/${pid}/children`, { children: [{ studentId: 'NOPE' }] })).body.error.code, 'STUDENT_NOT_FOUND');
      const ch = await as('PUT', `/parents/${pid}/children`, { children: [{ studentId: U.students[1], relationship: 'Mother', isPrimary: true }] });
      assert.deepEqual([ch.body.data.children, ch.body.data.removed], [[U.students[1]], [U.students[0]]]);
      const found = (await as('GET', '/parents?search=JU%20Parent')).body.data.items;
      assert.deepEqual(found.map((x) => x.children.map((c) => c.studentId)), [[U.students[1]]]);

      const l = await as('POST', '/labs', { labName: 'JU Lab A', labCode: 'JUA1', departmentId: Number(U.departmentId), facultyInchargeId: null });
      assert.equal(l.status, 201, l.text);
      const labId = l.body.data.labId;
      assert.equal((await as('PUT', `/labs/${labId}`, { capacity: 30, location: 'Block B' })).status, 200);
      const st = await as('PUT', `/labs/${labId}/staff`, { staffIds: [Number(a.lab.staffId)] });
      assert.deepEqual(st.body.data.added, [Number(a.lab.staffId)]);
      const labs = (await as('GET', '/labs')).body.data;
      assert.deepEqual(labs.find((x) => x.labId === labId).technicians.map((x) => x.staffId), [Number(a.lab.staffId)]);
      assert.equal((await as('PUT', `/labs/${labId}/staff`, { staffIds: [] })).body.data.removed.length, 1);
      assert.equal((await as('PUT', '/labs/99999999/staff', { staffIds: [] })).status, 404);
    });

    await t.test('academic settings: DB rules, copy forward, audit', async () => {
      const bad = await as('PUT', `/academic-settings/${S.year}`, { condonationPercent: 90 });
      assert.equal(bad.status, 400);
      assert.equal(bad.body.error.code, 'SETTINGS_INVALID');
      const ok = await as('PUT', `/academic-settings/${S.year}`, { minAttendancePercent: 80, attendanceWarningPercent: 78, condonationPercent: 70 });
      assert.equal(ok.status, 200, ok.text);
      assert.equal(ok.body.data.minAttendancePercent, 80);
      const nx = await as('PUT', '/academic-settings/2031-32', { currentSemesterType: 'EVEN' });
      assert.equal(nx.status, 200, nx.text);
      assert.equal(nx.body.data.currentSemesterType, 'EVEN');
      assert.equal((await as('GET', '/academic-settings/2031-32')).body.data.academicYear, '2031-32');
      assert.equal((await as('GET', '/academic-settings/2099-00')).status, 404);
      assert.equal((await as('PUT', '/academic-settings/2031', { cieMax: 50 })).status, 400);
      const au = await one("SELECT new_value FROM audit_logs WHERE action = 'SETTINGS_UPDATED' ORDER BY audit_id DESC LIMIT 1");
      assert.equal(Number(au.new_value.previous.minAttendancePercent), 85);
    });

    await t.test('master data', async () => {
      const d = await as('POST', '/master/departments', { name: 'Test Robotics', code: 'TRB' });
      assert.equal(d.status, 201, d.text);
      assert.equal((await as('POST', '/master/departments', { name: 'Other name', code: 'TRB' })).status, 409);
      const id = d.body.data.id;
      assert.equal((await as('PUT', `/master/departments/${id}`, { name: 'Test Robotics & AI' })).body.data.name, 'Test Robotics & AI');
      const sem = (await one('SELECT semester_id FROM semesters WHERE semester_number = 1')).semester_id;
      const sec = await as('POST', '/master/sections', { name: 'A', semesterId: Number(sem), departmentId: id });
      assert.equal(sec.status, 201, sec.text);
      assert.ok((await as('GET', `/master/sections?departmentId=${id}`)).body.data.some((x) => x.id === sec.body.data.id));
      assert.equal((await as('POST', '/master/sections', { name: 'B' })).status, 400, 'missing semester / department');
      assert.equal((await as('GET', '/master/teachers')).status, 400);
    });

    await t.test('request routing rules', async () => {
      const cfg = (await as('GET', '/requests/config')).body.data;
      const leave = cfg.types.find((x) => x.name === 'Leave');
      assert.ok(leave.decisionRules.length >= 1);
      const bad = await as('POST', '/requests/decision-rules', { requestTypeId: leave.requestTypeId, requesterKind: 'student', maxDays: 5, decisionRole: 'principal' });
      assert.equal(bad.status, 400);
      assert.equal(bad.body.error.code, 'DECISION_ROLE_NOT_IN_CHAIN');
      const ok = await as('POST', '/requests/decision-rules', { requestTypeId: leave.requestTypeId, requesterKind: 'student', maxDays: 5, decisionRole: 'hod' });
      assert.equal(ok.status, 201, ok.text);
      // The new rule decides requests raised afterwards: a 4-day leave now stops at the HOD.
      const stu = await login(http, sql, 'student', a.student.login, a.PASSWORD);
      const raised = await http('POST', '/requests', { token: stu, body: { requestTypeId: leave.requestTypeId, subject: 'Leave', fromDate: '2026-09-01', toDate: '2026-09-04' } });
      assert.equal(raised.status, 201, raised.text);
      assert.equal(raised.body.data.decidesAt.approverRole, 'hod');
      assert.equal((await as('DELETE', `/requests/decision-rules/${ok.body.data.ruleId}`)).status, 200);
      assert.equal((await as('DELETE', `/requests/decision-rules/${ok.body.data.ruleId}`)).status, 404);
      const route = cfg.categoryRoutes[0];
      const rr = await as('PUT', `/requests/routes/category/${route.routeId}`, { escalateAfterDays: 5 });
      assert.equal(rr.body.data.escalateAfterDays, 5);
      assert.equal((await as('PUT', `/requests/routes/category/${route.routeId}`, { approverRole: 'md' })).status, 400);
      assert.equal((await as('PUT', `/requests/types/${leave.requestTypeId}`, { requiresDates: true })).status, 200);
    });

    await t.test('admissions intake', async () => {
      const prog = Number((await one('SELECT program_id FROM students WHERE library_id = $1', [S.students[0]])).program_id);
      const body = { academicYear: S.year, programId: prog, departmentId: Number(S.departmentId), quota: 'KCET', sanctionedSeats: 60 };
      assert.equal((await as('POST', '/admissions/intake', body)).body.data.created, true);
      assert.equal((await as('POST', '/admissions/intake', { ...body, sanctionedSeats: 66 })).body.data.created, false);
      const rows = (await as('GET', `/admissions/intake?academicYear=${S.year}`)).body.data.filter((x) => x.departmentId === Number(S.departmentId));
      assert.deepEqual(rows.map((x) => [x.quota, x.sanctionedSeats]), [['KCET', 66]]);
    });

    await t.test('imports: dry run, all or nothing, CSV, exam results', async () => {
      const sem = (await one('SELECT sem.semester_number FROM sections s JOIN semesters sem USING (semester_id) WHERE s.section_id = $1', [S.sectionId])).semester_number;
      const sec = (await one('SELECT section_name FROM sections WHERE section_id = $1', [S.sectionId])).section_name;
      const prog = (await one('SELECT p.program_code FROM students s JOIN programs p USING (program_id) WHERE s.library_id = $1', [S.students[0]])).program_code;
      const row = (id, extra = {}) => ({ libraryId: id, usn: `${id}USN`, name: `Imported ${id}`, gender: 'Male', programCode: prog,
        departmentCode: 'TJT', semester: sem, section: sec, academicYear: '2026-2027', ...extra });
      const rows = [row('IMP-1'), row('IMP-2', { departmentCode: 'NOPE' }), row('IMP-1'), row(S.students[0]), row('IMP-3', { academicYear: '555' })];
      const dry = await as('POST', '/imports/students?dryRun=true', { rows });
      assert.equal(dry.status, 200, dry.text);
      assert.equal(dry.body.data.committed, false);
      const fields = dry.body.data.errorList.map((e) => `${e.row}:${e.field}`);
      assert.ok(fields.includes('3:departmentCode') && fields.includes('4:libraryId') && fields.includes('5:libraryId') && fields.includes('6:academicYear'), fields.join(' '));
      const real = await as('POST', '/imports/students', { rows });
      assert.equal(real.status, 422);
      assert.equal(real.body.error.code, 'IMPORT_HAS_ERRORS');
      assert.equal(await one("SELECT 1 FROM students WHERE library_id = 'IMP-1'"), undefined, 'nothing imported');
      const good = await as('POST', '/imports/students', { rows: [row('IMP-1'), row('IMP-2')] });
      assert.equal(good.status, 200, good.text);
      assert.deepEqual([good.body.data.committed, good.body.data.created], [true, 2]);
      assert.equal((await one("SELECT academic_year FROM students WHERE library_id = 'IMP-1'")).academic_year, '2026-27', 'normalised');

      // CSV upload (multipart).
      const csv = 'Employee ID,Name,Email,Designation,Department Code\nJT-IMP1,Imported Teacher,imp1@test.invalid,Assistant Professor,TJT\n';
      const form = new FormData();
      form.append('file', new Blob([csv], { type: 'text/csv' }), 'faculty.csv');
      const up = await fetch(`${base}/admin/imports/faculty`, { method: 'POST', headers: { Authorization: `Bearer ${tok}` }, body: form });
      const upBody = await up.json();
      assert.equal(up.status, 200, JSON.stringify(upBody));
      assert.equal(upBody.data.created, 1);
      assert.ok(await one("SELECT 1 FROM faculty WHERE employee_id = 'JT-IMP1' AND username = 'jt-imp1'"));

      const par = await as('POST', '/imports/parents', { rows: [{ name: 'Imp Parent', phone: '9000077777', studentLibraryId: 'IMP-1', relationship: 'Father' },
        { name: 'Imp Parent', phone: '+91 90000 77777', studentLibraryId: 'IMP-2' }] });
      assert.equal(par.status, 200, par.text);
      assert.deepEqual([par.body.data.created, par.body.data.linked], [1, 2], 'same phone → one parent, two children');

      const subj = (await one('SELECT sub.subject_code FROM classes c JOIN subjects sub USING (subject_id) WHERE c.class_id = $1', [S.classId])).subject_code;
      const er = await as('POST', '/imports/exam-results', { rows: [
        { libraryId: S.students[0], subjectCode: subj, academicYear: '2025-26', examType: 'SEE', marksObtained: 70, maxMarks: 100, resultStatus: 'pass', publish: true },
        { libraryId: S.students[1], subjectCode: subj, academicYear: '2025-26', examType: 'SEE', marksObtained: 20, maxMarks: 100, resultStatus: 'fail' },
      ] });
      assert.equal(er.status, 200, er.text);
      const res = (await sql("SELECT student_id, source, published_at IS NOT NULL AS published FROM exam_results WHERE import_batch_id = $1 ORDER BY student_id", [er.body.data.batchId])).rows;
      assert.deepEqual(res.map((x) => [x.source, x.published]), [['admin_import', true], ['admin_import', false]]);
      const badEr = await as('POST', '/imports/exam-results?dryRun=true', { rows: [{ libraryId: 'NOPE', subjectCode: subj, academicYear: '2025-26', examType: 'SEE', marksObtained: 120, maxMarks: 100, resultStatus: 'pass' }] });
      assert.deepEqual(badEr.body.data.errorList.map((e) => e.field).sort(), ['libraryId', 'marksObtained']);
      assert.equal((await as('POST', '/imports/teachers', { rows: [{}] })).status, 400);
      assert.equal((await as('POST', '/imports/students', {})).body.error.code, 'IMPORT_EMPTY');
      assert.equal(await audits('IMPORT_STUDENTS'), 1);
      assert.equal(await audits('IMPORT_EXAM_RESULTS'), 1);
    });

    await t.test('parent import: same phone, different name → warning, confirmation required', async () => {
      const ravi = Number((await one("INSERT INTO parents (name, phone, status) VALUES ('Ravi Kumar', '9000055555', 'active') RETURNING parent_id")).parent_id);
      const rows = [
        { name: 'ravi  kumar.', phone: '+91 90000 55555', studentLibraryId: S.students[2] },          // row 2: same name (case / dots / spaces)
        { name: 'Suresh Rao', phone: '9000055555', studentLibraryId: S.students[1] },                 // row 3: existing parent, other name
        { name: 'New Person', phone: '9000066666', studentLibraryId: U.students[0] },                 // row 4: new parent
        { name: 'Other Person', phone: '90000 66666', studentLibraryId: U.students[1] },             // row 5: same phone as row 4, other name
      ];
      const linked = async (parentId, studentId) => !!(await one('SELECT 1 FROM student_parents WHERE parent_id = $1 AND student_id = $2', [parentId, studentId]));

      const dry = (await as('POST', '/imports/parents?dryRun=true', { rows })).body.data;
      assert.deepEqual([dry.errors, dry.warnings, dry.committed], [0, 2, false]);
      assert.deepEqual(dry.warningList.map((w) => [w.row, w.code]), [[3, 'PARENT_NAME_MISMATCH'], [5, 'PARENT_NAME_MISMATCH']]);
      assert.deepEqual([dry.warningList[0].existingParentId, dry.warningList[0].existingName, dry.warningList[1].sameAsRow], [ravi, 'Ravi Kumar', 4]);

      const none = await as('POST', '/imports/parents', { rows });
      assert.equal(none.status, 409);
      assert.equal(none.body.error.code, 'PARENT_CONFIRMATION_REQUIRED');
      assert.deepEqual(none.body.details.warnings.map((w) => w.row), [3, 5]);
      const some = await as('POST', '/imports/parents', { rows, confirmRows: [3] });
      assert.deepEqual([some.status, some.body.details.warnings.map((w) => w.row)], [409, [5]], 'every warned row must be confirmed');
      assert.equal(await linked(ravi, S.students[2]), false, 'nothing linked before confirmation (not even the clean rows)');
      assert.equal((await as('POST', '/imports/parents?confirmRows=3,x', { rows })).status, 400);

      const ok = await as('POST', '/imports/parents?confirmRows=3,5', { rows });
      assert.equal(ok.status, 200, ok.text);
      assert.deepEqual([ok.body.data.committed, ok.body.data.created, ok.body.data.linked], [true, 1, 4]);
      assert.ok(await linked(ravi, S.students[2]) && await linked(ravi, S.students[1]), 'linked to the existing parent');
      assert.equal((await one('SELECT name FROM parents WHERE parent_id = $1', [ravi])).name, 'Ravi Kumar', 'existing name kept');
      const au = await one("SELECT new_value FROM audit_logs WHERE action = 'IMPORT_PARENTS' ORDER BY audit_id DESC LIMIT 1");
      assert.deepEqual(au.new_value.confirmedNameMismatches.map((m) => [m.row, m.existingName, m.name]),
        [[3, 'Ravi Kumar', 'Suresh Rao'], [5, 'New Person', 'Other Person']]);
    });

    await t.test('audit log and secrets', async () => {
      const r = (await as('GET', '/audit-logs?module=roles&pageSize=100')).body.data;
      assert.ok(r.items.length >= 4 && r.items.every((x) => x.module === 'roles'));
      assert.ok((await as('GET', '/audit-logs?action=PASSWORD_RESET')).body.data.items.length >= 1);
      for (const text of texts) {
        assert.ok(!/\$2[aby]\$\d{2}\$/.test(text), 'no bcrypt hash');
        assert.ok(!/password_?hash/i.test(text), 'no hash field');
        assert.ok(!/refresh_?token/i.test(text));
      }
    });
  });
});
