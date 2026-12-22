/**
 * HOD portal SQL (Phase 3 step 7; docs/api/hod.md).
 *
 * Everything is limited to one department. A section belongs to the
 * department in sections.department_id (an ECE teacher's CSE class is the CSE
 * HOD's business); a faculty member belongs to faculty.department_id; a lab
 * to laboratories.department_id. Workflow decisions go through the database
 * functions (fn_wf_hod_decide, fn_wf_reopen), which check the HOD again.
 */

const { query } = require('../config/db');

const ROSTER = ['Enrolled', 'On Leave'];
const COORDINATOR_ROLES = ['timetable_coordinator', 'exam_coordinator', 'cultural_coordinator', 'placement_coordinator'];
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const SECTION_LABEL = `(d.department_code || ' ' || sem.semester_number || sec.section_name)`;

async function department(departmentId) {
  const { rows } = await query(
    'SELECT department_id, department_code, department_name FROM departments WHERE department_id = $1', [departmentId],
  );
  return rows[0] || null;
}

/** Latest academic year with classes in the department (else the latest settings year). */
async function currentYear(departmentId) {
  const { rows } = await query(
    `SELECT COALESCE((SELECT MAX(c.academic_year) FROM classes c JOIN sections s ON s.section_id = c.section_id
                       WHERE s.department_id = $1),
                     (SELECT MAX(academic_year) FROM academic_settings)) AS year`,
    [departmentId],
  );
  return rows[0].year;
}

async function settings(year) {
  const { rows } = await query('SELECT * FROM fn_academic_settings($1)', [year]);
  return rows[0];
}

async function counts(departmentId) {
  const { rows } = await query(
    `SELECT (SELECT COUNT(*)::int FROM students WHERE department_id = $1 AND status = ANY($2::text[])) AS students,
            (SELECT COUNT(*)::int FROM faculty WHERE department_id = $1 AND upper(status) = 'ACTIVE') AS faculty,
            (SELECT COUNT(*)::int FROM sections WHERE department_id = $1) AS sections,
            (SELECT COUNT(*)::int FROM laboratories WHERE department_id = $1 AND is_active) AS labs`,
    [departmentId, ROSTER],
  );
  return rows[0];
}

// ── sections ────────────────────────────────────────────────────────────────

/** The section if it is in the department; null otherwise. */
async function deptSection(departmentId, sectionId) {
  const { rows } = await query(
    `SELECT sec.section_id, sec.section_name, sec.department_id, sem.semester_number, d.department_code,
            ${SECTION_LABEL} AS label
       FROM sections sec
       JOIN semesters sem  ON sem.semester_id = sec.semester_id
       JOIN departments d  ON d.department_id = sec.department_id
      WHERE sec.section_id = $1 AND sec.department_id = $2`,
    [sectionId, departmentId],
  );
  return rows[0] || null;
}

async function sections(departmentId, year) {
  const { rows } = await query(
    `SELECT sec.section_id, ${SECTION_LABEL} AS label, sem.semester_number,
            (SELECT COUNT(*)::int FROM students st WHERE st.section_id = sec.section_id AND st.status = ANY($3::text[])) AS students,
            (SELECT COUNT(*)::int FROM classes c WHERE c.section_id = sec.section_id AND c.academic_year = $2) AS subjects,
            (SELECT f.name FROM class_teacher_assignments cta JOIN faculty f ON f.faculty_id = cta.faculty_id
              WHERE cta.section_id = sec.section_id AND cta.academic_year = $2 AND cta.is_active) AS class_teacher,
            (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
               FROM attendance a JOIN classes c ON c.class_id = a.class_id
              WHERE c.section_id = sec.section_id AND c.academic_year = $2) AS attendance_percent,
            (SELECT status FROM section_workflows w WHERE w.section_id = sec.section_id AND w.academic_year = $2 AND w.kind = 'IA') AS ia_status,
            (SELECT status FROM section_workflows w WHERE w.section_id = sec.section_id AND w.academic_year = $2 AND w.kind = 'ATTENDANCE') AS attendance_status
       FROM sections sec
       JOIN semesters sem ON sem.semester_id = sec.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE sec.department_id = $1
      ORDER BY sem.semester_number, sec.section_name`,
    [departmentId, year, ROSTER],
  );
  return rows;
}

