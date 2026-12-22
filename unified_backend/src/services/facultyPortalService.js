/**
 * Faculty portal (Phase 3 step 6; docs/api/faculty.md).
 *
 * The faculty member always comes from the session. Every object is checked
 * against them, and a miss is 404 (never revealing other classes, sections,
 * students or labs):
 *   own classes     classes.faculty_id = me
 *   class teacher   an active class_teacher_assignments row for the section
 *   mentor          an active mentor_assignments row for the student
 *   lab in-charge   laboratories.faculty_incharge_id = me
 * Locks (423), workflow steps (409), mark ranges and the CR limit are also
 * enforced by the database; the service checks them first for clear messages.
 */

const { withTransaction, pool } = require('../config/db');
const config = require('../config');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/facultyPortalRepository');
const requestRepo = require('../repositories/requestRepository');
const notificationRepo = require('../repositories/notificationRepository');
const { attendanceStatus } = require('./studentPortalService');

const TZ = (config.college && config.college.timezone) || 'Asia/Kolkata';
const notFound = (what = 'Not found.') => new ApiError(404, what, null, 'NOT_FOUND');
const invalid = (message, details = null) => new ApiError(400, message, details, 'VALIDATION_FAILED');
const conflict = (message, code = 'CONFLICT') => new ApiError(409, message, null, code);
const num = (v) => (v == null ? null : Number(v));
const tx = (principal, fn) => withTransaction(fn, { actorUserId: principal.userId });

function me(principal) {
  if (!principal.faculty || !principal.faculty.facultyId) {
    throw new ApiError(403, 'Only faculty can use the faculty portal.', null, 'FORBIDDEN');
  }
  return { facultyId: Number(principal.faculty.facultyId), userId: Number(principal.userId) };
}

const sectionLabel = (r) => `${r.department_code || ''} ${r.semester_number || ''}${r.section_name || ''}`.trim();

function todayIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
}

// ── own classes ─────────────────────────────────────────────────────────────

async function ownClass(principal, classId) {
  const c = await repo.ownClass(me(principal).facultyId, classId);
  if (!c) throw notFound('Class not found.');
  return c;
}

const classItem = (c) => ({
  classId: Number(c.class_id),
  subjectCode: c.subject_code,
  subject: c.subject_name,
  section: sectionLabel(c),
  sectionId: Number(c.section_id),
  academicYear: c.academic_year,
  students: c.students,
  periodsConducted: c.periods_conducted,
  attendancePercent: num(c.attendance_percent),
  iaStatus: c.ia_status || 'draft',
  attendanceStatus: c.attendance_status || 'draft',
  returnedRemarks: c.ia_status === 'returned_to_faculty' ? c.ia_remarks
    : (c.attendance_status === 'returned_to_faculty' ? c.attendance_remarks : null),
});

async function listClasses(principal, q = {}) {
  const { facultyId } = me(principal);
  const year = q.year || await repo.currentYear(facultyId);
  const rows = await repo.myClasses(facultyId, year);
  const s = await repo.settings(year);
  const out = [];
  for (const c of rows) {
    out.push({ ...classItem(c), belowMinCount: await repo.belowMinCount(c.class_id, s.min_attendance_percent) });
  }
  return { academicYear: year, classes: out };
}

async function roster(principal, classId) {
  const c = await ownClass(principal, classId);
  const rows = await repo.roster(c.section_id);
  return rows.map((r) => ({ studentId: r.library_id, usn: r.usn, name: r.name, status: r.status }));
}

async function attendanceDay(principal, classId, date) {
  const c = await ownClass(principal, classId);
  const day = date || todayIso();
  const [records, slots, students] = await Promise.all([
    repo.attendanceForDay(c.class_id, day), repo.timetablePeriods(c.class_id, day), repo.roster(c.section_id),
  ]);
  const periods = {};
  for (const r of records) (periods[r.period] = periods[r.period] || []).push({ studentId: r.student_id, status: r.status });
  return {
    classId: Number(c.class_id),
    date: day,
    locked: ['submitted_to_class_teacher', 'returned_to_class_teacher', 'submitted_to_hod', 'approved'].includes(c.attendance_status),
    timetablePeriods: slots.map((s) => ({ period: Number(s.period), room: s.room_number })),
    students: students.map((s) => ({ studentId: s.library_id, usn: s.usn, name: s.name, status: s.status })),
    periods: Object.keys(periods).map((p) => ({ period: Number(p), records: periods[p] })),
  };
}

