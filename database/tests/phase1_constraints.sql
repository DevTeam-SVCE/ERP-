-- =============================================================================
-- Phase 1B constraint tests
-- =============================================================================
-- Run against any database the backend has bootstrapped (nullout = NUL on Windows, /dev/null elsewhere):
--   psql -U postgres -d <db> -v ON_ERROR_STOP=1 -v nullout=/dev/null -f database/tests/phase1_constraints.sql
-- Everything runs in one transaction and is ROLLED BACK. Each case is either
-- MUST SUCCEED or MUST FAIL (optionally with an expected error code / text).
-- The script prints every case and ends with an ERROR if any case misbehaved,
-- so psql exits non-zero. unified_backend/tests/db/phase1Constraints.test.js
-- runs it as part of the test suite.
-- =============================================================================
\set QUIET on
\o :nullout
BEGIN;

CREATE TEMP TABLE t_results (n SERIAL, area TEXT, name TEXT, expected TEXT, outcome TEXT, ok BOOLEAN) ON COMMIT DROP;
CREATE TEMP TABLE t_ids (k TEXT PRIMARY KEY, v TEXT) ON COMMIT DROP;

CREATE FUNCTION pg_temp.id(p_k TEXT) RETURNS BIGINT LANGUAGE sql STABLE AS $$ SELECT v::BIGINT FROM t_ids WHERE k = p_k $$;
CREATE FUNCTION pg_temp.put(p_k TEXT, p_v ANYELEMENT) RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO t_ids VALUES (p_k, p_v::TEXT) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v $$;

-- ok(area, name, sql): must succeed.  bad(area, name, sql, code_or_text): must fail.
CREATE FUNCTION pg_temp.ok(p_area TEXT, p_name TEXT, p_sql TEXT) RETURNS VOID LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO t_results (area, name, expected, outcome, ok) VALUES (p_area, p_name, 'succeed', 'succeeded', TRUE);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO t_results (area, name, expected, outcome, ok)
    VALUES (p_area, p_name, 'succeed', 'FAILED [' || SQLSTATE || '] ' || SQLERRM, FALSE);
  END;
END;
$f$;

CREATE FUNCTION pg_temp.bad(p_area TEXT, p_name TEXT, p_sql TEXT, p_expect TEXT DEFAULT NULL) RETURNS VOID
LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO t_results (area, name, expected, outcome, ok)
    VALUES (p_area, p_name, 'fail ' || COALESCE(p_expect, ''), 'SUCCEEDED (should have failed)', FALSE);
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO t_results (area, name, expected, outcome, ok)
    VALUES (p_area, p_name, 'fail ' || COALESCE(p_expect, ''), '[' || SQLSTATE || '] ' || SQLERRM,
            p_expect IS NULL OR SQLSTATE = p_expect OR SQLERRM ILIKE '%' || p_expect || '%');
  END;
END;
$f$;

-- check(area, name, boolean sql): a fact that must be true.
CREATE FUNCTION pg_temp.check(p_area TEXT, p_name TEXT, p_sql TEXT) RETURNS VOID LANGUAGE plpgsql AS $f$
DECLARE v BOOLEAN;
BEGIN
  EXECUTE 'SELECT (' || p_sql || ')::BOOLEAN' INTO v;
  INSERT INTO t_results (area, name, expected, outcome, ok)
  VALUES (p_area, p_name, 'true', COALESCE(v::TEXT, 'null'), COALESCE(v, FALSE));
EXCEPTION WHEN OTHERS THEN
  INSERT INTO t_results (area, name, expected, outcome, ok)
  VALUES (p_area, p_name, 'true', 'ERROR [' || SQLSTATE || '] ' || SQLERRM, FALSE);
END;
$f$;

-- ─── Fixtures ────────────────────────────────────────────────────────────────
-- Two test departments: TCS (the section's department) and TEC (another one).
INSERT INTO departments (department_name, department_code) VALUES
  ('Test Computer Science', 'TCS'), ('Test Electronics', 'TEC');
SELECT pg_temp.put('d_cs', department_id) FROM departments WHERE department_code = 'TCS';
SELECT pg_temp.put('d_ec', department_id) FROM departments WHERE department_code = 'TEC';
SELECT pg_temp.put('prog', MIN(program_id)) FROM programs;
SELECT pg_temp.put('sem', semester_id) FROM semesters WHERE semester_number = 3;

INSERT INTO academic_settings (academic_year, current_semester_type) VALUES ('2026-27', 'ODD')
ON CONFLICT (academic_year) DO NOTHING;
UPDATE academic_settings SET min_attendance_percent = 85, attendance_warning_percent = 80, condonation_percent = 75,
       ia_tests_counted = 2, ia_test_max_marks = 20, ia_feed_out_of = 50, ia_scaled_max = 25,
       assignment_feed_out_of = 50, assignment_scaled_max = 25, assignment_combine_method = 'sum',
       cie_max = 50, min_cie = 20, component_decimals = 2, cie_decimals = 1,
       fee_clearance_required = TRUE, max_crs_per_section = 2
 WHERE academic_year = '2026-27';

INSERT INTO sections (section_name, semester_id, department_id) VALUES
  ('TA', pg_temp.id('sem'), pg_temp.id('d_cs')), ('TB', pg_temp.id('sem'), pg_temp.id('d_cs'));
SELECT pg_temp.put('sec_a', section_id) FROM sections WHERE section_name = 'TA' AND department_id = pg_temp.id('d_cs');
SELECT pg_temp.put('sec_b', section_id) FROM sections WHERE section_name = 'TB' AND department_id = pg_temp.id('d_cs');

-- Faculty are inserted the legacy way (hash in faculty.password_hash): the
-- z_017 shim must move every hash into users.
INSERT INTO faculty (employee_id, name, email, designation, department_id, username, password_hash) VALUES
  ('T-F1',  'Subject Teacher CS', 't.f1@x.test',  'Assistant Professor', pg_temp.id('d_cs'), 't_f1',  '$2b$10$hashF1'),
  ('T-EC1', 'Subject Teacher EC', 't.ec1@x.test', 'Assistant Professor', pg_temp.id('d_ec'), 't_ec1', '$2b$10$hashEC1'),
  ('T-CT',  'Class Teacher',      't.ct@x.test',  'Associate Professor', pg_temp.id('d_cs'), 't_ct',  '$2b$10$hashCT'),
  ('T-HCS', 'HOD CS',             't.hcs@x.test', 'Professor',           pg_temp.id('d_cs'), 't_hcs', '$2b$10$hashHCS'),
  ('T-HEC', 'HOD EC',             't.hec@x.test', 'Professor',           pg_temp.id('d_ec'), 't_hec', '$2b$10$hashHEC'),
  ('T-HCS2','Next HOD CS',        't.hcs2@x.test','Professor',           pg_temp.id('d_cs'), 't_hcs2','$2b$10$hashHCS2');
SELECT pg_temp.put('f_' || lower(replace(employee_id, 'T-', '')), faculty_id) FROM faculty WHERE employee_id LIKE 'T-%';
SELECT pg_temp.put('u_' || lower(replace(f.employee_id, 'T-', '')), u.user_id)
  FROM faculty f JOIN users u ON u.faculty_id = f.faculty_id WHERE f.employee_id LIKE 'T-%';

INSERT INTO users (username, email, password_hash) VALUES
  ('t_dean1', 't.dean1@x.test', '!'), ('t_dean2', 't.dean2@x.test', '!'),
  ('t_parent', 't.parent@x.test', '!'), ('t_md', 't.md@x.test', '!');
SELECT pg_temp.put(username, user_id) FROM users WHERE username IN ('t_dean1','t_dean2','t_parent','t_md');

INSERT INTO students (library_id, usn, name, gender, program_id, department_id, semester_id, section_id, academic_year)
SELECT 'T-S' || g, CASE WHEN g = 4 THEN NULL ELSE 'TUSN' || g END, 'Test Student ' || g, 'Female',
       pg_temp.id('prog'), pg_temp.id('d_cs'), pg_temp.id('sem'), pg_temp.id('sec_a'), '2026-27'
  FROM generate_series(1, 4) g;
INSERT INTO users (username, email, password_hash, student_id)
SELECT 't_s' || g, 't.s' || g || '@x.test', '!', 'T-S' || g FROM generate_series(1, 3) g;
SELECT pg_temp.put('u_s1', user_id) FROM users WHERE username = 't_s1';

INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id) VALUES
  ('TCS301', 'Test Subject CS', pg_temp.id('prog'), pg_temp.id('sem'), pg_temp.id('d_cs')),
  ('TCS302', 'Test Subject EC-taught', pg_temp.id('prog'), pg_temp.id('sem'), pg_temp.id('d_cs'));

