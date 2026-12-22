/**
 * Faculty portal SQL (Phase 3 step 6; docs/api/faculty.md).
 *
 * Scope checks live here as plain lookups (owner of a class, class teacher of
 * a section, mentor of a student, in-charge of a lab); the service turns a
 * miss into 404. Business rules that the database already enforces (locks
 * EL423, workflow steps EWF01, mark ranges EVAL1, CR limit ELIM1) are left
 * to the database.
 */

const { query } = require('../config/db');

const ROSTER_STATUSES = ['Enrolled', 'On Leave'];

const IA_APPROVED_SQL = `EXISTS (
  SELECT 1 FROM class_workflows cw
    JOIN section_workflows sw ON sw.section_workflow_id = cw.section_workflow_id
   WHERE cw.class_id = c.class_id AND cw.kind = 'IA' AND cw.status = 'approved' AND sw.status = 'approved')`;

// ── who am I ────────────────────────────────────────────────────────────────

async function facultyInfo(facultyId) {
  const { rows } = await query(
    `SELECT f.faculty_id, f.name, f.employee_id, d.department_code
       FROM faculty f LEFT JOIN departments d ON d.department_id = f.department_id
      WHERE f.faculty_id = $1`,
    [facultyId],
  );
  return rows[0] || null;
}

/** Latest academic year in which this faculty member teaches (or settings' latest). */
async function currentYear(facultyId) {
  const { rows } = await query(
    `SELECT COALESCE((SELECT MAX(academic_year) FROM classes WHERE faculty_id = $1),
                     (SELECT MAX(academic_year) FROM academic_settings)) AS year`,
    [facultyId],
  );
  return rows[0].year;
}

// ── own classes ─────────────────────────────────────────────────────────────

const CLASS_SELECT = `
  SELECT c.class_id, c.section_id, c.academic_year, c.faculty_id, c.subject_id,
         sub.subject_code, sub.subject_name, sec.section_name, sem.semester_number, d.department_code,
         (SELECT COUNT(*)::int FROM students st
           WHERE st.section_id = c.section_id AND st.status = ANY($2::text[])) AS students,
         (SELECT COUNT(DISTINCT (a.attendance_date, a.period))::int FROM attendance a WHERE a.class_id = c.class_id) AS periods_conducted,
         (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
            FROM attendance a WHERE a.class_id = c.class_id) AS attendance_percent,
         ia.status AS ia_status, ia.last_remarks AS ia_remarks,
         att.status AS attendance_status, att.last_remarks AS attendance_remarks
    FROM classes c
    JOIN subjects sub    ON sub.subject_id = c.subject_id
    JOIN sections sec    ON sec.section_id = c.section_id
    JOIN semesters sem   ON sem.semester_id = c.semester_id
    JOIN departments d   ON d.department_id = sec.department_id
    LEFT JOIN class_workflows ia  ON ia.class_id = c.class_id AND ia.kind = 'IA'
    LEFT JOIN class_workflows att ON att.class_id = c.class_id AND att.kind = 'ATTENDANCE'`;

async function myClasses(facultyId, year) {
  const { rows } = await query(
    `${CLASS_SELECT}
      WHERE c.faculty_id = $1 AND c.academic_year = $3
      ORDER BY sub.subject_code, sec.section_name`,
    [facultyId, ROSTER_STATUSES, year],
  );
  return rows;
}

/** The class if this faculty member teaches it; null otherwise. */
async function ownClass(facultyId, classId) {
  const { rows } = await query(
    `${CLASS_SELECT} WHERE c.class_id = $3 AND c.faculty_id = $1`,
    [facultyId, ROSTER_STATUSES, classId],
  );
  return rows[0] || null;
}

