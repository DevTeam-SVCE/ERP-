-- =============================================================================
-- Phase 1A audit evidence — read-only in effect (everything is rolled back).
-- Run:  psql -U postgres -d <db> -v ON_ERROR_STOP=1 -f docs/audit/phase1a_evidence.sql
-- Each line of output is: <issue> | <expected if the issue exists> | <actual>
-- =============================================================================
BEGIN;

CREATE FUNCTION pg_temp.try(p_sql text) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE p_sql;
  RETURN 'SUCCEEDED';
EXCEPTION WHEN OTHERS THEN
  RETURN 'FAILED: ' || SQLERRM;
END;
$f$;

CREATE TEMP TABLE evidence (n serial, issue text, expected text, actual text) ON COMMIT DROP;

-- ── Fixtures ────────────────────────────────────────────────────────────────
INSERT INTO faculty (employee_id, name, email, designation, department_id, username, password_hash)
VALUES ('AUD-F1', 'Audit Faculty 1', 'aud.f1@x.test', 'Professor',
        (SELECT department_id FROM departments WHERE department_code = 'CSE'), 'aud_f1', 'x'),
       ('AUD-F2', 'Audit Faculty 2', 'aud.f2@x.test', 'Professor',
        (SELECT department_id FROM departments WHERE department_code = 'CSE'), 'aud_f2', 'x');

INSERT INTO users (username, email, password_hash, status) VALUES
  ('aud_u1', 'aud.u1@x.test', 'x', 'active'),
  ('aud_u2', 'aud.u2@x.test', 'x', 'active'),
  ('aud_u3', 'aud.u3@x.test', 'x', 'active');

-- a section of CSE with three students
CREATE TEMP TABLE fx AS
SELECT s.section_id, s.semester_id, s.department_id,
       (SELECT program_id FROM programs ORDER BY program_id LIMIT 1) AS program_id
FROM sections s JOIN departments d ON d.department_id = s.department_id
WHERE d.department_code = 'CSE' ORDER BY s.section_id LIMIT 1;

INSERT INTO students (library_id, usn, name, gender, program_id, department_id, semester_id, section_id, academic_year)
SELECT 'AUD-S' || g, 'AUDUSN' || g, 'Audit Student ' || g, 'Male', program_id, department_id, semester_id, section_id, '2026-27'
FROM fx, generate_series(1, 3) g;

INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id)
SELECT 'AUD101', 'Audit Subject', program_id, semester_id, department_id FROM fx;

INSERT INTO classes (semester_id, section_id, subject_id, faculty_id, academic_year)
SELECT fx.semester_id, fx.section_id, (SELECT subject_id FROM subjects WHERE subject_code = 'AUD101'),
       (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F1'), '2026-27'
FROM fx;

-- ── 1. More than one active Dean ───────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#1 second active dean', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO user_roles (user_id, role_id)
  SELECT u.user_id, r.role_id FROM users u, roles r
  WHERE u.username IN ('aud_u1','aud_u2') AND r.role_name = 'dean'$$));

-- ── 2. Duplicate active role rows ──────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#2a same user, same role, same dept scope, NULL section twice', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO user_roles (user_id, role_id, scope_department_id)
  SELECT u.user_id, r.role_id, d.department_id FROM users u, roles r, departments d
  WHERE u.username = 'aud_u3' AND r.role_name = 'hod' AND d.department_code = 'CSE';
  INSERT INTO user_roles (user_id, role_id, scope_department_id)
  SELECT u.user_id, r.role_id, d.department_id FROM users u, roles r, departments d
  WHERE u.username = 'aud_u3' AND r.role_name = 'hod' AND d.department_code = 'CSE'$$)),
('#2b two different users active HOD of the same department', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO user_roles (user_id, role_id, scope_department_id)
  SELECT u.user_id, r.role_id, d.department_id FROM users u, roles r, departments d
  WHERE u.username = 'aud_u2' AND r.role_name = 'hod' AND d.department_code = 'CSE'$$)),
('#2c re-granting a role that was deactivated (history row blocks it)', 'FAILED (bug: is_active ignored)', pg_temp.try($$
  UPDATE user_roles SET is_active = FALSE
  WHERE user_id = (SELECT user_id FROM users WHERE username = 'aud_u1')
    AND role_id = (SELECT role_id FROM roles WHERE role_name = 'dean');
  INSERT INTO user_roles (user_id, role_id)
  SELECT u.user_id, r.role_id FROM users u, roles r WHERE u.username = 'aud_u1' AND r.role_name = 'dean'$$));

-- ── 3. Second CR in a section ──────────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#3 first CR', 'SUCCEEDED', pg_temp.try($$
  INSERT INTO cr_assignments (student_id, section_id, academic_year)
  SELECT 'AUD-S1', section_id, '2026-27' FROM fx$$)),
('#3 second CR in same section/year (college needs 2)', 'FAILED (bug)', pg_temp.try($$
  INSERT INTO cr_assignments (student_id, section_id, academic_year)
  SELECT 'AUD-S2', section_id, '2026-27' FROM fx$$)),
