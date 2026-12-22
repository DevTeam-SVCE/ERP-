/**
 * HOD portal (Phase 3 step 7; docs/api/hod.md).
 *
 * The department comes from the session's active `hod` role. Every section,
 * faculty member, class, timetable slot, lab and issue is checked against it
 * and anything outside is 404. Someone who is HOD of several departments must
 * pass ?departmentId= (400 DEPARTMENT_REQUIRED lists them), the same rule as
 * a class teacher of several sections.
 */

const { withTransaction, pool } = require('../config/db');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/hodPortalRepository');
const requestRepo = require('../repositories/requestRepository');
const notificationRepo = require('../repositories/notificationRepository');
const facultyRepo = require('../repositories/facultyPortalRepository');
const { attendanceStatus } = require('./studentPortalService');
const { setSectionCrs } = require('./facultyPortalService');

const notFound = (what = 'Not found.') => new ApiError(404, what, null, 'NOT_FOUND');
const invalid = (message, details = null, code = 'VALIDATION_FAILED') => new ApiError(400, message, details, code);
const conflict = (message) => new ApiError(409, message, null, 'WORKFLOW_STEP_NOT_ALLOWED');
const num = (v) => (v == null ? null : Number(v));
const tx = (principal, fn) => withTransaction(fn, { actorUserId: principal.userId });
const audit = (db, principal, action, module, id, details) => facultyRepo.audit(db, principal.userId, action, module, id, details);

/** { departmentId, code, name, year } for this request. */
async function scope(principal, q = {}) {
  const ids = [...new Set(principal.roles.filter((r) => r.role === 'hod' && r.departmentId != null)
    .map((r) => Number(r.departmentId)))];
  let departmentId;
  if (q.departmentId != null) {
    departmentId = Number(q.departmentId);
    if (!ids.includes(departmentId)) throw notFound('Department not found.');
  } else if (ids.length === 1) {
    [departmentId] = ids;
  } else if (ids.length > 1) {
    const list = [];
    for (const id of ids) {
      const d = await repo.department(id);
      list.push({ departmentId: id, code: d && d.department_code, name: d && d.department_name });
    }
    throw invalid('You are HOD of more than one department: choose one with departmentId.',
      { field: 'departmentId', departments: list }, 'DEPARTMENT_REQUIRED');
  } else {
    throw new ApiError(403, 'Only a HOD can use this.', null, 'FORBIDDEN');
  }
  const d = await repo.department(departmentId);
  const year = q.year || await repo.currentYear(departmentId);
  return { departmentId, code: d.department_code, name: d.department_name, year };
}

async function section(principal, sectionId, q) {
  const sc = await scope(principal, q);
  const s = await repo.deptSection(sc.departmentId, sectionId);
  if (!s) throw notFound('Section not found.');
  return { sc, s };
}

// ── sections ────────────────────────────────────────────────────────────────

async function sections(principal, q) {
  const sc = await scope(principal, q);
  const rows = await repo.sections(sc.departmentId, sc.year);
  return {
    academicYear: sc.year,
    sections: rows.map((r) => ({
      sectionId: Number(r.section_id), label: r.label, semester: Number(r.semester_number),
      students: r.students, subjects: r.subjects, classTeacher: r.class_teacher,
      attendancePercent: num(r.attendance_percent),
      iaStatus: r.ia_status || 'open', attendanceStatus: r.attendance_status || 'open',
    })),
  };
}

async function sectionDetail(principal, sectionId, q) {
  const { sc, s } = await section(principal, sectionId, q);
  const [subjects, attendance, ct, crs, settings] = await Promise.all([
    repo.sectionSubjects(s.section_id, sc.year), repo.sectionAttendance(s.section_id, sc.year),
    repo.classTeacherOf(s.section_id, sc.year), repo.activeCrs(s.section_id, sc.year), repo.settings(sc.year),
  ]);
  return {
    section: { sectionId: Number(s.section_id), label: s.label, academicYear: sc.year, students: attendance.length },
    classTeacher: ct ? { facultyId: Number(ct.faculty_id), name: ct.name } : null,
    crs: crs.map((r) => ({ studentId: r.student_id, name: r.name, usn: r.usn })),
    subjects: subjects.map((c) => ({
      classId: Number(c.class_id), subjectCode: c.subject_code, subject: c.subject_name,
      faculty: c.faculty, facultyDepartment: c.faculty_department,
      periodsConducted: c.periods_conducted, attendancePercent: num(c.attendance_percent),
      iaStatus: c.ia_status || 'draft', attendanceStatus: c.attendance_status || 'draft',
      cie: { entered: c.cie_entered, average: num(c.cie_average), belowMinimum: c.cie_below_min },
    })),
    lowAttendance: attendance
      .filter((r) => r.percent != null && Number(r.percent) < Number(settings.min_attendance_percent))
      .map((r) => ({ studentId: r.library_id, usn: r.usn, name: r.name, percent: num(r.percent),
        status: attendanceStatus(num(r.percent), settings) })),
  };
}

