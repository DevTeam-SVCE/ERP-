/**
 * Phase 3 step 7 — HOD portal (docs/api/hod.md).
 *
 * Own department only (sections.department_id — another department's teacher
 * in our section is ours; our teacher in another department's section is
 * not); approvals through the DB workflow (return needs remarks, approve
 * locks, reopen needs a reason); class teacher / CR / coordinator
 * appointments; timetable clashes; named fee defaulters (Q3); escalated lab
 * issues; several departments → DEPARTMENT_REQUIRED.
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

test('HOD portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const S = a.section;
    const U = a.otherSection;
    const [s1, s2, s3] = S.students;
    const year = S.year;
    const hash = (await one("SELECT password_hash FROM users WHERE username = 'jt_ct'")).password_hash;
    await sql(`UPDATE users SET password_hash = $1, must_change_password = FALSE
                WHERE faculty_id IN (SELECT faculty_id FROM faculty WHERE employee_id IN ('JU-T1', 'JU-CT'))`, [hash]);
    const juT1 = await one("SELECT f.faculty_id, u.user_id FROM faculty f JOIN users u ON u.faculty_id = f.faculty_id WHERE f.employee_id = 'JU-T1'");

    // HOD of JU, to prove the department boundary.
    const juHodF = await one(
      `INSERT INTO faculty (employee_id, name, email, designation, department_id, username)
       VALUES ('JU-HOD', 'JU HOD', 'ju.hod@test.invalid', 'Professor', $1, 'ju_hod') RETURNING faculty_id`, [U.departmentId],
    );
    const juHodU = (await one('SELECT fn_faculty_ensure_user($1, NULL) AS user_id', [juHodF.faculty_id])).user_id;
    await sql('UPDATE users SET password_hash = $2, must_change_password = FALSE WHERE user_id = $1', [juHodU, hash]);
    await sql("SELECT fn_set_user_role($1, 'hod', $2, NULL, NULL, TRUE)", [juHodU, U.departmentId]);

    // A JU teacher teaches a second subject in the JT section: that class is JT's business.
    const sem = (await one('SELECT semester_id FROM sections WHERE section_id = $1', [S.sectionId])).semester_id;
    const prog = (await one('SELECT MIN(program_id) AS id FROM programs')).id;
    const sub2 = await one(`INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id)
                            VALUES ('TJT302', 'TJT302', $1, $2, $3) RETURNING subject_id`, [prog, sem, S.departmentId]);
    const cls2 = Number((await one(`INSERT INTO classes (semester_id, section_id, subject_id, faculty_id, academic_year)
                                    VALUES ($1, $2, $3, $4, $5) RETURNING class_id`, [sem, S.sectionId, sub2.subject_id, juT1.faculty_id, year])).class_id);
    const cls1 = Number(S.classId);

    const tok = {
      hod: await login(http, sql, 'hod', a.hod.login, a.PASSWORD),
      juHod: await login(http, sql, 'hod', 'ju_hod', a.PASSWORD),
    };
    const as = (who, method, path, body) => http(method, `/hod-portal${path}`, { token: tok[who], body });
    const audits = async (action) => Number((await one('SELECT COUNT(*) AS n FROM audit_logs WHERE action = $1', [action])).n);

    await t.test('access: HOD-portal sessions only', async () => {
      assert.equal((await http('GET', '/hod-portal/dashboard', {})).status, 401);
      const hodAsFaculty = await login(http, sql, 'faculty', a.hod.login, a.PASSWORD);
      assert.equal((await http('GET', '/hod-portal/dashboard', { token: hodAsFaculty })).status, 403, 'faculty session of the HOD');
      for (const [portal, acct] of [['faculty', a.teacher], ['student', a.student], ['admin', a.admin], ['principal', a.principal]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await http('GET', '/hod-portal/dashboard', { token: o })).status, 403, portal);
      }
      const d = (await as('hod', 'GET', '/dashboard')).body.data;
      assert.equal(d.department.code, 'TJT');
      assert.equal(d.counts.students, 3);
    });

    await t.test('sections: own department only; another department\'s teacher in our section is ours', async () => {
      const list = (await as('hod', 'GET', '/sections')).body.data.sections;
      assert.deepEqual(list.map((x) => x.sectionId), [Number(S.sectionId)]);
      assert.equal(list[0].subjects, 2);
      const d = await as('hod', 'GET', `/sections/${S.sectionId}`);
      assert.equal(d.status, 200);
      assert.deepEqual(d.body.data.subjects.map((x) => x.faculty).sort(), ['JT-T1', 'JU-T1']);
      assert.equal((await as('hod', 'GET', `/sections/${U.sectionId}`)).status, 404);
      assert.equal((await as('juHod', 'GET', `/sections/${S.sectionId}`)).status, 404, 'JU HOD: JU teacher, but JT section');
    });

    await t.test('approvals: review, return with remarks, approve, reopen', async () => {
      for (const [c, uid] of [[cls1, a.teacher.userId], [cls2, juT1.user_id]]) {
        for (const [st, m1, m2] of [[s1, 18, 16], [s2, 9, 7], [s3, 15, 15]]) {
          await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, $3, $4)', [st, c, m1, m2]);
        }
        await sql("SELECT fn_wf_submit_class('IA', $1, $2)", [c, uid]);
      }
      assert.deepEqual((await as('hod', 'GET', '/approvals')).body.data, [], 'nothing waiting yet');
      await sql("SELECT fn_wf_forward_section('IA', $1, $2, $3, 'All checked')", [S.sectionId, year, a.classTeacher.userId]);

      const waiting = (await as('hod', 'GET', '/approvals')).body.data;
      assert.deepEqual(waiting.map((w) => [w.sectionId, w.kind, w.classTeacher]), [[Number(S.sectionId), 'IA', 'JT-CT']]);
      assert.deepEqual((await as('juHod', 'GET', '/approvals')).body.data, []);

      const rv = (await as('hod', 'GET', `/approvals/${S.sectionId}/IA`)).body.data;
      assert.equal(rv.section.status, 'submitted_to_hod');
      assert.equal(rv.students.length, 3);
      assert.equal(rv.students.find((x) => x.studentId === s1).marks.TJT302.ia1, 18);
      assert.ok(rv.history.some((h) => h.action === 'forward_to_hod' && h.by === 'JT-CT'));

      assert.equal((await as('juHod', 'POST', `/approvals/${S.sectionId}/IA/decision`, { decision: 'approve' })).status, 404);
      assert.equal((await as('hod', 'POST', `/approvals/${S.sectionId}/IA/decision`, { decision: 'return' })).status, 400);
      let r = await as('hod', 'POST', `/approvals/${S.sectionId}/IA/decision`, { decision: 'return', remarks: 'Check S2 IA2' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'returned_to_class_teacher');
      await sql("SELECT fn_wf_forward_section('IA', $1, $2, $3, 'Rechecked')", [S.sectionId, year, a.classTeacher.userId]);
      r = await as('hod', 'POST', `/approvals/${S.sectionId}/IA/decision`, { decision: 'approve', remarks: 'OK' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'approved');
      assert.equal((await as('hod', 'POST', `/approvals/${S.sectionId}/IA/decision`, { decision: 'approve' })).status, 409);
      // Approved = locked for the teacher; visible to the student.
      const t1 = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await http('PUT', `/faculty-portal/classes/${cls1}/marks`, { token: t1, body: { records: [{ studentId: s1, ia1: 20 }] } })).status, 423);
      const st = await login(http, sql, 'student', a.student.login, a.PASSWORD);
      assert.equal((await http('GET', '/student/marks', { token: st })).body.data.subjects[0].status, 'Final');

      assert.equal((await as('hod', 'POST', `/approvals/${S.sectionId}/IA/reopen`, { reason: 'too short' })).status, 400);
      r = await as('hod', 'POST', `/approvals/${S.sectionId}/IA/reopen`, { reason: 'Re-test marks for S2 to be added' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'reopened');
      assert.equal((await http('PUT', `/faculty-portal/classes/${cls1}/marks`, { token: t1, body: { records: [{ studentId: s2, ia2: 12 }] } })).status, 200);
      for (const act of ['SECTION_RETURNED', 'SECTION_APPROVED', 'SECTION_REOPENED']) assert.ok(await audits(act) >= 1, act);
    });

    await t.test('attendance review: per student per subject', async () => {
      await sql(`INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
                 SELECT st, c, DATE '2026-09-01', 1, CASE WHEN st = $3 THEN 'Absent' ELSE 'Present' END
                   FROM unnest($1::varchar[]) st, unnest($2::bigint[]) c`, [[s1, s2, s3], [cls1, cls2], s2]);
      const r = (await as('hod', 'GET', `/approvals/${S.sectionId}/ATTENDANCE`)).body.data;
      assert.equal(r.section.status, 'open');
      const x = r.students.find((y) => y.studentId === s2).attendance.TJT302;
      assert.deepEqual([x.conducted, x.attended, x.percent, x.status], [1, 0, 0, 'Shortage']);
      const low = (await as('hod', 'GET', `/sections/${S.sectionId}`)).body.data.lowAttendance;
      assert.deepEqual(low.map((y) => y.studentId), [s2]);
    });

    await t.test('class teacher appointment: department faculty only', async () => {
      assert.equal((await as('hod', 'PUT', `/sections/${S.sectionId}/class-teacher`, { facultyId: Number(juT1.faculty_id) })).status, 400, 'JU faculty');
      assert.equal((await as('hod', 'PUT', `/sections/${U.sectionId}/class-teacher`, { facultyId: Number(a.teacher.facultyId) })).status, 404);
      const r = await as('hod', 'PUT', `/sections/${S.sectionId}/class-teacher`, { facultyId: Number(a.teacher.facultyId) });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.changed, true);
      const roleOf = async (userId) => Number((await one(
        `SELECT COUNT(*) AS n FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
          WHERE ur.user_id = $1 AND ro.role_name = 'class_teacher' AND ur.is_active`, [userId])).n);
      assert.equal(await roleOf(a.teacher.userId), 1);
      assert.equal(await roleOf(a.classTeacher.userId), 0, 'previous class teacher loses the role');
      const n = await one("SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1 AND title = 'Class teacher'", [a.classTeacher.userId]);
      assert.equal(n.n, 1);
      assert.equal((await as('hod', 'PUT', `/sections/${S.sectionId}/class-teacher`, { facultyId: Number(a.teacher.facultyId) })).body.data.changed, false);
    });

    await t.test('CRs and coordinator roles', async () => {
      assert.equal((await as('hod', 'PUT', `/sections/${S.sectionId}/crs`, { studentIds: [s1, s2, s3] })).status, 409);
      const r = await as('hod', 'PUT', `/sections/${S.sectionId}/crs`, { studentIds: [s1] });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.body.data.map((x) => x.studentId), [s1]);
      assert.equal((await as('juHod', 'PUT', `/sections/${S.sectionId}/crs`, { studentIds: [] })).status, 404);

      assert.equal((await as('hod', 'PUT', `/faculty/${a.teacher.facultyId}/coordinator-roles`, { roles: ['dean'] })).status, 400);
      assert.equal((await as('hod', 'PUT', `/faculty/${juT1.faculty_id}/coordinator-roles`, { roles: ['exam_coordinator'] })).status, 404);
      let c = await as('hod', 'PUT', `/faculty/${a.teacher.facultyId}/coordinator-roles`, { roles: ['exam_coordinator', 'timetable_coordinator'] });
      assert.equal(c.status, 200, c.text);
      const held = async () => (await sql(
        `SELECT ro.role_name FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
          WHERE ur.user_id = $1 AND ur.is_active AND ro.role_name LIKE '%coordinator' AND ur.scope_department_id = $2 ORDER BY 1`,
        [a.teacher.userId, S.departmentId])).rows.map((x) => x.role_name);
      assert.deepEqual(await held(), ['exam_coordinator', 'timetable_coordinator']);
      c = await as('hod', 'PUT', `/faculty/${a.teacher.facultyId}/coordinator-roles`, { roles: ['exam_coordinator'] });
      assert.deepEqual(c.body.data.removed, ['timetable_coordinator']);
      assert.deepEqual(await held(), ['exam_coordinator']);
      const fl = (await as('hod', 'GET', '/faculty')).body.data;
      assert.deepEqual(fl.find((f) => f.name === 'JT-T1').coordinatorRoles, ['exam_coordinator']);
      assert.ok(!fl.some((f) => f.name === 'JU-T1'), 'other department\'s faculty not listed');
    });

    await t.test('timetable: department classes only; section and teacher clashes are 409', async () => {
      let r = await as('hod', 'POST', '/timetable', { classId: cls1, dayOfWeek: 'Monday', period: 1, roomNumber: 'C-101' });
      assert.equal(r.status, 201, r.text);
      const slot = r.body.data.timetableId;
      r = await as('hod', 'POST', '/timetable', { classId: cls2, dayOfWeek: 'Monday', period: 1 });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, 'TIMETABLE_CLASH');
      await sql("INSERT INTO timetable (class_id, day_of_week, period) VALUES ($1, 'Monday', 2)", [U.classId]);
      r = await as('hod', 'POST', '/timetable', { classId: cls2, dayOfWeek: 'Monday', period: 2 });
      assert.equal(r.status, 409, 'JU-T1 already teaches JU then');
      assert.equal((await as('hod', 'POST', '/timetable', { classId: Number(U.classId), dayOfWeek: 'Tuesday', period: 1 })).status, 404);
      r = await as('hod', 'PUT', `/timetable/${slot}`, { period: 3 });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.period, 3);
      const juSlot = (await one('SELECT timetable_id FROM timetable WHERE class_id = $1', [U.classId])).timetable_id;
      assert.equal((await as('hod', 'DELETE', `/timetable/${juSlot}`)).status, 404);
      const tt = (await as('hod', 'GET', `/timetable?sectionId=${S.sectionId}`)).body.data;
      assert.deepEqual(tt.slots.map((x) => [x.day, x.period, x.subjectCode]), [['Monday', 3, 'TJT301']]);
      assert.equal((await as('hod', 'GET', `/timetable?sectionId=${U.sectionId}`)).status, 404);
      assert.equal((await as('hod', 'DELETE', `/timetable/${slot}`)).status, 200);
      assert.ok(await audits('TIMETABLE_SLOT_DELETED') >= 1);
    });

    await t.test('fees: named defaulters of the department only (Q3)', async () => {
      const fs = async (dept, cat) => (await one(
        `INSERT INTO fee_structures (academic_year, program_id, department_id, semester_id, fee_category, amount, due_date)
         VALUES ($1, $2, $3, $4, $5, 50000, DATE '2026-07-01') RETURNING fee_structure_id`, [year, prog, dept, sem, cat])).fee_structure_id;
      const demand = (st, structure, cat) => sql(
        `INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, semester_id, fee_category, amount, due_date, status)
         VALUES ($1, $2, $3, $4, $5, 50000, DATE '2026-07-01', 'pending')`, [st, structure, year, sem, cat]);
      await demand(s1, await fs(S.departmentId, 'Academic'), 'Academic');
      await demand(U.students[0], await fs(U.departmentId, 'Library'), 'Library');
      const r = await as('hod', 'GET', '/fees');
      assert.equal(r.status, 200, r.text);
      assert.equal(Number(r.body.data.outstanding), 50000);
      assert.deepEqual(r.body.data.defaulters.map((x) => x.studentId), [s1]);
      assert.equal(r.body.meta.total, 1);
      assert.ok(!JSON.stringify(r.body.data).includes('@'), 'no contact details');
      assert.equal((await as('hod', 'GET', `/fees?sectionId=${U.sectionId}`)).status, 404);
      assert.deepEqual((await as('juHod', 'GET', '/fees')).body.data.defaulters.map((x) => x.studentId), [U.students[0]]);
    });

    await t.test('labs: escalated issues of the department', async () => {
      const issue = (await one(
        `INSERT INTO lab_issue_reports (lab_id, reported_by_user_id, title, description, severity)
         VALUES ($1, $2, 'Projector', 'No signal', 'medium') RETURNING issue_id`, [a.lab.labId, a.lab.userId])).issue_id;
      assert.equal((await as('hod', 'POST', `/labs/issues/${issue}/status`, { status: 'resolved', notes: 'Fixed' })).status, 409, 'not escalated');
      await sql(`UPDATE lab_issue_reports SET status = 'escalated', escalation_reason = 'Needs budget' WHERE issue_id = $1`, [issue]);
      const l = (await as('hod', 'GET', '/labs')).body.data;
      assert.equal(l.labs[0].escalatedIssues, 1);
      assert.equal(l.escalatedIssues[0].issueId, Number(issue));
      assert.deepEqual((await as('juHod', 'GET', '/labs')).body.data.escalatedIssues, []);
      assert.equal((await as('juHod', 'POST', `/labs/issues/${issue}/status`, { status: 'resolved', notes: 'Fixed' })).status, 404);
      assert.equal((await as('hod', 'POST', `/labs/issues/${issue}/status`, { status: 'resolved' })).status, 400);
      const r = await as('hod', 'POST', `/labs/issues/${issue}/status`, { status: 'resolved', notes: 'New projector bought' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'resolved');
      const n = await one('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1', [a.teacher.userId]);
      assert.ok(n.n >= 1, 'in-charge notified');
    });

    await t.test('dashboard; HOD of two departments must name one', async () => {
      const d = (await as('hod', 'GET', '/dashboard')).body.data;
      assert.equal(d.approvals.waitingForMe.length, 0);
      assert.equal(d.fees.studentsWithDues, 1);
      assert.equal(d.attendance.belowMinStudents, 1);
      assert.equal(d.cie.subjectsTotal, 2);

      await sql("UPDATE user_roles SET is_active = FALSE WHERE user_id = $1 AND role_id = (SELECT role_id FROM roles WHERE role_name = 'hod')", [juHodU]);
      await sql("SELECT fn_set_user_role($1, 'hod', $2, NULL, NULL, TRUE)", [a.hod.userId, U.departmentId]);
      const r = await as('hod', 'GET', '/sections');
      assert.equal(r.status, 400);
      assert.equal(r.body.error.code, 'DEPARTMENT_REQUIRED');
      assert.deepEqual(r.body.error.details.departments.map((x) => x.departmentId).sort(),
        [Number(S.departmentId), Number(U.departmentId)].sort());
      const ju = await as('hod', 'GET', `/sections?departmentId=${U.departmentId}`);
      assert.deepEqual(ju.body.data.sections.map((x) => x.sectionId), [Number(U.sectionId)]);
      assert.equal((await as('hod', 'GET', '/sections?departmentId=999999')).status, 404);
    });
  });
});
