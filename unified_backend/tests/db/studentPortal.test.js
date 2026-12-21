/**
 * Phase 3 step 3 — student portal (docs/api/student.md, decision Q4).
 *
 * Own data only (session, never the URL); student-portal sessions only;
 * IA / assignment marks / CIE hidden ("Pending") until the HOD approves,
 * "Provisional" when academic_settings.show_provisional_marks is on;
 * eligibility from exam_feed; attendance live then finalised; announcement
 * and notification scope.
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

/** Fixture data for section JT: timetable today, attendance, IA, an assignment, results, announcements. */
async function seed(sql, a) {
  const { classId, sectionId, departmentId, year } = a.section;
  const [s1, s2, s3] = a.section.students;
  const todayName = (await sql("SELECT to_char(NOW() AT TIME ZONE 'Asia/Kolkata', 'FMDay') AS d")).rows[0].d;
  const today = (await sql("SELECT (NOW() AT TIME ZONE 'Asia/Kolkata')::date AS d")).rows[0].d;
  if (todayName !== 'Sunday') {
    await sql(`INSERT INTO timetable (class_id, day_of_week, period, room_number) VALUES ($1, $2, 2, 'C-204')`, [classId, todayName]);
  }
  // Four sessions; S1 present in three (75 %), absent on the last.
  const sessions = [['2026-09-01', 1], ['2026-09-02', 1], ['2026-09-03', 1], [today, 2]];
  for (const [i, [d, p]] of sessions.entries()) {
    for (const st of [s1, s2, s3]) {
      await sql(`INSERT INTO attendance (student_id, class_id, attendance_date, period, status) VALUES ($1, $2, $3, $4, $5)`,
        [st, classId, d, p, st === s1 && i === 3 ? 'Absent' : 'Present']);
    }
  }
  for (const [st, ia1, ia2] of [[s1, 18, 16], [s2, 10, 12], [s3, 20, 20]]) {
    await sql('INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ($1, $2, $3, $4)', [st, classId, ia1, ia2]);
  }
  const asg = (await sql(
    `INSERT INTO assignments (class_id, title, due_date, marks, status) VALUES ($1, 'Assignment 1', '2026-09-10', 10, 'Graded')
     RETURNING assignment_id`, [classId],
  )).rows[0].assignment_id;
  await sql('INSERT INTO assignment_submissions (assignment_id, student_id, marks) VALUES ($1, $2, 8)', [asg, s1]);
  await sql(`INSERT INTO assignments (class_id, title, due_date, marks, status) VALUES ($1, 'Assignment 2', '2099-01-01', 10, 'Open')`, [classId]);

  const { subject_id: subjectId, semester_id: semesterId } = (await sql('SELECT subject_id, semester_id FROM classes WHERE class_id = $1', [classId])).rows[0];
  await sql("SELECT set_config('erp.exam_results_writer', 'admin_import', true)");
  await sql(`INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, attempt_number, marks_obtained, max_marks, grade, result_status, published_at)
             VALUES ($1, $2, $4, '2025-26', 'SEE', 1, 71, 100, 'A', 'pass', NOW() - interval '1 day'),
                    ($1, $2, $4, '2026-27', 'SEE', 1, 40, 100, 'C', 'pass', NULL),
                    ($3, $2, $4, '2025-26', 'SEE', 1, 55, 100, 'B', 'pass', NOW() - interval '1 day')`,
  [s1, subjectId, s2, semesterId]);
  await sql("SELECT set_config('erp.exam_results_writer', '', true)");

  const ann = (title, section, dept, extra = '') => sql(
    `INSERT INTO announcements (title, body, section_id, department_id, author_user_id ${extra ? ', is_active, expires_at' : ''})
     VALUES ($1, 'x', $2, $3, $4 ${extra})`, [title, section, dept, a.admin.userId],
  );
  await ann('For JT', sectionId, null);
  await ann('For the department', null, departmentId);
  await ann('For everyone', null, null);
  await ann('For JU', a.otherSection.sectionId, null);
  await ann('Expired', sectionId, null, ", TRUE, NOW() - interval '1 day'");
  await ann('Withdrawn', sectionId, null, ', FALSE, NULL');
  return { classId, sectionId, year, s1, s2 };
}

async function approve(sql, a, kind) {
  const { classId, sectionId, year } = a.section;
  await sql('SELECT fn_wf_submit_class($1, $2, $3)', [kind, classId, a.teacher.userId]);
  await sql('SELECT fn_wf_forward_section($1, $2, $3, $4)', [kind, sectionId, year, a.classTeacher.userId]);
  await sql("SELECT fn_wf_hod_decide($1, $2, $3, $4, 'approve')", [kind, sectionId, year, a.hod.userId]);
}