// ── approvals ───────────────────────────────────────────────────────────────

const approvalItem = (w) => ({
  sectionId: Number(w.section_id), label: w.label, kind: w.kind, academicYear: w.academic_year, status: w.status,
  submittedAt: w.submitted_to_hod_at, decidedAt: w.decided_at, classTeacher: w.class_teacher, remarks: w.last_remarks,
});

async function approvals(principal, q) {
  const sc = await scope(principal, q);
  const statuses = q.view === 'all'
    ? ['submitted_to_hod', 'returned_to_class_teacher', 'approved', 'reopened'] : ['submitted_to_hod'];
  return (await repo.approvals(sc.departmentId, statuses)).map(approvalItem);
}

async function review(principal, sectionId, kind, q) {
  const { sc, s } = await section(principal, sectionId, q);
  const wf = await repo.workflow(s.section_id, kind, q.year);
  const year = wf ? wf.academic_year : sc.year;
  const [subjects, ct, settings, history] = await Promise.all([
    repo.sectionSubjects(s.section_id, year), repo.classTeacherOf(s.section_id, year), repo.settings(year),
    wf ? repo.workflowHistory(wf.section_workflow_id) : [],
  ]);
  const students = new Map();
  const add = (r) => {
    if (!students.has(r.library_id)) students.set(r.library_id, { studentId: r.library_id, usn: r.usn, name: r.name, [kind === 'IA' ? 'marks' : 'attendance']: {} });
    return students.get(r.library_id);
  };
  if (kind === 'IA') {
    for (const r of await repo.reviewMarks(s.section_id, year)) {
      add(r).marks[r.subject_code] = {
        ia1: r.ia1, ia2: r.ia2, ia3: r.ia3, iaScaled: num(r.ia_scaled), assignmentScaled: num(r.assignment_scaled), cie: num(r.cie),
        belowMinimum: r.cie != null && Number(r.cie) < Number(settings.min_cie),
      };
    }
  } else {
    for (const r of await repo.reviewAttendance(s.section_id, year)) {
      const pct = r.conducted ? Math.round((1000 * r.attended) / r.conducted) / 10 : null;
      add(r).attendance[r.subject_code] = { conducted: r.conducted, attended: r.attended, percent: pct, status: attendanceStatus(pct, settings) };
    }
  }
  return {
    section: {
      sectionId: Number(s.section_id), label: s.label, academicYear: year,
      classTeacher: ct ? ct.name : null, status: wf ? wf.status : 'open',
      submittedAt: wf ? wf.submitted_to_hod_at : null, reopenReason: wf ? wf.reopen_reason : null,
    },
    scheme: kind === 'IA'
      ? { iaTestsCounted: settings.ia_tests_counted, iaTestMax: num(settings.ia_test_max_marks), iaScaledMax: num(settings.ia_scaled_max),
        assignmentScaledMax: num(settings.assignment_scaled_max), cieMax: num(settings.cie_max), minCie: num(settings.min_cie) }
      : { minAttendance: num(settings.min_attendance_percent), warning: num(settings.attendance_warning_percent),
        condonation: num(settings.condonation_percent) },
    subjects: subjects.map((c) => ({
      classId: Number(c.class_id), subjectCode: c.subject_code, faculty: c.faculty,
      status: (kind === 'IA' ? c.ia_status : c.attendance_status) || 'draft',
    })),
    students: [...students.values()],
    history: history.map((h) => ({
      action: h.action, subjectCode: h.subject_code, from: h.from_status, to: h.to_status, by: h.actor, remarks: h.remarks, at: h.created_at,
    })),
  };
}