-- class_teacher_assignments drives user_roles(class_teacher) and classes.class_teacher_id
INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year)
VALUES (pg_temp.id('f_ct'), pg_temp.id('sec_a'), '2026-27');

INSERT INTO classes (semester_id, section_id, subject_id, faculty_id, academic_year, class_teacher_id)
SELECT pg_temp.id('sem'), pg_temp.id('sec_a'), s.subject_id,
       CASE s.subject_code WHEN 'TCS301' THEN pg_temp.id('f_f1') ELSE pg_temp.id('f_ec1') END, '2026-27',
       pg_temp.id('f_hcs')                         -- ignored: the cache is filled from the CTA
  FROM subjects s WHERE s.subject_code IN ('TCS301','TCS302');
SELECT pg_temp.put('c_cs', class_id) FROM classes c JOIN subjects s USING (subject_id) WHERE s.subject_code = 'TCS301';
SELECT pg_temp.put('c_ec', class_id) FROM classes c JOIN subjects s USING (subject_id) WHERE s.subject_code = 'TCS302';

-- ─── 1. Identity / logins (D1) ───────────────────────────────────────────────
SELECT pg_temp.check('auth', 'every test faculty has exactly one users row',
  $$(SELECT COUNT(*) FROM faculty f JOIN users u ON u.faculty_id = f.faculty_id WHERE f.employee_id LIKE 'T-%') = 6$$);
SELECT pg_temp.check('auth', 'faculty hash copied unchanged into users',
  $$(SELECT password_hash FROM users WHERE user_id = pg_temp.id('u_f1')) = '$2b$10$hashF1'$$);
SELECT pg_temp.check('auth', 'faculty.password_hash is NULL at rest',
  $$NOT EXISTS (SELECT 1 FROM faculty WHERE employee_id LIKE 'T-%' AND password_hash IS NOT NULL)$$);
SELECT pg_temp.ok('auth', 'legacy password change on faculty is moved into users',
  $$UPDATE faculty SET password_hash = '$2b$10$newF1' WHERE faculty_id = pg_temp.id('f_f1')$$);
SELECT pg_temp.check('auth', '... users has the new hash, faculty is NULL again',
  $$(SELECT password_hash FROM users WHERE user_id = pg_temp.id('u_f1')) = '$2b$10$newF1'
    AND (SELECT password_hash FROM faculty WHERE faculty_id = pg_temp.id('f_f1')) IS NULL$$);
SELECT pg_temp.ok('auth', 'faculty username change is mirrored to users',
  $$UPDATE faculty SET username = 't_f1_renamed' WHERE faculty_id = pg_temp.id('f_f1')$$);
SELECT pg_temp.check('auth', '... users.username follows',
  $$(SELECT username FROM users WHERE user_id = pg_temp.id('u_f1')) = 't_f1_renamed'$$);
SELECT pg_temp.bad('auth', 'second login for the same faculty', $$
  INSERT INTO users (username, email, password_hash, faculty_id)
  VALUES ('t_dup', 't.dup@x.test', '!', pg_temp.id('f_f1'))$$, 'uq_users_faculty_id');
SELECT pg_temp.bad('auth', 'one login linked to a faculty AND a student', $$
  UPDATE users SET student_id = 'T-S4' WHERE user_id = pg_temp.id('u_f1')$$, 'chk_users_one_person');
SELECT pg_temp.ok('auth', 'parent row insert (password ignored)', $$
  INSERT INTO parents (name, email, password_hash, user_id) VALUES ('Test Parent', 't.parent@x.test', 'secret', pg_temp.id('t_parent'))$$);
SELECT pg_temp.check('auth', 'parents.password_hash stays NULL',
  $$(SELECT password_hash FROM parents WHERE email = 't.parent@x.test') IS NULL$$);
SELECT pg_temp.bad('auth', 'parent login re-linked as a student login', $$
  UPDATE users SET student_id = 'T-S4' WHERE user_id = pg_temp.id('t_parent')$$, 'EVAL1');

-- ─── 2. Roles (F1, F2) ───────────────────────────────────────────────────────
SELECT pg_temp.ok('roles', 'grant dean to user 1',
  $$SELECT fn_set_user_role(pg_temp.id('t_dean1'), 'dean', NULL, NULL, NULL, TRUE)$$);
SELECT pg_temp.bad('roles', 'a second active dean', $$
  INSERT INTO user_roles (user_id, role_id) SELECT pg_temp.id('t_dean2'), role_id FROM roles WHERE role_name = 'dean'$$,
  'uq_user_roles_exclusive');
SELECT pg_temp.bad('roles', 'a second active principal', $$
  SELECT fn_set_user_role(pg_temp.id('t_dean1'), 'principal', NULL, NULL, NULL, TRUE),
         fn_set_user_role(pg_temp.id('t_dean2'), 'principal', NULL, NULL, NULL, TRUE)$$, 'uq_user_roles_exclusive');
SELECT pg_temp.bad('roles', 'a second active MD', $$
  SELECT fn_set_user_role(pg_temp.id('t_md'), 'md', NULL, NULL, NULL, TRUE),
         fn_set_user_role(pg_temp.id('t_dean2'), 'md', NULL, NULL, NULL, TRUE)$$, 'uq_user_roles_exclusive');
SELECT pg_temp.ok('roles', 'dean handover: revoke old, grant new', $$
  SELECT fn_set_user_role(pg_temp.id('t_dean1'), 'dean', NULL, NULL, NULL, FALSE),
         fn_set_user_role(pg_temp.id('t_dean2'), 'dean', NULL, NULL, NULL, TRUE)$$);
