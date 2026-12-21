-- =============================================================================
-- z_014_dashboard_views.sql
-- =============================================================================
-- PURPOSE
--   Shared SQL views that back the portal dashboards.
--   Views compute aggregates at query time from the shared underlying tables.
--   No duplicate data is stored.
--
-- DESIGN RULES
--   • Every view uses CREATE OR REPLACE — safe to rerun.
--   • No password hashes, token hashes or sensitive credentials are exposed.
--   • Counts use DISTINCT where join fanout could cause double-counting.
--   • Views do NOT enforce role-based access — backend APIs must add
--     WHERE clauses to restrict each user to their authorised scope.
--   • NULL-safe: COALESCE used where aggregate NULLs would be misleading.
--
-- VIEWS CREATED
--   v_student_attendance_summary    — per student per class attendance %
--   v_ia_marks_summary              — per student per class IA scores + average
--   v_department_headcount          — per department: faculty + student counts
--   v_placement_summary             — per department per year: placement stats
--   v_department_performance_summary — per dept per year: attendance + IA averages
--   v_fee_collection_summary        — per program per year: billed vs collected
--   v_admission_summary             — per program per year: application funnel
--   v_mentor_student_summary        — per mentor: active mentees + risk counts
--   v_hod_department_summary        — per department: combined HOD dashboard view
--
-- NOTE: v_principal_dashboard_summary, v_dean_dashboard_summary,
--   v_md_dashboard_summary are intentionally omitted as separate views because
--   those portals consume the same underlying views with different scopes.
--   Separate wrapper views would just be SELECT * FROM the views above with no
--   added value. Backend queries for those portals should compose the views
--   above directly with appropriate filters.
--
-- DEPENDENCIES  all tables from unified_schema.sql + z_001 through z_013
-- SAFE TO RERUN  yes (CREATE OR REPLACE VIEW)
-- =============================================================================

-- ─── 1. v_student_attendance_summary ─────────────────────────────────────────
-- Per student per class: total sessions, present, absent, attendance %.
-- Backend: filter by student_id, class_id, department_id, academic_year as needed.
CREATE OR REPLACE VIEW v_student_attendance_summary AS
SELECT
  a.student_id,
  s.name                                       AS student_name,
  s.usn,
  a.class_id,
  c.academic_year,
  c.subject_id,
  sub.subject_code,
  sub.subject_name,
  c.faculty_id,
  f.name                                       AS faculty_name,
  c.section_id,
  sec.section_name,
  c.semester_id,
  sem.semester_number,
  d.department_id,
  d.department_code,
  COUNT(*)                                     AS total_sessions,
  COUNT(*) FILTER (WHERE a.status = 'Present') AS present_count,
  COUNT(*) FILTER (WHERE a.status = 'Absent')  AS absent_count,
  ROUND(
    COUNT(*) FILTER (WHERE a.status = 'Present') * 100.0
    / NULLIF(COUNT(*), 0),
  2)                                           AS attendance_percentage
FROM attendance a
JOIN students  s   ON s.library_id  = a.student_id
JOIN classes   c   ON c.class_id    = a.class_id
JOIN subjects  sub ON sub.subject_id = c.subject_id
JOIN faculty   f   ON f.faculty_id  = c.faculty_id
JOIN sections  sec ON sec.section_id = c.section_id
JOIN semesters sem ON sem.semester_id = c.semester_id
JOIN departments d ON d.department_id = sub.department_id
GROUP BY
  a.student_id, s.name, s.usn,
  a.class_id, c.academic_year,
  c.subject_id, sub.subject_code, sub.subject_name,
  c.faculty_id, f.name,
  c.section_id, sec.section_name,
  c.semester_id, sem.semester_number,
  d.department_id, d.department_code;

COMMENT ON VIEW v_student_attendance_summary IS
  'Per-student per-class attendance counts and percentage. '
  'Filter by student_id, department_code, academic_year as needed.';

