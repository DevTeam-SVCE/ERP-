-- =============================================================================
-- z_029_exam_feed.sql                                                (Phase 1B — F14)
-- =============================================================================
-- PURPOSE
--   Read-only feed for the exam module (SVCE-EXAM-ERP, separate database). The
--   ERP only FEEDS it: IA / CIE, attendance, fee clearance and eligibility.
--
--   Schema exam_feed:
--     v_rules              eligibility rules per academic year (academic_settings)
--     v_students           student identity: library_id (= admission_no), usn
--     v_final_ia_marks     HOD-APPROVED IA only; CIE from academic_settings
--     v_attendance_summary FINALISED (HOD-approved) attendance only
--     v_fee_clearance      balances by clearance group per student × year
--     v_exam_eligibility   result per student × academic year:
--                          'Marks pending' | 'Not Eligible' | 'Condonation' | 'Eligible'
--
--   Field names and result strings follow the exam module's
--   routes/academics.js evaluate():
--     ia_marks / assignment_marks (out of ia_feed_out_of / assignment_feed_out_of = 50),
--     ia_scaled / assignment_scaled (25 each, one decimal), cie (50, one decimal),
--     min_attendance, condonation_min, min_cie, require_fee_paid.
--   Students are keyed by usn (+ library_id), subjects by subject_code.
--
--   Rules (first that applies):
--     Marks pending  no subjects, or IA not HOD-approved, or attendance not finalised
--                    for some subject
--     Not Eligible   no USN, CIE < min_cie, attendance < condonation_min (or none),
--                    or require_fee_paid and an academic / exam fee balance
--     Condonation    condonation_min ≤ attendance < min_attendance in some subject
--     Eligible       otherwise
--
--   Role exam_reader (SELECT on exam_feed only) is created when the bootstrap user
--   may create roles; otherwise a NOTICE is raised and the API path is used.
--
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS exam_feed;
COMMENT ON SCHEMA exam_feed IS
  'Read-only views for the exam module. Only HOD-approved IA and finalised attendance appear.';

CREATE OR REPLACE VIEW exam_feed.v_rules AS
SELECT academic_year,
       current_semester_type,
       min_attendance_percent     AS min_attendance,
       condonation_percent        AS condonation_min,
       attendance_warning_percent AS attendance_warning,
       min_cie,
       cie_max                    AS cie_out_of,
       ia_tests_counted,
       ia_test_max_marks,
       ia_feed_out_of,
       ia_scaled_max,
       assignment_feed_out_of,
       assignment_scaled_max,
       assignment_combine_method,
       cie_decimals,
       fee_clearance_required     AS require_fee_paid,
       updated_at
  FROM public.academic_settings;

CREATE OR REPLACE VIEW exam_feed.v_students AS
SELECT s.library_id,
       s.library_id        AS admission_no,
       s.usn,
       s.name,
       d.department_code   AS dept_code,
       d.department_name,
       p.program_name      AS program,
       sem.semester_number AS semester,
       sec.section_name    AS section,
       s.academic_year,
       s.status
  FROM public.students s
  JOIN public.departments d  ON d.department_id  = s.department_id
  JOIN public.programs    p  ON p.program_id     = s.program_id
  JOIN public.semesters   sem ON sem.semester_id = s.semester_id
  JOIN public.sections    sec ON sec.section_id  = s.section_id;

CREATE OR REPLACE VIEW exam_feed.v_final_ia_marks AS
SELECT st.library_id,
       st.usn,
       c.class_id,
       sub.subject_code,
       sub.subject_name,
       d.department_code   AS dept_code,
       sem.semester_number AS semester,
       sec.section_name    AS section,
       c.academic_year,
       cm.ia1, cm.ia2,
       cm.ia_tests_counted,
       cm.ia_test_max_marks,
       cm.ia_marks,
       cm.ia_feed_out_of,
       cm.assignment_marks,
       cm.assignment_feed_out_of,
       cm.assignments_counted,
       cm.ia_scaled,
       cm.assignment_scaled,
       cm.cie,
       cm.cie_max          AS cie_out_of,
       sw.decided_at       AS approved_at
  FROM public.class_workflows cw
  JOIN public.section_workflows sw ON sw.section_workflow_id = cw.section_workflow_id
  JOIN public.classes  c   ON c.class_id     = cw.class_id
  JOIN public.v_cie_marks cm ON cm.class_id  = c.class_id
  JOIN public.students st  ON st.library_id  = cm.student_id
  JOIN public.subjects sub ON sub.subject_id = c.subject_id
  JOIN public.sections sec ON sec.section_id = c.section_id
  JOIN public.departments d ON d.department_id = sec.department_id
  JOIN public.semesters sem ON sem.semester_id = c.semester_id
 WHERE cw.kind = 'IA' AND cw.status = 'approved' AND sw.status = 'approved';

