/**
 * Parent portal (Phase 3 step 5; docs/api/parent.md).
 *
 * A parent sees only children linked in student_parents (checked on every
 * request — unlinking takes effect at once) and only the student's read-only
 * view: the same functions and the same Q4 marks gate as the student portal.
 * No CR data, no staff phone numbers or e-mails.
 */

const repo = require('../repositories/parentPortalRepository');
const studentRepo = require('../repositories/studentPortalRepository');
const notificationRepo = require('../repositories/notificationRepository');
const student = require('./studentPortalService');

/** "98xxxxxx21" — enough for the parent to recognise their own number. */
function maskPhone(phone) {
  const d = String(phone || '').replace(/\D/g, '').slice(-10);
  return d.length >= 4 ? `${d.slice(0, 2)}${'x'.repeat(d.length - 4)}${d.slice(-2)}` : null;
}

async function childCard(libraryId) {
  const d = await student.dashboard(libraryId, {});
  const ctx = await studentRepo.context(libraryId);
  const [openRequests, recentAnnouncements] = await Promise.all([
    repo.childOpenRequests(libraryId),
    repo.recentAnnouncementCount(ctx.section_id, ctx.department_id),
  ]);
  return {
    studentId: d.student.libraryId,
    name: d.student.name,
    usn: d.student.usn,
    department: d.student.department,
    semester: d.student.semester,
    section: d.student.section,
    status: d.student.status,
    classTeacher: d.student.classTeacher ? { name: d.student.classTeacher } : null,
    attendance: {
      overallPercent: d.attendance.overallPercent,
      status: d.attendance.status,
      lowSubjects: d.attendance.subjects
        .filter((s) => s.percent != null && s.status !== 'OK')
        .map((s) => ({ subjectCode: s.subjectCode, percent: s.percent, status: s.status })),
    },
    cie: {
      subjectsFinal: d.cie.subjects.filter((s) => s.final).length,
      subjectsTotal: d.cie.subjects.length,
      lowSubjects: d.cie.subjects.filter((s) => s.final && s.belowMinimum)
        .map((s) => ({ subjectCode: s.subjectCode, cie: s.cie })),
    },
    fees: { currency: d.fees.currency, due: d.fees.due, overdue: d.fees.overdue, nextDueDate: d.fees.nextDueDate },
    eligibility: { result: d.eligibility.result },
    openRequests,
    recentAnnouncements,
  };
}

async function dashboard(principal) {
  const { parentId } = principal.parent;
  const [info, kids, unread] = await Promise.all([
    repo.parentInfo(parentId),
    repo.children(parentId),
    notificationRepo.unreadCount(principal.userId),
  ]);
  const cards = [];
  for (const k of kids) cards.push({ ...(await childCard(k.library_id)), relationship: k.relationship });
  return {
    parent: { name: info ? info.name : principal.parent.name, phone: maskPhone(info && info.phone) },
    children: cards,
    unreadNotifications: unread,
  };
}

/** The student dashboard for one child, without CR data; counts are the parent's view. */
async function childSummary(principal, libraryId) {
  const d = await student.dashboard(libraryId, {});
  delete d.student.isCR;
  d.openRequests = await repo.childOpenRequests(libraryId);
  d.unreadNotifications = await notificationRepo.unreadCount(principal.userId);
  return d;
}

module.exports = {
  dashboard,
  childSummary,
  attendance: (libraryId, q) => student.attendance(libraryId, q),
  marks: (libraryId) => student.marks(libraryId),
  results: (libraryId) => student.results(libraryId),
  eligibility: (libraryId) => student.eligibility(libraryId),
  maskPhone,
};