async function decide(principal, sectionId, kind, { decision, remarks }, q) {
  const { s } = await section(principal, sectionId, q);
  const wf = await repo.workflow(s.section_id, kind, q.year);
  if (!wf || wf.status !== 'submitted_to_hod') {
    throw conflict(`The section's ${kind} is ${wf ? wf.status : 'not submitted'}, not waiting for the HOD.`);
  }
  const status = await tx(principal, async (db) => {
    const st = await repo.hodDecide(db, kind, s.section_id, wf.academic_year, principal.userId, decision, remarks || null);
    await audit(db, principal, decision === 'approve' ? 'SECTION_APPROVED' : 'SECTION_RETURNED', 'academic_workflow', s.section_id,
      { kind, academicYear: wf.academic_year, remarks: remarks || null });
    return st;
  });
  return { sectionId: Number(s.section_id), kind, academicYear: wf.academic_year, status };
}

async function reopen(principal, sectionId, kind, { reason }, q) {
  const { s } = await section(principal, sectionId, q);
  const wf = await repo.workflow(s.section_id, kind, q.year);
  if (!wf || wf.status !== 'approved') throw conflict(`Only an approved section can be reopened (it is ${wf ? wf.status : 'not submitted'}).`);
  const status = await tx(principal, async (db) => {
    const st = await repo.reopen(db, kind, s.section_id, wf.academic_year, principal.userId, reason);
    await audit(db, principal, 'SECTION_REOPENED', 'academic_workflow', s.section_id, { kind, academicYear: wf.academic_year, reason });
    return st;
  });
  return { sectionId: Number(s.section_id), kind, academicYear: wf.academic_year, status };
}

// ── faculty and appointments ───────────────────────────────────────────────

async function faculty(principal, q) {
  const sc = await scope(principal, q);
  return (await repo.facultyList(sc.departmentId, sc.year)).map((f) => ({
    facultyId: Number(f.faculty_id), name: f.name, employeeId: f.employee_id, designation: f.designation, status: f.status,
    classes: f.classes, periodsPerWeek: f.periods_per_week, teaching: f.teaching || [],
    classTeacherOf: f.class_teacher_of || [], mentees: f.mentees, coordinatorRoles: f.coordinator_roles || [],
  }));
}

async function setClassTeacher(principal, sectionId, { facultyId }, q) {
  const { sc, s } = await section(principal, sectionId, q);
  const f = await repo.deptFaculty(sc.departmentId, facultyId);
  if (!f) throw invalid('The class teacher must be a faculty member of the department.', { field: 'facultyId' });
  if (String(f.status).toUpperCase() !== 'ACTIVE') throw invalid('This faculty member is not active.', { field: 'facultyId' });
  const result = await tx(principal, async (db) => {
    const r = await repo.setClassTeacher(db, s.section_id, sc.year, f.faculty_id, principal.userId);
    if (r.changed) {
      await facultyRepo.notify(db, await repo.facultyUser(db, f.faculty_id), 'Class teacher',
        `You are now class teacher of ${s.label} (${sc.year}).`);
      for (const old of r.previous) {
        await facultyRepo.notify(db, await repo.facultyUser(db, old), 'Class teacher',
          `You are no longer class teacher of ${s.label} (${sc.year}).`);
      }
      await audit(db, principal, 'CLASS_TEACHER_SET', 'class_teacher_assignments', s.section_id,
        { academicYear: sc.year, facultyId: Number(f.faculty_id), previous: r.previous });
    }
    return r;
  });
  return { sectionId: Number(s.section_id), academicYear: sc.year, classTeacher: { facultyId: Number(f.faculty_id), name: f.name },
    changed: result.changed };
}

async function setCrs(principal, sectionId, { studentIds }, q) {
  const { sc, s } = await section(principal, sectionId, q);
  return setSectionCrs(principal, { section_id: s.section_id, academic_year: sc.year }, studentIds);
}

async function setCoordinatorRoles(principal, facultyId, { roles }, q) {
  const sc = await scope(principal, q);
  const f = await repo.deptFaculty(sc.departmentId, facultyId);
  if (!f) throw notFound('Faculty member not found.');
  const wanted = [...new Set(roles)];
  const r = await tx(principal, async (db) => {
    const res = await repo.setCoordinatorRoles(db, sc.departmentId, f.faculty_id, wanted);
    if (res.added.length || res.removed.length) {
      await facultyRepo.notify(db, await repo.facultyUser(db, f.faculty_id), 'Coordinator roles',
        `Your coordinator roles in ${sc.code}: ${wanted.length ? wanted.join(', ') : 'none'}.`);
      await audit(db, principal, 'COORDINATOR_ROLES_SET', 'coordinator_assignments', f.faculty_id,
        { departmentId: sc.departmentId, ...res });
    }
    return res;
  });
  return { facultyId: Number(f.faculty_id), coordinatorRoles: wanted.sort(), added: r.added, removed: r.removed };
}