('#3 CR not enrolled in section (existing guard)', 'FAILED (guard works)', pg_temp.try($$
  INSERT INTO cr_assignments (student_id, section_id, academic_year)
  SELECT 'AUD-S3', (SELECT section_id FROM sections WHERE section_id <> fx.section_id LIMIT 1), '2026-27' FROM fx$$));

-- ── 4. Roles stored in many places: a student flagged CR with no assignment
INSERT INTO evidence (issue, expected, actual) VALUES
('#4 students.is_cr=true with no cr_assignments row', 'SUCCEEDED (drift possible)', pg_temp.try($$
  UPDATE students SET is_cr = TRUE WHERE library_id = 'AUD-S3'$$)),
('#4 faculty.is_hod=true while departments.hod_faculty_id points elsewhere', 'SUCCEEDED (drift possible)', pg_temp.try($$
  UPDATE faculty SET is_hod = TRUE WHERE employee_id = 'AUD-F2';
  UPDATE departments SET hod_faculty_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F1')
  WHERE department_code = 'CSE'$$));

-- ── 5. parents.password_hash ───────────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#5 parent row with its own password_hash and no users row', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO parents (name, email, password_hash) VALUES ('Audit Parent', 'aud.p@x.test', 'hash')$$));

-- ── 6. Lab technicians cannot log in ───────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#6 users.staff_id column exists', 'FAILED (missing)', pg_temp.try($$SELECT staff_id FROM users LIMIT 1$$)),
('#6 lab_technician role exists', 'FAILED (missing)', pg_temp.try($q$
  DO $d$ BEGIN IF NOT EXISTS (SELECT 1 FROM roles WHERE role_name = 'lab_technician')
  THEN RAISE EXCEPTION 'no lab_technician role'; END IF; END $d$ $q$));

-- ── 7. Labs: no faculty in-charge / equipment / issues ─────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#7 laboratories.faculty_incharge_id', 'FAILED (missing)', pg_temp.try($$SELECT faculty_incharge_id FROM laboratories LIMIT 1$$)),
('#7 lab_equipment table', 'FAILED (missing)', pg_temp.try($$SELECT 1 FROM lab_equipment LIMIT 1$$)),
('#7 lab double-booking (existing guard)', 'FAILED (guard works)', pg_temp.try($$
  INSERT INTO laboratories (lab_name, lab_code, department_id) SELECT 'Audit Lab', 'AUD-LAB', department_id FROM fx;
  INSERT INTO lab_bookings (lab_id, booking_date, start_time, end_time, faculty_id)
  SELECT lab_id, DATE '2027-01-05', '09:00', '11:00', (SELECT faculty_id FROM faculty WHERE employee_id='AUD-F1')
  FROM laboratories WHERE lab_code = 'AUD-LAB';
  INSERT INTO lab_bookings (lab_id, booking_date, start_time, end_time, faculty_id)
  SELECT lab_id, DATE '2027-01-05', '10:00', '12:00', (SELECT faculty_id FROM faculty WHERE employee_id='AUD-F2')
  FROM laboratories WHERE lab_code = 'AUD-LAB'$$));

-- ── 8. IA: approved marks can still be edited ──────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#8 status submitted_to_hod', 'FAILED (missing state)', pg_temp.try($$
  INSERT INTO ia_submission_status (class_id, ia_number, academic_year, status, submitted_at)
  SELECT class_id, 2, '2026-27', 'submitted_to_hod', NOW() FROM classes c JOIN fx ON fx.section_id = c.section_id$$)),
('#8 edit ia_marks after IA-1 approved', 'SUCCEEDED (bug: no lock)', pg_temp.try($$
  INSERT INTO ia_marks (student_id, class_id, ia1)
  SELECT 'AUD-S1', class_id, 15 FROM classes c JOIN fx ON fx.section_id = c.section_id;
  INSERT INTO ia_submission_status (class_id, ia_number, academic_year, status, submitted_at, approved_at)
  SELECT class_id, 1, '2026-27', 'approved', NOW(), NOW() FROM classes c JOIN fx ON fx.section_id = c.section_id;
  UPDATE ia_marks SET ia1 = 20 WHERE student_id = 'AUD-S1';
  DELETE FROM ia_marks WHERE student_id = 'AUD-S1'$$));

-- ── 9. Fees: payments mutable ──────────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#9 update amount of a completed payment, then delete it', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO fee_structures (academic_year, program_id, fee_category, amount)
  SELECT '2026-27', program_id, 'Academic', 100000 FROM fx;
  INSERT INTO fee_payments (student_id, fee_structure_id, amount_paid, payment_mode, status)
  SELECT 'AUD-S1', fee_structure_id, 50000, 'UPI', 'completed' FROM fee_structures WHERE academic_year = '2026-27';
  UPDATE fee_payments SET amount_paid = 1 WHERE student_id = 'AUD-S1';
  DELETE FROM fee_payments WHERE student_id = 'AUD-S1'$$)),