SELECT pg_temp.check('roles', '... exactly one active dean, and it is the new one',
  $$(SELECT array_agg(ur.user_id) FROM user_roles ur JOIN roles r USING (role_id)
      WHERE r.role_name = 'dean' AND ur.is_active) = ARRAY[pg_temp.id('t_dean2')]$$);
SELECT pg_temp.ok('roles', 're-grant a revoked role reactivates the same row', $$
  SELECT fn_set_user_role(pg_temp.id('t_dean2'), 'dean', NULL, NULL, NULL, FALSE),
         fn_set_user_role(pg_temp.id('t_dean1'), 'dean', NULL, NULL, NULL, TRUE)$$);
SELECT pg_temp.check('roles', '... one user_roles row per user/role/scope; history kept',
  $$(SELECT COUNT(*) FROM user_roles ur JOIN roles r USING (role_id)
      WHERE r.role_name = 'dean' AND ur.user_id = pg_temp.id('t_dean1')) = 1
    AND (SELECT COUNT(*) FROM user_role_history WHERE user_id = pg_temp.id('t_dean1') AND role_name = 'dean') = 3$$);
SELECT pg_temp.ok('roles', 'grant HOD of TCS (user_roles)', $$
  SELECT fn_set_user_role(pg_temp.id('u_hcs'), 'hod', pg_temp.id('d_cs'), NULL, NULL, TRUE),
         fn_set_user_role(pg_temp.id('u_hec'), 'hod', pg_temp.id('d_ec'), NULL, NULL, TRUE)$$);
SELECT pg_temp.bad('roles', 'a second active HOD of the same department', $$
  SELECT fn_set_user_role(pg_temp.id('u_hcs2'), 'hod', pg_temp.id('d_cs'), NULL, NULL, TRUE)$$, 'uq_user_roles_exclusive');
SELECT pg_temp.bad('roles', 'duplicate role row with NULL section scope', $$
  INSERT INTO user_roles (user_id, role_id, scope_department_id)
  SELECT pg_temp.id('u_f1'), role_id, pg_temp.id('d_cs') FROM roles WHERE role_name = 'mentor';
  INSERT INTO user_roles (user_id, role_id, scope_department_id, is_active)
  SELECT pg_temp.id('u_f1'), role_id, pg_temp.id('d_cs'), FALSE FROM roles WHERE role_name = 'mentor'$$, 'uq_user_roles_scope');
SELECT pg_temp.check('roles', 'caches follow user_roles: faculty.is_hod and departments.hod_faculty_id',
  $$(SELECT is_hod FROM faculty WHERE faculty_id = pg_temp.id('f_hcs'))
    AND (SELECT hod_faculty_id FROM departments WHERE department_id = pg_temp.id('d_cs')) = pg_temp.id('f_hcs')$$);
SELECT pg_temp.ok('roles', 'grant two coordinator roles', $$
  SELECT fn_set_user_role(pg_temp.id('u_f1'), 'timetable_coordinator', pg_temp.id('d_cs'), NULL, NULL, TRUE),
         fn_set_user_role(pg_temp.id('u_f1'), 'exam_coordinator', pg_temp.id('d_cs'), NULL, NULL, TRUE)$$);
SELECT pg_temp.check('roles', 'coordinator_roles cache rebuilt (upper-case slugs)',
  $$(SELECT coordinator_roles FROM faculty WHERE faculty_id = pg_temp.id('f_f1')) = 'EXAM_COORDINATOR,TIMETABLE_COORDINATOR'$$);
SELECT pg_temp.bad('roles', 'app writes faculty.is_hod directly', $$
  UPDATE faculty SET is_hod = TRUE WHERE faculty_id = pg_temp.id('f_f1')$$, 'EPR03');
SELECT pg_temp.bad('roles', 'app writes faculty.coordinator_roles directly', $$
  UPDATE faculty SET coordinator_roles = 'EXAM_COORDINATOR' WHERE faculty_id = pg_temp.id('f_ct')$$, 'EPR03');
SELECT pg_temp.bad('roles', 'app writes departments.hod_faculty_id directly', $$
  UPDATE departments SET hod_faculty_id = pg_temp.id('f_f1') WHERE department_id = pg_temp.id('d_cs')$$, 'EPR03');
SELECT pg_temp.bad('roles', 'app writes classes.class_teacher_id directly', $$
  UPDATE classes SET class_teacher_id = pg_temp.id('f_f1') WHERE class_id = pg_temp.id('c_cs')$$, 'EPR03');
SELECT pg_temp.bad('roles', 'app writes students.is_cr directly', $$
  UPDATE students SET is_cr = TRUE WHERE library_id = 'T-S3'$$, 'EPR03');
SELECT pg_temp.check('roles', 'class_teacher_id cache comes from the assignment, not the INSERT value',
  $$(SELECT bool_and(class_teacher_id = pg_temp.id('f_ct')) FROM classes WHERE section_id = pg_temp.id('sec_a'))$$);
SELECT pg_temp.check('roles', 'class teacher holds user_roles(class_teacher, section, year)',
  $$EXISTS (SELECT 1 FROM user_roles ur JOIN roles r USING (role_id) WHERE r.role_name = 'class_teacher'
             AND ur.user_id = pg_temp.id('u_ct') AND ur.scope_section_id = pg_temp.id('sec_a') AND ur.is_active)$$);
SELECT pg_temp.bad('roles', 'two active class teachers for one section/year', $$
  INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year)
  VALUES (pg_temp.id('f_f1'), pg_temp.id('sec_a'), '2026-27')$$, 'uq_cta_active_section_year');

-- ─── 3. CR limit (F4) ────────────────────────────────────────────────────────
SELECT pg_temp.ok('cr', 'first CR', $$
  INSERT INTO cr_assignments (student_id, section_id, academic_year) VALUES ('T-S1', pg_temp.id('sec_a'), '2026-27')$$);
SELECT pg_temp.ok('cr', 'second CR (up to 2 allowed)', $$
  INSERT INTO cr_assignments (student_id, section_id, academic_year) VALUES ('T-S2', pg_temp.id('sec_a'), '2026-27')$$);
SELECT pg_temp.bad('cr', 'third active CR', $$
  INSERT INTO cr_assignments (student_id, section_id, academic_year) VALUES ('T-S3', pg_temp.id('sec_a'), '2026-27')$$, 'ELIM1');
SELECT pg_temp.bad('cr', 'CR not enrolled in the section', $$
  INSERT INTO cr_assignments (student_id, section_id, academic_year) VALUES ('T-S3', pg_temp.id('sec_b'), '2026-27')$$,
  'not enrolled');
SELECT pg_temp.check('cr', 'is_cr cache and user_roles(cr) follow the assignment',
  $$(SELECT is_cr FROM students WHERE library_id = 'T-S1')
    AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r USING (role_id)
                 WHERE r.role_name = 'cr' AND ur.user_id = pg_temp.id('u_s1') AND ur.is_active)$$);
SELECT pg_temp.ok('cr', 'deactivate one CR, then appoint another', $$
  UPDATE cr_assignments SET is_active = FALSE, end_date = CURRENT_DATE WHERE student_id = 'T-S2';
  INSERT INTO cr_assignments (student_id, section_id, academic_year) VALUES ('T-S3', pg_temp.id('sec_a'), '2026-27')$$);