// ── timetable ───────────────────────────────────────────────────────────────

const slotItem = (t) => ({
  timetableId: Number(t.timetable_id), day: t.day_of_week, period: Number(t.period), room: t.room_number,
  classId: Number(t.class_id), subjectCode: t.subject_code, faculty: t.faculty,
});

async function timetable(principal, q) {
  const { sc, s } = await section(principal, q.sectionId, q);
  return { sectionId: Number(s.section_id), label: s.label, academicYear: sc.year, slots: (await repo.timetable(s.section_id, sc.year)).map(slotItem) };
}

async function saveSlot(principal, body, q, timetableId = null) {
  const sc = await scope(principal, q);
  let existing = null;
  if (timetableId != null) {
    existing = await repo.deptSlot(sc.departmentId, timetableId);
    if (!existing) throw notFound('Timetable slot not found.');
  }
  const cls = await repo.deptClass(sc.departmentId, body.classId ?? (existing && existing.class_id));
  if (!cls) throw notFound('Class not found.');
  const day = body.dayOfWeek ?? existing.day_of_week;
  const period = body.period ?? Number(existing.period);
  const room = Object.prototype.hasOwnProperty.call(body, 'roomNumber') ? body.roomNumber : existing && existing.room_number;
  const row = await tx(principal, async (db) => {
    const clash = await repo.slotClashes(db, cls, day, period, timetableId);
    if (clash) {
      throw new ApiError(409, clash.same_section
        ? `The section already has ${clash.subject_code} on ${day}, period ${period}.`
        : `The teacher already has ${clash.subject_code} on ${day}, period ${period}.`, null, 'TIMETABLE_CLASH');
    }
    const r = timetableId == null
      ? await repo.insertSlot(db, cls.class_id, day, period, room)
      : await repo.updateSlot(db, timetableId, cls.class_id, day, period, room);
    await audit(db, principal, timetableId == null ? 'TIMETABLE_SLOT_CREATED' : 'TIMETABLE_SLOT_UPDATED', 'timetable', r.timetable_id,
      { classId: Number(cls.class_id), day, period, room: room ?? null });
    return r;
  });
  const slots = await repo.timetable(cls.section_id, cls.academic_year);
  return slotItem(slots.find((t) => Number(t.timetable_id) === Number(row.timetable_id)));
}

async function deleteSlot(principal, timetableId, q) {
  const sc = await scope(principal, q);
  const slot = await repo.deptSlot(sc.departmentId, timetableId);
  if (!slot) throw notFound('Timetable slot not found.');
  await tx(principal, async (db) => {
    await repo.deleteSlot(db, slot.timetable_id);
    await audit(db, principal, 'TIMETABLE_SLOT_DELETED', 'timetable', slot.timetable_id,
      { classId: Number(slot.class_id), day: slot.day_of_week, period: Number(slot.period) });
  });
  return { timetableId: Number(slot.timetable_id), deleted: true };
}

// ── fees, labs ──────────────────────────────────────────────────────────────

async function fees(principal, q) {
  const sc = await scope(principal, q);
  if (q.sectionId != null && !(await repo.deptSection(sc.departmentId, q.sectionId))) throw notFound('Section not found.');
  const page = q.page || 1;
  const pageSize = q.pageSize || 50;
  const [summary, rows] = await Promise.all([
    repo.feeSummary(sc.departmentId),
    repo.defaulters(sc.departmentId, { sectionId: q.sectionId, overdueOnly: q.overdueOnly === true || q.overdueOnly === 'true', page, pageSize }),
  ]);
  return {
    data: {
      currency: 'INR',
      outstanding: summary.outstanding, overdue: summary.overdue,
      studentsWithDues: summary.students_with_dues, studentsOverdue: summary.students_overdue,
      defaulters: rows.map((r) => ({
        studentId: r.library_id, usn: r.usn, name: r.name, section: r.section,
        due: r.due, overdue: r.overdue, oldestDueDate: r.oldest_due_date,
      })),
    },
    meta: { page, pageSize, total: rows.length ? Number(rows[0].total) : 0 },
  };
}