/** Students below the minimum attendance in a class (live). */
async function belowMinCount(classId, minPercent) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM (
       SELECT a.student_id, 100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / COUNT(*) AS pct
         FROM attendance a WHERE a.class_id = $1 GROUP BY a.student_id) x
      WHERE x.pct < $2`,
    [classId, minPercent],
  );
  return rows[0].n;
}

async function roster(sectionId) {
  const { rows } = await query(
    `SELECT library_id, usn, name, status FROM students
      WHERE section_id = $1 AND status = ANY($2::text[])
      ORDER BY usn NULLS LAST, name`,
    [sectionId, ROSTER_STATUSES],
  );
  return rows;
}

async function attendanceForDay(classId, date) {
  const { rows } = await query(
    `SELECT period, student_id, status FROM attendance
      WHERE class_id = $1 AND attendance_date = $2 ORDER BY period, student_id`,
    [classId, date],
  );
  return rows;
}

async function timetablePeriods(classId, date) {
  const { rows } = await query(
    `SELECT period, room_number FROM timetable
      WHERE class_id = $1 AND day_of_week = to_char($2::date, 'FMDay') ORDER BY period`,
    [classId, date],
  );
  return rows;
}

async function upsertAttendance(db, classId, date, periods, records) {
  for (const period of periods) {
    for (const r of records) {
      await db.query(
        `INSERT INTO attendance (student_id, class_id, attendance_date, period, status)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (student_id, class_id, attendance_date, period)
         DO UPDATE SET status = EXCLUDED.status
          WHERE attendance.status IS DISTINCT FROM EXCLUDED.status`,
        [r.studentId, classId, date, period, r.status],
      );
    }
  }
}

async function classMarks(classId) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, im.ia1, im.ia2, im.ia3,
            cm.ia_marks, cm.assignment_marks, cm.ia_scaled, cm.assignment_scaled, cm.cie
       FROM classes c
       JOIN students st ON st.section_id = c.section_id AND st.status = ANY($2::text[])
       LEFT JOIN ia_marks im    ON im.class_id = c.class_id AND im.student_id = st.library_id
       LEFT JOIN v_cie_marks cm ON cm.class_id = c.class_id AND cm.student_id = st.library_id
      WHERE c.class_id = $1
      ORDER BY st.usn NULLS LAST, st.name`,
    [classId, ROSTER_STATUSES],
  );
  return rows;
}

/** Only the given test columns change; a value of null clears that test. */
async function upsertIaMarks(db, classId, records) {
  for (const r of records) {
    const has = (k) => Object.prototype.hasOwnProperty.call(r, k);
    await db.query(
      `INSERT INTO ia_marks (student_id, class_id, ia1, ia2, ia3)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (student_id, class_id) DO UPDATE SET
         ia1 = CASE WHEN $6 THEN EXCLUDED.ia1 ELSE ia_marks.ia1 END,
         ia2 = CASE WHEN $7 THEN EXCLUDED.ia2 ELSE ia_marks.ia2 END,
         ia3 = CASE WHEN $8 THEN EXCLUDED.ia3 ELSE ia_marks.ia3 END`,
      [r.studentId, classId, has('ia1') ? r.ia1 : null, has('ia2') ? r.ia2 : null, has('ia3') ? r.ia3 : null,
        has('ia1'), has('ia2'), has('ia3')],
    );
  }
}

async function classAssignments(classId) {
  const { rows } = await query(
    `SELECT a.assignment_id, a.title, a.description, a.due_date, a.marks, a.status, a.created_at,
            COUNT(s.submission_id) FILTER (WHERE s.submitted_at IS NOT NULL)::int AS submissions,
            COUNT(s.submission_id) FILTER (WHERE s.marks IS NOT NULL)::int AS graded
       FROM assignments a LEFT JOIN assignment_submissions s ON s.assignment_id = a.assignment_id
      WHERE a.class_id = $1
      GROUP BY a.assignment_id
      ORDER BY a.due_date DESC NULLS LAST, a.assignment_id DESC`,
    [classId],
  );
  return rows;
}

async function assignmentInClass(classId, assignmentId) {
  const { rows } = await query(
    'SELECT * FROM assignments WHERE assignment_id = $1 AND class_id = $2', [assignmentId, classId],
  );
  return rows[0] || null;
}