async function sectionSubjects(sectionId, year) {
  const { rows } = await query(
    `SELECT c.class_id, sub.subject_code, sub.subject_name, f.faculty_id, f.name AS faculty, fd.department_code AS faculty_department,
            (SELECT COUNT(DISTINCT (a.attendance_date, a.period))::int FROM attendance a WHERE a.class_id = c.class_id) AS periods_conducted,
            (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
               FROM attendance a WHERE a.class_id = c.class_id) AS attendance_percent,
            ia.status AS ia_status, att.status AS attendance_status,
            (SELECT COUNT(*)::int FROM v_cie_marks cm WHERE cm.class_id = c.class_id AND cm.cie IS NOT NULL) AS cie_entered,
            (SELECT ROUND(AVG(cm.cie), 1) FROM v_cie_marks cm WHERE cm.class_id = c.class_id) AS cie_average,
            (SELECT COUNT(*)::int FROM v_cie_marks cm WHERE cm.class_id = c.class_id
                AND cm.cie < (fn_academic_settings($2)).min_cie) AS cie_below_min
       FROM classes c
       JOIN subjects sub ON sub.subject_id = c.subject_id
       JOIN faculty f    ON f.faculty_id = c.faculty_id
       LEFT JOIN departments fd ON fd.department_id = f.department_id
       LEFT JOIN class_workflows ia  ON ia.class_id = c.class_id AND ia.kind = 'IA'
       LEFT JOIN class_workflows att ON att.class_id = c.class_id AND att.kind = 'ATTENDANCE'
      WHERE c.section_id = $1 AND c.academic_year = $2
      ORDER BY sub.subject_code`,
    [sectionId, year],
  );
  return rows;
}