async function labs(principal, q) {
  const sc = await scope(principal, q);
  const [rows, escalated] = await Promise.all([repo.labs(sc.departmentId), repo.escalatedIssues(sc.departmentId)]);
  return {
    labs: rows.map((l) => ({
      labId: Number(l.lab_id), labCode: l.lab_code, name: l.lab_name, location: l.location, incharge: l.incharge,
      openIssues: l.open_issues, escalatedIssues: l.escalated_issues, pendingConsumables: l.pending_consumables,
    })),
    escalatedIssues: escalated.map((i) => ({
      issueId: Number(i.issue_id), labId: Number(i.lab_id), labCode: i.lab_code, title: i.title, description: i.description,
      severity: i.severity, equipment: i.equipment, reportedBy: i.reported_by, createdAt: i.created_at,
      escalatedAt: i.escalated_at, escalationReason: i.escalation_reason,
    })),
  };
}

/** Escalated issues only: resolve / close (notes required) or send back to the in-charge (in_progress). */
async function issueStatus(principal, issueId, { status, notes }, q) {
  const sc = await scope(principal, q);
  return tx(principal, async (db) => {
    const issue = await repo.issueForUpdate(db, sc.departmentId, issueId);
    if (!issue) throw notFound('Issue not found.');
    if (issue.status !== 'escalated') throw conflict(`The issue is ${issue.status}; only escalated issues are with the HOD.`);
    const row = await repo.setIssueStatus(db, issue.issue_id, status, notes);
    const msg = status === 'in_progress' ? `Sent back to the lab in-charge: ${notes || ''}`.trim() : `Marked ${status} by the HOD.`;
    await facultyRepo.notify(db, issue.reported_by_user_id, `Lab issue: ${issue.title}`, msg);
    await facultyRepo.notify(db, issue.incharge_user_id, `Lab issue: ${issue.title}`, msg);
    await audit(db, principal, 'LAB_ISSUE_HOD_STATUS', 'lab_issue_reports', issue.issue_id, { from: issue.status, to: status, notes: notes || null });
    return { issueId: Number(row.issue_id), status: row.status, resolvedAt: row.resolved_at };
  });
}

// ── dashboard ───────────────────────────────────────────────────────────────

async function dashboard(principal, q) {
  const sc = await scope(principal, q);
  const settings = await repo.settings(sc.year);
  const [counts, secs, att, cie, waiting, ac, req, labRows, fee, elig, unread] = await Promise.all([
    repo.counts(sc.departmentId), repo.sections(sc.departmentId, sc.year),
    repo.attendanceOverview(sc.departmentId, sc.year, settings.min_attendance_percent),
    repo.cieOverview(sc.departmentId, sc.year),
    repo.approvals(sc.departmentId, ['submitted_to_hod']),
    repo.approvalCounts(sc.departmentId, sc.year),
    requestRepo.inboxCounts(pool, principal.userId),
    repo.labs(sc.departmentId), repo.feeSummary(sc.departmentId),
    repo.eligibilityCounts(sc.departmentId, sc.year),
    notificationRepo.unreadCount(principal.userId),
  ]);
  const e = Object.fromEntries(elig.map((r) => [r.result, r.n]));
  return {
    department: { departmentId: sc.departmentId, code: sc.code, name: sc.name, academicYear: sc.year },
    counts,
    attendance: {
      departmentPercent: num(att.department_percent), belowMinStudents: att.below_min,
      bySection: secs.map((r) => ({ sectionId: Number(r.section_id), label: r.label, percent: num(r.attendance_percent) })),
    },
    cie: { subjectsApproved: cie.subjects_approved, subjectsTotal: cie.subjects_total, belowMinCie: cie.below_min },
    approvals: { waitingForMe: waiting.map(approvalItem), returned: ac.returned, approved: ac.approved },
    requests: req,
    labs: { escalatedIssues: labRows.reduce((n, l) => n + l.escalated_issues, 0) },
    fees: { currency: 'INR', outstanding: fee.outstanding, studentsWithDues: fee.students_with_dues },
    eligibility: {
      eligible: e.Eligible || 0, condonation: e.Condonation || 0, marksPending: e['Marks pending'] || 0,
      notEligible: elig.filter((r) => !['Eligible', 'Condonation', 'Marks pending'].includes(r.result)).reduce((n, r) => n + r.n, 0),
    },
    unreadNotifications: unread,
  };
}

module.exports = {
  scope, dashboard, sections, sectionDetail, approvals, review, decide, reopen,
  faculty, setClassTeacher, setCrs, setCoordinatorRoles,
  timetable, saveSlot, deleteSlot, fees, labs, issueStatus,
};