async function saveAttendance(principal, classId, body) {
  const c = await ownClass(principal, classId);
  if (body.date > todayIso()) throw invalid('Attendance cannot be recorded for a future date.');
  const students = await repo.roster(c.section_id);
  const inSection = new Set(students.map((s) => s.library_id));
  const seen = new Set();
  for (const r of body.records) {
    if (!inSection.has(r.studentId)) throw invalid(`Student ${r.studentId} is not in this class.`);
    if (seen.has(r.studentId)) throw invalid(`Student ${r.studentId} is listed twice.`);
    seen.add(r.studentId);
  }
  const missing = students.filter((s) => s.status === 'Enrolled' && !seen.has(s.library_id)).map((s) => s.library_id);
  if (missing.length) throw invalid('Every enrolled student needs a record.', { missing });
  const periods = [...new Set(body.periods)];

  await tx(principal, async (db) => {
    await repo.upsertAttendance(db, c.class_id, body.date, periods, body.records);
    await repo.audit(db, principal.userId, 'ATTENDANCE_SAVED', 'attendance', c.class_id, {
      date: body.date, periods, students: body.records.length,
      absent: body.records.filter((r) => r.status === 'Absent').length,
    });
  });
  return attendanceDay(principal, classId, body.date);
}

async function marks(principal, classId) {
  const c = await ownClass(principal, classId);
  const [rows, s] = await Promise.all([repo.classMarks(c.class_id), repo.settings(c.academic_year)]);
  return {
    classId: Number(c.class_id),
    iaStatus: c.ia_status || 'draft',
    locked: ['submitted_to_class_teacher', 'returned_to_class_teacher', 'submitted_to_hod', 'approved'].includes(c.ia_status),
    settings: {
      iaTestsCounted: s.ia_tests_counted, iaTestMaxMarks: num(s.ia_test_max_marks), iaScaledMax: num(s.ia_scaled_max),
      assignmentScaledMax: num(s.assignment_scaled_max), cieMax: num(s.cie_max), minCie: num(s.min_cie),
    },
    students: rows.map((r) => ({
      studentId: r.library_id, usn: r.usn, name: r.name,
      ia1: r.ia1, ia2: r.ia2, ia3: r.ia3,
      iaScaled: num(r.ia_scaled), assignmentScaled: num(r.assignment_scaled), cie: num(r.cie),
      belowMinimum: r.cie != null && Number(r.cie) < Number(s.min_cie),
    })),
  };
}

async function saveMarks(principal, classId, body) {
  const c = await ownClass(principal, classId);
  const s = await repo.settings(c.academic_year);
  const max = Number(s.ia_test_max_marks);
  const inSection = new Set((await repo.roster(c.section_id)).map((r) => r.library_id));
  const seen = new Set();
  for (const r of body.records) {
    if (!inSection.has(r.studentId)) throw invalid(`Student ${r.studentId} is not in this class.`);
    if (seen.has(r.studentId)) throw invalid(`Student ${r.studentId} is listed twice.`);
    seen.add(r.studentId);
    for (const k of ['ia1', 'ia2', 'ia3']) {
      if (r[k] != null && (r[k] < 0 || r[k] > max)) throw invalid(`${k} must be a whole number from 0 to ${max}.`);
    }
  }
  await tx(principal, async (db) => {
    await repo.upsertIaMarks(db, c.class_id, body.records);
    await repo.audit(db, principal.userId, 'IA_MARKS_SAVED', 'ia_marks', c.class_id, { students: body.records.length });
  });
  return marks(principal, classId);
}

const assignmentItem = (a) => ({
  assignmentId: Number(a.assignment_id), title: a.title, description: a.description, dueDate: a.due_date,
  maxMarks: a.marks, status: a.status, submissions: a.submissions, graded: a.graded, createdAt: a.created_at,
});

async function assignments(principal, classId) {
  const c = await ownClass(principal, classId);
  return (await repo.classAssignments(c.class_id)).map(assignmentItem);
}