/** Per student overall live attendance in the section's classes of the year. */
async function sectionAttendance(sectionId, year) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name,
            ROUND(100.0 * COUNT(a.*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(a.*), 0), 1) AS percent
       FROM students st
       LEFT JOIN classes c    ON c.section_id = st.section_id AND c.academic_year = $2
       LEFT JOIN attendance a ON a.class_id = c.class_id AND a.student_id = st.library_id
      WHERE st.section_id = $1 AND st.status = ANY($3::text[])
      GROUP BY st.library_id, st.usn, st.name
      ORDER BY percent NULLS LAST, st.usn NULLS LAST, st.name`,
    [sectionId, year, ROSTER],
  );
  return rows;
}

async function classTeacherOf(sectionId, year) {
  const { rows } = await query(
    `SELECT cta.cta_id, f.faculty_id, f.name FROM class_teacher_assignments cta JOIN faculty f ON f.faculty_id = cta.faculty_id
      WHERE cta.section_id = $1 AND cta.academic_year = $2 AND cta.is_active`,
    [sectionId, year],
  );
  return rows[0] || null;
}

async function activeCrs(sectionId, year) {
  const { rows } = await query(
    `SELECT ca.student_id, st.name, st.usn FROM cr_assignments ca JOIN students st ON st.library_id = ca.student_id
      WHERE ca.section_id = $1 AND ca.academic_year = $2 AND ca.is_active ORDER BY st.name`,
    [sectionId, year],
  );
  return rows;
}

// ── approvals ───────────────────────────────────────────────────────────────

async function approvals(departmentId, statuses) {
  const { rows } = await query(
    `SELECT w.section_id, w.kind, w.academic_year, w.status, w.submitted_to_hod_at, w.decided_at, w.last_remarks,
            ${SECTION_LABEL} AS label,
            (SELECT f.name FROM users u JOIN faculty f ON f.faculty_id = u.faculty_id WHERE u.user_id = w.class_teacher_user_id) AS class_teacher
       FROM section_workflows w
       JOIN sections sec  ON sec.section_id = w.section_id
       JOIN semesters sem ON sem.semester_id = sec.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE sec.department_id = $1 AND w.status = ANY($2::text[])
      ORDER BY w.submitted_to_hod_at NULLS LAST, w.section_id, w.kind`,
    [departmentId, statuses],
  );
  return rows;
}

async function approvalCounts(departmentId, year) {
  const { rows } = await query(
    `SELECT COUNT(*) FILTER (WHERE w.status = 'returned_to_class_teacher')::int AS returned,
            COUNT(*) FILTER (WHERE w.status = 'approved')::int AS approved
       FROM section_workflows w JOIN sections sec ON sec.section_id = w.section_id
      WHERE sec.department_id = $1 AND w.academic_year = $2`,
    [departmentId, year],
  );
  return rows[0];
}

/** The section's workflow of this kind: the given year, else the latest. */
async function workflow(sectionId, kind, year) {
  const { rows } = await query(
    `SELECT * FROM section_workflows
      WHERE section_id = $1 AND kind = $2 AND ($3::text IS NULL OR academic_year = $3)
      ORDER BY academic_year DESC LIMIT 1`,
    [sectionId, kind, year || null],
  );
  return rows[0] || null;
}

async function reviewMarks(sectionId, year) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, sub.subject_code, im.ia1, im.ia2, im.ia3,
            cm.ia_scaled, cm.assignment_scaled, cm.cie
       FROM students st
       JOIN classes c    ON c.section_id = st.section_id AND c.academic_year = $2
       JOIN subjects sub ON sub.subject_id = c.subject_id
       LEFT JOIN ia_marks im    ON im.class_id = c.class_id AND im.student_id = st.library_id
       LEFT JOIN v_cie_marks cm ON cm.class_id = c.class_id AND cm.student_id = st.library_id
      WHERE st.section_id = $1 AND st.status = ANY($3::text[])
      ORDER BY st.usn NULLS LAST, st.name, sub.subject_code`,
    [sectionId, year, ROSTER],
  );
  return rows;
}