CREATE OR REPLACE VIEW exam_feed.v_attendance_summary AS
SELECT st.library_id,
       st.usn,
       c.class_id,
       sub.subject_code,
       sub.subject_name,
       d.department_code   AS dept_code,
       sem.semester_number AS semester,
       sec.section_name    AS section,
       c.academic_year,
       afs.periods_conducted,
       afs.periods_attended,
       afs.attendance_percent AS attendance_pct,
       TRUE                   AS is_final,
       afs.finalised_at
  FROM public.attendance_final_summary afs
  JOIN public.section_workflows sw ON sw.section_workflow_id = afs.section_workflow_id
  JOIN public.classes  c   ON c.class_id     = afs.class_id
  JOIN public.students st  ON st.library_id  = afs.student_id
  JOIN public.subjects sub ON sub.subject_id = c.subject_id
  JOIN public.sections sec ON sec.section_id = c.section_id
  JOIN public.departments d ON d.department_id = sec.department_id
  JOIN public.semesters sem ON sem.semester_id = c.semester_id
 WHERE afs.is_current AND sw.kind = 'ATTENDANCE' AND sw.status = 'approved';

CREATE OR REPLACE VIEW exam_feed.v_fee_clearance AS
SELECT fd.student_id                                                     AS library_id,
       st.usn,
       fd.academic_year,
       SUM(fd.net_amount)                                                AS total_demanded,
       SUM(fd.paid_amount)                                               AS total_paid,
       SUM(fd.balance) FILTER (WHERE fd.clearance_group = 'academic')    AS academic_balance,
       SUM(fd.balance) FILTER (WHERE fd.clearance_group = 'exam')        AS exam_balance,
       SUM(fd.balance) FILTER (WHERE fd.clearance_group = 'other')       AS other_balance,
       SUM(fd.balance)                                                   AS total_balance,
       COALESCE(SUM(fd.balance) FILTER (WHERE fd.is_overdue), 0)         AS overdue_balance,
       COALESCE(SUM(fd.balance) FILTER (WHERE fd.clearance_group IN ('academic','exam')), 0) = 0 AS fee_cleared
  FROM public.v_student_fee_dues fd
  JOIN public.students st ON st.library_id = fd.student_id
 GROUP BY fd.student_id, st.usn, fd.academic_year;