SELECT pg_temp.check('cr', 'deactivated CR loses the cache flag',
  $$NOT (SELECT is_cr FROM students WHERE library_id = 'T-S2')$$);

-- ─── 4. Settings and marks validation (F6, D6) ───────────────────────────────
SELECT pg_temp.bad('settings', 'CIE parts that do not add up to cie_max', $$
  UPDATE academic_settings SET ia_scaled_max = 30 WHERE academic_year = '2026-27'$$, 'chk_academic_settings_rules');
SELECT pg_temp.bad('settings', 'condonation above min attendance', $$
  UPDATE academic_settings SET condonation_percent = 90 WHERE academic_year = '2026-27'$$, 'chk_academic_settings_rules');
SELECT pg_temp.bad('settings', 'IA mark above ia_test_max_marks', $$
  INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ('T-S1', pg_temp.id('c_cs'), 21, 10)$$, 'EVAL1');

-- ─── 5. Attendance per period (D4) ───────────────────────────────────────────
SELECT pg_temp.ok('attendance', 'two periods of the same class on one day (lab)', $$
  INSERT INTO attendance (student_id, class_id, attendance_date, period, status) VALUES
    ('T-S1', pg_temp.id('c_cs'), DATE '2026-08-03', 3, 'Present'),
    ('T-S1', pg_temp.id('c_cs'), DATE '2026-08-03', 4, 'Present')$$);
SELECT pg_temp.bad('attendance', 'same period recorded twice', $$
  INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
  VALUES ('T-S1', pg_temp.id('c_cs'), DATE '2026-08-03', 3, 'Absent')$$, 'uq_attendance_student_class_date_period');
SELECT pg_temp.bad('attendance', 'period outside 1..8', $$
  INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
  VALUES ('T-S1', pg_temp.id('c_cs'), DATE '2026-08-03', 9, 'Absent')$$, 'chk_attendance_period');
SELECT pg_temp.bad('attendance', 'attendance without a period', $$
  INSERT INTO attendance (student_id, class_id, attendance_date, status)
  VALUES ('T-S2', pg_temp.id('c_cs'), DATE '2026-08-04', 'Absent')$$, '23502');

-- Attendance for the whole section: 20 periods per class. S1..S3 attend 18 (90%),
-- S4 attends 14 (70% → shortage).
INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
SELECT st.library_id, c.class_id, DATE '2026-08-10' + (p / 4), 1 + (p % 4),
       CASE WHEN st.library_id = 'T-S4' AND p >= 14 THEN 'Absent'
            WHEN st.library_id <> 'T-S4' AND p >= 18 THEN 'Absent' ELSE 'Present' END
  FROM students st CROSS JOIN (VALUES (pg_temp.id('c_cs')), (pg_temp.id('c_ec'))) c(class_id)
 CROSS JOIN generate_series(0, 19) p
 WHERE st.section_id = pg_temp.id('sec_a');
SELECT pg_temp.check('attendance', 'live % = periods attended / periods conducted (S1, CS class: 20/22 = 90.91)',
  $$(SELECT attendance_percent FROM v_attendance_period_summary
      WHERE class_id = pg_temp.id('c_cs') AND student_id = 'T-S1') = 90.91$$);

-- ─── 6. IA workflow and locks (F7) ───────────────────────────────────────────
INSERT INTO ia_marks (student_id, class_id, ia1, ia2)
SELECT st.library_id, pg_temp.id('c_cs'), 18, 16 FROM students st WHERE st.section_id = pg_temp.id('sec_a') AND st.library_id <> 'T-S4';
INSERT INTO assignments (class_id, title, marks, status) VALUES (pg_temp.id('c_cs'), 'A1', 10, 'Graded');
INSERT INTO assignment_submissions (assignment_id, student_id, marks)
SELECT a.assignment_id, st.library_id, CASE WHEN st.library_id = 'T-S4' THEN 1 ELSE 8 END FROM assignments a, students st
 WHERE a.class_id = pg_temp.id('c_cs') AND st.section_id = pg_temp.id('sec_a');

