/**
 * Student portal (Phase 3 step 3; docs/api/student.md).
 *
 * Every function works on ONE student, identified by library_id taken from
 * the session (student portal) or, from step 5, from a verified parent link.
 *
 * Q4 (approved): IA, assignment marks and CIE are shown only after the HOD
 * approved the section's IA ("Pending" before), unless
 * academic_settings.show_provisional_marks is on — then they are shown as
 * "Provisional". Eligibility is always the official exam_feed result, with
 * unapproved CIE values removed. Individual graded assignment marks show at
 * once unless academic_settings.show_graded_assignment_marks is off (z_034).
 */

const repo = require('../repositories/studentPortalRepository');
const notificationRepo = require('../repositories/notificationRepository');
const { ApiError } = require('../utils/response');

const num = (v) => (v == null ? null : Number(v));
const pct = (attended, conducted) => (conducted > 0 ? Math.round((attended * 10000) / conducted) / 100 : null);

function attendanceStatus(percent, s) {
  if (percent == null) return 'No classes yet';
  if (percent >= Number(s.min_attendance_percent)) return 'OK';
  if (percent >= Number(s.attendance_warning_percent)) return 'Warning';
  if (percent >= Number(s.condonation_percent)) return 'Condonation';
  return 'Shortage';
}

/** 'Final' | 'Provisional' | 'Pending' — whether marks may be shown (Q4). */
function marksStatus(approved, settings) {
  if (approved) return 'Final';
  return settings.show_provisional_marks ? 'Provisional' : 'Pending';
}

async function load(libraryId) {
  const ctx = await repo.context(libraryId);
  if (!ctx) throw new ApiError(404, 'Student record not found.', null, 'NOT_FOUND');
  return ctx;
}

function studentCard(ctx, extra = {}) {
  return {
    libraryId: ctx.library_id,
    name: ctx.name,
    usn: ctx.usn,
    department: ctx.department_code,
    departmentName: ctx.department_name,
    program: ctx.program_name,
    semester: num(ctx.semester_number),
    section: ctx.section_name,
    academicYear: ctx.academic_year,
    status: ctx.status,
    ...extra,
  };
}

// ─── Sections of the portal ────────────────────────────────────────────────

async function profile(libraryId) {
  const ctx = await load(libraryId);
  const [classTeacher, mentor, guardians] = await Promise.all([
    repo.classTeacher(ctx.section_id, ctx.academic_year),
    repo.mentor(libraryId),
    repo.guardians(libraryId),
  ]);
  return studentCard(ctx, {
    email: ctx.email,
    phone: ctx.phone,
    gender: ctx.gender,
    admissionYear: ctx.admission_year,
    classTeacher,
    mentor,
    guardians: guardians.map((g) => ({ name: g.name, relationship: g.relationship, isPrimary: g.is_primary })),
  });
}

const slot = (r) => ({
  day: r.day_of_week,
  period: Number(r.period),
  subjectCode: r.subject_code,
  subject: r.subject_name,
  faculty: r.faculty_name,
  room: r.room_number,
});

async function timetable(libraryId) {
  const ctx = await load(libraryId);
  const rows = await repo.timetable(ctx.section_id, ctx.academic_year);
  return { academicYear: ctx.academic_year, section: ctx.section_name, slots: rows.map(slot) };
}

function attendanceBlock(ctx, rows) {
  const s = ctx.settings;
  let conducted = 0;
  let attended = 0;
  const subjects = rows.map((r) => {
    conducted += r.conducted;
    attended += r.attended;
    const percent = pct(r.attended, r.conducted);
    return {
      subjectCode: r.subject_code,
      subject: r.subject_name,
      conducted: r.conducted,
      attended: r.attended,
      percent,
      status: attendanceStatus(percent, s),
      finalised: r.finalised,
    };
  });
  const overallPercent = pct(attended, conducted);
  return {
    overallPercent,
    status: attendanceStatus(overallPercent, s),
    minRequiredPercent: Number(s.min_attendance_percent),
    warningPercent: Number(s.attendance_warning_percent),
    condonationPercent: Number(s.condonation_percent),
    subjects,
  };
}