CREATE OR REPLACE VIEW exam_feed.v_exam_eligibility AS
WITH subj AS (
  SELECT st.library_id, st.usn, st.name,
         d.department_code   AS dept_code,
         sem.semester_number AS semester,
         sec.section_name    AS section,
         c.academic_year,
         c.class_id,
         sub.subject_code,
         (cwi.status = 'approved' AND swi.status = 'approved') AS ia_ok,
         cm.cie,
         (cwa.status = 'approved' AND swa.status = 'approved') AS att_ok,
         afs.attendance_percent,
         s.min_cie, s.cie_max, s.min_attendance_percent, s.condonation_percent, s.fee_clearance_required
    FROM public.students st
    JOIN public.classes   c   ON c.section_id    = st.section_id
    JOIN public.sections  sec ON sec.section_id  = st.section_id
    JOIN public.departments d ON d.department_id = sec.department_id
    JOIN public.semesters sem ON sem.semester_id = sec.semester_id
    JOIN public.subjects  sub ON sub.subject_id  = c.subject_id
    CROSS JOIN LATERAL public.fn_academic_settings(c.academic_year) s
    LEFT JOIN public.class_workflows   cwi ON cwi.class_id = c.class_id AND cwi.kind = 'IA'
    LEFT JOIN public.section_workflows swi ON swi.section_workflow_id = cwi.section_workflow_id
    LEFT JOIN public.v_cie_marks       cm  ON cm.class_id = c.class_id AND cm.student_id = st.library_id
    LEFT JOIN public.class_workflows   cwa ON cwa.class_id = c.class_id AND cwa.kind = 'ATTENDANCE'
    LEFT JOIN public.section_workflows swa ON swa.section_workflow_id = cwa.section_workflow_id
    LEFT JOIN public.attendance_final_summary afs
           ON afs.class_id = c.class_id AND afs.student_id = st.library_id AND afs.is_current
   WHERE st.status = 'Enrolled'
), per AS (
  SELECT subj.*,
         COALESCE(ia_ok, FALSE)  AS ia_ready,
         COALESCE(att_ok, FALSE) AS att_ready,
         (COALESCE(ia_ok, FALSE) AND cie IS NOT NULL AND cie >= min_cie) AS cie_ok,
         CASE WHEN NOT COALESCE(att_ok, FALSE)            THEN 'Pending'
              WHEN attendance_percent IS NULL             THEN 'Missing'
              WHEN attendance_percent >= min_attendance_percent THEN 'OK'
              WHEN attendance_percent >= condonation_percent    THEN 'Condonation'
              ELSE 'Shortage' END AS attendance_status
    FROM subj
), agg AS (
  SELECT library_id, usn, name, dept_code, semester, section, academic_year,
         MAX(min_cie) AS min_cie, MAX(cie_max) AS cie_max,
         MAX(min_attendance_percent) AS min_attendance, MAX(condonation_percent) AS condonation_min,
         bool_or(fee_clearance_required) AS require_fee_paid,
         COUNT(*) AS subjects_expected,
         COUNT(*) FILTER (WHERE ia_ready AND att_ready) AS subjects_ready,
         string_agg(subject_code, ', ' ORDER BY subject_code) FILTER (WHERE NOT ia_ready)  AS ia_pending,
         string_agg(subject_code, ', ' ORDER BY subject_code) FILTER (WHERE NOT att_ready) AS att_pending,
         string_agg(subject_code, ', ' ORDER BY subject_code) FILTER (WHERE ia_ready AND NOT cie_ok) AS low_cie,
         string_agg(subject_code, ', ' ORDER BY subject_code)
           FILTER (WHERE attendance_status IN ('Shortage','Missing')) AS shortage,
         string_agg(subject_code, ', ' ORDER BY subject_code)
           FILTER (WHERE attendance_status = 'Condonation') AS condonation,
         jsonb_agg(jsonb_build_object(
             'subject_code', subject_code,
             'ia_approved', ia_ready,
             'cie', cie,
             'cie_ok', cie_ok,
             'attendance_finalised', att_ready,
             'attendance_pct', attendance_percent,
             'attendance_status', attendance_status) ORDER BY subject_code) AS subjects
    FROM per
   GROUP BY library_id, usn, name, dept_code, semester, section, academic_year
), fee AS (
  SELECT library_id, academic_year,
         COALESCE(academic_balance, 0) + COALESCE(exam_balance, 0) AS blocking_balance,
         total_balance
    FROM exam_feed.v_fee_clearance
), decided AS (
  SELECT a.*, f.blocking_balance, f.total_balance, (f.library_id IS NOT NULL) AS has_fee_record,
         CASE
           WHEN a.ia_pending IS NOT NULL OR a.att_pending IS NOT NULL THEN 'Marks pending'
           WHEN a.usn IS NULL OR a.low_cie IS NOT NULL OR a.shortage IS NOT NULL
             OR (a.require_fee_paid AND COALESCE(f.blocking_balance, 0) > 0) THEN 'Not Eligible'
           WHEN a.condonation IS NOT NULL THEN 'Condonation'
           ELSE 'Eligible'
         END AS result
    FROM agg a
    LEFT JOIN fee f ON f.library_id = a.library_id AND f.academic_year = a.academic_year
)
SELECT library_id,
       library_id AS admission_no,
       usn, name, dept_code, semester, section, academic_year,
       subjects_expected, subjects_ready,
       result,
       (result = 'Eligible') AS is_eligible,
       array_remove(ARRAY[
         CASE WHEN ia_pending  IS NOT NULL THEN 'IA not approved for ' || ia_pending END,
         CASE WHEN att_pending IS NOT NULL THEN 'Attendance not finalised for ' || att_pending END,
         CASE WHEN usn IS NULL THEN 'USN not assigned' END,
         CASE WHEN low_cie IS NOT NULL
              THEN 'CIE below ' || trim_scale(min_cie) || '/' || trim_scale(cie_max) || ' in ' || low_cie END,
         CASE WHEN shortage IS NOT NULL
              THEN 'Attendance below ' || trim_scale(condonation_min) || '% in ' || shortage END,
         CASE WHEN condonation IS NOT NULL
              THEN 'Attendance ' || trim_scale(condonation_min) || '–' || trim_scale(min_attendance)
                   || '% (condonation) in ' || condonation END,
         CASE WHEN COALESCE(total_balance, 0) > 0 THEN 'Fee balance ₹' || trim_scale(total_balance) END,
         CASE WHEN NOT has_fee_record THEN 'No fee record for this year' END
       ], NULL) AS reasons,
       min_cie, cie_max AS cie_out_of, min_attendance, condonation_min, require_fee_paid,
       blocking_balance AS fee_blocking_balance,
       subjects
  FROM decided;

COMMENT ON VIEW exam_feed.v_exam_eligibility IS
  'One row per enrolled student × academic year (classes of the student''s current section). '
  'Result strings and reasons follow the exam module''s evaluate().';

-- Read-only role for a same-server deployment.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'exam_reader') THEN
    IF (SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user) THEN
      CREATE ROLE exam_reader NOLOGIN;
    ELSE
      RAISE NOTICE 'exam_reader role not created (no CREATEROLE); use /api/integration/exam/*';
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'exam_reader') THEN
    GRANT USAGE ON SCHEMA exam_feed TO exam_reader;
    GRANT SELECT ON ALL TABLES IN SCHEMA exam_feed TO exam_reader;
  END IF;
END;
$$;

-- Views run with their owner's rights, but functions run with the caller's: let
-- exam_reader evaluate the settings lookup used inside the views.
ALTER FUNCTION public.fn_academic_settings(TEXT) SECURITY DEFINER SET search_path = public;
