/**
 * Principal portal queries (Phase 3 step 11; docs/api/principal.md).
 * College-wide, read-only. Fees college-wide incl. named defaulters (Q3).
 * Eligibility here is the OFFICIAL exam_feed result (fee clearance included).
 */

const { query } = require('../config/db');
const { ROSTER, SECTION_LABEL } = require('./hodPortalRepository');

const OPEN_REQUESTS = ['submitted', 'under_review'];
const OPEN_ISSUES = ['open', 'acknowledged', 'in_progress', 'escalated'];

async function collegeCounts() {
  const { rows } = await query(
    `SELECT (SELECT COUNT(*)::int FROM students WHERE status = ANY($1::text[])) AS students,
            (SELECT COUNT(*)::int FROM faculty WHERE upper(status) = 'ACTIVE') AS faculty,
            (SELECT COUNT(*)::int FROM non_teaching_staff WHERE upper(status) = 'ACTIVE') AS staff,
            (SELECT COUNT(*)::int FROM departments) AS departments`,
    [ROSTER],
  );
  return rows[0];
}

/** Per department: faculty, open requests, fees of the year, official eligibility. */
async function departmentExtras(year, departmentId = null) {
  const { rows } = await query(
    `SELECT d.department_id,
            (SELECT COUNT(*)::int FROM faculty f WHERE f.department_id = d.department_id AND upper(f.status) = 'ACTIVE') AS faculty,
            (SELECT COUNT(*)::int FROM requests r
              WHERE r.current_scope_department_id = d.department_id AND r.status = ANY($2::text[])) AS open_requests,
            (SELECT COALESCE(SUM(v.balance), 0)::numeric(12,2) FROM v_student_fee_dues v JOIN students st ON st.library_id = v.student_id
              WHERE st.department_id = d.department_id AND v.academic_year = $1) AS fees_outstanding,
            (SELECT COALESCE(SUM(v.balance) FILTER (WHERE v.is_overdue), 0)::numeric(12,2) FROM v_student_fee_dues v
               JOIN students st ON st.library_id = v.student_id
              WHERE st.department_id = d.department_id AND v.academic_year = $1) AS fees_overdue,
            (SELECT COUNT(*)::int FROM exam_feed.v_exam_eligibility e JOIN students st ON st.library_id = e.library_id
              WHERE st.department_id = d.department_id AND e.academic_year = $1) AS eligibility_total,
            (SELECT COUNT(*)::int FROM exam_feed.v_exam_eligibility e JOIN students st ON st.library_id = e.library_id
              WHERE st.department_id = d.department_id AND e.academic_year = $1 AND e.result = 'Eligible') AS eligibility_eligible,
            (SELECT COUNT(*)::int FROM exam_feed.v_exam_eligibility e JOIN students st ON st.library_id = e.library_id
              WHERE st.department_id = d.department_id AND e.academic_year = $1 AND e.result = 'Marks pending') AS eligibility_pending
       FROM departments d
      WHERE $3::bigint IS NULL OR d.department_id = $3`,
    [year, OPEN_REQUESTS, departmentId],
  );
  return rows;
}

/** Per section of a department: official eligibility and fees of the year. */
async function sectionExtras(year, departmentId) {
  const { rows } = await query(
    `SELECT sec.section_id,
            (SELECT COUNT(*) FILTER (WHERE e.result = 'Eligible')::int FROM exam_feed.v_exam_eligibility e
               JOIN students st ON st.library_id = e.library_id WHERE st.section_id = sec.section_id AND e.academic_year = $1) AS eligible,
            (SELECT COUNT(*)::int FROM exam_feed.v_exam_eligibility e
               JOIN students st ON st.library_id = e.library_id WHERE st.section_id = sec.section_id AND e.academic_year = $1) AS eligibility_total,
            (SELECT COALESCE(SUM(v.balance), 0)::numeric(12,2) FROM v_student_fee_dues v JOIN students st ON st.library_id = v.student_id
              WHERE st.section_id = sec.section_id AND v.academic_year = $1) AS fees_outstanding
       FROM sections sec WHERE sec.department_id = $2`,
    [year, departmentId],
  );
  return rows;
}

