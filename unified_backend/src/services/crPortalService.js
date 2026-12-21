/**
 * CR features inside the student portal (Phase 3 step 4; docs/api/cr.md).
 *
 * Every call needs an ACTIVE `cr` role for the student's CURRENT section
 * (checked from the database on each request — revoking the CR takes effect
 * on the next call). The section always comes from that role, never from the
 * request.
 */

const { pool } = require('../config/db');
const { ApiError } = require('../utils/response');
const crRepo = require('../repositories/crPortalRepository');
const studentRepo = require('../repositories/studentPortalRepository');
const requestRepo = require('../repositories/requestRepository');
const requestService = require('./requestService');
const studentPortal = require('./studentPortalService');

const forbidden = () => new ApiError(403, 'Only an active class representative of your section can use this.', null, 'FORBIDDEN');

/** The CR's section: an active cr role scoped to the student's current section. */
function crSection(principal) {
  const st = principal.student;
  if (!st) throw forbidden();
  const ok = principal.roles.some((r) => r.role === 'cr' && r.sectionId === st.sectionId);
  if (!ok) throw forbidden();
  return st.sectionId;
}

const paging = (q = {}, def = 20) => ({
  page: Math.max(1, parseInt(q.page, 10) || 1),
  pageSize: Math.min(100, Math.max(1, parseInt(q.pageSize, 10) || def)),
});

const ROLE_LABEL = {
  class_teacher: 'Class teacher', hod: 'HOD', dean: 'Dean', principal: 'Principal', faculty: 'Lab in-charge',
};

const requestItem = (r) => {
  const item = requestService.toListItem(r);
  return { ...item, currentApprover: item.approverRole ? ROLE_LABEL[item.approverRole] || item.approverRole : null };
};

async function dashboard(principal) {
  const sectionId = crSection(principal);
  const libraryId = principal.student.libraryId;
  const ctx = await studentRepo.context(libraryId);
  const [info, classTeacher, counts, recent, today, ann] = await Promise.all([
    crRepo.sectionInfo(sectionId, libraryId),
    studentRepo.classTeacher(sectionId, ctx.academic_year),
    requestRepo.sectionRequestCounts(pool, sectionId),
    requestRepo.listForSection(pool, sectionId, { page: 1, pageSize: 5 }),
    studentRepo.today(libraryId, sectionId, ctx.academic_year),
    crRepo.sectionAnnouncements(sectionId, { page: 1, pageSize: 5 }),
  ]);
  return {
    section: {
      department: info.department_code,
      semester: Number(info.semester_number),
      section: info.section_name,
      academicYear: ctx.academic_year,
      classTeacher,
      hod: info.hod,
      studentCount: info.student_count,
      coCRs: info.co_crs || [],
    },
    requests: { ...counts, recent: recent.map(requestItem) },
    // Section timetable only — no attendance of anyone (not even the CR's own here).
    todayTimetable: today.map((r) => ({
      period: Number(r.period), subjectCode: r.subject_code, subject: r.subject_name, faculty: r.faculty_name, room: r.room_number,
    })),
    announcements: ann.map((a) => ({ id: Number(a.announcement_id), title: a.title, createdAt: a.created_at })),
  };
}

async function listRequests(principal, q) {
  const sectionId = crSection(principal);
  const p = paging(q);
  const rows = await requestRepo.listForSection(pool, sectionId, { ...p, status: q.status });
  return { items: rows.map(requestItem), meta: { ...p, total: rows.length ? Number(rows[0].total_count) : 0 } };
}

/** A class request: the section is always the CR's own (any section in the body is ignored). */
async function createRequest(principal, body) {
  const sectionId = crSection(principal);
  const { onBehalfOfSectionId, ...rest } = body; // eslint-disable-line no-unused-vars
  return requestService.createRequest(principal, { ...rest, onBehalfOfSectionId: sectionId });
}

async function timetable(principal) {
  crSection(principal);
  return studentPortal.timetable(principal.student.libraryId);
}

async function announcements(principal, q) {
  const sectionId = crSection(principal);
  const p = paging(q);
  const rows = await crRepo.sectionAnnouncements(sectionId, p);
  return {
    items: rows.map((a) => ({
      id: Number(a.announcement_id), title: a.title, body: a.body, priority: a.priority,
      author: a.author, createdAt: a.created_at, expiresAt: a.expires_at,
    })),
    meta: { ...p, total: rows.length ? Number(rows[0].total) : 0 },
  };
}

module.exports = {
  crSection, dashboard, listRequests, createRequest, timetable, announcements,
};