async function attendance(libraryId, { subjectCode, page = 1, pageSize = 50 } = {}) {
  const ctx = await load(libraryId);
  const rows = await repo.attendanceSummary(libraryId, ctx.section_id, ctx.academic_year);
  if (!subjectCode) return { data: attendanceBlock(ctx, rows), meta: null };

  const subj = rows.find((r) => r.subject_code === subjectCode);
  if (!subj) throw new ApiError(404, 'Subject not found in your current classes.', null, 'NOT_FOUND');
  const log = await repo.attendanceLog(libraryId, ctx.section_id, ctx.academic_year, subjectCode, { page, pageSize });
  const percent = pct(subj.attended, subj.conducted);
  return {
    data: {
      subjectCode: subj.subject_code,
      subject: subj.subject_name,
      conducted: subj.conducted,
      attended: subj.attended,
      percent,
      status: attendanceStatus(percent, ctx.settings),
      finalised: subj.finalised,
      log: log.map((l) => ({ date: l.attendance_date, period: Number(l.period), status: l.status })),
    },
    meta: { page, pageSize, total: log.length ? Number(log[0].total) : 0 },
  };
}

function marksBlock(ctx, rows) {
  const s = ctx.settings;
  const counted = Number(s.ia_tests_counted);
  return {
    outOf: Number(s.cie_max),
    minRequired: Number(s.min_cie),
    iaTestOutOf: Number(s.ia_test_max_marks),
    iaTestsCounted: counted,
    subjects: rows.map((r) => {
      const status = marksStatus(r.approved, s);
      const show = status !== 'Pending';
      const hasMarks = r.ia1 != null || r.ia2 != null || r.ia3 != null || r.cie != null;
      return {
        subjectCode: r.subject_code,
        subject: r.subject_name,
        status: show && !hasMarks ? 'Not entered' : status,
        final: status === 'Final',
        ia1: show ? num(r.ia1) : null,
        ia2: show && counted >= 2 ? num(r.ia2) : null,
        ia3: show && counted >= 3 ? num(r.ia3) : null,
        iaMarks: show ? num(r.ia_marks) : null,
        assignmentMarks: show ? num(r.assignment_marks) : null,
        iaScaled: show ? num(r.ia_scaled) : null,
        assignmentScaled: show ? num(r.assignment_scaled) : null,
        cie: show ? num(r.cie) : null,
        belowMinimum: show && r.cie != null ? Number(r.cie) < Number(s.min_cie) : null,
      };
    }),
  };
}

async function marks(libraryId) {
  const ctx = await load(libraryId);
  return marksBlock(ctx, await repo.marks(libraryId, ctx.section_id, ctx.academic_year));
}

async function assignments(libraryId) {
  const ctx = await load(libraryId);
  const rows = await repo.assignments(libraryId, ctx.section_id, ctx.academic_year);
  return rows.map((r) => {
    const graded = r.marks != null;
    const status = marksStatus(r.approved, ctx.settings);
    // Individual graded marks (and the teacher's remarks) show at once when
    // show_graded_assignment_marks is on (default, z_034); the scaled
    // component / CIE / eligibility still wait for HOD approval (Q4).
    const early = status === 'Pending' && ctx.settings.show_graded_assignment_marks;
    const show = status !== 'Pending' || early;
    return {
      assignmentId: Number(r.assignment_id),
      subjectCode: r.subject_code,
      subject: r.subject_name,
      title: r.title,
      description: r.description,
      dueDate: r.due_date,
      maxMarks: num(r.max_marks),
      status: r.status,
      attachmentUrl: r.attachment_url,
      submitted: r.submitted_at != null,
      submittedAt: r.submitted_at,
      pending: r.pending,
      marks: show ? num(r.marks) : null,
      marksStatus: !graded ? 'Not graded' : (early ? 'Graded' : status),
      remarks: show ? r.remarks : null,
    };
  });
}

async function results(libraryId) {
  return (await repo.results(libraryId)).map((r) => ({
    academicYear: r.academic_year,
    semester: num(r.semester_number),
    subjectCode: r.subject_code,
    subject: r.subject_name,
    examType: r.exam_type,
    attempt: Number(r.attempt_number),
    marks: num(r.marks_obtained),
    maxMarks: num(r.max_marks),
    grade: r.grade,
    result: r.result_status,
    publishedAt: r.published_at,
  }));
}

function eligibilityBlock(ctx, row) {
  if (!row) {
    return {
      result: 'Not available',
      isEligible: false,
      reasons: [ctx.status === 'Enrolled' ? 'No subjects for the current term yet' : `Student status is ${ctx.status}`],
      subjects: [],
    };
  }
  return {
    result: row.result,
    isEligible: row.is_eligible,
    reasons: row.reasons || [],
    minCie: num(row.min_cie),
    cieOutOf: num(row.cie_out_of),
    minAttendance: num(row.min_attendance),
    condonationMin: num(row.condonation_min),
    // Q4: a CIE value appears only for HOD-approved IA.
    subjects: (row.subjects || []).map((x) => ({
      subjectCode: x.subject_code,
      iaApproved: x.ia_approved,
      cie: x.ia_approved ? num(x.cie) : null,
      cieOk: x.ia_approved ? x.cie_ok : null,
      attendanceFinalised: x.attendance_finalised,
      attendancePercent: x.attendance_finalised ? num(x.attendance_pct) : null,
      attendanceStatus: x.attendance_status,
    })),
  };
}

