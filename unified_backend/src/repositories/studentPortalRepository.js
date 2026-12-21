/**
 * Student portal reads (Phase 3 step 3; docs/api/student.md).
 *
 * Every function takes the student's library_id (and the section / year
 * resolved by `context`) — never an id from the URL. The parent portal
 * (step 5) reuses these for a linked child.
 *
 * "Current" = the student's section and the latest academic year that has
 * classes for that section (students.academic_year when there are none).
 */

const { query } = require('../config/db');
const config = require('../config');

const TZ = config.college.timezone;

/** IA of a class counts as approved only when both workflow levels are approved (as exam_feed). */
const IA_APPROVED_SQL = `EXISTS (
  SELECT 1 FROM class_workflows cw
    JOIN section_workflows sw ON sw.section_workflow_id = cw.section_workflow_id
   WHERE cw.class_id = c.class_id AND cw.kind = 'IA' AND cw.status = 'approved' AND sw.status = 'approved')`;

async function context(libraryId) {
  const { rows } = await query(
    `SELECT s.library_id, s.usn, s.name, s.email, s.phone, s.gender, s.status,
            s.admission_year, s.section_id, s.department_id, s.semester_id,
            d.department_code, d.department_name, p.program_name,
            sem.semester_number, sec.section_name,
            COALESCE((SELECT max(c.academic_year) FROM classes c WHERE c.section_id = s.section_id),
                     s.academic_year) AS academic_year
       FROM students s
       JOIN departments d    ON d.department_id = s.department_id
       LEFT JOIN programs p  ON p.program_id = s.program_id
       JOIN semesters sem    ON sem.semester_id = s.semester_id
       JOIN sections sec     ON sec.section_id = s.section_id
      WHERE s.library_id = $1`,
    [libraryId],
  );
  const st = rows[0];
  if (!st) return null;
  const settings = (await query('SELECT * FROM fn_academic_settings($1)', [st.academic_year])).rows[0];
  return { ...st, section_id: Number(st.section_id), department_id: Number(st.department_id), settings };
}

async function classTeacher(sectionId, year) {
  const { rows } = await query(
    `SELECT f.name
       FROM user_roles ur
       JOIN roles r   ON r.role_id = ur.role_id AND r.role_name = 'class_teacher'
       JOIN users u   ON u.user_id = ur.user_id
       JOIN faculty f ON f.faculty_id = u.faculty_id
      WHERE ur.is_active AND ur.scope_section_id = $1
        AND (ur.scope_academic_year IS NULL OR ur.scope_academic_year = $2)
      ORDER BY ur.scope_academic_year NULLS LAST
      LIMIT 1`,
    [sectionId, year],
  );
  return rows[0] ? rows[0].name : null;
}

async function mentor(libraryId) {
  const { rows } = await query(
    `SELECT f.name
       FROM mentor_assignments ma JOIN faculty f ON f.faculty_id = ma.faculty_id
      WHERE ma.student_id = $1 AND ma.is_active
      ORDER BY ma.start_date DESC NULLS LAST, ma.mentor_assignment_id DESC
      LIMIT 1`,
    [libraryId],
  );
  return rows[0] ? rows[0].name : null;
}

async function guardians(libraryId) {
  const { rows } = await query(
    `SELECT p.name, sp.relationship, sp.is_primary
       FROM student_parents sp JOIN parents p ON p.parent_id = sp.parent_id
      WHERE sp.student_id = $1
      ORDER BY sp.is_primary DESC, p.name`,
    [libraryId],
  );
  return rows;
}

const TIMETABLE_SELECT = `
  SELECT t.day_of_week, t.period, t.room_number, c.class_id,
         sub.subject_code, sub.subject_name, f.name AS faculty_name
    FROM timetable t
    JOIN classes c    ON c.class_id = t.class_id
    JOIN subjects sub ON sub.subject_id = c.subject_id
    LEFT JOIN faculty f ON f.faculty_id = c.faculty_id
   WHERE c.section_id = $1 AND c.academic_year = $2`;

async function timetable(sectionId, year) {
  const { rows } = await query(
    `${TIMETABLE_SELECT}
      ORDER BY array_position(ARRAY['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']::text[],
                              t.day_of_week::text), t.period`,
    [sectionId, year],
  );
  return rows;
}