SELECT pg_temp.bad('ia', 'submit with a student''s IA marks missing', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_cs'), pg_temp.id('u_f1'))$$, 'missing');
SELECT pg_temp.ok('ia', 'enter the missing marks', $$
  INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ('T-S4', pg_temp.id('c_cs'), 6, 4)$$);
SELECT pg_temp.bad('ia', 'someone other than the subject teacher submits', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_cs'), pg_temp.id('u_ct'))$$, 'EPR03');
SELECT pg_temp.ok('ia', 'subject teacher submits to the class teacher', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_cs'), pg_temp.id('u_f1'))$$);
SELECT pg_temp.check('ia', 'class teacher was notified',
  $$EXISTS (SELECT 1 FROM notifications WHERE user_id = pg_temp.id('u_ct') AND title LIKE 'IA marks%submitted')$$);
SELECT pg_temp.bad('ia', 'edit marks while with the class teacher (direct SQL)', $$
  UPDATE ia_marks SET ia1 = 20 WHERE student_id = 'T-S1' AND class_id = pg_temp.id('c_cs')$$, 'EL423');
SELECT pg_temp.bad('ia', 'edit assignment marks while submitted', $$
  UPDATE assignment_submissions SET marks = 10 WHERE student_id = 'T-S1'$$, 'EL423');
SELECT pg_temp.bad('ia', 'forward before every subject is submitted', $$
  SELECT fn_wf_forward_section('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct'))$$, 'TCS302');
INSERT INTO ia_marks (student_id, class_id, ia1, ia2)
SELECT st.library_id, pg_temp.id('c_ec'), 15, 15 FROM students st WHERE st.section_id = pg_temp.id('sec_a');
INSERT INTO assignments (class_id, title, marks, status) VALUES (pg_temp.id('c_ec'), 'A1', 10, 'Graded');
INSERT INTO assignment_submissions (assignment_id, student_id, marks)
SELECT a.assignment_id, st.library_id, CASE WHEN st.library_id = 'T-S4' THEN 1 ELSE 8 END FROM assignments a, students st
 WHERE a.class_id = pg_temp.id('c_ec') AND st.section_id = pg_temp.id('sec_a');
SELECT pg_temp.ok('ia', 'ECE teacher submits the CSE-section subject', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ec1'))$$);
SELECT pg_temp.bad('ia', 'class teacher returns without remarks', $$
  SELECT fn_wf_return_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ct'), '  ')$$, 'EVAL1');
SELECT pg_temp.bad('ia', 'a non-class-teacher returns a subject', $$
  SELECT fn_wf_return_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_f1'), 'please fix')$$, 'EPR03');
SELECT pg_temp.ok('ia', 'class teacher returns one subject with remarks', $$
  SELECT fn_wf_return_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ct'), 'IA2 total looks wrong')$$);
SELECT pg_temp.ok('ia', 'returned subject is editable again', $$
  UPDATE ia_marks SET ia2 = 14 WHERE class_id = pg_temp.id('c_ec')$$);
SELECT pg_temp.ok('ia', 'teacher resubmits', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ec1'), 'fixed')$$);
SELECT pg_temp.bad('ia', 'a subject teacher forwards the section', $$
  SELECT fn_wf_forward_section('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_f1'))$$, 'EPR03');
SELECT pg_temp.ok('ia', 'class teacher forwards the section', $$
  SELECT fn_wf_forward_section('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct'), 'all subjects checked')$$);
SELECT pg_temp.check('ia', 'routed to the HOD of the SECTION''s department, not the ECE teacher''s',
  $$(SELECT hod_user_id FROM section_workflows WHERE kind = 'IA' AND section_id = pg_temp.id('sec_a')) = pg_temp.id('u_hcs')
    AND EXISTS (SELECT 1 FROM notifications WHERE user_id = pg_temp.id('u_hcs') AND title LIKE '%awaiting your approval')$$);
SELECT pg_temp.bad('ia', 'ECE HOD tries to approve a CSE section', $$
  SELECT fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hec'), 'approve')$$, 'EPR03');
SELECT pg_temp.bad('ia', 'edit marks while with the HOD', $$
  UPDATE ia_marks SET ia1 = 1 WHERE class_id = pg_temp.id('c_ec')$$, 'EL423');
SELECT pg_temp.check('ia', 'nothing in exam_feed before approval',
  $$NOT EXISTS (SELECT 1 FROM exam_feed.v_final_ia_marks WHERE subject_code IN ('TCS301','TCS302'))$$);
SELECT pg_temp.bad('ia', 'HOD returns without remarks', $$
  SELECT fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'return', '')$$, 'EVAL1');
SELECT pg_temp.ok('ia', 'HOD approves', $$
  SELECT fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'approve', 'ok')$$);
SELECT pg_temp.bad('ia', 'UPDATE locked IA marks', $$
  UPDATE ia_marks SET ia1 = 20 WHERE student_id = 'T-S1' AND class_id = pg_temp.id('c_cs')$$, 'EL423');
SELECT pg_temp.bad('ia', 'DELETE locked IA marks', $$
  DELETE FROM ia_marks WHERE class_id = pg_temp.id('c_cs')$$, 'EL423');
SELECT pg_temp.bad('ia', 'INSERT IA marks into a locked class', $$
  INSERT INTO ia_marks (student_id, class_id, ia1, ia2) VALUES ('T-S9', pg_temp.id('c_ec'), 1, 1)$$, 'EL423');
SELECT pg_temp.bad('ia', 'DELETE one student''s marks in a locked class', $$
  DELETE FROM ia_marks WHERE student_id = 'T-S4' AND class_id = pg_temp.id('c_ec')$$, 'EL423');
SELECT pg_temp.bad('ia', 'add an assignment to a locked class', $$
  INSERT INTO assignments (class_id, title, marks, status) VALUES (pg_temp.id('c_cs'), 'late', 10, 'Graded')$$, 'EL423');
SELECT pg_temp.bad('ia', 'unlock by editing the workflow status directly', $$
  UPDATE class_workflows SET status = 'draft' WHERE class_id = pg_temp.id('c_cs')$$, 'EPR03');
SELECT pg_temp.bad('ia', 'rewrite workflow history', $$
  DELETE FROM academic_workflow_history WHERE kind = 'IA'$$, 'EPR03');
SELECT pg_temp.check('ia', 'CIE computed from settings (S1: IA 18+16 → 42.50/50 → 21.3; assignment 8/10 → 40.00 → 20.0; CIE 41.3)',
  $$(SELECT (ia_marks, ia_scaled, assignment_marks, assignment_scaled, cie) = (42.50::NUMERIC, 21.3::NUMERIC, 40.00::NUMERIC, 20.0::NUMERIC, 41.3::NUMERIC)
       FROM exam_feed.v_final_ia_marks WHERE library_id = 'T-S1' AND subject_code = 'TCS301')$$);
SELECT pg_temp.check('ia', 'IA3 ignored and never divided by 3 (ia_tests_counted = 2)',
  $$(SELECT tests_total FROM v_cie_marks WHERE student_id = 'T-S1' AND class_id = pg_temp.id('c_cs')) = 34$$);
SELECT pg_temp.bad('ia', 'reopen with a reason under 10 characters', $$
  SELECT fn_wf_reopen('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'typo')$$, 'EVAL1');
SELECT pg_temp.bad('ia', 'class teacher tries to reopen', $$
  SELECT fn_wf_reopen('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct'), 'reason long enough')$$, 'EPR03');
SELECT pg_temp.ok('ia', 'HOD reopens with a reason', $$
  SELECT fn_wf_reopen('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'Re-evaluation of IA2 approved')$$);
SELECT pg_temp.ok('ia', 'marks editable after reopen', $$
  UPDATE ia_marks SET ia2 = 17 WHERE student_id = 'T-S1' AND class_id = pg_temp.id('c_cs')$$);
SELECT pg_temp.check('ia', 'reopened section is gone from exam_feed',
  $$NOT EXISTS (SELECT 1 FROM exam_feed.v_final_ia_marks WHERE subject_code IN ('TCS301','TCS302'))$$);
SELECT pg_temp.ok('ia', 'resubmit both, forward, approve again', $$
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_cs'), pg_temp.id('u_f1')),
         fn_wf_submit_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ec1')),
         fn_wf_forward_section('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct')),
         fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'approve')$$);
SELECT pg_temp.check('ia', 'one history row per step (11 steps so far)',
  $$(SELECT COUNT(*) FROM academic_workflow_history h JOIN section_workflows sw USING (section_workflow_id)
      WHERE sw.kind = 'IA' AND sw.section_id = pg_temp.id('sec_a')) = 11$$);
SELECT pg_temp.ok('ia', 'HOD handover: the new HOD can act on the department''s sections', $$
  SELECT fn_set_user_role(pg_temp.id('u_hcs'), 'hod', pg_temp.id('d_cs'), NULL, NULL, FALSE),
         fn_set_user_role(pg_temp.id('u_hcs2'), 'hod', pg_temp.id('d_cs'), NULL, NULL, TRUE),
         fn_wf_reopen('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs2'), 'New HOD re-checking IA');
  SELECT fn_wf_submit_class('IA', pg_temp.id('c_cs'), pg_temp.id('u_f1')),
         fn_wf_submit_class('IA', pg_temp.id('c_ec'), pg_temp.id('u_ec1')),
         fn_wf_forward_section('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct'))$$);
SELECT pg_temp.bad('ia', '... and the old HOD no longer can', $$
  SELECT fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs'), 'approve')$$, 'EPR03');
SELECT pg_temp.ok('ia', 'new HOD approves', $$
  SELECT fn_wf_hod_decide('IA', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs2'), 'approve')$$);

-- ─── 7. Attendance finalisation (F8) ─────────────────────────────────────────
SELECT pg_temp.ok('att-final', 'both teachers submit attendance; class teacher forwards; HOD approves', $$
  SELECT fn_wf_submit_class('ATTENDANCE', pg_temp.id('c_cs'), pg_temp.id('u_f1')),
         fn_wf_submit_class('ATTENDANCE', pg_temp.id('c_ec'), pg_temp.id('u_ec1')),
         fn_wf_forward_section('ATTENDANCE', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_ct')),
         fn_wf_hod_decide('ATTENDANCE', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs2'), 'approve')$$);
SELECT pg_temp.bad('att-final', 'mark attendance in a finalised class', $$
  INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
  VALUES ('T-S1', pg_temp.id('c_cs'), DATE '2026-11-02', 1, 'Present')$$, 'EL423');
SELECT pg_temp.bad('att-final', 'change a finalised attendance row', $$
  UPDATE attendance SET status = 'Present' WHERE student_id = 'T-S4' AND class_id = pg_temp.id('c_cs')$$, 'EL423');
SELECT pg_temp.bad('att-final', 'edit the frozen summary', $$
  UPDATE attendance_final_summary SET periods_attended = 22 WHERE student_id = 'T-S4'$$, 'EPR03');
SELECT pg_temp.check('att-final', 'frozen % in exam_feed (S1 CS 20/22 = 90.91; S4 CS 14/22 = 63.64, EC 14/20 = 70.00)',
  $$(SELECT attendance_pct FROM exam_feed.v_attendance_summary WHERE library_id = 'T-S1' AND subject_code = 'TCS301') = 90.91
    AND (SELECT attendance_pct FROM exam_feed.v_attendance_summary WHERE library_id = 'T-S4' AND subject_code = 'TCS301') = 63.64
    AND (SELECT attendance_pct FROM exam_feed.v_attendance_summary WHERE library_id = 'T-S4' AND subject_code = 'TCS302') = 70.00$$);

-- ─── 8. Fees (F9) ────────────────────────────────────────────────────────────
INSERT INTO fee_structures (academic_year, program_id, fee_category, amount)
VALUES ('2026-27', pg_temp.id('prog'), 'Academic', 100000), ('2026-27', pg_temp.id('prog'), 'Examination', 2000)
ON CONFLICT DO NOTHING;
INSERT INTO student_fee_demands (student_id, fee_structure_id, academic_year, fee_category, amount)
SELECT st.library_id, fs.fee_structure_id, '2026-27', fs.fee_category, fs.amount
  FROM students st CROSS JOIN fee_structures fs
 WHERE st.section_id = pg_temp.id('sec_a') AND fs.academic_year = '2026-27' AND fs.program_id = pg_temp.id('prog')
   AND fs.fee_category IN ('Academic','Examination');
SELECT pg_temp.put('dem_s1_acad', demand_id) FROM student_fee_demands WHERE student_id = 'T-S1' AND fee_category = 'Academic';
SELECT pg_temp.put('dem_s1_exam', demand_id) FROM student_fee_demands WHERE student_id = 'T-S1' AND fee_category = 'Examination';
SELECT pg_temp.put('dem_s2_acad', demand_id) FROM student_fee_demands WHERE student_id = 'T-S2' AND fee_category = 'Academic';

INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status, gateway, gateway_order_id, receipt_number)
VALUES ('T-S1', 102000, 'Online', 'pending', 'razorpay', 'order_T1', 'TR-0001');
SELECT pg_temp.put('pay1', payment_id) FROM fee_payments WHERE gateway_order_id = 'order_T1';

SELECT pg_temp.bad('fees', 'set a demand''s paid_amount directly', $$
  UPDATE student_fee_demands SET paid_amount = 100000 WHERE demand_id = pg_temp.id('dem_s1_acad')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'allocate a payment that is still pending', $$
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount) VALUES (pg_temp.id('pay1'), pg_temp.id('dem_s1_acad'), 100)$$, 'EFN01');
SELECT pg_temp.ok('fees', 'gateway confirms: pending → completed, payment id set once', $$
  UPDATE fee_payments SET status = 'completed', gateway_payment_id = 'pay_T1' WHERE payment_id = pg_temp.id('pay1')$$);
SELECT pg_temp.bad('fees', 'change the amount of a payment', $$
  UPDATE fee_payments SET amount_paid = 1 WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'delete a payment', $$
  DELETE FROM fee_payments WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'move a completed payment back to pending', $$
  UPDATE fee_payments SET status = 'pending' WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'change the gateway payment id once set', $$
  UPDATE fee_payments SET gateway_payment_id = 'pay_other' WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'second payment with the same gateway order id (duplicate webhook)', $$
  INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status, gateway, gateway_order_id)
  VALUES ('T-S1', 102000, 'Online', 'pending', 'razorpay', 'order_T1')$$, 'uq_fee_payments_gateway_order');
SELECT pg_temp.bad('fees', 'duplicate receipt number', $$
  INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status, receipt_number)
  VALUES ('T-S2', 10, 'Cash', 'completed', 'TR-0001')$$, 'uq_fee_payments_receipt_number');
SELECT pg_temp.ok('fees', 'allocate to both of the student''s demands', $$
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount) VALUES
    (pg_temp.id('pay1'), pg_temp.id('dem_s1_acad'), 100000), (pg_temp.id('pay1'), pg_temp.id('dem_s1_exam'), 2000)$$);
SELECT pg_temp.check('fees', 'demand status maintained by the DB (paid)',
  $$(SELECT status FROM student_fee_demands WHERE demand_id = pg_temp.id('dem_s1_acad')) = 'paid'$$);
SELECT pg_temp.bad('fees', 'allocate to another student''s demand', $$
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount) VALUES (pg_temp.id('pay1'), pg_temp.id('dem_s2_acad'), 1)$$, 'different students');
SELECT pg_temp.bad('fees', 'over-allocate a payment', $$
  INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status) VALUES ('T-S2', 500, 'Cash', 'completed');
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount)
  SELECT payment_id, pg_temp.id('dem_s2_acad'), 600 FROM fee_payments WHERE student_id = 'T-S2' AND amount_paid = 500$$, 'over-allocation');
SELECT pg_temp.bad('fees', 'over-allocate a demand', $$
  INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status) VALUES ('T-S2', 200000, 'NEFT', 'completed');
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount)
  SELECT payment_id, pg_temp.id('dem_s2_acad'), 150000 FROM fee_payments WHERE student_id = 'T-S2' AND amount_paid = 200000$$, 'over-allocation');
