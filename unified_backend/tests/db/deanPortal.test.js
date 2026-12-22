/**
 * Phase 3 step 10 — dean portal (docs/api/dean.md).
 *
 * Dean-portal sessions only; college-wide academics, read-only; workflow
 * bottlenecks; "Academic eligibility" (Q3: no fee data — a student held
 * only by fees shows as "Not Eligible – non-academic hold", never Eligible);
 * approved CIE only per student; results pass % from published results.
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

const NO_FEE = /\bfees?\b|fee[A-Z_]|balance|₹|\bdues?\b|demand|outstanding|collect/i;

/** JT: attendance, IA, approvals, a fee due for S3, results. JU: IA submitted to its HOD 6 days ago. */
async function seed(sql, a) {
  const one = async (text, params) => (await sql(text, params)).rows[0];
  const S = a.section;
  const U = a.otherSection;
  const [s1, s2, s3] = S.students;
  for (const [i, d] of ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04'].entries()) {
    for (const st of [s1, s2, s3]) {
      await sql('INSERT INTO attendance (student_id, class_id, attendance_date, period, status) VALUES ($1, $2, $3, 1, $4)',
        [st, S.classId, d, st === s2 && i >= 2 ? 'Absent' : 'Present']);   // S2 50 %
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
  // S3 owes an academic-group fee for the year.
  const st = await one('SELECT program_id, semester_id FROM students WHERE library_id = $1', [s3]);
  const fs = await one(`INSERT INTO fee_structures (academic_year, program_id, department_id, semester_id, fee_category, amount)
                        VALUES ($1, $2, $3, $4, 'Development', 1234) RETURNING fee_structure_id`,
  [S.year, st.program_id, S.departmentId, st.semester_id]);
  await sql(`INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, semester_id, fee_category, amount)
             VALUES ($1, $2, $3, $4, 'Development', 1234)`, [s3, fs.fee_structure_id, S.year, st.semester_id]);
  // Published SEE: S1 pass, S2 fail; S3's pass is not published yet.
  const sub = await one('SELECT subject_id, semester_id FROM classes WHERE class_id = $1', [S.classId]);
  await sql("SELECT set_config('erp.exam_results_writer', 'admin_import', true)");
  await sql(`INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, attempt_number, max_marks, marks_obtained, result_status, published_at)
             VALUES ($1, $4, $5, '2025-26', 'SEE', 1, 100, 70, 'pass', NOW() - interval '1 day'),
                    ($2, $4, $5, '2025-26', 'SEE', 1, 100, 20, 'fail', NOW() - interval '1 day'),
                    ($3, $4, $5, '2025-26', 'SEE', 1, 100, 90, 'pass', NULL)`,
  [s1, s2, s3, sub.subject_id, sub.semester_id]);
  await sql("SELECT set_config('erp.exam_results_writer', '', true)");

  // JU: a HOD, IA marks entered and forwarded six days ago (not approved).
  const juHodF = await one(`INSERT INTO faculty (employee_id, name, email, designation, department_id, username)
                            VALUES ('JU-HOD', 'JU HOD', 'ju.hod@test.invalid', 'Professor', $1, 'ju_hod') RETURNING faculty_id`, [U.departmentId]);
  const juHodU = (await one('SELECT fn_faculty_ensure_user($1, NULL) AS user_id', [juHodF.faculty_id])).user_id;
  await sql("SELECT fn_set_user_role($1, 'hod', $2, NULL, NULL, TRUE)", [juHodU, U.departmentId]);
  const juUser = async (emp) => (await one(
    'SELECT u.user_id FROM users u JOIN faculty f ON f.faculty_id = u.faculty_id WHERE f.employee_id = $1', [emp])).user_id;
  for (const stU of U.students) {
    await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, 19, 19)', [stU, U.classId]);
  }
  await sql("SELECT fn_wf_submit_class('IA', $1, $2)", [U.classId, await juUser('JU-T1')]);
  await sql("SELECT fn_wf_forward_section('IA', $1, $2, $3)", [U.sectionId, U.year, await juUser('JU-CT')]);
  // Test-only back-dating (rolled back): the workflow guard admits it under its own flag.
  await sql("SELECT fn_flag_set('workflow_fn', TRUE)");
  await sql(`UPDATE section_workflows SET submitted_to_hod_at = NOW() - interval '6 days'
              WHERE section_id = $1 AND kind = 'IA'`, [U.sectionId]);
  await sql("SELECT fn_flag_set('workflow_fn', FALSE)");
  return { s1, s2, s3 };
}

test('dean portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const { s1, s2, s3 } = await seed(sql, a);
    const S = a.section;
    const U = a.otherSection;
    const tok = await login(http, sql, 'dean', a.dean.login, a.PASSWORD);
    const get = (path, token = tok) => http('GET', `/dean${path}`, { token });

    await t.test('access: dean-portal sessions only', async () => {
      assert.equal((await http('GET', '/dean/dashboard')).status, 401);
      for (const [portal, acct] of [['principal', a.principal], ['md', a.md], ['hod', a.hod], ['faculty', a.teacher],
        ['student', a.student], ['parent', a.parent], ['admin', a.admin]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await get('/dashboard', o)).status, 403, portal);
      }
      // A faculty member who is the dean: the faculty session does not open the dean portal.
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'dean')");
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.teacher.userId]);
      const asFaculty = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await get('/dashboard', asFaculty)).status, 403, 'faculty session of the dean');
      const asDean = await login(http, sql, 'dean', a.teacher.login, a.PASSWORD);
      assert.equal((await get('/dashboard', asDean)).status, 200);
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, FALSE)", [a.teacher.userId]);
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.dean.userId]);
      // Read-only: no write routes.
      assert.equal((await http('POST', '/dean/workflows', { token: tok, body: {} })).status, 404);
      // No fee API for the dean.
      assert.equal((await http('GET', '/fees/reports/collection?academicYear=2026-27', { token: tok })).status, 403);
    });

    await t.test('dashboard: college and per department, academic only', async () => {
      const r = await get(`/dashboard?academicYear=${S.year}`);
      assert.equal(r.status, 200, r.text);
      assert.equal(r.body.data.labels.subjectPassRate, 'Subject pass rate');
      assert.ok(!NO_FEE.test(r.text), `no fee data in the dean dashboard: ${(r.text.match(new RegExp(`.{0,40}(${NO_FEE.source}).{0,40}`, 'i')) || [])[0]}`);
      const d = r.body.data;
      const jt = d.departments.find((x) => x.code === 'TJT');
      assert.equal(jt.students, 3);
      assert.equal(jt.attendancePercent, 83.3, '10 of 12');
      assert.equal(jt.belowMinStudents, 1);
      assert.equal(jt.iaApprovedSections, 1);
      assert.equal(jt.attendanceFinalisedSections, 1);
      assert.equal(jt.ciePercentApproved, 100);
      assert.equal(jt.belowMinCie, 1);
      assert.deepEqual(jt.academicEligibility, { eligible: 1, condonation: 0, notEligible: 1, notEligibleNonAcademicHold: 1, marksPending: 0 });
      assert.deepEqual(d.labels, { academicEligibility: 'Academic eligibility', nonAcademicHold: 'Not Eligible – non-academic hold', subjectPassRate: 'Subject pass rate' });
      assert.equal(jt.lastResultsPassPercent, 50, 'published only: 1 of 2');
      const ju = d.departments.find((x) => x.code === 'TJU');
      assert.equal(ju.waitingOnHod, 1);
      const b = d.workflowBottlenecks.find((w) => w.sectionId === Number(U.sectionId));
      assert.deepEqual([b.kind, b.status, b.waitingDays, b.waitingOn], ['IA', 'submitted_to_hod', 6, 'JU HOD']);
      assert.equal(typeof d.requests.pending, 'number');
      // exam_feed itself blocks S3 on fees — the dean view must not reveal that.
      const raw = await one('SELECT result, reasons FROM exam_feed.v_exam_eligibility WHERE library_id = $1 AND academic_year = $2', [s3, S.year]);
      assert.equal(raw.result, 'Not Eligible');
      assert.ok(raw.reasons.some((x) => x.startsWith('Fee balance')));
    });

    await t.test('department and section academics', async () => {
      const dep = await get(`/departments/${S.departmentId}/academics?academicYear=${S.year}`);
      assert.equal(dep.status, 200, dep.text);
      assert.ok(!NO_FEE.test(dep.text));
      assert.deepEqual(dep.body.data.sections.map((x) => [x.sectionId, x.iaStatus, x.attendanceStatus]),
        [[Number(S.sectionId), 'approved', 'approved']]);
      assert.deepEqual(dep.body.data.sections[0].academicEligibility, { eligible: 1, condonation: 0, notEligible: 1, notEligibleNonAcademicHold: 1, marksPending: 0 });
      assert.equal(dep.body.data.labels.academicEligibility, 'Academic eligibility');
      assert.equal((await get('/departments/99999999/academics')).status, 404);

      const sec = await get(`/sections/${S.sectionId}/academics?academicYear=${S.year}`);
      assert.equal(sec.status, 200, sec.text);
      assert.ok(!NO_FEE.test(sec.text));
      const by = Object.fromEntries(sec.body.data.students.map((x) => [x.libraryId, x]));
      assert.equal(by[s3].academicEligibility.result, 'Not Eligible – non-academic hold', 'held only by fees: never Eligible');
      assert.deepEqual(by[s3].academicEligibility.reasons, ['Non-academic hold']);
      assert.equal(by[s1].academicEligibility.result, 'Eligible');
      assert.equal(by[s2].academicEligibility.result, 'Not Eligible');
      assert.ok(by[s2].academicEligibility.reasons.some((x) => x.startsWith('Attendance below')));
      assert.ok(!by[s2].academicEligibility.reasons.includes('Non-academic hold'), 'no hold: S2 owes nothing (no fee record is not a block)');
      assert.equal(by[s2].belowMinAttendance, true);
      assert.ok(by[s1].approvedCie[`T${'JT'}301`] > 0);
      // JU marks are entered but not approved: not shown per student.
      const juSec = (await get(`/sections/${U.sectionId}/academics?academicYear=${U.year}`)).body.data;
      assert.ok(juSec.students.length > 0);
      for (const x of juSec.students) assert.deepEqual(x.approvedCie, {});
      assert.equal(juSec.subjects[0].iaStatus, 'submitted_to_hod');
      assert.equal((await get('/sections/99999999/academics')).status, 404);
    });

    await t.test('workflows: filters, bottlenecks first', async () => {
      const all = (await get(`/workflows?academicYear=${S.year}`)).body.data;
      assert.ok(all.items.length >= 3);
      assert.equal(all.items[0].status, 'submitted_to_hod');
      const waiting = (await get(`/workflows?academicYear=${S.year}&status=submitted_to_hod&departmentId=${U.departmentId}`)).body.data;
      assert.deepEqual(waiting.items.map((w) => [w.sectionId, w.kind]), [[Number(U.sectionId), 'IA']]);
      const anyDept = (await get(`/workflows?academicYear=${S.year}&status=submitted_to_hod`)).body.data;
      assert.ok(anyDept.items.length >= 1);
      assert.ok(anyDept.items.every((w) => w.status === 'submitted_to_hod'));
      assert.ok(!anyDept.items.some((w) => w.sectionId === Number(S.sectionId)), "JT's approved workflows are not waiting");
      const att = (await get(`/workflows?academicYear=${S.year}&kind=ATTENDANCE&departmentId=${S.departmentId}`)).body.data;
      assert.deepEqual(att.items.map((w) => [w.status, w.waitingOn]), [['approved', null]]);
      assert.equal((await get('/workflows?status=pending')).status, 400);
    });

    await t.test('eligibility: academic basis, list and counts', async () => {
      const r = await get(`/eligibility?academicYear=${S.year}&departmentId=${S.departmentId}`);
      assert.equal(r.status, 200);
      assert.ok(!NO_FEE.test(r.text));
      assert.equal(r.body.data.basis, 'academic');
      assert.equal(r.body.data.label, 'Academic eligibility');
      assert.deepEqual(r.body.data.counts, { eligible: 1, condonation: 0, notEligible: 1, notEligibleNonAcademicHold: 1, marksPending: 0 });
      const held = (await get(`/eligibility?academicYear=${S.year}&result=${encodeURIComponent('Not Eligible – non-academic hold')}&departmentId=${S.departmentId}`)).body.data;
      assert.deepEqual(held.items.map((x) => [x.libraryId, x.result]), [[s3, 'Not Eligible – non-academic hold']]);
      // Never Eligible where exam_feed says Not Eligible.
      const all = (await get(`/eligibility?academicYear=${S.year}&pageSize=200`)).body.data.items;
      const official = new Map((await sql('SELECT library_id, result FROM exam_feed.v_exam_eligibility WHERE academic_year = $1', [S.year])).rows.map((x) => [x.library_id, x.result]));
      for (const x of all) {
        if (official.get(x.libraryId) === 'Not Eligible') assert.ok(x.result.startsWith('Not Eligible'), x.libraryId);
      }
      const ne = (await get(`/eligibility?academicYear=${S.year}&departmentId=${S.departmentId}&result=Not%20Eligible`)).body.data;
      assert.deepEqual(ne.items.map((x) => x.libraryId), [s2]);
      assert.equal(ne.meta.total, 1);
      const ju = (await get(`/eligibility?academicYear=${S.year}&sectionId=${U.sectionId}`)).body.data;
      assert.ok(ju.items.every((x) => x.result === 'Marks pending'));
    });

    await t.test('results: published only, pass %', async () => {
      const r = (await get(`/results?academicYear=2025-26&departmentId=${S.departmentId}`)).body.data;
      assert.deepEqual(r.rows, [{ department: 'TJT', appeared: 2, passed: 1, passPercent: 50 }]);
      assert.equal(r.label, 'Subject pass rate');
      const bySubject = (await get(`/results?academicYear=2025-26&departmentId=${S.departmentId}&groupBy=subject`)).body.data;
      assert.equal(bySubject.rows.length, 1);
      assert.equal((await get('/results?groupBy=student')).status, 400);
    });
  });
});