/** College-wide fee defaulters (named, Q3), optional department and minimum overdue. */
async function defaulters({ departmentId, minOverdue, academicYear, page, pageSize }) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, d.department_code, ${SECTION_LABEL} AS section,
            SUM(fd.balance)::numeric(12,2) AS due,
            COALESCE(SUM(fd.balance) FILTER (WHERE fd.is_overdue), 0)::numeric(12,2) AS overdue,
            MIN(fd.due_date) FILTER (WHERE fd.balance > 0) AS oldest_due_date,
            COUNT(*) OVER () AS total
       FROM v_student_fee_dues fd
       JOIN students st   ON st.library_id = fd.student_id
       LEFT JOIN sections sec  ON sec.section_id = st.section_id
       LEFT JOIN semesters sem ON sem.semester_id = sec.semester_id
       LEFT JOIN departments d ON d.department_id = st.department_id
      WHERE st.status = ANY($1::text[]) AND fd.balance > 0
        AND ($2::bigint IS NULL OR st.department_id = $2)
        AND ($3::text IS NULL OR fd.academic_year = $3)
      GROUP BY st.library_id, st.usn, st.name, d.department_code, sem.semester_number, sec.section_name
     HAVING COALESCE(SUM(fd.balance) FILTER (WHERE fd.is_overdue), 0) >= $4
      ORDER BY overdue DESC, due DESC, st.usn NULLS LAST, st.name
      LIMIT $5 OFFSET $6`,
    [ROSTER, departmentId || null, academicYear || null, minOverdue || 0, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

/**
 * Lab issues the HOD has not settled: escalated and still open for at least
 * `days` days, or escalated where the department has no HOD account.
 */
async function labEscalations(days, timezone) {
  const { rows } = await query(
    `SELECT i.issue_id, i.title, i.description, i.severity, i.status, i.escalated_at, i.escalation_reason, i.created_at,
            l.lab_id, l.lab_code, l.lab_name, d.department_id, d.department_code, e.name AS equipment,
            COALESCE(hf.name, hu.username) AS escalated_to,
            ((NOW() AT TIME ZONE $2)::date - (i.escalated_at AT TIME ZONE $2)::date) AS days_with_hod
       FROM lab_issue_reports i
       JOIN laboratories l ON l.lab_id = i.lab_id
       LEFT JOIN departments d ON d.department_id = l.department_id
       LEFT JOIN lab_equipment e ON e.equipment_id = i.equipment_id
       LEFT JOIN users hu ON hu.user_id = i.escalated_to_user_id
       LEFT JOIN faculty hf ON hf.faculty_id = hu.faculty_id
      WHERE i.status = 'escalated'
        AND (i.escalated_at <= NOW() - make_interval(days => $1::int) OR fn_wf_hod_user(l.department_id) IS NULL)
      ORDER BY i.escalated_at`,
    [days, timezone],
  );
  return rows;
}

/** Placements of the year (definitions in docs/api/principal.md). */
async function placements(year) {
  const { rows } = await query(
    `SELECT COUNT(*) FILTER (WHERE status <> 'revoked' AND placement_type <> 'internship')::int AS offers,
            COUNT(DISTINCT student_id) FILTER (WHERE status IN ('offered', 'accepted', 'joined')
                                                AND placement_type <> 'internship')::int AS students_placed,
            MAX(package_lpa) FILTER (WHERE status <> 'revoked' AND placement_type <> 'internship') AS highest_lpa
       FROM placements WHERE academic_year = $1`,
    [year],
  );
  return rows[0];
}

async function openLabIssues() {
  const { rows } = await query('SELECT COUNT(*)::int AS n FROM lab_issue_reports WHERE status = ANY($1::text[])', [OPEN_ISSUES]);
  return rows[0].n;
}

module.exports = {
  collegeCounts, departmentExtras, sectionExtras, defaulters, labEscalations, placements, openLabIssues,
};
