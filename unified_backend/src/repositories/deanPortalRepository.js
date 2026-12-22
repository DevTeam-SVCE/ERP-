/**
 * Dean portal queries (Phase 3 step 10; docs/api/dean.md). College-wide
 * academics, read-only. No fee data (Q3): eligibility here is ACADEMIC —
 * fee reasons are removed and the result recomputed without them.
 */

const { query } = require('../config/db');
const { ROSTER, SECTION_LABEL } = require('./hodPortalRepository');

/** Latest academic year with classes (else the latest settings year). */
async function collegeYear() {
  const { rows } = await query(
    `SELECT COALESCE((SELECT MAX(academic_year) FROM classes), (SELECT MAX(academic_year) FROM academic_settings)) AS year`,
  );
  return rows[0].year;
}

async function departmentExists(departmentId) {
  const { rows } = await query('SELECT 1 FROM departments WHERE department_id = $1', [departmentId]);
  return rows.length > 0;
}

/** One row per department: students, sections, attendance, workflows, CIE. */
async function departmentStats(year, minAttendance, minCie, departmentId = null) {
  const { rows } = await query(
    `WITH att AS (
       SELECT s.department_id, a.student_id,
              COUNT(*) FILTER (WHERE a.status = 'Present') AS present, COUNT(*) AS total
         FROM attendance a JOIN classes c ON c.class_id = a.class_id JOIN sections s ON s.section_id = c.section_id
        WHERE c.academic_year = $1
        GROUP BY s.department_id, a.student_id),
     att_d AS (
       SELECT department_id, SUM(present)::int AS present, SUM(total)::int AS total,
              COUNT(*) FILTER (WHERE 100.0 * present / total < $2)::int AS below
         FROM att GROUP BY department_id),
     wf AS (
       SELECT w.department_id,
              COUNT(*) FILTER (WHERE w.kind = 'IA' AND w.status = 'approved')::int AS ia_ok,
              COUNT(*) FILTER (WHERE w.kind = 'ATTENDANCE' AND w.status = 'approved')::int AS att_ok,
              COUNT(*) FILTER (WHERE w.status = 'submitted_to_hod')::int AS waiting
         FROM section_workflows w WHERE w.academic_year = $1 GROUP BY w.department_id),
     cie AS (
       SELECT s.department_id, COUNT(*)::int AS subjects,
              COUNT(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM class_workflows cw JOIN section_workflows sw ON sw.section_workflow_id = cw.section_workflow_id
                 WHERE cw.class_id = c.class_id AND cw.kind = 'IA' AND cw.status = 'approved' AND sw.status = 'approved'))::int AS approved
         FROM classes c JOIN sections s ON s.section_id = c.section_id
        WHERE c.academic_year = $1 GROUP BY s.department_id),
     cie_low AS (
       SELECT s.department_id, COUNT(*)::int AS below
         FROM v_cie_marks cm JOIN sections s ON s.section_id = cm.section_id
        WHERE cm.academic_year = $1 AND cm.cie < $3 GROUP BY s.department_id)
     SELECT d.department_id, d.department_code, d.department_name,
            (SELECT COUNT(*)::int FROM students st WHERE st.department_id = d.department_id AND st.status = ANY($4::text[])) AS students,
            (SELECT COUNT(*)::int FROM sections s WHERE s.department_id = d.department_id) AS sections,
            COALESCE(att_d.present, 0) AS present, COALESCE(att_d.total, 0) AS total, COALESCE(att_d.below, 0) AS below_min_students,
            COALESCE(wf.ia_ok, 0) AS ia_approved_sections, COALESCE(wf.att_ok, 0) AS attendance_finalised_sections,
            COALESCE(wf.waiting, 0) AS waiting_on_hod,
            COALESCE(cie.subjects, 0) AS subjects, COALESCE(cie.approved, 0) AS subjects_approved,
            COALESCE(cie_low.below, 0) AS below_min_cie
       FROM departments d
       LEFT JOIN att_d   ON att_d.department_id = d.department_id
       LEFT JOIN wf      ON wf.department_id = d.department_id
       LEFT JOIN cie     ON cie.department_id = d.department_id
       LEFT JOIN cie_low ON cie_low.department_id = d.department_id
      WHERE $5::bigint IS NULL OR d.department_id = $5
      ORDER BY d.department_code`,
    [year, minAttendance, minCie, ROSTER, departmentId],
  );
  return rows;
}

// ── Eligibility, academic only ───────────────────────────────────────────────

/** exam_feed eligibility with fee reasons removed and the result recomputed without them. */
/**
 * Academic eligibility (dean): exam_feed's reasons without the fee ones. The
 * official result is never contradicted: officially Not Eligible with no
 * academic block → 'Not Eligible – non-academic hold' (reason "Non-academic
 * hold", no fee wording); never 'Eligible' when the official result is not.
 */
