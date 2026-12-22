/**
 * Phase 3 step 12 — MD portal (docs/api/md.md).
 *
 * MD-portal sessions only; totals only: admissions, fees, results and
 * placements by college / department / program / head, five-year trend.
 * Every response is scanned for personal fields (keys) and for the seeded
 * students' and applicants' actual names, USNs, library ids, phones and
 * emails (values).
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

const PERSONAL_KEY = /name|usn|library|student_?id|phone|mobile|email|address|birth|dob|parent|guardian|aadhaar|photo|user_?id|^id$/i;

/** Every key in a JSON value, recursively. */
function keys(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out); }
  return out;
}

test('MD portal: totals only', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const one = async (text, params) => (await sql(text, params)).rows[0];
    const S = a.section;
    const U = a.otherSection;
    const [s1, s2, s3] = S.students;
    const YEAR = S.year;
    const prev = `${Number(YEAR.slice(0, 4)) - 1}-${YEAR.slice(2, 4)}`;
    const st = await one('SELECT program_id, semester_id FROM students WHERE library_id = $1', [s1]);
    const code = async (dept) => (await one('SELECT department_code FROM departments WHERE department_id = $1', [dept])).department_code;
    const JT = await code(S.departmentId);
    const JU = await code(U.departmentId);

    // Personal data that must never appear.
    await sql(`UPDATE students SET email = 'md.secret.' || library_id || '@test.invalid', phone = '98765' || right(library_id, 1) || '0000'
                WHERE library_id = ANY($1::text[])`, [[...S.students, ...U.students]]);
    const secrets = (await sql(`SELECT library_id, usn, name, email, phone FROM students WHERE library_id = ANY($1::text[])`,
      [[...S.students, ...U.students]])).rows.flatMap((r) => Object.values(r)).filter((x) => x && String(x).length >= 4);

    // Admissions: 3 JT seats (KCET), 2 filled; one application (with its own personal data).
    await sql(`INSERT INTO admission_intake (academic_year, program_id, department_id, quota, sanctioned_seats)
               VALUES ($1, $2, $3, 'KCET', 3), ($1, $2, $4, 'KCET', 2)`, [YEAR, st.program_id, S.departmentId, U.departmentId]);
    await sql("UPDATE students SET admission_year = $1, admission_quota = 'KCET' WHERE library_id = ANY($2::text[])", [YEAR, [s1, s2]]);
    await sql(`INSERT INTO admission_applications (applicant_name, email, phone, program_id, academic_year, status, quota, department_id)
               VALUES ('Applicant Secretname', 'applicant.secret@test.invalid', '9123400000', $1, $2, 'admitted', 'KCET', $3)`,
    [st.program_id, YEAR, S.departmentId]);
    secrets.push('Applicant Secretname', 'applicant.secret@test.invalid', '9123400000');

    // Fees: JT demands 1000 each for S1..S3; S1 paid in full, S2 half.
    const fs = await one(`INSERT INTO fee_structures (academic_year, program_id, department_id, semester_id, fee_category, amount)
                          VALUES ($1, $2, $3, $4, 'Academic', 1000) RETURNING fee_structure_id`, [YEAR, st.program_id, S.departmentId, st.semester_id]);
    const demand = {};
    for (const s of [s1, s2, s3]) {
      demand[s] = (await one(`INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, semester_id, fee_category, amount)
                              VALUES ($1, $2, $3, $4, 'Academic', 1000) RETURNING demand_id`, [s, fs.fee_structure_id, YEAR, st.semester_id])).demand_id;
    }
    const admin = await login(http, sql, 'admin', a.admin.login, a.PASSWORD);
    for (const [s, amt] of [[s1, 1000], [s2, 500]]) {
      const r = await http('POST', '/fees/payments/offline', { token: admin, body: { studentId: s, amount: amt, mode: 'Cash', paidOn: '2026-09-01' } });
      assert.equal(r.status, 201, r.text);
    }

    // Results (published SEE): this year S1 passes both subjects, S2 fails one; last year S3 passed.
    const sub = await one('SELECT subject_id FROM classes WHERE class_id = $1', [S.classId]);
    const sub2 = (await one(`INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id)
                             VALUES ('TMD302', 'TMD302', $1, $2, $3) RETURNING subject_id`, [st.program_id, st.semester_id, S.departmentId])).subject_id;
    await sql("SELECT set_config('erp.exam_results_writer', 'admin_import', true)");
    const res = (s, subj, y, status, published = true) => sql(
      `INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, attempt_number, max_marks, marks_obtained, result_status, published_at)
       VALUES ($1, $2, $3, $4, 'SEE', 1, 100, 50, $5, ${published ? "NOW() - interval '1 day'" : 'NULL'})`, [s, subj, st.semester_id, y, status]);
    await res(s1, sub.subject_id, YEAR, 'pass'); await res(s1, sub2, YEAR, 'pass');
    await res(s2, sub.subject_id, YEAR, 'pass'); await res(s2, sub2, YEAR, 'fail');
    await res(s3, sub.subject_id, YEAR, 'fail', false);   // unpublished: not counted
    await res(s3, sub.subject_id, prev, 'pass');
    await sql("SELECT set_config('erp.exam_results_writer', '', true)");

    // Placements: S1 two offers (8 and 12), S2 internship, S3 revoked 40; JU student 5.
    await sql(`INSERT INTO placements (student_id, company_name, package_lpa, placement_type, status, academic_year)
               VALUES ($1, 'Acme', 8, 'on_campus', 'offered', $5), ($1, 'Bigco', 12, 'on_campus', 'accepted', $5),
                      ($2, 'Startup', 2, 'internship', 'offered', $5), ($3, 'Gone', 40, 'on_campus', 'revoked', $5),
                      ($4, 'Small', 5, 'off_campus', 'joined', $5)`, [s1, s2, s3, U.students[0], YEAR]);

    const tok = await login(http, sql, 'md', a.md.login, a.PASSWORD);
    const get = (path, token = tok) => http('GET', `/md${path}`, { token });
    const responses = [];
    const ok = async (path) => {
      const r = await get(path);
      assert.equal(r.status, 200, `${path}: ${r.text}`);
      responses.push([path, r]);
      return r.body.data;
    };

    await t.test('access: MD-portal sessions only', async () => {
      assert.equal((await http('GET', '/md/dashboard')).status, 401);
      for (const [portal, acct] of [['principal', a.principal], ['dean', a.dean], ['hod', a.hod], ['faculty', a.teacher],
        ['student', a.student], ['parent', a.parent], ['admin', a.admin]]) {
        const o = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await get('/dashboard', o)).status, 403, portal);
      }
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'md')");
      await sql("SELECT fn_set_user_role($1, 'md', NULL, NULL, NULL, TRUE)", [a.teacher.userId]);
      const asFaculty = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await get('/dashboard', asFaculty)).status, 403, 'faculty session of the MD');
      await sql("SELECT fn_set_user_role($1, 'md', NULL, NULL, NULL, FALSE)", [a.teacher.userId]);
      await sql("SELECT fn_set_user_role($1, 'md', NULL, NULL, NULL, TRUE)", [a.md.userId]);
      // No access to named data elsewhere.
      assert.equal((await http('GET', '/principal/fees/defaulters', { token: tok })).status, 403);
      assert.equal((await http('GET', '/fees/reports/collection', { token: tok })).status, 403);
      assert.equal((await get('/dashboard?academicYear=2026')).status, 400);
    });

    await t.test('dashboard: headline, trend, departments', async () => {
      const d = await ok(`/dashboard?academicYear=${YEAR}`);
      assert.deepEqual(d.headline.intake, { sanctioned: 5, filled: 2, fillPercent: 40, applications: 1, admitted: 1 });
      assert.deepEqual(d.headline.fees, { currency: 'INR', demanded: '3000.00', collected: '1500.00', outstanding: '1500.00', overdue: '0.00', collectionPercent: 50 });
      assert.deepEqual(d.headline.results, { label: 'Students who passed all subjects', basis: 'students passing every subject', appeared: 2, passed: 1, passPercent: 50 });
      assert.deepEqual(d.headline.placements, { offers: 3, studentsPlaced: 2, highestLpa: 12, averageLpa: 8.33 });
      assert.equal(d.trend.length, 5);
      assert.equal(d.trend[4].academicYear, YEAR);
      assert.equal(d.trend[3].academicYear, prev);
      assert.equal(d.trend[3].passPercent, 100, 'last year: S3 passed');
      const jt = d.byDepartment.find((x) => x.code === JT);
      assert.deepEqual(jt, { code: JT, students: 3, fillPercent: 66.7, collectionPercent: 50, passPercent: 50, studentsPlaced: 1 });
      assert.equal(d.byDepartment.find((x) => x.code === JU).studentsPlaced, 1);
    });

    await t.test('admissions, fees, results, placements', async () => {
      const ad = await ok(`/admissions?academicYear=${YEAR}`);
      assert.equal(ad.totals.vacant, 3);
      assert.deepEqual(ad.rows.filter((x) => x.department === JT).map((x) => [x.quota, x.sanctioned, x.filled]), [['KCET', 3, 2]]);
      const f = await ok(`/fees?academicYear=${YEAR}`);
      assert.equal(f.collected, '1500.00');
      assert.deepEqual(f.byHead.map((x) => [x.head, x.collectionPercent]), [['Academic', 50]]);
      assert.deepEqual(f.byDepartment.map((x) => x.department), [JT]);
      const r = await ok(`/results?academicYear=${YEAR}`);
      assert.deepEqual(r.byDepartment, [{ department: JT, appeared: 2, passed: 1, passPercent: 50 }]);
      assert.equal(r.label, 'Students who passed all subjects');
      const p = await ok(`/placements?academicYear=${YEAR}`);
      assert.deepEqual(p.byDepartment.find((x) => x.department === JT), { department: JT, offers: 2, studentsPlaced: 1, highestLpa: 12, averageLpa: 10 });
      const dash = await ok('/dashboard');   // default year
      assert.equal(dash.labels.passPercent, 'Students who passed all subjects');
      assert.equal(dash.headline.results.label, 'Students who passed all subjects');
      const old = await ok(`/dashboard?academicYear=${prev}`);
      assert.equal(old.academicYear, prev);
      assert.deepEqual([old.headline.results.appeared, old.headline.results.passed, old.headline.fees.demanded], [1, 1, '0.00']);
      assert.equal(old.trend[4].academicYear, prev);
    });

    await t.test('no response contains a personal field or value', async () => {
      assert.ok(responses.length >= 6);
      for (const [path, r] of responses) {
        const bad = keys(r.body.data).filter((k) => PERSONAL_KEY.test(k));
        assert.deepEqual(bad, [], `${path}: personal keys`);
        for (const s of secrets) assert.ok(!r.text.includes(String(s)), `${path} contains "${s}"`);
      }
    });
  });
});
