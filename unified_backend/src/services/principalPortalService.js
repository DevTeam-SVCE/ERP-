/**
 * Principal portal (Phase 3 step 11; docs/api/principal.md).
 *
 * College-wide and read-only: department summaries (academics, official
 * eligibility, results, fees, open requests), fees college-wide including
 * named defaulters (decision Q3), lab issues the HOD has not settled,
 * placements. Requests escalated to the principal are decided through
 * /api/requests (inbox). No editing of marks or attendance.
 */

const { pool } = require('../config/db');
const config = require('../config');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/principalPortalRepository');
const deanRepo = require('../repositories/deanPortalRepository');
const hodRepo = require('../repositories/hodPortalRepository');
const feeRepo = require('../repositories/feeRepository');
const requestRepo = require('../repositories/requestRepository');
const { toListItem } = require('./requestService');
const { paise, rupees } = require('./feeService');

const TZ = (config.college && config.college.timezone) || 'Asia/Kolkata';
// A lab issue left with the HOD this long is shown to the principal (Q6's 3 days).
const LAB_ESCALATION_DAYS = 3;
const num = (v) => (v == null ? null : Number(v));
const pct = (part, whole) => (whole > 0 ? Math.round((1000 * part) / whole) / 10 : null);
const notFound = (what) => new ApiError(404, what, null, 'NOT_FOUND');
const page = (q) => ({ page: q.page || 1, pageSize: q.pageSize || 50 });

/** Display labels: the principal's pass percentages count subject attempts. */
const LABELS = { resultsPassPercent: 'Subject pass rate' };

async function context(q) {
  const year = q.academicYear || (await deanRepo.collegeYear());
  const s = await hodRepo.settings(year);
  return { year, minAttendance: Number(s.min_attendance_percent), minCie: Number(s.min_cie) };
}

function departmentRows(stats, extras, pass) {
  const ex = new Map(extras.map((e) => [String(e.department_id), e]));
  const passBy = new Map(pass.map((r) => [String(r.department_id), r.pass_percent]));
  return stats.map((d) => {
    const e = ex.get(String(d.department_id)) || {};
    const decided = (e.eligibility_total || 0) - (e.eligibility_pending || 0);
    return {
      departmentId: Number(d.department_id), code: d.department_code, name: d.department_name,
      students: d.students, faculty: e.faculty || 0, sections: d.sections,
      attendancePercent: pct(d.present, d.total), belowMinStudents: d.below_min_students,
      ciePercentApproved: pct(d.subjects_approved, d.subjects), belowMinCie: d.below_min_cie,
      iaApprovedSections: d.ia_approved_sections, attendanceFinalisedSections: d.attendance_finalised_sections,
      // Official result (fee clearance included); null until some results are decided.
      eligibilityPercent: decided > 0 ? pct(e.eligibility_eligible, e.eligibility_total) : null,
      eligibility: { eligible: e.eligibility_eligible || 0, marksPending: e.eligibility_pending || 0, total: e.eligibility_total || 0 },
      resultsPassPercent: passBy.has(String(d.department_id)) ? num(passBy.get(String(d.department_id))) : null,
      fees: { outstanding: e.fees_outstanding || '0.00', overdue: e.fees_overdue || '0.00' },
      openRequests: e.open_requests || 0,
    };
  });
}

async function departmentsFor(c, departmentId = null) {
  const [stats, extras, pass] = await Promise.all([
    deanRepo.departmentStats(c.year, c.minAttendance, c.minCie, departmentId),
    repo.departmentExtras(c.year, departmentId),
    deanRepo.lastPassPercent(),
  ]);
  return departmentRows(stats, extras, pass);
}

function feeTotals(year, rows, groupBy) {
  const total = (col) => rupees(rows.reduce((t, r) => t + paise(r[col]), 0));
  const demanded = total('demanded');
  const collected = total('collected');
  return {
    currency: 'INR', academicYear: year, demanded, collected, outstanding: total('outstanding'), overdue: total('overdue'),
    collectionPercent: pct(paise(collected), paise(demanded)),
    [`by${groupBy[0].toUpperCase()}${groupBy.slice(1)}`]: rows.map((r) => ({
      [groupBy]: r.grp, students: r.students, demanded: r.demanded, collected: r.collected,
      outstanding: r.outstanding, overdue: r.overdue,
    })),
  };
}