('#9 duplicate receipt_number', 'SUCCEEDED (bug)', pg_temp.try($$
  INSERT INTO fee_payments (student_id, fee_structure_id, amount_paid, payment_mode, status, receipt_number)
  SELECT 'AUD-S1', fee_structure_id, 10, 'Cash', 'completed', 'R-1' FROM fee_structures WHERE academic_year = '2026-27';
  INSERT INTO fee_payments (student_id, fee_structure_id, amount_paid, payment_mode, status, receipt_number)
  SELECT 'AUD-S2', fee_structure_id, 10, 'Cash', 'completed', 'R-1' FROM fee_structures WHERE academic_year = '2026-27'$$)),
('#9 gateway_order_id column', 'FAILED (missing)', pg_temp.try($$SELECT gateway_order_id FROM fee_payments LIMIT 1$$));

-- ── 10. Requests: deleting a requester ─────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#10 delete a faculty member who raised a request', 'FAILED with CHECK violation (confusing)', pg_temp.try($$
  INSERT INTO requests (request_type_id, requester_faculty_id, subject)
  SELECT request_type_id, (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F2'), 'audit'
  FROM request_types WHERE type_name = 'Leave';
  DELETE FROM lab_bookings WHERE faculty_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F2');
  UPDATE departments SET hod_faculty_id = NULL WHERE hod_faculty_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F2');
  DELETE FROM faculty WHERE employee_id = 'AUD-F2'$$)),
('#10 parent / lab technician as requester (requester_user_id)', 'FAILED (missing)', pg_temp.try($$SELECT requester_user_id FROM requests LIMIT 1$$)),
('#10b same flaw on announcements: delete author user', 'FAILED with CHECK violation', pg_temp.try($$
  INSERT INTO announcements (title, body, author_user_id)
  SELECT 'a', 'b', user_id FROM users WHERE username = 'aud_u3';
  DELETE FROM users WHERE username = 'aud_u3'$$));

-- ── 11. academic_settings thresholds ───────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#11 academic_settings.min_attendance_percent', 'FAILED (missing)', pg_temp.try($$SELECT min_attendance_percent FROM academic_settings LIMIT 1$$));

-- ── 12. exam_feed / intake ─────────────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#12 schema exam_feed', 'FAILED (missing)', pg_temp.try($$SELECT 'exam_feed'::regnamespace$$)),
('#12 admission_intake table', 'FAILED (missing)', pg_temp.try($$SELECT 1 FROM admission_intake LIMIT 1$$));

-- ── 13. exam_results typed by anyone ───────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('#13 any DB writer can insert/alter exam_results', 'SUCCEEDED (no ownership guard)', pg_temp.try($$
  INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, marks_obtained, max_marks, result_status)
  SELECT 'AUD-S1', (SELECT subject_id FROM subjects WHERE subject_code = 'AUD101'), semester_id, '2026-27', 'SEE', 10, 100, 'fail' FROM fx;
  UPDATE exam_results SET marks_obtained = 90, result_status = 'pass' WHERE student_id = 'AUD-S1'$$));

-- ── Extra findings ─────────────────────────────────────────────────────────
INSERT INTO evidence (issue, expected, actual) VALUES
('X1 duplicate subject_code (exam module keys on it)', 'FAILED (already unique: OK)', pg_temp.try($$
  INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id)
  SELECT 'AUD101', 'Audit Subject copy', program_id, semester_id, department_id FROM fx$$)),
('X2 two attendance sessions for one class on one day', 'FAILED (one row per student/class/day)', pg_temp.try($$
  INSERT INTO attendance (student_id, class_id, attendance_date, status)
  SELECT 'AUD-S1', class_id, DATE '2027-01-05', 'Present' FROM classes c JOIN fx ON fx.section_id = c.section_id;
  INSERT INTO attendance (student_id, class_id, attendance_date, status)
  SELECT 'AUD-S1', class_id, DATE '2027-01-05', 'Absent' FROM classes c JOIN fx ON fx.section_id = c.section_id$$)),
('X3 two active class teachers for one section via classes.class_teacher_id + assignments table', 'SUCCEEDED (drift possible)', pg_temp.try($$
  UPDATE classes SET class_teacher_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F1');
  INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year)
  SELECT (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F2'), section_id, '2026-27' FROM fx$$)),
('X4 users row linked to both a faculty and a student', 'SUCCEEDED (no CHECK)', pg_temp.try($$
  UPDATE users SET faculty_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F1'), student_id = 'AUD-S1'
  WHERE username = 'aud_u1'$$)),
('X5 two users rows linked to the same faculty', 'SUCCEEDED (no UNIQUE)', pg_temp.try($$
  UPDATE users SET faculty_id = (SELECT faculty_id FROM faculty WHERE employee_id = 'AUD-F1') WHERE username = 'aud_u2'$$));

SELECT n, issue, expected, actual FROM evidence ORDER BY n;

ROLLBACK;