async function createAssignment(db, classId, a) {
  const { rows } = await db.query(
    `INSERT INTO assignments (class_id, title, description, due_date, marks, status)
     VALUES ($1, $2, $3, $4, $5, 'Open') RETURNING *`,
    [classId, a.title, a.description ?? null, a.dueDate ?? null, a.marks],
  );
  return rows[0];
}

async function updateAssignment(db, assignmentId, a) {
  const has = (k) => Object.prototype.hasOwnProperty.call(a, k);
  const { rows } = await db.query(
    `UPDATE assignments SET
       title       = CASE WHEN $2 THEN $3 ELSE title END,
       description = CASE WHEN $4 THEN $5 ELSE description END,
       due_date    = CASE WHEN $6 THEN $7::date ELSE due_date END,
       marks       = CASE WHEN $8 THEN $9::int ELSE marks END,
       status      = CASE WHEN $10 THEN $11 ELSE status END
     WHERE assignment_id = $1 RETURNING *`,
    [assignmentId, has('title'), a.title ?? null, has('description'), a.description ?? null,
      has('dueDate'), a.dueDate ?? null, has('marks'), a.marks ?? null, has('status'), a.status ?? null],
  );
  return rows[0];
}

async function upsertGrades(db, assignmentId, grades) {
  for (const g of grades) {
    await db.query(
      `INSERT INTO assignment_submissions (assignment_id, student_id, marks, remarks)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (assignment_id, student_id)
       DO UPDATE SET marks = EXCLUDED.marks, remarks = EXCLUDED.remarks`,
      [assignmentId, g.studentId, g.marks, g.remarks ?? null],
    );
  }
}

async function submitClass(db, kind, classId, userId, remarks) {
  const { rows } = await db.query('SELECT fn_wf_submit_class($1, $2, $3, $4) AS status', [kind, classId, userId, remarks]);
  return rows[0].status;
}

async function takenToday(facultyId, tz) {
  const { rows } = await query(
    `SELECT t.period, t.room_number, c.class_id, sub.subject_code, d.department_code, sem.semester_number, sec.section_name,
            EXISTS (SELECT 1 FROM attendance a WHERE a.class_id = c.class_id AND a.period = t.period
                       AND a.attendance_date = (NOW() AT TIME ZONE $2)::date) AS attendance_taken
       FROM timetable t
       JOIN classes c     ON c.class_id = t.class_id
       JOIN subjects sub  ON sub.subject_id = c.subject_id
       JOIN sections sec  ON sec.section_id = c.section_id
       JOIN semesters sem ON sem.semester_id = c.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE c.faculty_id = $1 AND c.academic_year = $3
        AND t.day_of_week = to_char(NOW() AT TIME ZONE $2, 'FMDay')
      ORDER BY t.period`,
    [facultyId, tz, await currentYear(facultyId)],
  );
  return rows;
}

// ── class teacher ───────────────────────────────────────────────────────────

/** Sections this faculty member is the active class teacher of (latest year first). */
async function ctSections(facultyId) {
  const { rows } = await query(
    `SELECT cta.section_id, cta.academic_year, sec.section_name, sec.department_id, sem.semester_number, d.department_code
       FROM class_teacher_assignments cta
       JOIN sections sec  ON sec.section_id = cta.section_id
       JOIN semesters sem ON sem.semester_id = sec.semester_id
       JOIN departments d ON d.department_id = sec.department_id
      WHERE cta.faculty_id = $1 AND cta.is_active
      ORDER BY cta.academic_year DESC, cta.section_id`,
    [facultyId],
  );
  return rows;
}

