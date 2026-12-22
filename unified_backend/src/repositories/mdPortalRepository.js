/**
 * MD portal queries (Phase 3 step 12; docs/api/md.md). TOTALS ONLY: every
 * query here groups; none selects a name, USN, library id, contact or any
 * single-student row.
 */

const { query } = require('../config/db');

/** Intake and applications per year (v_md_dashboard_summary). */
async function yearSummaries(years) {
  const { rows } = await query(
    `SELECT academic_year, intake_sanctioned::int AS sanctioned, intake_filled::int AS filled,
            applications_received::int AS applications, applications_admitted::int AS admitted
       FROM v_md_dashboard_summary WHERE academic_year = ANY($1::text[])`,
    [years],
  );
  return rows;
}

/** Intake vs filled by program / branch / quota (v_md_admission_intake). */
async function admissions(year) {
  const { rows } = await query(
    `SELECT program_name, department_code, quota, sanctioned_seats::int AS sanctioned, filled_seats::int AS filled,
            vacant_seats::int AS vacant, fill_percent
       FROM v_md_admission_intake WHERE academic_year = $1
      ORDER BY program_name, department_code NULLS FIRST, quota`,
    [year],
  );
  return rows;
}

/** Intake per department (by the branch's code; program-wide intake as null). */
async function intakeByDepartment(year) {
  const { rows } = await query(
    `SELECT department_code, SUM(sanctioned_seats)::int AS sanctioned, SUM(filled_seats)::int AS filled
       FROM v_md_admission_intake WHERE academic_year = $1 GROUP BY department_code`,
    [year],
  );
  return rows;
}

/**
 * Published results, students basis: a student "passed" a year when every
 * subject's latest published SEE / backlog / supplementary attempt is a pass
 * (as v_md_dashboard_summary). Per year and department.
 */
async function results(years) {
  const { rows } = await query(
    `WITH latest AS (
       SELECT DISTINCT ON (er.student_id, er.subject_id, er.academic_year) er.student_id, er.academic_year, er.result_status
         FROM exam_results er
        WHERE er.exam_type IN ('SEE', 'Backlog', 'Supplementary') AND er.published_at IS NOT NULL AND er.published_at <= NOW()
          AND er.academic_year = ANY($1::text[])
        ORDER BY er.student_id, er.subject_id, er.academic_year, er.attempt_number DESC
     ), per_student AS (
       SELECT academic_year, student_id, bool_and(result_status = 'pass') AS all_passed
         FROM latest WHERE result_status IN ('pass', 'fail', 'absent')
        GROUP BY academic_year, student_id
     )
     SELECT ps.academic_year, d.department_code, COUNT(*)::int AS appeared, COUNT(*) FILTER (WHERE ps.all_passed)::int AS passed
       FROM per_student ps
       JOIN students st ON st.library_id = ps.student_id
       LEFT JOIN departments d ON d.department_id = st.department_id
      GROUP BY ps.academic_year, d.department_code`,
    [years],
  );
  return rows;
}

/**
 * Placements (same definitions as the principal portal): offers not revoked,
 * internships excluded; students placed = distinct students with an
 * offered / accepted / joined job. Per year and department.
 */
async function placements(years) {
  const { rows } = await query(
    `SELECT p.academic_year, d.department_code,
            COUNT(*) FILTER (WHERE p.status <> 'revoked' AND p.placement_type <> 'internship')::int AS offers,
            COUNT(DISTINCT p.student_id) FILTER (WHERE p.status IN ('offered', 'accepted', 'joined')
                                                   AND p.placement_type <> 'internship')::int AS placed,
            MAX(p.package_lpa) FILTER (WHERE p.status <> 'revoked' AND p.placement_type <> 'internship') AS highest_lpa,
            SUM(p.package_lpa) FILTER (WHERE p.status <> 'revoked' AND p.placement_type <> 'internship') AS sum_lpa
       FROM placements p
       JOIN students st ON st.library_id = p.student_id
       LEFT JOIN departments d ON d.department_id = st.department_id
      WHERE p.academic_year = ANY($1::text[])
      GROUP BY p.academic_year, d.department_code`,
    [years],
  );
  return rows;
}

/** Students on roll per department. */
async function studentsByDepartment(roster) {
  const { rows } = await query(
    `SELECT d.department_code, COUNT(st.library_id)::int AS students
       FROM departments d LEFT JOIN students st ON st.department_id = d.department_id AND st.status = ANY($1::text[])
      GROUP BY d.department_code ORDER BY d.department_code`,
    [roster],
  );
  return rows;
}

module.exports = { yearSummaries, admissions, intakeByDepartment, results, placements, studentsByDepartment };