-- ─── 2. v_ia_marks_summary ────────────────────────────────────────────────────
-- Per student per class: IA scores, DB-computed average, submission status.
CREATE OR REPLACE VIEW v_ia_marks_summary AS
SELECT
  im.student_id,
  s.name                   AS student_name,
  s.usn,
  im.class_id,
  c.academic_year,
  c.subject_id,
  sub.subject_code,
  sub.subject_name,
  c.section_id,
  sec.section_name,
  c.semester_id,
  sem.semester_number,
  d.department_id,
  d.department_code,
  im.ia1,
  im.ia2,
  im.ia3,
  im.average,
  -- Submission workflow status for each IA cycle (NULL if no workflow row yet)
  iss1.status              AS ia1_submission_status,
  iss2.status              AS ia2_submission_status,
  iss3.status              AS ia3_submission_status
FROM ia_marks im
JOIN students  s   ON s.library_id   = im.student_id
JOIN classes   c   ON c.class_id     = im.class_id
JOIN subjects  sub ON sub.subject_id = c.subject_id
JOIN sections  sec ON sec.section_id = c.section_id
JOIN semesters sem ON sem.semester_id = c.semester_id
JOIN departments d ON d.department_id = sub.department_id
LEFT JOIN ia_submission_status iss1
  ON iss1.class_id = im.class_id AND iss1.ia_number = 1 AND iss1.academic_year = c.academic_year
LEFT JOIN ia_submission_status iss2
  ON iss2.class_id = im.class_id AND iss2.ia_number = 2 AND iss2.academic_year = c.academic_year
LEFT JOIN ia_submission_status iss3
  ON iss3.class_id = im.class_id AND iss3.ia_number = 3 AND iss3.academic_year = c.academic_year;

COMMENT ON VIEW v_ia_marks_summary IS
  'Per-student per-class IA marks with submission workflow status. '
  'average is the DB-generated column from ia_marks.';

-- ─── 3. v_department_headcount ────────────────────────────────────────────────
-- Per department: faculty counts by status, student counts by status.
CREATE OR REPLACE VIEW v_department_headcount AS
SELECT
  d.department_id,
  d.department_name,
  d.department_code,
  d.is_active                                                   AS department_is_active,
  -- Faculty
  COUNT(DISTINCT f.faculty_id)                                  AS total_faculty,
  COUNT(DISTINCT f.faculty_id) FILTER (WHERE f.status = 'ACTIVE')    AS active_faculty,
  COUNT(DISTINCT f.faculty_id) FILTER (WHERE f.status = 'INACTIVE')  AS inactive_faculty,
  COUNT(DISTINCT f.faculty_id) FILTER (WHERE f.status = 'ON_LEAVE')  AS faculty_on_leave,
  COUNT(DISTINCT f.faculty_id) FILTER (WHERE f.is_hod = TRUE)        AS hod_count,
  -- Students
  COUNT(DISTINCT s.library_id)                                  AS total_students,
  COUNT(DISTINCT s.library_id) FILTER (WHERE s.status = 'Enrolled')  AS enrolled_students,
  COUNT(DISTINCT s.library_id) FILTER (WHERE s.status = 'On Leave')  AS students_on_leave,
  COUNT(DISTINCT s.library_id) FILTER (WHERE s.status = 'Inactive')  AS inactive_students
FROM departments d
LEFT JOIN faculty  f ON f.department_id = d.department_id
LEFT JOIN students s ON s.department_id = d.department_id
GROUP BY d.department_id, d.department_name, d.department_code, d.is_active;

COMMENT ON VIEW v_department_headcount IS
  'Per-department faculty and student headcounts by status. '
  'Used by HOD, Dean, Principal and MD dashboards.';

-- ─── 4. v_placement_summary ───────────────────────────────────────────────────
-- Per department per academic year: placement counts and package stats.
CREATE OR REPLACE VIEW v_placement_summary AS
SELECT
  d.department_id,
  d.department_name,
  d.department_code,
  p.academic_year,
  COUNT(DISTINCT p.student_id)                                      AS students_placed,
  COUNT(DISTINCT p.placement_id)                                    AS total_offers,
  COUNT(DISTINCT p.placement_id) FILTER (WHERE p.placement_type = 'on_campus')  AS on_campus,
  COUNT(DISTINCT p.placement_id) FILTER (WHERE p.placement_type = 'off_campus') AS off_campus,
  COUNT(DISTINCT p.placement_id) FILTER (WHERE p.placement_type = 'internship')  AS internships,
  ROUND(AVG(p.package_lpa) FILTER (WHERE p.package_lpa IS NOT NULL), 2) AS avg_package_lpa,
  MAX(p.package_lpa)                                                AS highest_package_lpa,
  MIN(p.package_lpa) FILTER (WHERE p.package_lpa > 0)              AS lowest_package_lpa