/** Today's periods (college time zone) with the student's attendance for each, if marked. */
async function today(libraryId, sectionId, year) {
  const { rows } = await query(
    `SELECT x.*, a.status AS attendance
       FROM (${TIMETABLE_SELECT}
               AND t.day_of_week = to_char(NOW() AT TIME ZONE $4, 'FMDay')) x
       LEFT JOIN attendance a
              ON a.student_id = $3 AND a.class_id = x.class_id AND a.period = x.period
             AND a.attendance_date = (NOW() AT TIME ZONE $4)::date
      ORDER BY x.period`,
    [sectionId, year, libraryId, TZ],
  );
  return rows;
}

/**
 * Per subject: periods conducted / attended. Live (sessions recorded for the
 * class; a session without a row for the student counts as absent) until the
 * HOD approves the section's attendance, then the frozen final summary.
 */
async function attendanceSummary(libraryId, sectionId, year) {
  const { rows } = await query(
    `WITH my AS (
       SELECT c.class_id, sub.subject_code, sub.subject_name
         FROM classes c JOIN subjects sub ON sub.subject_id = c.subject_id
        WHERE c.section_id = $2 AND c.academic_year = $3
     ), sessions AS (
       SELECT a.class_id, COUNT(DISTINCT (a.attendance_date, a.period)) AS n
         FROM attendance a JOIN my ON my.class_id = a.class_id
        GROUP BY a.class_id
     ), mine AS (
       SELECT a.class_id, COUNT(*) FILTER (WHERE a.status = 'Present') AS attended
         FROM attendance a JOIN my ON my.class_id = a.class_id
        WHERE a.student_id = $1
        GROUP BY a.class_id
     ), fin AS (
       SELECT afs.class_id, afs.periods_conducted, afs.periods_attended
         FROM attendance_final_summary afs
         JOIN section_workflows sw ON sw.section_workflow_id = afs.section_workflow_id
                                  AND sw.kind = 'ATTENDANCE' AND sw.status = 'approved'
        WHERE afs.student_id = $1 AND afs.is_current
     )
     SELECT my.class_id, my.subject_code, my.subject_name,
            COALESCE(fin.periods_conducted, sessions.n, 0)::int AS conducted,
            COALESCE(fin.periods_attended, mine.attended, 0)::int AS attended,
            (fin.class_id IS NOT NULL) AS finalised
       FROM my
       LEFT JOIN sessions ON sessions.class_id = my.class_id
       LEFT JOIN mine     ON mine.class_id = my.class_id
       LEFT JOIN fin      ON fin.class_id = my.class_id
      ORDER BY my.subject_code`,
    [libraryId, sectionId, year],
  );
  return rows;
}