SELECT pg_temp.bad('fees', 'edit an allocation', $$
  UPDATE fee_payment_allocations SET amount = 1 WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'delete an allocation', $$
  DELETE FROM fee_payment_allocations WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.ok('fees', 'issue a receipt (frozen snapshot)', $$
  INSERT INTO fee_receipts (payment_id, receipt_number, snapshot)
  VALUES (pg_temp.id('pay1'), 'TR-0001', '{"amount":"102000.00"}')$$);
SELECT pg_temp.bad('fees', 'edit a receipt', $$
  UPDATE fee_receipts SET snapshot = '{}' WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.ok('fees', 'partial refund against the exam demand', $$
  INSERT INTO fee_refunds (payment_id, demand_id, amount, reason, status)
  VALUES (pg_temp.id('pay1'), pg_temp.id('dem_s1_exam'), 500, 'Exam fee revised', 'processed')$$);
SELECT pg_temp.check('fees', 'refund reduces the demand''s paid amount (2000 → 1500, partially paid)',
  $$(SELECT (paid_amount, status) = (1500::NUMERIC, 'partially_paid') FROM student_fee_demands WHERE demand_id = pg_temp.id('dem_s1_exam'))$$);
SELECT pg_temp.bad('fees', 'refund more than was allocated to the demand', $$
  INSERT INTO fee_refunds (payment_id, demand_id, amount, reason) VALUES (pg_temp.id('pay1'), pg_temp.id('dem_s1_exam'), 1600, 'too much refund')$$, 'over-refund');
SELECT pg_temp.bad('fees', 'refund more than the payment', $$
  INSERT INTO fee_refunds (payment_id, amount, reason) VALUES (pg_temp.id('pay1'), 101501, 'too much refund')$$, 'over-refund');
SELECT pg_temp.bad('fees', 'delete a refund', $$
  DELETE FROM fee_refunds WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.bad('fees', 'change a refund amount', $$
  UPDATE fee_refunds SET amount = 1 WHERE payment_id = pg_temp.id('pay1')$$, 'EFN01');
SELECT pg_temp.ok('fees', 'concession via adjustment', $$
  INSERT INTO fee_adjustments (demand_id, kind, amount, reason) VALUES (pg_temp.id('dem_s2_acad'), 'concession', 25000, 'Merit scholarship')$$);
SELECT pg_temp.check('fees', 'net amount recomputed (100000 - 25000 = 75000)',
  $$(SELECT net_amount FROM student_fee_demands WHERE demand_id = pg_temp.id('dem_s2_acad')) = 75000$$);
SELECT pg_temp.bad('fees', 'concession larger than the fee', $$
  INSERT INTO fee_adjustments (demand_id, kind, amount, reason) VALUES (pg_temp.id('dem_s2_acad'), 'waiver', 80000, 'too generous')$$, 'EFN01');
SELECT pg_temp.ok('fees', 'pay the remaining exam balance so S1 is cleared', $$
  INSERT INTO fee_payments (student_id, amount_paid, payment_mode, status) VALUES ('T-S1', 500, 'Cash', 'completed');
  INSERT INTO fee_payment_allocations (payment_id, demand_id, amount)
  SELECT payment_id, pg_temp.id('dem_s1_exam'), 500 FROM fee_payments WHERE student_id = 'T-S1' AND amount_paid = 500$$);

-- ─── 9. Exam feed eligibility (F14) ──────────────────────────────────────────
SELECT pg_temp.check('exam_feed', 'S1: approved IA, finalised attendance, fees cleared → Eligible',
  $$(SELECT result FROM exam_feed.v_exam_eligibility WHERE library_id = 'T-S1' AND academic_year = '2026-27') = 'Eligible'$$);
SELECT pg_temp.check('exam_feed', 'S4: CIE and attendance shortage, no USN → Not Eligible with reasons',
  $$(SELECT result = 'Not Eligible'
            AND 'USN not assigned' = ANY (reasons)
            AND EXISTS (SELECT 1 FROM unnest(reasons) r WHERE r LIKE 'CIE below 20/50 in %')
            AND EXISTS (SELECT 1 FROM unnest(reasons) r WHERE r LIKE 'Attendance below 75% in %')
       FROM exam_feed.v_exam_eligibility WHERE library_id = 'T-S4' AND academic_year = '2026-27')$$);
SELECT pg_temp.check('exam_feed', 'S2: academic balance with fee clearance required → Not Eligible',
  $$(SELECT result FROM exam_feed.v_exam_eligibility WHERE library_id = 'T-S2' AND academic_year = '2026-27') = 'Not Eligible'$$);
SELECT pg_temp.ok('exam_feed', 'HOD reopens attendance', $$
  SELECT fn_wf_reopen('ATTENDANCE', pg_temp.id('sec_a'), '2026-27', pg_temp.id('u_hcs2'), 'Medical leave condonation')$$);
SELECT pg_temp.check('exam_feed', 'reopened attendance → Marks pending, frozen rows superseded',
  $$(SELECT result FROM exam_feed.v_exam_eligibility WHERE library_id = 'T-S1' AND academic_year = '2026-27') = 'Marks pending'
    AND NOT EXISTS (SELECT 1 FROM exam_feed.v_attendance_summary WHERE subject_code = 'TCS301')$$);

-- ─── 10. Requests (F10) ──────────────────────────────────────────────────────
SELECT pg_temp.ok('requests', 'faculty raises a request', $$
  INSERT INTO requests (request_type_id, requester_faculty_id, subject)
  SELECT request_type_id, pg_temp.id('f_hec'), 'Duty leave' FROM request_types WHERE type_name = 'Duty Leave'$$);
SELECT pg_temp.bad('requests', 'deleting a requester is refused by the FK (not the CHECK)', $$
  DELETE FROM faculty WHERE faculty_id = pg_temp.id('f_hec')$$, '23503');
SELECT pg_temp.ok('requests', 'a parent raises a request (requester_user_id only)', $$
  INSERT INTO requests (request_type_id, requester_user_id, requester_kind, about_student_id, subject)
  SELECT request_type_id, pg_temp.id('t_parent'), 'parent', 'T-S1', 'Attendance concern' FROM request_types WHERE type_name = 'Parent Concern'$$);
SELECT pg_temp.bad('requests', 'a request with no requester', $$
  INSERT INTO requests (request_type_id, subject) SELECT request_type_id, 'x' FROM request_types WHERE type_name = 'Other'$$,
  'chk_request_requester');
SELECT pg_temp.ok('requests', 'an active CR raises a request for the class', $$
  INSERT INTO requests (request_type_id, requester_user_id, requester_student_id, requester_kind, on_behalf_of_section_id, subject)
  SELECT request_type_id, pg_temp.id('u_s1'), 'T-S1', 'student', pg_temp.id('sec_a'), 'Extra lab slot'
    FROM request_types WHERE type_name = 'Class Request'$$);
SELECT pg_temp.bad('requests', 'a non-CR raises a request for the class', $$
  INSERT INTO requests (request_type_id, requester_student_id, requester_kind, on_behalf_of_section_id, subject)
  SELECT request_type_id, 'T-S2', 'student', pg_temp.id('sec_a'), 'x' FROM request_types WHERE type_name = 'Class Request'$$, 'EPR03');
SELECT pg_temp.bad('requests', 'MD as an approver in the routing table', $$
  INSERT INTO request_routes (requester_kind, category, level, approver_role, scope_rule)
  VALUES ('student', 'academic', 9, 'md', 'college')$$, 'chk_request_route_not_md');
SELECT pg_temp.check('requests', 'routing: student academic → class teacher, HOD, Dean; fees → … Principal',
  $$(SELECT array_agg(approver_role ORDER BY level) FROM request_routes WHERE requester_kind = 'student' AND category = 'academic')
      = ARRAY['class_teacher','hod','dean']::VARCHAR[]
    AND (SELECT approver_role FROM request_routes WHERE requester_kind = 'student' AND category = 'fees' AND level = 3) = 'principal'$$);
SELECT pg_temp.bad('requests', 'deleting an announcement author is refused by the FK', $$
  INSERT INTO announcements (title, body, author_user_id) VALUES ('t', 'b', pg_temp.id('t_md'));
  DELETE FROM users WHERE user_id = pg_temp.id('t_md')$$, '23503');

-- ─── 11. Labs (F5) ───────────────────────────────────────────────────────────
INSERT INTO non_teaching_staff (employee_id, name, designation) VALUES ('T-LT1', 'Lab Tech', 'Lab Assistant');
INSERT INTO users (username, email, password_hash, staff_id)
SELECT 't_lt1', 't.lt1@x.test', '!', staff_id FROM non_teaching_staff WHERE employee_id = 'T-LT1';
SELECT pg_temp.put('u_lt1', user_id) FROM users WHERE username = 't_lt1';
INSERT INTO laboratories (lab_name, lab_code, department_id, faculty_incharge_id) VALUES
  ('Test Lab 1', 'T-LAB1', pg_temp.id('d_cs'), pg_temp.id('f_f1')),
  ('Test Lab 2', 'T-LAB2', pg_temp.id('d_cs'), NULL);
SELECT pg_temp.check('labs', 'technician login holds the lab_technician role',
  $$EXISTS (SELECT 1 FROM user_roles ur JOIN roles r USING (role_id) WHERE r.role_name = 'lab_technician' AND ur.user_id = pg_temp.id('u_lt1'))$$);
SELECT pg_temp.ok('labs', 'technician reports an issue', $$
  INSERT INTO lab_issue_reports (lab_id, reported_by_user_id, title, description)
  SELECT lab_id, pg_temp.id('u_lt1'), 'PC 4 not booting', 'No display' FROM laboratories WHERE lab_code = 'T-LAB1'$$);
SELECT pg_temp.check('labs', 'issue routed to the faculty in-charge, not the HOD',
  $$(SELECT (assigned_to_faculty_id, status) = (pg_temp.id('f_f1'), 'open') FROM lab_issue_reports WHERE title = 'PC 4 not booting')$$);
SELECT pg_temp.ok('labs', 'issue in a lab with no in-charge', $$
  INSERT INTO lab_issue_reports (lab_id, reported_by_user_id, title, description)
  SELECT lab_id, pg_temp.id('u_lt1'), 'AC leak', 'Water' FROM laboratories WHERE lab_code = 'T-LAB2'$$);
SELECT pg_temp.check('labs', '... goes straight to the department HOD',
  $$(SELECT (status, escalated_to_user_id) = ('escalated', pg_temp.id('u_hcs2')) FROM lab_issue_reports WHERE title = 'AC leak')$$);
SELECT pg_temp.bad('labs', 'escalate without a reason', $$
  UPDATE lab_issue_reports SET status = 'escalated', escalation_reason = NULL WHERE title = 'PC 4 not booting'$$, 'chk_lab_issue_escalation');
SELECT pg_temp.bad('labs', 'double-booked lab (existing guard kept)', $$
  INSERT INTO lab_bookings (lab_id, booking_date, start_time, end_time, faculty_id)
  SELECT lab_id, DATE '2027-01-05', '09:00', '11:00', pg_temp.id('f_f1') FROM laboratories WHERE lab_code = 'T-LAB1';
  INSERT INTO lab_bookings (lab_id, booking_date, start_time, end_time, faculty_id)
  SELECT lab_id, DATE '2027-01-05', '10:00', '12:00', pg_temp.id('f_ct') FROM laboratories WHERE lab_code = 'T-LAB1'$$, 'conflict');

-- ─── 12. Exam results ownership (F12) ────────────────────────────────────────
SELECT pg_temp.bad('results', 'faculty / any app code writes exam_results', $$
  INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, marks_obtained, max_marks, result_status)
  SELECT 'T-S1', subject_id, pg_temp.id('sem'), '2026-27', 'SEE', 80, 100, 'pass' FROM subjects WHERE subject_code = 'TCS301'$$, 'EPR03');
SELECT pg_temp.ok('results', 'the exam-module integration writes exam_results', $$
  SELECT set_config('erp.exam_results_writer', 'exam_module', true);
  INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, marks_obtained, max_marks, result_status, published_at)
  SELECT 'T-S1', subject_id, pg_temp.id('sem'), '2026-27', 'SEE', 80, 100, 'pass', NOW() FROM subjects WHERE subject_code = 'TCS301';
  SELECT set_config('erp.exam_results_writer', '', true)$$);
SELECT pg_temp.check('results', 'source stamped exam_module',
  $$(SELECT source FROM exam_results WHERE student_id = 'T-S1') = 'exam_module'$$);
SELECT pg_temp.bad('results', 'change a result without a declared writer', $$
  UPDATE exam_results SET result_status = 'fail' WHERE student_id = 'T-S1'$$, 'EPR03');

-- ─── 13. MD views carry no personal data (F11) ───────────────────────────────
SELECT pg_temp.check('md', 'v_md_* expose no name / usn / library / student / email / phone columns',
  $$NOT EXISTS (SELECT 1 FROM information_schema.columns
                 WHERE table_name IN ('v_md_dashboard_summary','v_md_admission_intake')
                   AND column_name ~ '(name$|usn|library|student_id|email|phone|_id$)'
                   AND column_name NOT IN ('program_name'))$$);
SELECT pg_temp.ok('md', 'intake vs filled', $$
  INSERT INTO admission_intake (academic_year, program_id, department_id, quota, sanctioned_seats)
  VALUES ('2026-27', pg_temp.id('prog'), pg_temp.id('d_cs'), 'KCET', 60);
  UPDATE students SET admission_year = '2026-27', admission_quota = 'KCET' WHERE library_id LIKE 'T-S%'$$);
SELECT pg_temp.check('md', 'filled seats counted (4 of 60)',
  $$(SELECT filled_seats FROM v_md_admission_intake WHERE academic_year = '2026-27' AND department_code = 'TCS' AND quota = 'KCET') = 4$$);
SELECT pg_temp.bad('md', 'duplicate seat-matrix row', $$
  INSERT INTO admission_intake (academic_year, program_id, department_id, quota, sanctioned_seats)
  VALUES ('2026-27', pg_temp.id('prog'), pg_temp.id('d_cs'), 'KCET', 10)$$, 'uq_admission_intake');

-- ─── Report ──────────────────────────────────────────────────────────────────
\o
\set QUIET off
\pset pager off
SELECT n, area, name, CASE WHEN ok THEN 'PASS' ELSE 'FAIL' END AS result, outcome
  FROM t_results ORDER BY n;
SELECT area, COUNT(*) FILTER (WHERE ok) AS passed, COUNT(*) FILTER (WHERE NOT ok) AS failed
  FROM t_results GROUP BY area ORDER BY MIN(n);

DO $$
DECLARE v_bad INT := (SELECT COUNT(*) FROM t_results WHERE NOT ok);
        v_all INT := (SELECT COUNT(*) FROM t_results);
BEGIN
  IF v_bad > 0 THEN
    RAISE EXCEPTION 'phase1_constraints: % of % cases FAILED', v_bad, v_all;
  END IF;
  RAISE NOTICE 'phase1_constraints: all % cases passed', v_all;
END;
$$;

ROLLBACK;