async function createAssignment(principal, classId, body) {
  const c = await ownClass(principal, classId);
  const row = await tx(principal, async (db) => {
    const a = await repo.createAssignment(db, c.class_id, body);
    await repo.audit(db, principal.userId, 'ASSIGNMENT_CREATED', 'assignments', a.assignment_id, { classId: c.class_id, title: a.title });
    return a;
  });
  return assignmentItem({ ...row, submissions: 0, graded: 0 });
}

async function ownAssignment(principal, classId, assignmentId) {
  const c = await ownClass(principal, classId);
  const a = await repo.assignmentInClass(c.class_id, assignmentId);
  if (!a) throw notFound('Assignment not found.');
  return { c, a };
}

async function updateAssignment(principal, classId, assignmentId, body) {
  const { a } = await ownAssignment(principal, classId, assignmentId);
  await tx(principal, async (db) => {
    await repo.updateAssignment(db, a.assignment_id, body);
    await repo.audit(db, principal.userId, 'ASSIGNMENT_UPDATED', 'assignments', a.assignment_id, body);
  });
  return (await assignments(principal, classId)).find((x) => x.assignmentId === Number(a.assignment_id));
}

async function gradeAssignment(principal, classId, assignmentId, body) {
  const { c, a } = await ownAssignment(principal, classId, assignmentId);
  const inSection = new Set((await repo.roster(c.section_id)).map((r) => r.library_id));
  const seen = new Set();
  for (const g of body.grades) {
    if (!inSection.has(g.studentId)) throw invalid(`Student ${g.studentId} is not in this class.`);
    if (seen.has(g.studentId)) throw invalid(`Student ${g.studentId} is listed twice.`);
    seen.add(g.studentId);
    if (g.marks != null && a.marks != null && g.marks > a.marks) throw invalid(`Marks must be from 0 to ${a.marks}.`);
  }
  await tx(principal, async (db) => {
    await repo.upsertGrades(db, a.assignment_id, body.grades);
    if (body.markGraded) await repo.updateAssignment(db, a.assignment_id, { status: 'Graded' });
    await repo.audit(db, principal.userId, 'ASSIGNMENT_GRADED', 'assignments', a.assignment_id,
      { students: body.grades.length, markGraded: !!body.markGraded });
  });
  return (await assignments(principal, classId)).find((x) => x.assignmentId === Number(a.assignment_id));
}

async function submit(principal, classId, { kind, remarks }) {
  const c = await ownClass(principal, classId);
  const status = await tx(principal, async (db) => {
    const st = await repo.submitClass(db, kind, c.class_id, principal.userId, remarks || null);
    await repo.audit(db, principal.userId, 'CLASS_SUBMITTED', 'academic_workflow', c.class_id, { kind, remarks: remarks || null });
    return st;
  });
  return { classId: Number(c.class_id), kind, status };
}

// ── class teacher ───────────────────────────────────────────────────────────

const ctSectionItem = (x) => ({ sectionId: Number(x.section_id), section: sectionLabel(x), academicYear: x.academic_year });

/**
 * The class teacher's section. With one section, sectionId is optional; with
 * several it is required (400 lists them). A section that is not theirs → 404.
 */
async function ctSection(principal, sectionId) {
  const sections = await repo.ctSections(me(principal).facultyId);
  if (sectionId == null) {
    if (new Set(sections.map((x) => String(x.section_id))).size > 1) {
      throw new ApiError(400, 'You are class teacher of more than one section: choose one with sectionId.',
        { field: 'sectionId', sections: sections.map(ctSectionItem) }, 'SECTION_REQUIRED');
    }
    if (!sections[0]) throw notFound('Section not found.');
    return sections[0];
  }
  const s = sections.find((x) => Number(x.section_id) === Number(sectionId));
  if (!s) throw notFound('Section not found.');
  return s;
}

const wfStatus = (wfs, kind) => {
  const w = wfs.find((x) => x.kind === kind);
  return w ? { status: w.status, remarks: w.last_remarks, submittedToHodAt: w.submitted_to_hod_at, decidedAt: w.decided_at }
    : { status: 'open', remarks: null, submittedToHodAt: null, decidedAt: null };
};