async function sectionClasses(sectionId, year) {
  const { rows } = await query(
    `SELECT c.class_id, sub.subject_code, sub.subject_name, f.name AS teacher,
            ia.status AS ia_status, ia.last_remarks AS ia_remarks, ia.submitted_at AS ia_submitted_at,
            att.status AS attendance_status, att.last_remarks AS attendance_remarks, att.submitted_at AS attendance_submitted_at
       FROM classes c
       JOIN subjects sub ON sub.subject_id = c.subject_id
       JOIN faculty f    ON f.faculty_id = c.faculty_id
       LEFT JOIN class_workflows ia  ON ia.class_id = c.class_id AND ia.kind = 'IA'
       LEFT JOIN class_workflows att ON att.class_id = c.class_id AND att.kind = 'ATTENDANCE'
      WHERE c.section_id = $1 AND c.academic_year = $2
      ORDER BY sub.subject_code`,
    [sectionId, year],
  );
  return rows;
}

async function sectionWorkflows(sectionId, year) {
  const { rows } = await query(
    `SELECT kind, status, last_remarks, submitted_to_hod_at, decided_at, reopen_reason
       FROM section_workflows WHERE section_id = $1 AND academic_year = $2`,
    [sectionId, year],
  );
  return rows;
}

async function activeCrs(sectionId, year) {
  const { rows } = await query(
    `SELECT ca.cr_id, ca.student_id, st.name, st.usn, ca.start_date
       FROM cr_assignments ca JOIN students st ON st.library_id = ca.student_id
      WHERE ca.section_id = $1 AND ca.academic_year = $2 AND ca.is_active
      ORDER BY ca.start_date, st.name`,
    [sectionId, year],
  );
  return rows;
}

async function classById(classId) {
  const { rows } = await query('SELECT class_id, section_id, academic_year FROM classes WHERE class_id = $1', [classId]);
  return rows[0] || null;
}

async function returnClass(db, kind, classId, userId, remarks) {
  const { rows } = await db.query('SELECT fn_wf_return_class($1, $2, $3, $4) AS status', [kind, classId, userId, remarks]);
  return rows[0].status;
}

async function forwardSection(db, kind, sectionId, year, userId, remarks) {
  const { rows } = await db.query('SELECT fn_wf_forward_section($1, $2, $3, $4, $5) AS status',
    [kind, sectionId, year, userId, remarks]);
  return rows[0].status;
}

async function revokeCrs(db, sectionId, year, keep) {
  const { rows } = await db.query(
    `UPDATE cr_assignments SET is_active = FALSE, end_date = CURRENT_DATE
      WHERE section_id = $1 AND academic_year = $2 AND is_active AND NOT (student_id = ANY($3::varchar[]))
      RETURNING student_id`,
    [sectionId, year, keep],
  );
  return rows.map((r) => r.student_id);
}

async function appointCr(db, studentId, sectionId, year, userId) {
  const { rows } = await db.query(
    `INSERT INTO cr_assignments (student_id, section_id, academic_year, is_active, appointed_by)
     SELECT $1::varchar, $2::bigint, $3::varchar, TRUE, $4::bigint
      WHERE NOT EXISTS (SELECT 1 FROM cr_assignments
                         WHERE student_id = $1::varchar AND section_id = $2::bigint AND academic_year = $3::varchar AND is_active)
     RETURNING student_id`,
    [studentId, sectionId, year, userId],
  );
  return rows.length > 0;
}