FROM placements p
JOIN students   s ON s.library_id    = p.student_id
JOIN departments d ON d.department_id = s.department_id
WHERE p.status IN ('offered','accepted','joined')
GROUP BY d.department_id, d.department_name, d.department_code, p.academic_year;

COMMENT ON VIEW v_placement_summary IS
  'Per-department per-year placement statistics. '
  'Excludes declined and revoked offers. Used by placement coordinator, '
  'HOD, Dean, Principal and MD portals.';

-- ─── 5. v_department_performance_summary ─────────────────────────────────────
-- Per department per academic year: average attendance % and average IA score.
CREATE OR REPLACE VIEW v_department_performance_summary AS
SELECT
  d.department_id,
  d.department_name,
  d.department_code,
  c.academic_year,
  COUNT(DISTINCT s.library_id)                     AS total_students,
  ROUND(
    AVG(att_agg.attendance_pct), 2
  )                                                AS avg_attendance_pct,
  ROUND(AVG(im.average), 2)                        AS avg_ia_average
FROM departments d
JOIN students  s  ON s.department_id  = d.department_id
JOIN classes   c  ON c.section_id     = s.section_id
                 AND c.semester_id    = s.semester_id
-- Attendance % per student per class
LEFT JOIN LATERAL (
  SELECT
    ROUND(
      COUNT(*) FILTER (WHERE a.status = 'Present') * 100.0
      / NULLIF(COUNT(*), 0),
    2) AS attendance_pct
  FROM attendance a
  WHERE a.student_id = s.library_id
    AND a.class_id   = c.class_id
) att_agg ON TRUE
LEFT JOIN ia_marks im
  ON im.student_id = s.library_id
 AND im.class_id   = c.class_id
GROUP BY d.department_id, d.department_name, d.department_code, c.academic_year;

COMMENT ON VIEW v_department_performance_summary IS
  'Per-department per-year attendance and IA averages. '
  'Used by Dean and Principal dashboards for academic quality monitoring.';

-- ─── 6. v_fee_collection_summary ─────────────────────────────────────────────
-- Per program per academic year: total billed vs total collected.
CREATE OR REPLACE VIEW v_fee_collection_summary AS
SELECT
  fs.program_id,
  p.program_name,
  p.program_code,
  fs.academic_year,
  fs.fee_category,
  SUM(fs.amount)                                                   AS total_billed,
  COALESCE(SUM(fp.amount_paid) FILTER (WHERE fp.status = 'completed'), 0) AS total_collected,
  SUM(fs.amount)
    - COALESCE(SUM(fp.amount_paid) FILTER (WHERE fp.status = 'completed'), 0) AS outstanding
FROM fee_structures fs
JOIN programs p ON p.program_id = fs.program_id
LEFT JOIN fee_payments fp ON fp.fee_structure_id = fs.fee_structure_id
WHERE fs.is_active = TRUE
GROUP BY fs.program_id, p.program_name, p.program_code, fs.academic_year, fs.fee_category;

COMMENT ON VIEW v_fee_collection_summary IS
  'Per-program per-year fee billing vs collection. '
  'Outstanding = billed - completed payments. Used by Principal and MD portals.';