async function ctOverview(principal, q = {}) {
  const s = await ctSection(principal, q.sectionId);
  const [classes, wfs, crs] = await Promise.all([
    repo.sectionClasses(s.section_id, s.academic_year),
    repo.sectionWorkflows(s.section_id, s.academic_year),
    repo.activeCrs(s.section_id, s.academic_year),
  ]);
  const ready = (kind) => classes.length > 0 && classes.every((c) => {
    const st = kind === 'IA' ? c.ia_status : c.attendance_status;
    return ['submitted_to_class_teacher', 'returned_to_class_teacher'].includes(st);
  });
  return {
    section: {
      sectionId: Number(s.section_id), label: sectionLabel(s), academicYear: s.academic_year,
    },
    workflows: { IA: { ...wfStatus(wfs, 'IA'), canForward: ready('IA') }, ATTENDANCE: { ...wfStatus(wfs, 'ATTENDANCE'), canForward: ready('ATTENDANCE') } },
    subjects: classes.map((c) => ({
      classId: Number(c.class_id), subjectCode: c.subject_code, subject: c.subject_name, teacher: c.teacher,
      ia: { status: c.ia_status || 'draft', remarks: c.ia_remarks, submittedAt: c.ia_submitted_at },
      attendance: { status: c.attendance_status || 'draft', remarks: c.attendance_remarks, submittedAt: c.attendance_submitted_at },
    })),
    crs: crs.map((r) => ({ studentId: r.student_id, name: r.name, usn: r.usn, since: r.start_date })),
    pendingRequests: await requestRepo.inboxCount(pool, principal.userId),
  };
}

async function ctReturn(principal, classId, { kind, remarks }) {
  const c = await repo.classById(classId);
  const mine = c && (await repo.ctSections(me(principal).facultyId))
    .some((s) => Number(s.section_id) === Number(c.section_id) && s.academic_year === c.academic_year);
  if (!mine) throw notFound('Class not found.');
  const status = await tx(principal, async (db) => {
    const st = await repo.returnClass(db, kind, c.class_id, principal.userId, remarks);
    await repo.audit(db, principal.userId, 'CLASS_RETURNED', 'academic_workflow', c.class_id, { kind, remarks });
    return st;
  });
  return { classId: Number(c.class_id), kind, status };
}

async function ctForward(principal, { kind, remarks, sectionId }) {
  const s = await ctSection(principal, sectionId);
  const status = await tx(principal, async (db) => {
    const st = await repo.forwardSection(db, kind, s.section_id, s.academic_year, principal.userId, remarks || null);
    await repo.audit(db, principal.userId, 'SECTION_FORWARDED', 'academic_workflow', s.section_id,
      { kind, academicYear: s.academic_year, remarks: remarks || null });
    return st;
  });
  return { sectionId: Number(s.section_id), kind, status };
}

/** Sets the section's CRs to exactly `studentIds` (0 … max_crs_per_section). */
async function ctSetCrs(principal, { studentIds, sectionId }) {
  return setSectionCrs(principal, await ctSection(principal, sectionId), studentIds);
}

/**
 * Sets a section's CRs to exactly `studentIds` (shared by the class teacher
 * and the HOD; the caller has already checked the section is theirs).
 * `s` needs section_id and academic_year.
 */
async function setSectionCrs(principal, s, studentIds) {
  const ids = [...new Set(studentIds)];
  const settings = await repo.settings(s.academic_year);
  if (ids.length > Number(settings.max_crs_per_section)) {
    throw conflict(`A section can have at most ${settings.max_crs_per_section} CRs.`, 'LIMIT_EXCEEDED');
  }
  const enrolled = new Set((await repo.roster(s.section_id)).filter((r) => r.status === 'Enrolled').map((r) => r.library_id));
  const bad = ids.filter((id) => !enrolled.has(id));
  if (bad.length) throw invalid('Only enrolled students of the section can be CRs.', { studentIds: bad });

  await tx(principal, async (db) => {
    const revoked = await repo.revokeCrs(db, s.section_id, s.academic_year, ids);
    const appointed = [];
    for (const id of ids) {
      if (await repo.appointCr(db, id, s.section_id, s.academic_year, principal.userId)) appointed.push(id);
    }
    for (const id of revoked) {
      await repo.notify(db, await repo.studentUser(db, id), 'Class representative', 'You are no longer a class representative.');
    }
    for (const id of appointed) {
      await repo.notify(db, await repo.studentUser(db, id), 'Class representative', 'You have been appointed class representative of your section.');
    }
    await repo.audit(db, principal.userId, 'CRS_SET', 'cr_assignments', s.section_id,
      { academicYear: s.academic_year, appointed, revoked });
  });
  const crs = await repo.activeCrs(s.section_id, s.academic_year);
  return crs.map((r) => ({ studentId: r.student_id, name: r.name, usn: r.usn, since: r.start_date }));
}