async function reviewAttendance(sectionId, year) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, sub.subject_code,
            (SELECT COUNT(DISTINCT (a.attendance_date, a.period))::int FROM attendance a WHERE a.class_id = c.class_id) AS conducted,
            (SELECT COUNT(*)::int FROM attendance a WHERE a.class_id = c.class_id AND a.student_id = st.library_id AND a.status = 'Present') AS attended
       FROM students st
       JOIN classes c    ON c.section_id = st.section_id AND c.academic_year = $2
       JOIN subjects sub ON sub.subject_id = c.subject_id
      WHERE st.section_id = $1 AND st.status = ANY($3::text[])
      ORDER BY st.usn NULLS LAST, st.name, sub.subject_code`,
    [sectionId, year, ROSTER],
  );
  return rows;
}

async function workflowHistory(sectionWorkflowId) {
  const { rows } = await query(
    `SELECT h.action, h.from_status, h.to_status, h.remarks, h.created_at, sub.subject_code,
            COALESCE(f.name, u.username) AS actor
       FROM academic_workflow_history h
       JOIN users u ON u.user_id = h.actor_user_id
       LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
       LEFT JOIN class_workflows cw ON cw.class_workflow_id = h.class_workflow_id
       LEFT JOIN classes c ON c.class_id = cw.class_id
       LEFT JOIN subjects sub ON sub.subject_id = c.subject_id
      WHERE h.section_workflow_id = $1
      ORDER BY h.created_at, h.history_id`,
    [sectionWorkflowId],
  );
  return rows;
}

async function hodDecide(db, kind, sectionId, year, userId, decision, remarks) {
  const { rows } = await db.query('SELECT fn_wf_hod_decide($1, $2, $3, $4, $5, $6) AS status',
    [kind, sectionId, year, userId, decision, remarks]);
  return rows[0].status;
}

async function reopen(db, kind, sectionId, year, userId, reason) {
  const { rows } = await db.query('SELECT fn_wf_reopen($1, $2, $3, $4, $5) AS status', [kind, sectionId, year, userId, reason]);
  return rows[0].status;
}

// ── faculty ─────────────────────────────────────────────────────────────────

async function deptFaculty(departmentId, facultyId) {
  const { rows } = await query(
    `SELECT faculty_id, name, employee_id, designation, status FROM faculty
      WHERE faculty_id = $1 AND department_id = $2`,
    [facultyId, departmentId],
  );
  return rows[0] || null;
}

async function facultyList(departmentId, year) {
  const { rows } = await query(
    `SELECT f.faculty_id, f.name, f.employee_id, f.designation, f.status,
            (SELECT COUNT(*)::int FROM classes c WHERE c.faculty_id = f.faculty_id AND c.academic_year = $2) AS classes,
            (SELECT COUNT(*)::int FROM timetable t JOIN classes c ON c.class_id = t.class_id
              WHERE c.faculty_id = f.faculty_id AND c.academic_year = $2) AS periods_per_week,
            (SELECT array_agg(sub.subject_code || ' ' || ${SECTION_LABEL} ORDER BY sub.subject_code)
               FROM classes c JOIN subjects sub ON sub.subject_id = c.subject_id
               JOIN sections sec ON sec.section_id = c.section_id JOIN semesters sem ON sem.semester_id = sec.semester_id
               JOIN departments d ON d.department_id = sec.department_id
              WHERE c.faculty_id = f.faculty_id AND c.academic_year = $2) AS teaching,
            (SELECT array_agg(${SECTION_LABEL}) FROM class_teacher_assignments cta
               JOIN sections sec ON sec.section_id = cta.section_id JOIN semesters sem ON sem.semester_id = sec.semester_id
               JOIN departments d ON d.department_id = sec.department_id
              WHERE cta.faculty_id = f.faculty_id AND cta.is_active) AS class_teacher_of,
            (SELECT COUNT(*)::int FROM mentor_assignments ma WHERE ma.faculty_id = f.faculty_id AND ma.is_active) AS mentees,
            (SELECT array_agg(r.role_name ORDER BY r.role_name) FROM coordinator_assignments ca JOIN roles r ON r.role_id = ca.role_id
              WHERE ca.faculty_id = f.faculty_id AND ca.department_id = $1) AS coordinator_roles
       FROM faculty f
      WHERE f.department_id = $1
      ORDER BY upper(f.status) = 'ACTIVE' DESC, f.name`,
    [departmentId, year],
  );
  return rows;
}

async function setClassTeacher(db, sectionId, year, facultyId, userId) {
  const { rows: old } = await db.query(
    `UPDATE class_teacher_assignments SET is_active = FALSE, end_date = CURRENT_DATE
      WHERE section_id = $1 AND academic_year = $2 AND is_active AND faculty_id <> $3
      RETURNING faculty_id`,
    [sectionId, year, facultyId],
  );
  const { rows: added } = await db.query(
    `INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year, assigned_by)
     SELECT $1::bigint, $2::bigint, $3::varchar, (SELECT faculty_id FROM users WHERE user_id = $4)
      WHERE NOT EXISTS (SELECT 1 FROM class_teacher_assignments
                         WHERE section_id = $2::bigint AND academic_year = $3::varchar AND is_active)
     RETURNING cta_id`,
    [facultyId, sectionId, year, userId],
  );
  return { previous: old.map((r) => Number(r.faculty_id)), changed: added.length > 0 };
}

async function setCoordinatorRoles(db, departmentId, facultyId, roles) {
  const { rows: removed } = await db.query(
    `DELETE FROM coordinator_assignments ca USING roles r
      WHERE r.role_id = ca.role_id AND ca.faculty_id = $1 AND ca.department_id = $2
        AND NOT (r.role_name = ANY($3::text[]))
      RETURNING r.role_name`,
    [facultyId, departmentId, roles],
  );
  const { rows: added } = await db.query(
    `INSERT INTO coordinator_assignments (faculty_id, role_id, department_id, assigned_date)
     SELECT $1, r.role_id, $2, CURRENT_DATE FROM roles r WHERE r.role_name = ANY($3::text[])
     ON CONFLICT (faculty_id, role_id, department_id) DO NOTHING
     RETURNING (SELECT role_name FROM roles WHERE role_id = coordinator_assignments.role_id) AS role_name`,
    [facultyId, departmentId, roles],
  );
  return { removed: removed.map((r) => r.role_name), added: added.map((r) => r.role_name) };
}

// ── timetable ───────────────────────────────────────────────────────────────

async function timetable(sectionId, year) {
  const { rows } = await query(
    `SELECT t.timetable_id, t.day_of_week, t.period, t.room_number, c.class_id, sub.subject_code, f.name AS faculty
       FROM timetable t
       JOIN classes c    ON c.class_id = t.class_id
       JOIN subjects sub ON sub.subject_id = c.subject_id
       JOIN faculty f    ON f.faculty_id = c.faculty_id
      WHERE c.section_id = $1 AND c.academic_year = $2
      ORDER BY array_position($3::text[], t.day_of_week::text), t.period`,
    [sectionId, year, DAYS],
  );
  return rows;
}

/** The class if its section is in the department. */
async function deptClass(departmentId, classId) {
  const { rows } = await query(
    `SELECT c.class_id, c.section_id, c.academic_year, c.faculty_id FROM classes c JOIN sections s ON s.section_id = c.section_id
      WHERE c.class_id = $1 AND s.department_id = $2`,
    [classId, departmentId],
  );
  return rows[0] || null;
}

async function deptSlot(departmentId, timetableId) {
  const { rows } = await query(
    `SELECT t.*, c.section_id, c.academic_year, c.faculty_id FROM timetable t
       JOIN classes c ON c.class_id = t.class_id JOIN sections s ON s.section_id = c.section_id
      WHERE t.timetable_id = $1 AND s.department_id = $2`,
    [timetableId, departmentId],
  );
  return rows[0] || null;
}

/** Another slot at the same time for the same section, or for the same teacher. */
async function slotClashes(db, cls, day, period, exceptId) {
  const { rows } = await db.query(
    `SELECT t.timetable_id, c.section_id = $1 AS same_section, sub.subject_code
       FROM timetable t JOIN classes c ON c.class_id = t.class_id JOIN subjects sub ON sub.subject_id = c.subject_id
      WHERE t.day_of_week = $3 AND t.period = $4 AND t.timetable_id <> COALESCE($5::bigint, -1)
        AND ((c.section_id = $1 AND c.academic_year = $6) OR c.faculty_id = $2)
      LIMIT 1`,
    [cls.section_id, cls.faculty_id, day, period, exceptId || null, cls.academic_year],
  );
  return rows[0] || null;
}

async function insertSlot(db, classId, day, period, room) {
  const { rows } = await db.query(
    `INSERT INTO timetable (class_id, day_of_week, period, room_number) VALUES ($1, $2, $3, $4) RETURNING *`,
    [classId, day, period, room ?? null],
  );
  return rows[0];
}

async function updateSlot(db, timetableId, classId, day, period, room) {
  const { rows } = await db.query(
    `UPDATE timetable SET class_id = $2, day_of_week = $3, period = $4, room_number = $5
      WHERE timetable_id = $1 RETURNING *`,
    [timetableId, classId, day, period, room ?? null],
  );
  return rows[0];
}

async function deleteSlot(db, timetableId) {
  await db.query('DELETE FROM timetable WHERE timetable_id = $1', [timetableId]);
}

// ── fees (Q3: HOD sees own department, named) ───────────────────────────────

async function feeSummary(departmentId) {
  const { rows } = await query(
    `SELECT COALESCE(SUM(d.balance), 0)::numeric(12,2) AS outstanding,
            COALESCE(SUM(d.balance) FILTER (WHERE d.is_overdue), 0)::numeric(12,2) AS overdue,
            COUNT(DISTINCT d.student_id) FILTER (WHERE d.balance > 0)::int AS students_with_dues,
            COUNT(DISTINCT d.student_id) FILTER (WHERE d.is_overdue AND d.balance > 0)::int AS students_overdue
       FROM v_student_fee_dues d JOIN students st ON st.library_id = d.student_id
      WHERE st.department_id = $1 AND st.status = ANY($2::text[])`,
    [departmentId, ROSTER],
  );
  return rows[0];
}

async function defaulters(departmentId, { sectionId, overdueOnly, page, pageSize }) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, ${SECTION_LABEL} AS section,
            SUM(fd.balance)::numeric(12,2) AS due,
            COALESCE(SUM(fd.balance) FILTER (WHERE fd.is_overdue), 0)::numeric(12,2) AS overdue,
            MIN(fd.due_date) AS oldest_due_date,
            COUNT(*) OVER () AS total
       FROM v_student_fee_dues fd
       JOIN students st   ON st.library_id = fd.student_id
       LEFT JOIN sections sec  ON sec.section_id = st.section_id
       LEFT JOIN semesters sem ON sem.semester_id = sec.semester_id
       LEFT JOIN departments d ON d.department_id = sec.department_id
      WHERE st.department_id = $1 AND st.status = ANY($2::text[]) AND fd.balance > 0
        AND ($3::bigint IS NULL OR st.section_id = $3)
      GROUP BY st.library_id, st.usn, st.name, d.department_code, sem.semester_number, sec.section_name
     HAVING (NOT $4::boolean OR COALESCE(SUM(fd.balance) FILTER (WHERE fd.is_overdue), 0) > 0)
      ORDER BY overdue DESC, due DESC, st.usn NULLS LAST
      LIMIT $5 OFFSET $6`,
    [departmentId, ROSTER, sectionId || null, !!overdueOnly, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

// ── labs ────────────────────────────────────────────────────────────────────

async function labs(departmentId) {
  const { rows } = await query(
    `SELECT l.lab_id, l.lab_code, l.lab_name, l.location, f.name AS incharge,
            (SELECT COUNT(*)::int FROM lab_issue_reports i
              WHERE i.lab_id = l.lab_id AND i.status IN ('open', 'acknowledged', 'in_progress')) AS open_issues,
            (SELECT COUNT(*)::int FROM lab_issue_reports i WHERE i.lab_id = l.lab_id AND i.status = 'escalated') AS escalated_issues,
            (SELECT COUNT(*)::int FROM lab_consumable_requests r WHERE r.lab_id = l.lab_id AND r.status = 'pending') AS pending_consumables
       FROM laboratories l LEFT JOIN faculty f ON f.faculty_id = l.faculty_incharge_id
      WHERE l.department_id = $1 AND l.is_active
      ORDER BY l.lab_code NULLS LAST, l.lab_name`,
    [departmentId],
  );
  return rows;
}

async function escalatedIssues(departmentId) {
  const { rows } = await query(
    `SELECT i.issue_id, i.lab_id, l.lab_code, i.title, i.description, i.severity, i.status,
            i.escalated_at, i.escalation_reason, i.created_at, e.name AS equipment,
            COALESCE(st.name, u.username) AS reported_by
       FROM lab_issue_reports i
       JOIN laboratories l ON l.lab_id = i.lab_id
       JOIN users u ON u.user_id = i.reported_by_user_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN lab_equipment e ON e.equipment_id = i.equipment_id
      WHERE l.department_id = $1 AND i.status = 'escalated'
      ORDER BY i.escalated_at`,
    [departmentId],
  );
  return rows;
}

async function issueForUpdate(db, departmentId, issueId) {
  const { rows } = await db.query(
    `SELECT i.*, fu.user_id AS incharge_user_id
       FROM lab_issue_reports i
       JOIN laboratories l ON l.lab_id = i.lab_id
       LEFT JOIN users fu ON fu.faculty_id = l.faculty_incharge_id
      WHERE i.issue_id = $1 AND l.department_id = $2 FOR UPDATE OF i`,
    [issueId, departmentId],
  );
  return rows[0] || null;
}

async function setIssueStatus(db, issueId, status, notes) {
  const { rows } = await db.query(
    `UPDATE lab_issue_reports SET status = $2::varchar,
            resolution_notes = CASE WHEN $2::varchar IN ('resolved', 'closed') THEN $3::text ELSE resolution_notes END
      WHERE issue_id = $1 RETURNING issue_id, status, resolved_at`,
    [issueId, status, notes ?? null],
  );
  return rows[0];
}

// ── dashboard extras ────────────────────────────────────────────────────────

async function attendanceOverview(departmentId, year, minPercent) {
  const { rows } = await query(
    `WITH per_student AS (
       SELECT a.student_id, 100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / COUNT(*) AS pct
         FROM attendance a JOIN classes c ON c.class_id = a.class_id JOIN sections s ON s.section_id = c.section_id
        WHERE s.department_id = $1 AND c.academic_year = $2
        GROUP BY a.student_id)
     SELECT (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
               FROM attendance a JOIN classes c ON c.class_id = a.class_id JOIN sections s ON s.section_id = c.section_id
              WHERE s.department_id = $1 AND c.academic_year = $2) AS department_percent,
            (SELECT COUNT(*)::int FROM per_student WHERE pct < $3) AS below_min`,
    [departmentId, year, minPercent],
  );
  return rows[0];
}

async function cieOverview(departmentId, year) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS subjects_total,
            COUNT(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM class_workflows cw JOIN section_workflows sw ON sw.section_workflow_id = cw.section_workflow_id
               WHERE cw.class_id = c.class_id AND cw.kind = 'IA' AND cw.status = 'approved' AND sw.status = 'approved'))::int AS subjects_approved,
            (SELECT COUNT(*)::int FROM v_cie_marks cm JOIN sections s2 ON s2.section_id = cm.section_id
              WHERE s2.department_id = $1 AND cm.academic_year = $2 AND cm.cie < (fn_academic_settings($2)).min_cie) AS below_min
       FROM classes c JOIN sections s ON s.section_id = c.section_id
      WHERE s.department_id = $1 AND c.academic_year = $2`,
    [departmentId, year],
  );
  return rows[0];
}

async function eligibilityCounts(departmentId, year) {
  const { rows } = await query(
    `SELECT e.result, COUNT(*)::int AS n
       FROM exam_feed.v_exam_eligibility e JOIN students st ON st.library_id = e.library_id
      WHERE st.department_id = $1 AND e.academic_year = $2
      GROUP BY e.result`,
    [departmentId, year],
  );
  return rows;
}

async function facultyUser(db, facultyId) {
  const { rows } = await db.query("SELECT user_id FROM users WHERE faculty_id = $1 AND status = 'active'", [facultyId]);
  return rows[0] ? rows[0].user_id : null;
}

module.exports = {
  ROSTER, COORDINATOR_ROLES, DAYS, SECTION_LABEL,
  department, currentYear, settings, counts,
  deptSection, sections, sectionSubjects, sectionAttendance, classTeacherOf, activeCrs,
  approvals, approvalCounts, workflow, reviewMarks, reviewAttendance, workflowHistory, hodDecide, reopen,
  deptFaculty, facultyList, setClassTeacher, setCoordinatorRoles,
  timetable, deptClass, deptSlot, slotClashes, insertSlot, updateSlot, deleteSlot,
  feeSummary, defaulters,
  labs, escalatedIssues, issueForUpdate, setIssueStatus,
  attendanceOverview, cieOverview, eligibilityCounts, facultyUser,
};