const labItem = (i) => ({
  issueId: Number(i.issue_id), labId: Number(i.lab_id), lab: i.lab_code || i.lab_name, departmentId: num(i.department_id),
  department: i.department_code, title: i.title, description: i.description, severity: i.severity, status: i.status,
  equipment: i.equipment, escalatedTo: i.escalated_to, escalatedAt: i.escalated_at, daysWithHod: num(i.days_with_hod),
  escalationReason: i.escalation_reason, reportedAt: i.created_at,
});

async function dashboard(principal, q) {
  const c = await context(q);
  const [counts, departments, fees, inbox, inboxCounts, labs, placements, openIssues] = await Promise.all([
    repo.collegeCounts(),
    departmentsFor(c),
    feeRepo.collection({ academicYear: c.year, groupBy: 'head' }),
    requestRepo.listInbox(pool, { userId: principal.userId }, { page: 1, pageSize: 10, view: 'pending' }),
    requestRepo.inboxCounts(pool, principal.userId),
    repo.labEscalations(LAB_ESCALATION_DAYS, TZ),
    repo.placements(c.year),
    repo.openLabIssues(),
  ]);
  return {
    academicYear: c.year,
    labels: LABELS,
    counts,
    departments,
    fees: feeTotals(c.year, fees, 'head'),
    requests: inboxCounts,
    escalatedRequests: inbox.map((r) => toListItem(r)),
    labs: { openIssues, escalationsBeyondHod: labs.length },
    placements: { offers: placements.offers, studentsPlaced: placements.students_placed, highestLpa: num(placements.highest_lpa) },
  };
}

async function listDepartments(q) {
  const c = await context(q);
  return { academicYear: c.year, labels: LABELS, departments: await departmentsFor(c) };
}

async function departmentDetail(departmentId, q) {
  if (!(await deanRepo.departmentExists(departmentId))) throw notFound('Department not found.');
  const c = await context(q);
  const [[dept], sections, extras, fees] = await Promise.all([
    departmentsFor(c, departmentId),
    hodRepo.sections(departmentId, c.year),
    repo.sectionExtras(c.year, departmentId),
    feeRepo.collection({ academicYear: c.year, groupBy: 'head', departmentId }),
  ]);
  const ex = new Map(extras.map((e) => [String(e.section_id), e]));
  return {
    academicYear: c.year,
    labels: LABELS,
    department: dept,
    fees: feeTotals(c.year, fees, 'head'),
    sections: sections.map((s) => {
      const e = ex.get(String(s.section_id)) || {};
      return {
        sectionId: Number(s.section_id), label: s.label, semester: s.semester_number, students: s.students,
        subjects: s.subjects, classTeacher: s.class_teacher, attendancePercent: num(s.attendance_percent),
        iaStatus: s.ia_status || 'open', attendanceStatus: s.attendance_status || 'open',
        eligible: e.eligible || 0, eligibilityTotal: e.eligibility_total || 0, feesOutstanding: e.fees_outstanding || '0.00',
      };
    }),
  };
}

async function fees(q) {
  const c = await context(q);
  const groupBy = q.groupBy || 'department';
  const rows = await feeRepo.collection({ academicYear: c.year, groupBy, departmentId: q.departmentId || null });
  return { departmentId: q.departmentId || null, groupBy, ...feeTotals(c.year, rows, groupBy) };
}

async function defaulters(q) {
  const p = page(q);
  const rows = await repo.defaulters({ ...q, ...p });
  return {
    items: rows.map((r) => ({
      libraryId: r.library_id, usn: r.usn, name: r.name, department: r.department_code, section: r.section,
      due: r.due, overdue: r.overdue, oldestDueDate: r.oldest_due_date,
    })),
    meta: { ...p, total: rows.length ? Number(rows[0].total) : 0 },
  };
}

async function labEscalations() {
  const rows = await repo.labEscalations(LAB_ESCALATION_DAYS, TZ);
  return { olderThanDays: LAB_ESCALATION_DAYS, items: rows.map(labItem) };
}

module.exports = { dashboard, listDepartments, departmentDetail, fees, defaulters, labEscalations, LAB_ESCALATION_DAYS };