const NON_ACADEMIC_HOLD = 'Not Eligible – non-academic hold';
const ACADEMIC_ELIGIBILITY = `
  SELECT e.library_id, e.usn, e.name, e.academic_year, st.department_id, st.section_id,
         -- The official non-academic block (exam_feed: fee clearance required and a blocking balance).
         CASE WHEN e.result = 'Not Eligible' AND e.require_fee_paid AND COALESCE(e.fee_blocking_balance, 0) > 0
              THEN ar.reasons || ARRAY['Non-academic hold'] ELSE ar.reasons END AS academic_reasons,
         CASE
           WHEN e.result = 'Marks pending' THEN 'Marks pending'
           WHEN EXISTS (SELECT 1 FROM unnest(ar.reasons) r
                         WHERE r = 'USN not assigned' OR r LIKE 'CIE below %' OR r LIKE 'Attendance below %') THEN 'Not Eligible'
           WHEN e.result = 'Not Eligible' THEN '${NON_ACADEMIC_HOLD}'
           WHEN EXISTS (SELECT 1 FROM unnest(ar.reasons) r WHERE r LIKE '%(condonation)%') THEN 'Condonation'
           ELSE 'Eligible'
         END AS academic_result
    FROM exam_feed.v_exam_eligibility e
    JOIN students st ON st.library_id = e.library_id
    CROSS JOIN LATERAL (
      SELECT COALESCE(array_agg(r ORDER BY ord), '{}') AS reasons
        FROM unnest(e.reasons) WITH ORDINALITY AS u(r, ord)
       WHERE r NOT LIKE 'Fee balance%' AND r NOT LIKE 'No fee record%') ar`;

async function eligibilityCounts(year, departmentId = null) {
  const { rows } = await query(
    `SELECT x.department_id, x.academic_result, COUNT(*)::int AS n
       FROM (${ACADEMIC_ELIGIBILITY}) x
      WHERE x.academic_year = $1 AND ($2::bigint IS NULL OR x.department_id = $2)
      GROUP BY x.department_id, x.academic_result`,
    [year, departmentId],
  );
  return rows;
}