-- ─── 7. v_admission_summary ───────────────────────────────────────────────────
-- Per program per academic year: application funnel counts.
CREATE OR REPLACE VIEW v_admission_summary AS
SELECT
  aa.program_id,
  p.program_name,
  p.program_code,
  aa.academic_year,
  COUNT(*)                                                      AS total_applications,
  COUNT(*) FILTER (WHERE aa.status = 'applied')                 AS applied,
  COUNT(*) FILTER (WHERE aa.status = 'shortlisted')             AS shortlisted,
  COUNT(*) FILTER (WHERE aa.status = 'counselling')             AS in_counselling,
  COUNT(*) FILTER (WHERE aa.status = 'admitted')                AS admitted,
  COUNT(*) FILTER (WHERE aa.status = 'rejected')                AS rejected,
  COUNT(*) FILTER (WHERE aa.status = 'withdrawn')               AS withdrawn
FROM admission_applications aa
JOIN programs p ON p.program_id = aa.program_id
GROUP BY aa.program_id, p.program_name, p.program_code, aa.academic_year;

COMMENT ON VIEW v_admission_summary IS
  'Application funnel per program per year. Used by Principal and MD portals.';

-- ─── 8. v_mentor_student_summary ─────────────────────────────────────────────
-- Per mentor faculty: active mentee counts, risk counts, meeting counts.
CREATE OR REPLACE VIEW v_mentor_student_summary AS
SELECT
  ma.faculty_id,
  f.name                                                        AS mentor_name,
  f.employee_id,
  d.department_id,
  d.department_code,
  ma.academic_year,
  COUNT(DISTINCT ma.student_id)                                 AS total_mentees,
  COUNT(DISTINCT sr.student_id)                                 AS mentees_at_risk,
  COUNT(DISTINCT sr.student_id) FILTER (WHERE sr.risk_level = 'Critical') AS critical_risk,
  COUNT(DISTINCT mm.mentor_meeting_id)                          AS total_meetings,
  COUNT(DISTINCT mm.mentor_meeting_id)
    FILTER (WHERE mm.status = 'scheduled')                      AS upcoming_meetings
FROM mentor_assignments ma
JOIN faculty     f  ON f.faculty_id  = ma.faculty_id
JOIN departments d  ON d.department_id = f.department_id
LEFT JOIN student_risk_records sr
  ON sr.student_id     = ma.student_id
 AND sr.review_status IN ('open','under_review')
LEFT JOIN mentor_meetings mm
  ON mm.faculty_id  = ma.faculty_id
 AND mm.student_id  = ma.student_id
WHERE ma.is_active = TRUE
GROUP BY
  ma.faculty_id, f.name, f.employee_id,
  d.department_id, d.department_code,
  ma.academic_year;

COMMENT ON VIEW v_mentor_student_summary IS
  'Per-mentor summary: active mentee count, at-risk count, meeting count. '
  'Used by mentor portal dashboard and HOD oversight.';

-- ─── 9. v_hod_department_summary ─────────────────────────────────────────────
-- Composite HOD-level view combining headcounts, performance and placements.
CREATE OR REPLACE VIEW v_hod_department_summary AS
SELECT
  hc.department_id,
  hc.department_name,
  hc.department_code,
  hc.total_faculty,
  hc.active_faculty,
  hc.faculty_on_leave,
  hc.total_students,
  hc.enrolled_students,
  -- Latest academic year performance (most recent year in dept_perf)
  dp.academic_year       AS perf_academic_year,
  dp.avg_attendance_pct,
  dp.avg_ia_average,
  -- Latest academic year placement count
  ps.students_placed,
  ps.avg_package_lpa
FROM v_department_headcount hc
-- Join to most-recent performance year per department
LEFT JOIN LATERAL (
  SELECT academic_year, avg_attendance_pct, avg_ia_average
  FROM v_department_performance_summary
  WHERE department_id = hc.department_id
  ORDER BY academic_year DESC
  LIMIT 1
) dp ON TRUE
-- Join to most-recent placement year per department
LEFT JOIN LATERAL (
  SELECT academic_year, students_placed, avg_package_lpa
  FROM v_placement_summary
  WHERE department_id = hc.department_id
  ORDER BY academic_year DESC
  LIMIT 1
) ps ON TRUE;

COMMENT ON VIEW v_hod_department_summary IS
  'Composite per-department summary for the HOD dashboard. '
  'Combines headcounts, latest-year attendance/IA averages, and placement stats.';
