/**
 * Phase 3 step 11 — principal portal (docs/api/principal.md).
 *
 * Principal-portal sessions only; college-wide and read-only; official
 * eligibility (fees included); fees college-wide with named defaulters (Q3);
 * lab issues the HOD has not settled (3+ days, or no HOD any more);
 * requests waiting on the principal; placements.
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

async function seed(sql, a) {
  const one = async (text, params) => (await sql(text, params)).rows[0];
  const S = a.section;
  const U = a.otherSection;
  const [s1, s2, s3] = S.students;
  for (const [i, d] of ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'].entries()) {
    for (const st of [s1, s2, s3]) {
      await sql('INSERT INTO attendance (student_id, class_id, attendance_date, period, status) VALUES ($1, $2, $3, 1, $4)',
        [st, S.classId, d, st === s2 && i >= 2 ? 'Absent' : 'Present']);
    }
  }
  for (const [st, ia1, ia2] of [[s1, 18, 16], [s2, 10, 12], [s3, 20, 20]]) {
    await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, $3, $4)', [st, S.classId, ia1, ia2]);
  }
  for (const kind of ['IA', 'ATTENDANCE']) {
    await sql('SELECT fn_wf_submit_class($1, $2, $3)', [kind, S.classId, a.teacher.userId]);
    await sql('SELECT fn_wf_forward_section($1, $2, $3, $4)', [kind, S.sectionId, S.year, a.classTeacher.userId]);
    await sql("SELECT fn_wf_hod_decide($1, $2, $3, $4, 'approve')", [kind, S.sectionId, S.year, a.hod.userId]);
  }
  // Fees: S3 (JT) overdue 1234; a JU student owes 500, not yet due.
  const owe = async (student, dept, head, amount, due) => {
    const st = await one('SELECT program_id, semester_id FROM students WHERE library_id = $1', [student]);
    const fs = await one(`INSERT INTO fee_structures (academic_year, program_id, department_id, semester_id, fee_category, amount, due_date)
                          VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING fee_structure_id`,
    [S.year, st.program_id, dept, st.semester_id, head, amount, due]);
    await sql(`INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, semester_id, fee_category, amount, due_date)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`, [student, fs.fee_structure_id, S.year, st.semester_id, head, amount, due]);
  };
  await owe(s3, S.departmentId, 'Development', 1234, '2026-01-10');
  await owe(U.students[0], U.departmentId, 'Library', 500, '2099-01-10');

  // Published SEE 2025-26: S1 pass, S2 fail.
  const sub = await one('SELECT subject_id, semester_id FROM classes WHERE class_id = $1', [S.classId]);
  await sql("SELECT set_config('erp.exam_results_writer', 'admin_import', true)");
  await sql(`INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, attempt_number, max_marks, marks_obtained, result_status, published_at)
             VALUES ($1, $3, $4, '2025-26', 'SEE', 1, 100, 70, 'pass', NOW() - interval '1 day'),
                    ($2, $3, $4, '2025-26', 'SEE', 1, 100, 20, 'fail', NOW() - interval '1 day')`,
  [s1, s2, sub.subject_id, sub.semester_id]);
  await sql("SELECT set_config('erp.exam_results_writer', '', true)");

  // Lab issues escalated to the JT HOD: one 5 days ago, one today. A JU lab
  // issue escalated to someone while JU has no HOD at all.
  const issue = async (labId, title, daysAgo, to) => {
    const i = await one(`INSERT INTO lab_issue_reports (lab_id, reported_by_user_id, title, description, severity)
                         VALUES ($1, $2, $3, 'x', 'high') RETURNING issue_id`, [labId, a.lab.userId, title]);
    await sql(`UPDATE lab_issue_reports SET status = 'escalated', escalated_to_user_id = $2, escalation_reason = 'Needs HOD'
                WHERE issue_id = $1`, [i.issue_id, to]);
    await sql(`UPDATE lab_issue_reports SET escalated_at = NOW() - make_interval(days => $2) WHERE issue_id = $1`, [i.issue_id, daysAgo]);
    return Number(i.issue_id);
  };
  const juLab = (await one(`INSERT INTO laboratories (lab_name, lab_code, department_id, faculty_incharge_id)
                            VALUES ('JU Lab', 'JUL1', $1, (SELECT faculty_id FROM faculty WHERE employee_id = 'JU-T1')) RETURNING lab_id`,
  [U.departmentId])).lab_id;
  const issues = {
    old: await issue(a.lab.labId, 'Projector dead', 5, a.hod.userId),
    fresh: await issue(a.lab.labId, 'Fan noisy', 1, a.hod.userId),
    noHod: await issue(juLab, 'UPS failed', 0, a.hod.userId),
  };

  // Placements 2026-27: S1 offered 6.5 (and a revoked 30), S2 internship.
  await sql(`INSERT INTO placements (student_id, company_name, package_lpa, placement_type, status, academic_year)
             VALUES ($1, 'Acme', 6.5, 'on_campus', 'offered', $3), ($1, 'Bigco', 30, 'on_campus', 'revoked', $3),
                    ($2, 'Startup', 2.0, 'internship', 'offered', $3)`, [s1, s2, S.year]);
  return { s1, s2, s3, issues };
}

test('principal portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const S = a.section;
    const U = a.otherSection;
    const { s1, s2, s3, issues } = await seed(sql, a);
    const tok = await login(http, sql, 'principal', a.principal.login, a.PASSWORD);
    const get = (path, token = tok) => http('GET', `/principal${path}`, { token });

    // A Transfer Certificate request (the principal decides) and a Section Change (JT HOD decides).
    const stu = await login(http, sql, 'student', a.student.login, a.PASSWORD);
    const typeId = async (n) => Number((await sql('SELECT request_type_id FROM request_types WHERE type_name = $1', [n])).rows[0].request_type_id);
    const tc = await http('POST', '/requests', { token: stu, body: { requestTypeId: await typeId('Transfer Certificate'), subject: 'TC please' } });
    assert.equal(tc.status, 201, tc.text);
    const sc = await http('POST', '/requests', { token: stu, body: { requestTypeId: await typeId('Section Change'), subject: 'Move me' } });
    assert.equal(sc.status, 201, sc.text);
    // Class teacher and HOD recommend: the TC now waits on the principal.
    for (const [portal, acct] of [['faculty', a.classTeacher], ['hod', a.hod]]) {
      const o = await login(http, sql, portal, acct.login, a.PASSWORD);
      const d = await http('POST', `/requests/${tc.body.data.requestId}/decision`, { token: o, body: { decision: 'approve' } });
      assert.equal(d.status, 200, d.text);
    }

    await t.test('access: principal-portal sessions only', async () => {
      assert.equal((await http('GET', '/principal/dashboard')).status, 401);
      for (const [portal, acct] of [['dean', a.dean], ['md', a.md], ['hod', a.hod], ['faculty', a.teacher],
        ['student', a.student], ['parent', a.parent], ['admin', a.admin]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await get('/dashboard', o)).status, 403, portal);
      }
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'principal')");
      await sql("SELECT fn_set_user_role($1, 'principal', NULL, NULL, NULL, TRUE)", [a.teacher.userId]);
      const asFaculty = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await get('/fees/defaulters', asFaculty)).status, 403, 'faculty session of the principal');
      await sql("SELECT fn_set_user_role($1, 'principal', NULL, NULL, NULL, FALSE)", [a.teacher.userId]);
      await sql("SELECT fn_set_user_role($1, 'principal', NULL, NULL, NULL, TRUE)", [a.principal.userId]);
      assert.equal((await http('POST', '/principal/departments', { token: tok, body: {} })).status, 404, 'read-only');
    });

    await t.test('dashboard', async () => {
      const r = await get(`/dashboard?academicYear=${S.year}`);
      assert.equal(r.status, 200, r.text);
      const d = r.body.data;
      assert.equal(d.labels.resultsPassPercent, 'Subject pass rate');
      assert.ok(d.counts.students >= 6 && d.counts.departments >= 2);
      const jt = d.departments.find((x) => x.code === 'TJT');
      assert.equal(jt.students, 3);
      assert.equal(jt.attendancePercent, 83.3);
      assert.deepEqual(jt.eligibility, { eligible: 1, marksPending: 0, total: 3 }, 'official: S3 blocked by fees');
      assert.equal(jt.eligibilityPercent, 33.3);
      assert.equal(jt.resultsPassPercent, 50);
      assert.deepEqual(jt.fees, { outstanding: '1234.00', overdue: '1234.00' });
      assert.ok(jt.openRequests >= 1, 'section change waiting in JT');
      const ju = d.departments.find((x) => x.code === 'TJU');
      assert.deepEqual(ju.fees, { outstanding: '500.00', overdue: '0.00' });
      assert.equal(ju.eligibilityPercent, null, 'nothing decided yet');
      const heads = Object.fromEntries(d.fees.byHead.map((h) => [h.head, h.outstanding]));
      assert.equal(heads.Development, '1234.00');
      assert.equal(heads.Library, '500.00');
      assert.ok(d.escalatedRequests.some((x) => x.requestId === tc.body.data.requestId), 'TC waits on the principal');
      assert.ok(!d.escalatedRequests.some((x) => x.requestId === sc.body.data.requestId), 'section change is the HOD\'s');
      assert.ok(d.requests.pending >= 1);
      assert.equal(d.labs.escalationsBeyondHod, 2);
      assert.deepEqual(d.placements, { offers: 1, studentsPlaced: 1, highestLpa: 6.5 });
    });

    await t.test('departments and department detail', async () => {
      const list = (await get(`/departments?academicYear=${S.year}`)).body.data.departments;
      assert.ok(['TJT', 'TJU'].every((c) => list.some((x) => x.code === c)));
      const r = await get(`/departments/${S.departmentId}?academicYear=${S.year}`);
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.labels.resultsPassPercent, 'Subject pass rate');
      assert.equal(r.body.data.department.code, 'TJT');
      assert.deepEqual(r.body.data.sections.map((x) => [x.sectionId, x.eligible, x.eligibilityTotal, x.feesOutstanding]),
        [[Number(S.sectionId), 1, 3, '1234.00']]);
      assert.equal(r.body.data.fees.outstanding, '1234.00', 'department fees only');
      assert.equal((await get('/departments/99999999')).status, 404);
    });

    await t.test('fees: college-wide, by group, department filter', async () => {
      const all = (await get(`/fees?academicYear=${S.year}&groupBy=department`)).body.data;
      const by = Object.fromEntries(all.byDepartment.map((x) => [x.department, x]));
      assert.equal(by.TJT.outstanding, '1234.00');
      assert.equal(by.TJU.outstanding, '500.00');
      const jt = (await get(`/fees?academicYear=${S.year}&departmentId=${S.departmentId}`)).body.data;
      assert.deepEqual(jt.byDepartment.map((x) => x.department), ['TJT']);
      assert.equal(jt.outstanding, '1234.00');
      assert.equal((await get('/fees?groupBy=student')).status, 400);
    });

    await t.test('named defaulters college-wide (Q3)', async () => {
      const all = (await get(`/fees/defaulters?academicYear=${S.year}`)).body.data;
      const ids = all.items.map((x) => x.libraryId);
      assert.ok(ids.includes(s3) && ids.includes(U.students[0]));
      assert.ok(!ids.includes(s1) && !ids.includes(s2), 'nothing owed');
      assert.equal(all.items[0].libraryId, s3, 'most overdue first');
      assert.equal(all.items[0].oldestDueDate, '2026-01-10');
      const overdue = (await get(`/fees/defaulters?academicYear=${S.year}&minOverdue=1`)).body.data.items.map((x) => x.libraryId);
      assert.ok(overdue.includes(s3) && !overdue.includes(U.students[0]));
      const ju = (await get(`/fees/defaulters?departmentId=${U.departmentId}`)).body.data;
      assert.deepEqual(ju.items.map((x) => x.libraryId), [U.students[0]]);
      const paged = (await get(`/fees/defaulters?academicYear=${S.year}&pageSize=1`)).body.data;
      assert.equal(paged.items.length, 1);
      assert.ok(paged.meta.total >= 2);
    });

    await t.test('lab issues the HOD has not settled', async () => {
      const r = (await get('/labs/escalations')).body.data;
      const ids = r.items.map((x) => x.issueId);
      assert.ok(ids.includes(issues.old), '5 days with the HOD');
      assert.ok(ids.includes(issues.noHod), 'department without a HOD');
      assert.ok(!ids.includes(issues.fresh), '1 day: still the HOD\'s');
      assert.equal(r.items.find((x) => x.issueId === issues.old).daysWithHod, 5);
      assert.equal(r.olderThanDays, 3);
    });
  });
});