async function eligibilityList(year, { departmentId, sectionId, result, page, pageSize }) {
  const { rows } = await query(
    `SELECT x.library_id, x.usn, x.name, x.academic_result, x.academic_reasons, ${SECTION_LABEL} AS section,
            COUNT(*) OVER () AS total
       FROM (${ACADEMIC_ELIGIBILITY}) x
       LEFT JOIN sections sec  ON sec.section_id = x.section_id
       LEFT JOIN semesters sem ON sem.semester_id = sec.semester_id
       LEFT JOIN departments d ON d.department_id = sec.department_id
      WHERE x.academic_year = $1
        AND ($2::bigint IS NULL OR x.department_id = $2)
        AND ($3::bigint IS NULL OR x.section_id = $3)
        AND ($4::text IS NULL OR x.academic_result = $4)
      ORDER BY x.academic_result, x.usn NULLS LAST, x.name
      LIMIT $5 OFFSET $6`,
    [year, departmentId || null, sectionId || null, result || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

/** Per section of a department: academic eligibility counts. */
async function sectionEligibility(year, departmentId) {
  const { rows } = await query(
    `SELECT x.section_id, x.academic_result, COUNT(*)::int AS n
       FROM (${ACADEMIC_ELIGIBILITY}) x
      WHERE x.academic_year = $1 AND x.department_id = $2
      GROUP BY x.section_id, x.academic_result`,
    [year, departmentId],
  );
  return rows;
}

/** Per student of a section: academic eligibility. */
async function studentEligibility(year, sectionId) {
  const { rows } = await query(
    `SELECT x.library_id, x.academic_result, x.academic_reasons
       FROM (${ACADEMIC_ELIGIBILITY}) x WHERE x.academic_year = $1 AND x.section_id = $2`,
    [year, sectionId],
  );
  return rows;
}

// ── Sections ─────────────────────────────────────────────────────────────────

async function section(sectionId) {
  const { rows } = await query(
    `SELECT sec.section_id, sec.department_id, d.department_code, sem.semester_number, ${SECTION_LABEL} AS label
       FROM sections sec JOIN semesters sem ON sem.semester_id = sec.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE sec.section_id = $1`,
    [sectionId],
  );
  return rows[0] || null;
}

/** Approved CIE only (exam_feed: both workflow levels approved). */
async function approvedCie(sectionId, year) {
  const { rows } = await query(
    `SELECT f.library_id, f.subject_code, f.cie, f.cie_out_of
       FROM exam_feed.v_final_ia_marks f
       JOIN students st ON st.library_id = f.library_id
      WHERE st.section_id = $1 AND f.academic_year = $2`,
    [sectionId, year],
  );
  return rows;
}

// ── Workflows ────────────────────────────────────────────────────────────────

async function workflows(year, { status, kind, departmentId, page, pageSize, timezone }) {
  const { rows } = await query(
    `SELECT w.section_workflow_id, w.section_id, w.kind, w.status, w.academic_year, w.submitted_to_hod_at,
            w.decided_at, w.last_remarks, ${SECTION_LABEL} AS label, d.department_id, d.department_code,
            CASE WHEN w.status = 'submitted_to_hod'
                 THEN (SELECT COALESCE(f.name, u.username) FROM users u LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
                        WHERE u.user_id = COALESCE(w.hod_user_id, fn_wf_hod_user(w.department_id)))
                 WHEN w.status IN ('open', 'returned_to_class_teacher', 'reopened')
                 THEN (SELECT COALESCE(f.name, u.username) FROM users u LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
                        WHERE u.user_id = w.class_teacher_user_id)
            END AS waiting_on,
            CASE WHEN w.status = 'submitted_to_hod'
                 THEN ((NOW() AT TIME ZONE $7)::date - (w.submitted_to_hod_at AT TIME ZONE $7)::date)
                 ELSE NULL END AS waiting_days,
            COUNT(*) OVER () AS total
       FROM section_workflows w
       JOIN sections sec  ON sec.section_id = w.section_id
       JOIN semesters sem ON sem.semester_id = sec.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE w.academic_year = $1
        AND ($2::text IS NULL OR w.status = $2) AND ($3::text IS NULL OR w.kind = $3)
        AND ($4::bigint IS NULL OR sec.department_id = $4)
      ORDER BY (w.status = 'submitted_to_hod') DESC, w.submitted_to_hod_at NULLS LAST, d.department_code, label, w.kind
      LIMIT $5 OFFSET $6`,
    [year, status || null, kind || null, departmentId || null, pageSize, (page - 1) * pageSize, timezone],
  );
  return rows;
}

// ── Results ──────────────────────────────────────────────────────────────────

const RESULT_GROUPS = {
  department: { key: 'd.department_code', extra: '' },
  semester: { key: "d.department_code || ' sem ' || sem.semester_number", extra: '' },
  subject: { key: "sub.subject_code || ' ' || sub.subject_name", extra: '' },
};

/**
 * Pass % of PUBLISHED results: for each student × subject × exam the latest
 * attempt counts; pass / (pass + fail + absent). Withheld / cancelled /
 * pending are left out.
 */
async function results({ year, departmentId, groupBy }) {
  const g = RESULT_GROUPS[groupBy];
  const { rows } = await query(
    `WITH latest AS (
       SELECT DISTINCT ON (er.student_id, er.subject_id, er.exam_type) er.*
         FROM exam_results er
        WHERE er.published_at IS NOT NULL AND er.published_at <= NOW()
          AND ($1::text IS NULL OR er.academic_year = $1)
        ORDER BY er.student_id, er.subject_id, er.exam_type, er.attempt_number DESC)
     SELECT ${g.key} AS grp,
            COUNT(*) FILTER (WHERE l.result_status IN ('pass', 'fail', 'absent'))::int AS appeared,
            COUNT(*) FILTER (WHERE l.result_status = 'pass')::int AS passed,
            ROUND(100.0 * COUNT(*) FILTER (WHERE l.result_status = 'pass')
                  / NULLIF(COUNT(*) FILTER (WHERE l.result_status IN ('pass', 'fail', 'absent')), 0), 1) AS pass_percent
       FROM latest l
       JOIN students st   ON st.library_id = l.student_id
       JOIN departments d ON d.department_id = st.department_id
       JOIN subjects sub  ON sub.subject_id = l.subject_id
       LEFT JOIN semesters sem ON sem.semester_id = l.semester_id
      WHERE ($2::bigint IS NULL OR st.department_id = $2)
      GROUP BY ${g.key}
      ORDER BY ${g.key}`,
    [year || null, departmentId || null],
  );
  return rows;
}

/** Pass % per department for the dashboard (published, latest year with results). */
async function lastPassPercent() {
  const { rows } = await query(
    `WITH yr AS (SELECT MAX(academic_year) AS y FROM exam_results WHERE published_at IS NOT NULL AND published_at <= NOW()),
     latest AS (
       SELECT DISTINCT ON (er.student_id, er.subject_id, er.exam_type) er.*
         FROM exam_results er, yr
        WHERE er.published_at IS NOT NULL AND er.published_at <= NOW() AND er.academic_year = yr.y
        ORDER BY er.student_id, er.subject_id, er.exam_type, er.attempt_number DESC)
     SELECT st.department_id,
            ROUND(100.0 * COUNT(*) FILTER (WHERE l.result_status = 'pass')
                  / NULLIF(COUNT(*) FILTER (WHERE l.result_status IN ('pass', 'fail', 'absent')), 0), 1) AS pass_percent
       FROM latest l JOIN students st ON st.library_id = l.student_id
      GROUP BY st.department_id`,
  );
  return rows;
}

module.exports = {
  NON_ACADEMIC_HOLD,
  collegeYear, departmentExists, departmentStats,
  eligibilityCounts, eligibilityList, sectionEligibility, studentEligibility,
  section, approvedCie, workflows, results, lastPassPercent,
};