async function eligibility(libraryId) {
  const ctx = await load(libraryId);
  return { academicYear: ctx.academic_year, ...eligibilityBlock(ctx, await repo.eligibility(libraryId, ctx.academic_year)) };
}

const paging = (q = {}, defSize = 20) => ({
  page: Math.max(1, parseInt(q.page, 10) || 1),
  pageSize: Math.min(100, Math.max(1, parseInt(q.pageSize, 10) || defSize)),
});

const announcementItem = (a) => ({
  id: Number(a.announcement_id),
  title: a.title,
  body: a.body,
  priority: a.priority,
  scope: a.scope,
  author: a.author,
  createdAt: a.created_at,
  expiresAt: a.expires_at,
});

async function announcements(libraryId, q) {
  const ctx = await load(libraryId);
  const p = paging(q);
  const rows = await repo.announcements(ctx.section_id, ctx.department_id, p);
  return { items: rows.map(announcementItem), meta: { ...p, total: rows.length ? Number(rows[0].total) : 0 } };
}

function feeBlock(f) {
  return {
    currency: 'INR',
    due: f.due,
    overdue: f.overdue,
    nextDueDate: f.next_due_date,
    cleared: f.cleared,
    hasDemands: f.demands > 0,
  };
}

/** One call for the home screen. `extra` = { userId, isCR } for the session's own counts. */
async function dashboard(libraryId, { userId, isCR = false } = {}) {
  const ctx = await load(libraryId);
  const y = ctx.academic_year;
  const [classTeacher, mentor, today, att, mk, fees, elig, asg, ann, openRequests, unread] = await Promise.all([
    repo.classTeacher(ctx.section_id, y),
    repo.mentor(libraryId),
    repo.today(libraryId, ctx.section_id, y),
    repo.attendanceSummary(libraryId, ctx.section_id, y),
    repo.marks(libraryId, ctx.section_id, y),
    repo.feeSummary(libraryId),
    repo.eligibility(libraryId, y),
    repo.assignments(libraryId, ctx.section_id, y),
    repo.announcements(ctx.section_id, ctx.department_id, { page: 1, pageSize: 5 }),
    userId ? repo.openRequestCount(userId) : 0,
    userId ? notificationRepo.unreadCount(userId) : 0,
  ]);
  const e = eligibilityBlock(ctx, elig);
  return {
    student: studentCard(ctx, { isCR, classTeacher, mentor }),
    today: today.map((r) => ({ ...slot(r), attendance: r.attendance || null })),
    attendance: attendanceBlock(ctx, att),
    cie: marksBlock(ctx, mk),
    fees: feeBlock(fees),
    eligibility: { result: e.result, reasons: e.reasons },
    openRequests,
    pendingAssignments: asg.filter((a) => a.pending).length,
    announcements: ann.map((a) => ({ id: Number(a.announcement_id), title: a.title, scope: a.scope, createdAt: a.created_at })),
    unreadNotifications: unread,
  };
}

// ─── Own notifications (any portal) ────────────────────────────────────────

async function notifications(userId, q = {}) {
  const p = paging(q);
  const rows = await notificationRepo.list(userId, { ...p, unreadOnly: q.unread === 'true' || q.unread === true });
  return {
    items: rows.map((n) => ({
      id: Number(n.notification_id),
      title: n.title,
      message: n.message,
      read: n.read_status === 'Read',
      category: n.category,
      link: n.entity_type ? { type: n.entity_type, id: n.entity_id } : null,
      createdAt: n.created_at,
    })),
    meta: { ...p, total: rows.length ? Number(rows[0].total) : 0 },
  };
}

async function markNotificationsRead(userId, { ids, all }) {
  const list = all ? null : (ids || []).map(Number);
  const updated = await notificationRepo.markRead(userId, list);
  if (updated > 0) await notificationRepo.audit(userId, 'NOTIFICATIONS_READ', { count: updated, all: !!all });
  return { updated, unread: await notificationRepo.unreadCount(userId) };
}

module.exports = {
  attendanceStatus,
  dashboard,
  profile,
  timetable,
  attendance,
  marks,
  assignments,
  results,
  eligibility,
  announcements,
  notifications,
  markNotificationsRead,
  // exported for unit tests and the parent portal
  attendanceStatus,
  marksStatus,
};