/** Section roster with live attendance and CIE status (all subjects of the year). */
async function sectionStudents(sectionId, year) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, st.status,
            (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
               FROM attendance a JOIN classes c ON c.class_id = a.class_id
              WHERE a.student_id = st.library_id AND c.section_id = $1 AND c.academic_year = $2) AS attendance_percent,
            (SELECT COUNT(*)::int FROM v_cie_marks cm
              WHERE cm.student_id = st.library_id AND cm.section_id = $1 AND cm.academic_year = $2 AND cm.cie IS NOT NULL) AS cie_entered,
            (SELECT COUNT(*)::int FROM v_cie_marks cm
              WHERE cm.student_id = st.library_id AND cm.section_id = $1 AND cm.academic_year = $2
                AND cm.cie < (fn_academic_settings($2)).min_cie) AS cie_below_min,
            EXISTS (SELECT 1 FROM cr_assignments ca WHERE ca.student_id = st.library_id AND ca.section_id = $1 AND ca.is_active) AS is_cr,
            (SELECT f.name FROM mentor_assignments ma JOIN faculty f ON f.faculty_id = ma.faculty_id
              WHERE ma.student_id = st.library_id AND ma.is_active LIMIT 1) AS mentor
       FROM students st
      WHERE st.section_id = $1 AND st.status = ANY($3::text[])
      ORDER BY st.usn NULLS LAST, st.name`,
    [sectionId, year, ROSTER_STATUSES],
  );
  return rows;
}

// ── mentor ──────────────────────────────────────────────────────────────────

async function isMentee(facultyId, studentId) {
  const { rows } = await query(
    `SELECT 1 FROM mentor_assignments
      WHERE faculty_id = $1 AND student_id = $2 AND is_active
        AND (end_date IS NULL OR end_date >= CURRENT_DATE)`,
    [facultyId, studentId],
  );
  return rows.length > 0;
}

/** Attendance live; CIE only from HOD-approved subjects (Q4 holds for mentors of other teachers' subjects). */
async function mentees(facultyId) {
  const { rows } = await query(
    `SELECT st.library_id, st.usn, st.name, st.status, d.department_code, sem.semester_number, sec.section_name,
            (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE a.status = 'Present') / NULLIF(COUNT(*), 0), 1)
               FROM attendance a JOIN classes c ON c.class_id = a.class_id
              WHERE a.student_id = st.library_id AND c.section_id = st.section_id) AS attendance_percent,
            (SELECT COUNT(*)::int FROM classes c
              WHERE c.section_id = st.section_id AND c.academic_year = ma.academic_year) AS subjects_total,
            (SELECT COUNT(*)::int FROM classes c
              WHERE c.section_id = st.section_id AND c.academic_year = ma.academic_year AND ${IA_APPROVED_SQL}) AS subjects_final,
            (SELECT COUNT(*)::int FROM classes c JOIN v_cie_marks cm ON cm.class_id = c.class_id AND cm.student_id = st.library_id
              WHERE c.section_id = st.section_id AND c.academic_year = ma.academic_year AND ${IA_APPROVED_SQL}
                AND cm.cie < (fn_academic_settings(ma.academic_year)).min_cie) AS cie_below_min,
            (SELECT COUNT(*)::int FROM student_risk_records r
              WHERE r.student_id = st.library_id AND r.review_status IN ('open', 'under_review')) AS open_risks,
            (SELECT MAX(m.meeting_date) FROM mentor_meetings m
              WHERE m.student_id = st.library_id AND m.faculty_id = $1 AND m.status = 'completed') AS last_meeting
       FROM mentor_assignments ma
       JOIN students st   ON st.library_id = ma.student_id
       LEFT JOIN sections sec  ON sec.section_id = st.section_id
       LEFT JOIN semesters sem ON sem.semester_id = st.semester_id
       LEFT JOIN departments d ON d.department_id = st.department_id
      WHERE ma.faculty_id = $1 AND ma.is_active AND (ma.end_date IS NULL OR ma.end_date >= CURRENT_DATE)
      ORDER BY st.usn NULLS LAST, st.name`,
    [facultyId],
  );
  return rows;
}

async function menteeMeetings(facultyId, studentId) {
  const { rows } = await query(
    `SELECT mentor_meeting_id, meeting_date, meeting_time, duration_minutes, mode, status,
            discussion_summary, action_points, next_meeting_date, created_at
       FROM mentor_meetings WHERE faculty_id = $1 AND student_id = $2
      ORDER BY meeting_date DESC, mentor_meeting_id DESC`,
    [facultyId, studentId],
  );
  return rows;
}

async function menteeRisks(studentId) {
  const { rows } = await query(
    `SELECT r.risk_id, r.risk_category, r.risk_level, r.reason, r.identified_date, r.review_status,
            r.resolution_notes, r.resolved_date, f.name AS identified_by
       FROM student_risk_records r LEFT JOIN faculty f ON f.faculty_id = r.identified_by
      WHERE r.student_id = $1 ORDER BY r.identified_date DESC, r.risk_id DESC`,
    [studentId],
  );
  return rows;
}

async function createMeeting(db, facultyId, studentId, m) {
  const { rows } = await db.query(
    `INSERT INTO mentor_meetings (faculty_id, student_id, meeting_date, meeting_time, duration_minutes, mode, status,
                                  discussion_summary, action_points, next_meeting_date)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
    [facultyId, studentId, m.meetingDate, m.meetingTime ?? null, m.durationMinutes ?? null, m.mode, m.status,
      m.discussionSummary ?? null, m.actionPoints ?? null, m.nextMeetingDate ?? null],
  );
  return rows[0];
}