async function ctStudents(principal, q = {}) {
  const s = await ctSection(principal, q.sectionId);
  const [rows, settings] = await Promise.all([repo.sectionStudents(s.section_id, s.academic_year), repo.settings(s.academic_year)]);
  // Same bands as the student portal.
  const band = (p) => attendanceStatus(p, settings);
  return rows.map((r) => ({
    studentId: r.library_id, usn: r.usn, name: r.name, status: r.status,
    attendancePercent: num(r.attendance_percent), attendanceStatus: band(num(r.attendance_percent)),
    cie: { subjectsEntered: r.cie_entered, belowMinimum: r.cie_below_min },
    isCR: r.is_cr, mentor: r.mentor,
  }));
}

// ── mentor ──────────────────────────────────────────────────────────────────

const menteeItem = (r) => ({
  studentId: r.library_id, usn: r.usn, name: r.name, status: r.status,
  section: sectionLabel(r),
  attendancePercent: num(r.attendance_percent),
  cie: { subjectsFinal: r.subjects_final, subjectsTotal: r.subjects_total, belowMinimum: r.cie_below_min },
  openRisks: r.open_risks,
  lastMeeting: r.last_meeting,
});

async function mentees(principal) {
  return (await repo.mentees(me(principal).facultyId)).map(menteeItem);
}

async function assertMentee(principal, studentId) {
  if (!(await repo.isMentee(me(principal).facultyId, studentId))) throw notFound('Student not found.');
}

async function mentee(principal, studentId) {
  await assertMentee(principal, studentId);
  const { facultyId } = me(principal);
  const row = (await repo.mentees(facultyId)).find((r) => r.library_id === studentId);
  const [meetings, risks] = await Promise.all([repo.menteeMeetings(facultyId, studentId), repo.menteeRisks(studentId)]);
  return {
    ...menteeItem(row),
    meetings: meetings.map((m) => ({
      meetingId: Number(m.mentor_meeting_id), date: m.meeting_date, time: m.meeting_time, durationMinutes: m.duration_minutes,
      mode: m.mode, status: m.status, discussionSummary: m.discussion_summary, actionPoints: m.action_points,
      nextMeetingDate: m.next_meeting_date,
    })),
    risks: risks.map(riskItem),
  };
}

const riskItem = (r) => ({
  riskId: Number(r.risk_id), category: r.risk_category, level: r.risk_level, reason: r.reason,
  identifiedDate: r.identified_date, identifiedBy: r.identified_by ?? undefined, reviewStatus: r.review_status,
  resolutionNotes: r.resolution_notes, resolvedDate: r.resolved_date,
});

async function addMeeting(principal, studentId, body) {
  await assertMentee(principal, studentId);
  const row = await tx(principal, async (db) => {
    const m = await repo.createMeeting(db, me(principal).facultyId, studentId, { status: 'completed', ...body });
    await repo.audit(db, principal.userId, 'MENTOR_MEETING_CREATED', 'mentor_meetings', m.mentor_meeting_id, { studentId, date: body.meetingDate });
    return m;
  });
  return { meetingId: Number(row.mentor_meeting_id), date: row.meeting_date, mode: row.mode, status: row.status };
}

async function addRisk(principal, studentId, body) {
  await assertMentee(principal, studentId);
  const row = await tx(principal, async (db) => {
    const r = await repo.createRisk(db, me(principal).facultyId, studentId, body);
    await repo.audit(db, principal.userId, 'RISK_RECORDED', 'student_risk_records', r.risk_id,
      { studentId, category: r.risk_category, level: r.risk_level });
    return r;
  });
  return riskItem({ ...row, identified_by: undefined });
}