test('student portal', { skip: SKIP }, async (t) => {
  await withApp(async ({ http, sql }) => {
    const a = await makeAccounts(sql);
    const fx = await seed(sql, a);
    const tok = await login(http, sql, 'student', a.student.login, a.PASSWORD);
    const get = (path, token = tok) => http('GET', `/student${path}`, { token });
    const code = (await sql('SELECT subject_code FROM subjects s JOIN classes c USING (subject_id) WHERE c.class_id = $1', [fx.classId])).rows[0].subject_code;

    await t.test('access: student-portal sessions only; other portals 403; no session 401', async () => {
      assert.equal((await get('/dashboard', null)).status, 401);
      for (const [portal, acct] of [['faculty', a.teacher], ['hod', a.hod], ['parent', a.parent], ['admin', a.admin], ['dean', a.dean]]) {
        const other = await login(http, sql, portal, acct.login, a.PASSWORD);
        assert.equal((await get('/dashboard', other)).status, 403, portal);
      }
      // A student role held by a faculty account does not open the student portal from the faculty portal.
      await sql("SELECT fn_set_user_role($1, 'student', NULL, NULL, NULL, TRUE)", [a.teacher.userId]);
      const fac = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      assert.equal((await get('/profile', fac)).status, 403);
      // A real student account that also holds another portal's role: that session gets 403 here.
      await sql("UPDATE user_roles SET is_active = FALSE WHERE role_id = (SELECT role_id FROM roles WHERE role_name = 'dean')");
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, TRUE)", [a.student.userId]);
      const deanSession = await login(http, sql, 'dean', 'jt_student', a.PASSWORD); // staff portals: username
      assert.equal((await get('/profile', deanSession)).status, 403);
      await sql("SELECT fn_set_user_role($1, 'dean', NULL, NULL, NULL, FALSE)", [a.student.userId]);
    });

    await t.test('own record only: ids in the URL are ignored', async () => {
      const p = await get(`/profile?libraryId=${fx.s2}&studentId=${fx.s2}`);
      assert.equal(p.status, 200);
      assert.equal(p.body.data.libraryId, fx.s1);
      assert.equal(p.body.data.usn, 'JTUSN1');
      assert.equal(p.body.data.classTeacher, 'JT-CT');
      assert.deepEqual(p.body.data.guardians.map((g) => g.name), [(await sql('SELECT name FROM parents WHERE parent_id = $1', [a.parent.parentId])).rows[0].name]);
      const results = (await get(`/results?studentId=${fx.s2}`)).body.data;
      assert.deepEqual(results.map((r) => [r.academicYear, r.marks]), [['2025-26', 71]], 'own and published only');
    });

    await t.test('Q4: marks pending until HOD approval — no numbers anywhere', async () => {
      const m = (await get('/marks')).body.data;
      assert.equal(m.subjects[0].status, 'Pending');
      for (const k of ['ia1', 'ia2', 'iaMarks', 'assignmentMarks', 'iaScaled', 'assignmentScaled', 'cie']) {
        assert.equal(m.subjects[0][k], null, k);
      }
      // Graded assignment marks show at once (show_graded_assignment_marks, default on) …
      const asg = (await get('/assignments')).body.data.find((x) => x.title === 'Assignment 1');
      assert.equal(asg.marks, 8);
      assert.equal(asg.marksStatus, 'Graded');
      // … and are hidden until approval when the setting is off.
      await sql('UPDATE academic_settings SET show_graded_assignment_marks = FALSE WHERE academic_year = $1', [fx.year]);
      const hidden = (await get('/assignments')).body.data.find((x) => x.title === 'Assignment 1');
      assert.equal(hidden.marks, null);
      assert.equal(hidden.marksStatus, 'Pending');
      assert.equal(hidden.remarks, null);
      await sql('UPDATE academic_settings SET show_graded_assignment_marks = TRUE WHERE academic_year = $1', [fx.year]);
      const el = (await get('/eligibility')).body.data;
      assert.equal(el.result, 'Marks pending');
      assert.ok(el.subjects.every((s) => s.cie === null));
      const dash = (await get('/dashboard')).body.data;
      assert.equal(dash.cie.subjects[0].cie, null);
      assert.equal(dash.eligibility.result, 'Marks pending');
      assert.ok(!JSON.stringify(dash).includes('41.3'));
    });

    await t.test('Q4 setting on: provisional marks shown and labelled', async () => {
      await sql('UPDATE academic_settings SET show_provisional_marks = TRUE WHERE academic_year = $1', [fx.year]);
      const s = (await get('/marks')).body.data.subjects[0];
      assert.equal(s.status, 'Provisional');
      assert.equal(s.final, false);
      assert.deepEqual([s.ia1, s.ia2, s.iaScaled, s.assignmentScaled, s.cie], [18, 16, 21.3, 20, 41.3]);
      assert.equal((await get('/eligibility')).body.data.result, 'Marks pending', 'eligibility stays official');
      await sql('UPDATE academic_settings SET show_provisional_marks = FALSE WHERE academic_year = $1', [fx.year]);
    });

    await t.test('after HOD approval: final marks', async () => {
      await approve(sql, a, 'IA');
      const s = (await get('/marks')).body.data.subjects[0];
      assert.equal(s.status, 'Final');
      assert.equal(s.cie, 41.3);
      assert.equal(s.belowMinimum, false);
      const asg = (await get('/assignments')).body.data.find((x) => x.title === 'Assignment 1');
      assert.equal(asg.marks, 8);
      const el = (await get('/eligibility')).body.data;
      assert.equal(el.subjects[0].cie, 41.3);
      assert.equal(el.result, 'Marks pending', 'attendance not finalised yet');
    });

    await t.test('attendance: live per period, thresholds from settings, then finalised', async () => {
      const att = (await get('/attendance')).body.data;
      assert.equal(att.subjects[0].conducted, 4);
      assert.equal(att.subjects[0].attended, 3);
      assert.equal(att.subjects[0].percent, 75);
      assert.equal(att.subjects[0].status, 'Condonation');
      assert.equal(att.subjects[0].finalised, false);
      assert.equal(att.minRequiredPercent, 85);
      const log = await get(`/attendance?subjectCode=${code}&pageSize=2`);
      assert.equal(log.body.meta.total, 4);
      assert.equal(log.body.data.log.length, 2);
      assert.equal(log.body.data.log[0].status, 'Absent');
      const juCode = (await sql('SELECT subject_code FROM subjects s JOIN classes c USING (subject_id) WHERE c.class_id = $1', [a.otherSection.classId])).rows[0].subject_code;
      assert.equal((await get(`/attendance?subjectCode=${juCode}`)).status, 404, 'another section\'s subject');

      await approve(sql, a, 'ATTENDANCE');
      const fin = (await get('/attendance')).body.data.subjects[0];
      assert.equal(fin.finalised, true);
      assert.equal(fin.percent, 75);
      const el = (await get('/eligibility')).body.data;
      assert.equal(el.result, 'Condonation', '75 % = condonation band; CIE 41.3 ≥ 20');
      assert.equal(el.subjects[0].attendanceStatus, 'Condonation');
    });

    await t.test('dashboard: one call with today, counts and announcements', async () => {
      const d = (await get('/dashboard')).body.data;
      assert.equal(d.student.libraryId, fx.s1);
      assert.equal(d.student.isCR, false);
      if (d.today.length) {
        assert.equal(d.today[0].period, 2);
        assert.equal(d.today[0].attendance, 'Absent');
      }
      assert.equal(d.pendingAssignments, 1);
      assert.equal(d.fees.currency, 'INR');
      assert.equal(typeof d.unreadNotifications, 'number');
      assert.deepEqual(d.announcements.map((x) => x.title).sort(), ['For JT', 'For everyone', 'For the department']);
    });

    await t.test('announcements: own section, department and college; not expired or withdrawn', async () => {
      const res = await get('/announcements');
      assert.deepEqual(res.body.data.map((x) => x.scope).sort(), ['College', 'Department', 'Section']);
      assert.equal(res.body.meta.total, 3);
      assert.ok(res.body.data.every((x) => x.author === 'College office'), 'no usernames');
    });

    await t.test('notifications: own only; marking someone else\'s id read does nothing', async () => {
      const mine = (await sql(`INSERT INTO notifications (user_id, title, message) VALUES ($1, 'Hi', 'x') RETURNING notification_id`, [a.student.userId])).rows[0].notification_id;
      const theirs = (await sql(`INSERT INTO notifications (user_id, title, message) VALUES ($1, 'Hi', 'x') RETURNING notification_id`, [a.studentNoUsn.userId])).rows[0].notification_id;
      const list = await get('/notifications?unread=true');
      assert.ok(list.body.data.some((n) => n.id === Number(mine)));
      assert.ok(!list.body.data.some((n) => n.id === Number(theirs)));
      const res = await http('POST', '/student/notifications/read', { token: tok, body: { ids: [Number(mine), Number(theirs)] } });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.updated, 1);
      assert.equal((await sql('SELECT read_status FROM notifications WHERE notification_id = $1', [theirs])).rows[0].read_status, 'Unread');
      assert.equal((await http('POST', '/student/notifications/read', { token: tok, body: {} })).status, 400);
    });

    await t.test('status change takes effect on the next request', async () => {
      await sql("UPDATE students SET status = 'On Leave' WHERE library_id = $1", [fx.s1]);
      const el = (await get('/eligibility')).body.data;
      assert.equal(el.result, 'Not available');
      await sql("UPDATE students SET status = 'Transferred' WHERE library_id = $1", [fx.s1]);
      assert.equal((await get('/profile')).status, 401);
    });
  });
});