async function createRisk(db, facultyId, studentId, r) {
  const { rows } = await db.query(
    `INSERT INTO student_risk_records (student_id, risk_category, risk_level, reason, identified_by, identified_date, review_status)
     VALUES ($1, $2, $3, $4, $5, CURRENT_DATE, 'open') RETURNING *`,
    [studentId, r.riskCategory, r.riskLevel, r.reason, facultyId],
  );
  return rows[0];
}

async function riskOf(studentId, riskId) {
  const { rows } = await query('SELECT * FROM student_risk_records WHERE risk_id = $1 AND student_id = $2', [riskId, studentId]);
  return rows[0] || null;
}

async function updateRisk(db, riskId, r) {
  const closing = ['resolved', 'closed'].includes(r.reviewStatus);
  const { rows } = await db.query(
    `UPDATE student_risk_records
        SET review_status = $2,
            resolution_notes = COALESCE($3, resolution_notes),
            resolved_date = CASE WHEN $4 THEN COALESCE(resolved_date, CURRENT_DATE) ELSE NULL END
      WHERE risk_id = $1 RETURNING *`,
    [riskId, r.reviewStatus, r.resolutionNotes ?? null, closing],
  );
  return rows[0];
}

// ── lab in-charge ───────────────────────────────────────────────────────────

async function myLabs(facultyId) {
  const { rows } = await query(
    `SELECT l.lab_id, l.lab_code, l.lab_name, l.location, d.department_code,
            (SELECT COUNT(*)::int FROM lab_issue_reports i
              WHERE i.lab_id = l.lab_id AND i.status IN ('open', 'acknowledged', 'in_progress')) AS open_issues,
            (SELECT COUNT(*)::int FROM lab_consumable_requests r
              WHERE r.lab_id = l.lab_id AND r.status = 'pending') AS pending_consumables
       FROM laboratories l JOIN departments d ON d.department_id = l.department_id
      WHERE l.faculty_incharge_id = $1 AND l.is_active
      ORDER BY l.lab_code NULLS LAST, l.lab_name`,
    [facultyId],
  );
  return rows;
}

async function labIssues(labIds) {
  const { rows } = await query(
    `SELECT i.issue_id, i.lab_id, i.title, i.description, i.severity, i.status, i.created_at, i.escalated_at,
            i.escalation_reason, i.resolution_notes, e.name AS equipment_name, COALESCE(st.name, u.username) AS reported_by
       FROM lab_issue_reports i
       JOIN users u ON u.user_id = i.reported_by_user_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN lab_equipment e ON e.equipment_id = i.equipment_id
      WHERE i.lab_id = ANY($1::bigint[]) AND i.status NOT IN ('resolved', 'closed')
      ORDER BY CASE i.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, i.created_at`,
    [labIds],
  );
  return rows;
}

async function pendingConsumables(labIds) {
  const { rows } = await query(
    `SELECT r.request_id, r.lab_id, r.item_name, r.quantity, r.justification, r.status, r.created_at,
            COALESCE(st.name, u.username) AS requested_by
       FROM lab_consumable_requests r
       JOIN users u ON u.user_id = r.requested_by_user_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
      WHERE r.lab_id = ANY($1::bigint[]) AND r.status = 'pending'
      ORDER BY r.created_at`,
    [labIds],
  );
  return rows;
}