/** The student's per-period log for one subject of the current classes. */
async function attendanceLog(libraryId, sectionId, year, subjectCode, { page, pageSize }) {
  const { rows } = await query(
    `WITH cls AS (
       SELECT c.class_id FROM classes c JOIN subjects sub ON sub.subject_id = c.subject_id
        WHERE c.section_id = $2 AND c.academic_year = $3 AND sub.subject_code = $4
     ), sessions AS (
       SELECT DISTINCT a.attendance_date, a.period
         FROM attendance a JOIN cls ON cls.class_id = a.class_id
     )
     SELECT s.attendance_date, s.period, COALESCE(a.status, 'Absent') AS status,
            COUNT(*) OVER () AS total
       FROM sessions s
       LEFT JOIN attendance a ON a.student_id = $1 AND a.class_id = (SELECT class_id FROM cls)
                             AND a.attendance_date = s.attendance_date AND a.period = s.period
      ORDER BY s.attendance_date DESC, s.period DESC
      LIMIT $5 OFFSET $6`,
    [libraryId, sectionId, year, subjectCode, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

/** IA / assignment / CIE per subject (v_cie_marks) with the HOD-approval flag. */
async function marks(libraryId, sectionId, year) {
  const { rows } = await query(
    `SELECT c.class_id, sub.subject_code, sub.subject_name,
            cm.ia1, cm.ia2, cm.ia3, cm.ia_marks, cm.assignment_marks, cm.assignments_counted,
            cm.ia_scaled, cm.assignment_scaled, cm.cie,
            ${IA_APPROVED_SQL} AS approved
       FROM classes c
       JOIN subjects sub ON sub.subject_id = c.subject_id
       LEFT JOIN v_cie_marks cm ON cm.class_id = c.class_id AND cm.student_id = $1
      WHERE c.section_id = $2 AND c.academic_year = $3
      ORDER BY sub.subject_code`,
    [libraryId, sectionId, year],
  );
  return rows;
}

async function assignments(libraryId, sectionId, year) {
  const { rows } = await query(
    `SELECT a.assignment_id, a.title, a.description, a.due_date, a.marks AS max_marks, a.status,
            a.attachment_url, sub.subject_code, sub.subject_name,
            s.submitted_at, s.marks, s.remarks,
            ${IA_APPROVED_SQL} AS approved,
            (a.status = 'Open' AND s.submitted_at IS NULL
              AND (a.due_date IS NULL OR a.due_date >= (NOW() AT TIME ZONE $4)::date)) AS pending
       FROM assignments a
       JOIN classes c    ON c.class_id = a.class_id
       JOIN subjects sub ON sub.subject_id = c.subject_id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.assignment_id AND s.student_id = $1
      WHERE c.section_id = $2 AND c.academic_year = $3
      ORDER BY a.due_date DESC NULLS LAST, a.assignment_id DESC`,
    [libraryId, sectionId, year, TZ],
  );
  return rows;
}

/** Published university results only. */
async function results(libraryId) {
  const { rows } = await query(
    `SELECT er.academic_year, sem.semester_number, sub.subject_code, sub.subject_name, er.exam_type,
            er.attempt_number, er.marks_obtained, er.max_marks, er.grade, er.result_status, er.published_at
       FROM exam_results er
       JOIN subjects sub ON sub.subject_id = er.subject_id
       LEFT JOIN semesters sem ON sem.semester_id = er.semester_id
      WHERE er.student_id = $1 AND er.published_at IS NOT NULL AND er.published_at <= NOW()
      ORDER BY er.academic_year DESC, sem.semester_number DESC NULLS LAST, sub.subject_code,
               er.exam_type, er.attempt_number`,
    [libraryId],
  );
  return rows;
}

/** The official result from exam_feed (only approved IA / finalised attendance count). */
async function eligibility(libraryId, year) {
  const { rows } = await query(
    `SELECT result, is_eligible, reasons, subjects, min_cie, cie_out_of, min_attendance, condonation_min
       FROM exam_feed.v_exam_eligibility
      WHERE library_id = $1 AND academic_year = $2`,
    [libraryId, year],
  );
  return rows[0] || null;
}

async function feeSummary(libraryId) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(balance), 0)::numeric(12,2)                         AS due,
            COALESCE(SUM(balance) FILTER (WHERE is_overdue), 0)::numeric(12,2) AS overdue,
            MIN(due_date) FILTER (WHERE balance > 0)                        AS next_due_date,
            COALESCE(SUM(balance) FILTER (WHERE clearance_group IN ('academic', 'exam')), 0) = 0 AS cleared,
            COUNT(*)::int                                                    AS demands
       FROM v_student_fee_dues WHERE student_id = $1`,
    [libraryId],
  );
  return rows[0];
}

async function announcements(sectionId, departmentId, { page, pageSize }) {
  const { rows } = await query(
    `SELECT a.announcement_id, a.title, a.body, a.priority, a.created_at, a.expires_at,
            CASE WHEN a.section_id IS NOT NULL THEN 'Section'
                 WHEN a.department_id IS NOT NULL THEN 'Department'
                 ELSE 'College' END AS scope,
            COALESCE(f.name, 'College office') AS author,
            COUNT(*) OVER () AS total
       FROM announcements a
       LEFT JOIN faculty f ON f.faculty_id = a.author_faculty_id
      WHERE a.is_active AND (a.expires_at IS NULL OR a.expires_at > NOW())
        AND (a.section_id = $1 OR a.department_id = $2 OR (a.section_id IS NULL AND a.department_id IS NULL))
      ORDER BY a.created_at DESC, a.announcement_id DESC
      LIMIT $3 OFFSET $4`,
    [sectionId, departmentId, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function openRequestCount(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM requests
      WHERE requester_user_id = $1 AND status IN ('submitted', 'under_review')`,
    [userId],
  );
  return rows[0].n;
}

module.exports = {
  context,
  classTeacher,
  mentor,
  guardians,
  timetable,
  today,
  attendanceSummary,
  attendanceLog,
  marks,
  assignments,
  results,
  eligibility,
  feeSummary,
  announcements,
  openRequestCount,
};