async function updateRisk(principal, studentId, riskId, body) {
  await assertMentee(principal, studentId);
  const r = await repo.riskOf(studentId, riskId);
  if (!r) throw notFound('Risk record not found.');
  const row = await tx(principal, async (db) => {
    const u = await repo.updateRisk(db, r.risk_id, body);
    await repo.audit(db, principal.userId, 'RISK_UPDATED', 'student_risk_records', r.risk_id,
      { from: r.review_status, to: u.review_status });
    return u;
  });
  return riskItem({ ...row, identified_by: undefined });
}

// ── lab in-charge ───────────────────────────────────────────────────────────

async function labs(principal) {
  const rows = await repo.myLabs(me(principal).facultyId);
  const ids = rows.map((l) => l.lab_id);
  const [issues, consumables] = ids.length
    ? await Promise.all([repo.labIssues(ids), repo.pendingConsumables(ids)]) : [[], []];
  return rows.map((l) => ({
    labId: Number(l.lab_id), labCode: l.lab_code, name: l.lab_name, location: l.location, department: l.department_code,
    openIssues: issues.filter((i) => i.lab_id === l.lab_id).map((i) => ({
      issueId: Number(i.issue_id), title: i.title, description: i.description, severity: i.severity, status: i.status,
      equipment: i.equipment_name, reportedBy: i.reported_by, createdAt: i.created_at,
      escalatedAt: i.escalated_at, escalationReason: i.escalation_reason,
    })),
    pendingConsumables: consumables.filter((r) => r.lab_id === l.lab_id).map((r) => ({
      requestId: Number(r.request_id), item: r.item_name, quantity: num(r.quantity), justification: r.justification,
      requestedBy: r.requested_by, createdAt: r.created_at,
    })),
  }));
}

const ACTIVE_ISSUE = ['open', 'acknowledged', 'in_progress'];

async function setIssueStatus(principal, issueId, { status, notes }) {
  const { facultyId, userId } = me(principal);
  return tx(principal, async (db) => {
    const issue = await repo.issueForUpdate(db, facultyId, issueId);
    if (!issue) throw notFound('Issue not found.');
    if (!ACTIVE_ISSUE.includes(issue.status)) throw conflict(`The issue is ${issue.status} and cannot be changed here.`, 'WORKFLOW_STEP_NOT_ALLOWED');
    if (issue.status === status) throw conflict(`The issue is already ${status}.`, 'WORKFLOW_STEP_NOT_ALLOWED');
    const row = await repo.setIssueStatus(db, issue.issue_id, status, notes);
    await repo.notify(db, issue.reported_by_user_id, `Lab issue: ${issue.title}`, `Status changed to ${status.replace('_', ' ')}.`);
    await repo.audit(db, userId, 'LAB_ISSUE_STATUS', 'lab_issue_reports', issue.issue_id, { from: issue.status, to: status, notes: notes || null });
    return { issueId: Number(row.issue_id), status: row.status, resolvedAt: row.resolved_at };
  });
}

async function escalateIssue(principal, issueId, { reason }) {
  const { facultyId, userId } = me(principal);
  return tx(principal, async (db) => {
    const issue = await repo.issueForUpdate(db, facultyId, issueId);
    if (!issue) throw notFound('Issue not found.');
    if (!ACTIVE_ISSUE.includes(issue.status)) throw conflict(`The issue is ${issue.status} and cannot be escalated.`, 'WORKFLOW_STEP_NOT_ALLOWED');
    const hod = await repo.hodUser(db, issue.department_id);
    if (hod == null) throw conflict("The lab's department has no active HOD.", 'WORKFLOW_STEP_NOT_ALLOWED');
    const row = await repo.escalateIssue(db, issue.issue_id, hod, reason);
    await repo.notify(db, hod, `Lab issue escalated: ${issue.title}`, reason);
    await repo.notify(db, issue.reported_by_user_id, `Lab issue: ${issue.title}`, 'Escalated to the HOD.');
    await repo.audit(db, userId, 'LAB_ISSUE_ESCALATED', 'lab_issue_reports', issue.issue_id, { reason, hodUserId: Number(hod) });
    return { issueId: Number(row.issue_id), status: row.status, escalatedAt: row.escalated_at };
  });
}

