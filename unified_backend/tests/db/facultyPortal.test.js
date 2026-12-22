/**
 * Phase 3 step 6 — faculty portal (docs/api/faculty.md).
 *
 * Own classes only (404 otherwise); one record per enrolled student per
 * period; IA range; 423 after submission; class teacher acts only on their
 * own section (return needs remarks, forward needs every subject, CR limit);
 * mentor sees own mentees only; lab in-charge acts only on their labs.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withApp, closePool } = require('./_db');
const { makeAccounts } = require('./authFixtures');
const { makeSection } = require('./fixtures');

test.after(closePool);

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

test('faculty portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const [s1, s2, s3] = a.section.students;
    const cls = Number(a.section.classId);
    const juCls = Number(a.otherSection.classId);
    await sql(`UPDATE users SET password_hash = (SELECT password_hash FROM users WHERE username = 'jt_ct'), must_change_password = FALSE
                WHERE faculty_id IN (SELECT faculty_id FROM faculty WHERE employee_id IN ('JU-T1', 'JU-CT'))`);
    const audits = async (action) => Number((await sql('SELECT COUNT(*) AS n FROM audit_logs WHERE action = $1', [action])).rows[0].n);

    const tok = {
      t1: await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD),
      ct: await login(http, sql, 'faculty', a.classTeacher.login, a.PASSWORD),
      juT1: await login(http, sql, 'faculty', 'ju_t1', a.PASSWORD),
      juCt: await login(http, sql, 'faculty', 'ju_ct', a.PASSWORD),
    };
    const as = (who, method, path, body) => http(method, `/faculty-portal${path}`, { token: tok[who], body });

    await t.test('access: faculty sessions only', async () => {
      assert.equal((await http('GET', '/faculty-portal/dashboard', {})).status, 401);
      for (const [portal, acct] of [['student', a.student], ['parent', a.parent], ['admin', a.admin], ['lab', a.lab]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await http('GET', '/faculty-portal/dashboard', { token: o })).status, 403, portal);
      }
      // A faculty member who is also dean: the dean session is not a faculty session.
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'dean')");
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.classTeacher.userId]);
      const dean = await login(http, sql, 'dean', a.classTeacher.login, a.PASSWORD);
      assert.equal((await http('GET', '/faculty-portal/dashboard', { token: dean })).status, 403, 'dean session');
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, FALSE)", [a.classTeacher.userId]);
      const hod = await login(http, sql, 'hod', a.hod.login, a.PASSWORD);
      assert.equal((await http('GET', '/faculty-portal/dashboard', { token: hod })).status, 200, 'HOD session of a faculty member');
      const d = (await as('t1', 'GET', '/dashboard')).body.data;
      assert.deepEqual(d.classes.map((c) => c.classId), [cls]);
      assert.equal(d.classTeacher, null);
      assert.ok(d.labs && d.labs.length === 1, 'in-charge of the JT lab');
      assert.equal(d.mentees, null);
    });

    await t.test('own classes only: other classes are 404', async () => {
      assert.equal((await as('t1', 'GET', `/classes/${cls}/roster`)).status, 200);
      for (const p of ['roster', 'attendance', 'marks', 'assignments']) {
        assert.equal((await as('t1', 'GET', `/classes/${juCls}/${p}`)).status, 404, p);
        assert.equal((await as('ct', 'GET', `/classes/${cls}/${p}`)).status, 404, `class teacher, not the subject teacher: ${p}`);
      }
      const roster = (await as('t1', 'GET', `/classes/${cls}/roster`)).body.data;
      assert.deepEqual(roster.map((r) => r.studentId).sort(), [s1, s2, s3].sort());
      assert.ok(!JSON.stringify(roster).includes('@'), 'no contact details');
    });

    const date = today();
    await t.test('attendance: one record per enrolled student per period', async () => {
      const rec = (st) => st.map(([studentId, status]) => ({ studentId, status }));
      let r = await as('t1', 'PUT', `/classes/${cls}/attendance`, { date, periods: [1], records: rec([[s1, 'Present'], [s2, 'Present']]) });
      assert.equal(r.status, 400, 'missing student');
      assert.deepEqual(r.body.error.details.missing, [s3]);
      r = await as('t1', 'PUT', `/classes/${cls}/attendance`, {
        date, periods: [1], records: rec([[s1, 'Present'], [s2, 'Present'], [s3, 'Present'], [a.otherSection.students[0], 'Present']]),
      });
      assert.equal(r.status, 400, 'student of another section');
      r = await as('t1', 'PUT', `/classes/${cls}/attendance`, { date: '2999-01-01', periods: [1], records: rec([[s1, 'Present'], [s2, 'Present'], [s3, 'Present']]) });
      assert.equal(r.status, 400, 'future date');
      r = await as('t1', 'PUT', `/classes/${cls}/attendance`, { date, periods: [1, 2], records: rec([[s1, 'Present'], [s2, 'Absent'], [s3, 'Present']]) });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.body.data.periods.map((p) => p.period), [1, 2]);
      // Re-saving period 2 changes, not duplicates.
      r = await as('t1', 'PUT', `/classes/${cls}/attendance`, { date, periods: [2], records: rec([[s1, 'Present'], [s2, 'Present'], [s3, 'Present']]) });
      assert.equal(r.status, 200);
      const n = (await sql('SELECT COUNT(*)::int AS n FROM attendance WHERE class_id = $1', [cls])).rows[0].n;
      assert.equal(n, 6);
      assert.ok(await audits('ATTENDANCE_SAVED') >= 2);
      assert.equal((await as('juT1', 'PUT', `/classes/${cls}/attendance`, { date, periods: [3], records: rec([[s1, 'Present'], [s2, 'Present'], [s3, 'Present']]) })).status, 404);
    });

    await t.test('IA marks: range checked, missing marks block submission (409)', async () => {
      const max = Number((await sql("SELECT ia_test_max_marks AS m FROM fn_academic_settings($1)", [a.section.year])).rows[0].m);
      let r = await as('t1', 'PUT', `/classes/${cls}/marks`, { records: [{ studentId: s1, ia1: max + 1 }] });
      assert.equal(r.status, 400);
      r = await as('t1', 'PUT', `/classes/${cls}/marks`, { records: [{ studentId: s1, ia1: 18, ia2: 16 }, { studentId: s2, ia1: 10, ia2: 12 }] });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.students.find((x) => x.studentId === s1).ia1, 18);
      r = await as('t1', 'POST', `/classes/${cls}/submit`, { kind: 'IA' });
      assert.equal(r.status, 409, 'S3 has no marks');
      // Partial update keeps the other test.
      r = await as('t1', 'PUT', `/classes/${cls}/marks`, { records: [{ studentId: s3, ia1: 0, ia2: 5 }, { studentId: s1, ia2: 17 }] });
      assert.equal(r.status, 200);
      const row = r.body.data.students.find((x) => x.studentId === s1);
      assert.deepEqual([row.ia1, row.ia2], [18, 17]);
    });

    let asgId;
    await t.test('assignments: create, grade, mark graded', async () => {
      let r = await as('t1', 'POST', `/classes/${cls}/assignments`, { title: 'Unit 1 problems', marks: 10, dueDate: date });
      assert.equal(r.status, 201, r.text);
      asgId = r.body.data.assignmentId;
      r = await as('t1', 'PUT', `/classes/${cls}/assignments/${asgId}/grades`, { grades: [{ studentId: s1, marks: 11 }] });
      assert.equal(r.status, 400, 'above max');
      r = await as('t1', 'PUT', `/classes/${cls}/assignments/${asgId}/grades`, {
        grades: [{ studentId: s1, marks: 8, remarks: 'Good' }, { studentId: s2, marks: 6 }], markGraded: true,
      });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'Graded');
      assert.equal(r.body.data.graded, 2);
      assert.equal((await as('juT1', 'PUT', `/classes/${cls}/assignments/${asgId}`, { title: 'Hijacked' })).status, 404);
      assert.equal((await as('juT1', 'PUT', `/classes/${juCls}/assignments/${asgId}`, { title: 'Hijacked' })).status, 404, 'assignment of another class');
    });

    await t.test('submit → locked (423); class teacher returns with remarks → editable again', async () => {
      let r = await as('t1', 'POST', `/classes/${cls}/submit`, { kind: 'IA', remarks: 'All done' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'submitted_to_class_teacher');
      r = await as('t1', 'PUT', `/classes/${cls}/marks`, { records: [{ studentId: s1, ia1: 19 }] });
      assert.equal(r.status, 423);
      assert.equal((await as('t1', 'POST', `/classes/${cls}/assignments`, { title: 'Late one', marks: 5 })).status, 423);
      assert.equal((await as('t1', 'POST', `/classes/${cls}/submit`, { kind: 'ATTENDANCE' })).status, 200);
      r = await as('t1', 'PUT', `/classes/${cls}/attendance`, { date, periods: [3], records: [s1, s2, s3].map((studentId) => ({ studentId, status: 'Present' })) });
      assert.equal(r.status, 423);

      assert.equal((await as('t1', 'POST', `/class-teacher/subjects/${cls}/return`, { kind: 'IA', remarks: 'Recheck' })).status, 403, 'not a class teacher');
      assert.equal((await as('juCt', 'POST', `/class-teacher/subjects/${cls}/return`, { kind: 'IA', remarks: 'Recheck' })).status, 404, 'other section');
      assert.equal((await as('ct', 'POST', `/class-teacher/subjects/${cls}/return`, { kind: 'IA' })).status, 400, 'remarks required');
      r = await as('ct', 'POST', `/class-teacher/subjects/${cls}/return`, { kind: 'IA', remarks: 'IA2 of S2 looks wrong' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'returned_to_faculty');
      const c = (await as('t1', 'GET', '/classes')).body.data.classes[0];
      assert.equal(c.iaStatus, 'returned_to_faculty');
      assert.equal(c.returnedRemarks, 'IA2 of S2 looks wrong');
      assert.equal((await as('t1', 'PUT', `/classes/${cls}/marks`, { records: [{ studentId: s2, ia2: 14 }] })).status, 200);
      assert.equal((await as('t1', 'POST', `/classes/${cls}/submit`, { kind: 'IA' })).status, 200);
      assert.ok(await audits('CLASS_RETURNED') >= 1);
    });

    await t.test('class teacher: overview, forward to the HOD of the section\'s department', async () => {
      assert.equal((await as('t1', 'GET', '/class-teacher/section')).status, 403);
      const o = (await as('ct', 'GET', '/class-teacher/section')).body.data;
      assert.equal(o.section.sectionId, Number(a.section.sectionId));
      assert.equal(o.subjects[0].ia.status, 'submitted_to_class_teacher');
      assert.equal(o.workflows.IA.canForward, true);
      assert.equal((await as('ct', 'GET', `/class-teacher/section?sectionId=${a.otherSection.sectionId}`)).status, 404);
      assert.equal((await as('juCt', 'POST', '/class-teacher/forward', { kind: 'IA', sectionId: Number(a.section.sectionId) })).status, 404);
      const r = await as('ct', 'POST', '/class-teacher/forward', { kind: 'IA', remarks: 'Section IA complete' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'submitted_to_hod');
      const hodNote = await sql(`SELECT 1 FROM notifications WHERE user_id = $1`, [a.hod.userId]);
      assert.ok(hodNote.rows.length >= 1, 'HOD notified');
      assert.equal((await as('ct', 'POST', '/class-teacher/forward', { kind: 'IA' })).status, 409, 'already with the HOD');
    });

    await t.test('class teacher: CRs (max 2, enrolled students of own section)', async () => {
      let r = await as('ct', 'PUT', '/class-teacher/crs', { studentIds: [s1, s2, s3] });
      assert.equal(r.status, 409);
      assert.equal(r.body.error.code, 'LIMIT_EXCEEDED');
      r = await as('ct', 'PUT', '/class-teacher/crs', { studentIds: [s1, a.otherSection.students[0]] });
      assert.equal(r.status, 400);
      r = await as('ct', 'PUT', '/class-teacher/crs', { studentIds: [s1, s2] });
      assert.equal(r.status, 200, r.text);
      assert.deepEqual(r.body.data.map((x) => x.studentId).sort(), [s1, s2].sort());
      r = await as('ct', 'PUT', '/class-teacher/crs', { studentIds: [s3, s1] });
      assert.deepEqual(r.body.data.map((x) => x.studentId).sort(), [s1, s3].sort());
      const s2Cr = (await sql(`SELECT COUNT(*)::int AS n FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
                                 JOIN users u ON u.user_id = ur.user_id
                                WHERE u.student_id = $1 AND ro.role_name = 'cr' AND ur.is_active`, [s2])).rows[0].n;
      assert.equal(s2Cr, 0, 'revoked CR loses the role');
      assert.equal((await as('juCt', 'PUT', '/class-teacher/crs', { studentIds: [], sectionId: Number(a.section.sectionId) })).status, 404);
      assert.ok(await audits('CRS_SET') >= 2);
    });

    await t.test('class teacher: section students without contact details', async () => {
      const r = await as('ct', 'GET', '/class-teacher/students');
      assert.equal(r.status, 200);
      const st = r.body.data.find((x) => x.studentId === s2);
      assert.equal(st.attendancePercent, 50, 'absent in 1 of 2 periods');
      assert.equal(st.attendanceStatus, 'Shortage');
      // Same band as the student portal: 82% is a warning, not OK.
      await sql(`UPDATE academic_settings SET min_attendance_percent = 90, attendance_warning_percent = 50, condonation_percent = 40 WHERE academic_year = $1`, [a.section.year]);
      const w = (await as('ct', 'GET', '/class-teacher/students')).body.data.find((x) => x.studentId === s2);
      assert.equal(w.attendanceStatus, 'Warning');
      await sql(`UPDATE academic_settings SET min_attendance_percent = 85, attendance_warning_percent = 80, condonation_percent = 75 WHERE academic_year = $1`, [a.section.year]);
      assert.equal(st.isCR, false);
      assert.ok(!JSON.stringify(r.body.data).includes('@'));
    });

    await t.test('mentor: own mentees only', async () => {
      assert.equal((await as('t1', 'GET', '/mentees')).status, 403, 'no mentor role yet');
      await sql(`INSERT INTO mentor_assignments (faculty_id, student_id, academic_year) VALUES ($1, $2, $3)`,
        [a.teacher.facultyId, s1, a.section.year]);
      // S2 is mentored by someone else.
      await sql(`INSERT INTO mentor_assignments (faculty_id, student_id, academic_year) VALUES ($1, $2, $3)`,
        [a.classTeacher.facultyId, s2, a.section.year]);
      const t1 = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      tok.t1 = t1;
      const list = await as('t1', 'GET', '/mentees');
      assert.equal(list.status, 200, list.text);
      assert.deepEqual(list.body.data.map((m) => m.studentId), [s1]);
      assert.equal(list.body.data[0].cie.subjectsFinal, 0, 'CIE only after HOD approval');
      assert.equal((await as('t1', 'GET', `/mentees/${s2}`)).status, 404);
      assert.equal((await as('t1', 'POST', `/mentees/${s2}/risks`, { riskCategory: 'Academic', riskLevel: 'Low', reason: 'Not mine' })).status, 404);
      let r = await as('t1', 'POST', `/mentees/${s1}/meetings`, { meetingDate: date, mode: 'In-Person', discussionSummary: 'Attendance' });
      assert.equal(r.status, 201, r.text);
      r = await as('t1', 'POST', `/mentees/${s1}/risks`, { riskCategory: 'Attendance', riskLevel: 'Medium', reason: 'Missed two weeks' });
      assert.equal(r.status, 201, r.text);
      const riskId = r.body.data.riskId;
      assert.equal((await as('t1', 'PATCH', `/mentees/${s1}/risks/${riskId}`, { reviewStatus: 'resolved' })).status, 400);
      r = await as('t1', 'PATCH', `/mentees/${s1}/risks/${riskId}`, { reviewStatus: 'resolved', resolutionNotes: 'Back in class' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.reviewStatus, 'resolved');
      const d = (await as('t1', 'GET', `/mentees/${s1}`)).body.data;
      assert.equal(d.meetings.length, 1);
      assert.equal(d.risks[0].identifiedBy, 'JT-T1');
    });

    await t.test('lab in-charge: own labs only; status, escalation, consumables', async () => {
      const issue = (await sql(
        `INSERT INTO lab_issue_reports (lab_id, reported_by_user_id, title, description, severity)
         VALUES ($1, $2, 'PC 7 not booting', 'No display', 'high') RETURNING issue_id`, [a.lab.labId, a.lab.userId],
      )).rows[0].issue_id;
      const reqId = (await sql(
        `INSERT INTO lab_consumable_requests (lab_id, item_name, quantity, requested_by_user_id)
         VALUES ($1, 'Breadboards', 10, $2) RETURNING request_id`, [a.lab.labId, a.lab.userId],
      )).rows[0].request_id;

      const labs = (await as('t1', 'GET', '/labs')).body.data;
      assert.equal(labs[0].openIssues[0].issueId, Number(issue));
      assert.equal(labs[0].pendingConsumables[0].requestId, Number(reqId));
      assert.deepEqual((await as('ct', 'GET', '/labs')).body.data, []);
      assert.equal((await as('ct', 'POST', `/labs/issues/${issue}/status`, { status: 'acknowledged' })).status, 404);
      assert.equal((await as('ct', 'POST', `/labs/consumable-requests/${reqId}/decision`, { decision: 'approve' })).status, 404);

      assert.equal((await as('t1', 'POST', `/labs/issues/${issue}/status`, { status: 'acknowledged' })).status, 200);
      assert.equal((await as('t1', 'POST', `/labs/issues/${issue}/status`, { status: 'resolved' })).status, 400, 'notes required');
      assert.equal((await as('t1', 'POST', `/labs/issues/${issue}/escalate`, { reason: 'no' })).status, 400);
      let r = await as('t1', 'POST', `/labs/issues/${issue}/escalate`, { reason: 'Motherboard needs replacing' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'escalated');
      const esc = (await sql('SELECT escalated_to_user_id FROM lab_issue_reports WHERE issue_id = $1', [issue])).rows[0];
      assert.equal(Number(esc.escalated_to_user_id), a.hod.userId);
      assert.equal((await as('t1', 'POST', `/labs/issues/${issue}/status`, { status: 'in_progress' })).status, 409, 'with the HOD now');

      assert.equal((await as('t1', 'POST', `/labs/consumable-requests/${reqId}/decision`, { decision: 'reject' })).status, 400);
      r = await as('t1', 'POST', `/labs/consumable-requests/${reqId}/decision`, { decision: 'approve' });
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.status, 'approved');
      assert.equal((await as('t1', 'POST', `/labs/consumable-requests/${reqId}/decision`, { decision: 'reject', remarks: 'Changed mind' })).status, 409);
      const notes = (await sql('SELECT COUNT(*)::int AS n FROM notifications WHERE user_id = $1', [a.lab.userId])).rows[0].n;
      assert.ok(notes >= 3, 'technician notified');
      assert.ok(await audits('LAB_ISSUE_ESCALATED') >= 1);
      assert.ok(await audits('CONSUMABLE_APPROVED') >= 1);
    });

    await t.test('class teacher of two sections must name the section (400 lists them)', async () => {
      const jv = await makeSection(sql, { tag: 'JV' });
      await sql('UPDATE class_teacher_assignments SET is_active = FALSE WHERE section_id = $1', [jv.sectionId]);
      await sql('INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year) VALUES ($1, $2, $3)',
        [a.classTeacher.facultyId, jv.sectionId, jv.year]);
      for (const [method, path, body] of [
        ['GET', '/class-teacher/section'], ['GET', '/class-teacher/students'],
        ['POST', '/class-teacher/forward', { kind: 'ATTENDANCE' }], ['PUT', '/class-teacher/crs', { studentIds: [] }],
      ]) {
        const r = await as('ct', method, path, body);
        assert.equal(r.status, 400, `${method} ${path}`);
        assert.equal(r.body.error.code, 'SECTION_REQUIRED');
        assert.deepEqual(r.body.error.details.sections.map((x) => x.sectionId).sort(),
          [Number(a.section.sectionId), Number(jv.sectionId)].sort());
      }
      const r = await as('ct', 'GET', `/class-teacher/section?sectionId=${jv.sectionId}`);
      assert.equal(r.status, 200);
      assert.equal(r.body.data.section.sectionId, Number(jv.sectionId));
      assert.equal((await as('ct', 'GET', `/class-teacher/section?sectionId=${a.otherSection.sectionId}`)).status, 404);
      const d = (await as('ct', 'GET', '/dashboard')).body.data;
      assert.equal(d.classTeacher.length, 2, 'one summary per section');
      await sql('UPDATE class_teacher_assignments SET is_active = FALSE WHERE section_id = $1', [jv.sectionId]);
    });

    await t.test('class-teacher dashboard; removed class teacher loses access at once', async () => {
      const d = (await as('ct', 'GET', '/dashboard')).body.data;
      assert.equal(d.classTeacher.length, 1);
      assert.equal(d.classTeacher[0].section, 'TJT 3JTA');
      assert.equal(d.classTeacher[0].iaSectionStatus, 'submitted_to_hod');
      assert.equal(d.classTeacher[0].crs.length, 2);
      assert.equal(d.classes.length, 0);
      await sql('UPDATE class_teacher_assignments SET is_active = FALSE, end_date = CURRENT_DATE WHERE faculty_id = $1', [a.classTeacher.facultyId]);
      const r = await as('ct', 'GET', '/class-teacher/section');
      assert.ok([403, 404].includes(r.status), String(r.status));
    });
  });
});