/** Issue / consumable request in a lab this faculty member is in charge of; locked for update. */
async function issueForUpdate(db, facultyId, issueId) {
  const { rows } = await db.query(
    `SELECT i.*, l.department_id FROM lab_issue_reports i JOIN laboratories l ON l.lab_id = i.lab_id
      WHERE i.issue_id = $1 AND l.faculty_incharge_id = $2 FOR UPDATE OF i`,
    [issueId, facultyId],
  );
  return rows[0] || null;
}

async function setIssueStatus(db, issueId, status, notes) {
  const { rows } = await db.query(
    `UPDATE lab_issue_reports SET status = $2::varchar,
            resolution_notes = CASE WHEN $2::varchar = 'resolved' THEN $3::text ELSE resolution_notes END
      WHERE issue_id = $1 RETURNING issue_id, status, resolved_at, reported_by_user_id`,
    [issueId, status, notes ?? null],
  );
  return rows[0];
}

async function hodUser(db, departmentId) {
  const { rows } = await db.query('SELECT fn_wf_hod_user($1) AS user_id', [departmentId]);
  return rows[0].user_id;
}

async function escalateIssue(db, issueId, hodUserId, reason) {
  const { rows } = await db.query(
    `UPDATE lab_issue_reports SET status = 'escalated', escalated_to_user_id = $2, escalation_reason = $3
      WHERE issue_id = $1 RETURNING issue_id, status, escalated_at, reported_by_user_id`,
    [issueId, hodUserId, reason],
  );
  return rows[0];
}

async function consumableForUpdate(db, facultyId, requestId) {
  const { rows } = await db.query(
    `SELECT r.* FROM lab_consumable_requests r JOIN laboratories l ON l.lab_id = r.lab_id
      WHERE r.request_id = $1 AND l.faculty_incharge_id = $2 FOR UPDATE OF r`,
    [requestId, facultyId],
  );
  return rows[0] || null;
}

async function decideConsumable(db, requestId, status, userId, remarks) {
  const { rows } = await db.query(
    `UPDATE lab_consumable_requests SET status = $2, decided_by_user_id = $3, decided_at = NOW(), remarks = $4
      WHERE request_id = $1 RETURNING request_id, status, decided_at, requested_by_user_id`,
    [requestId, status, userId, remarks ?? null],
  );
  return rows[0];
}

// ── shared ──────────────────────────────────────────────────────────────────

async function settings(year) {
  const { rows } = await query('SELECT * FROM fn_academic_settings($1)', [year]);
  return rows[0];
}

/** Login of a student (for notifications); null when the student has none. */
async function studentUser(db, libraryId) {
  const { rows } = await db.query("SELECT user_id FROM users WHERE student_id = $1 AND status = 'active'", [libraryId]);
  return rows[0] ? rows[0].user_id : null;
}

async function notify(db, userId, title, body) {
  if (userId == null) return;
  await db.query('SELECT fn_wf_notify($1, $2, $3)', [userId, title, body]);
}

async function audit(db, userId, action, module, recordId, details) {
  await db.query(
    `INSERT INTO audit_logs (user_id, action, module, record_id, new_value)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, action, module, String(recordId), JSON.stringify(details || {})],
  );
}

module.exports = {
  ROSTER_STATUSES,
  facultyInfo, currentYear,
  myClasses, ownClass, belowMinCount, roster, attendanceForDay, timetablePeriods, upsertAttendance,
  classMarks, upsertIaMarks, classAssignments, assignmentInClass, createAssignment, updateAssignment,
  upsertGrades, submitClass, takenToday,
  ctSections, sectionClasses, sectionWorkflows, activeCrs, classById, returnClass, forwardSection,
  revokeCrs, appointCr, sectionStudents,
  isMentee, mentees, menteeMeetings, menteeRisks, createMeeting, createRisk, riskOf, updateRisk,
  myLabs, labIssues, pendingConsumables, issueForUpdate, setIssueStatus, hodUser, escalateIssue,
  consumableForUpdate, decideConsumable,
  settings, studentUser, notify, audit,
};