async function decideConsumable(principal, requestId, { decision, remarks }) {
  const { facultyId, userId } = me(principal);
  return tx(principal, async (db) => {
    const r = await repo.consumableForUpdate(db, facultyId, requestId);
    if (!r) throw notFound('Request not found.');
    if (r.status !== 'pending') throw conflict(`The request is already ${r.status}.`, 'WORKFLOW_STEP_NOT_ALLOWED');
    const status = decision === 'approve' ? 'approved' : 'rejected';
    const row = await repo.decideConsumable(db, r.request_id, status, userId, remarks);
    await repo.notify(db, r.requested_by_user_id, `Consumable request: ${r.item_name}`,
      status === 'approved' ? 'Approved by the lab in-charge.' : `Rejected: ${remarks}`);
    await repo.audit(db, userId, status === 'approved' ? 'CONSUMABLE_APPROVED' : 'CONSUMABLE_REJECTED',
      'lab_consumable_requests', r.request_id, { remarks: remarks || null });
    return { requestId: Number(row.request_id), status: row.status, decidedAt: row.decided_at };
  });
}

// ── dashboard ───────────────────────────────────────────────────────────────

async function dashboard(principal) {
  const { facultyId, userId } = me(principal);
  const roleNames = [...new Set(principal.roles.map((r) => r.role))];
  const [info, { classes }, today, ctList, menteeRows, labRows, pending, unread] = await Promise.all([
    repo.facultyInfo(facultyId),
    listClasses(principal),
    repo.takenToday(facultyId, TZ),
    repo.ctSections(facultyId),
    repo.mentees(facultyId),
    repo.myLabs(facultyId),
    requestRepo.inboxCount(pool, userId),
    notificationRepo.unreadCount(userId),
  ]);

  // One summary per section this person is class teacher of (null when none).
  let classTeacher = null;
  if (ctList.length) classTeacher = [];
  for (const s of ctList) {
    const [subj, wfs, crs] = await Promise.all([
      repo.sectionClasses(s.section_id, s.academic_year),
      repo.sectionWorkflows(s.section_id, s.academic_year),
      repo.activeCrs(s.section_id, s.academic_year),
    ]);
    classTeacher.push({
      ...ctSectionItem(s),
      subjectsSubmitted: subj.filter((c) => ['submitted_to_class_teacher', 'returned_to_class_teacher', 'submitted_to_hod', 'approved']
        .includes(c.ia_status)).length,
      subjectsTotal: subj.length,
      iaSectionStatus: wfStatus(wfs, 'IA').status,
      attendanceSectionStatus: wfStatus(wfs, 'ATTENDANCE').status,
      crs: crs.map((r) => r.name),
    });
  }

  return {
    faculty: { name: info.name, employeeId: info.employee_id, department: info.department_code, roles: roleNames },
    today: today.map((t) => ({
      period: Number(t.period), classId: Number(t.class_id), subjectCode: t.subject_code, section: sectionLabel(t),
      room: t.room_number, attendanceTaken: t.attendance_taken,
    })),
    classes,
    classTeacher,
    mentees: menteeRows.length ? {
      count: menteeRows.length,
      atRisk: menteeRows.filter((r) => r.open_risks > 0).length,
    } : null,
    labs: labRows.length ? labRows.map((l) => ({
      labId: Number(l.lab_id), labCode: l.lab_code, openIssues: l.open_issues, pendingConsumables: l.pending_consumables,
    })) : null,
    pendingApprovals: pending,
    unreadNotifications: unread,
  };
}

module.exports = {
  dashboard, listClasses, roster, attendanceDay, saveAttendance, marks, saveMarks,
  assignments, createAssignment, updateAssignment, gradeAssignment, submit,
  ctOverview, ctReturn, ctForward, ctSetCrs, ctStudents, setSectionCrs, sectionLabel,
  mentees, mentee, addMeeting, addRisk, updateRisk,
  labs, setIssueStatus, escalateIssue, decideConsumable,
};
