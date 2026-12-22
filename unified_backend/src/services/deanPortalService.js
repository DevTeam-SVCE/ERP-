/**
 * Dean portal (Phase 3 step 10; docs/api/dean.md).
 *
 * College-wide academics, read-only: attendance, IA / CIE, approval
 * workflows, eligibility, results. No fee data at all (decision Q3): the
 * eligibility shown is labelled "Academic eligibility" — exam_feed's reasons
 * without the fee ones and the result recomputed from them; a student the
 * official result holds for a non-academic reason shows as "Not Eligible –
 * non-academic hold" (never "Eligible"). Per-student marks are the APPROVED
 * CIE only (exam_feed); unapproved marks stay with the HOD. Requests
 * escalated to the dean are in GET /requests/inbox.
 */

const { pool } = require('../config/db');
const config = require('../config');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/deanPortalRepository');
const hodRepo = require('../repositories/hodPortalRepository');
const requestRepo = require('../repositories/requestRepository');

const TZ = (config.college && config.college.timezone) || 'Asia/Kolkata';
const num = (v) => (v == null ? null : Number(v));
const pct = (part, whole) => (whole > 0 ? Math.round((1000 * part) / whole) / 10 : null);
const notFound = (what) => new ApiError(404, what, null, 'NOT_FOUND');
const RESULTS = {
  Eligible: 'eligible', Condonation: 'condonation', 'Not Eligible': 'notEligible',
  [repo.NON_ACADEMIC_HOLD]: 'notEligibleNonAcademicHold', 'Marks pending': 'marksPending',
};
const emptyElig = () => ({ eligible: 0, condonation: 0, notEligible: 0, notEligibleNonAcademicHold: 0, marksPending: 0 });
const LABELS = { academicEligibility: 'Academic eligibility', nonAcademicHold: repo.NON_ACADEMIC_HOLD, subjectPassRate: 'Subject pass rate' };

const page = (q) => ({ page: q.page || 1, pageSize: q.pageSize || 50 });
const meta = (rows, p) => ({ ...p, total: rows.length ? Number(rows[0].total) : 0 });

async function context(q) {
  const year = q.academicYear || (await repo.collegeYear());
  const s = await hodRepo.settings(year);
  return { year, minAttendance: Number(s.min_attendance_percent), minCie: Number(s.min_cie) };
}

function eligibilityBy(rows, key) {
  const out = new Map();
  for (const r of rows) {
    const k = String(r[key]);
    if (!out.has(k)) out.set(k, emptyElig());
    const field = RESULTS[r.academic_result];
    if (field) out.get(k)[field] += r.n;
  }
  return out;
}

const deptItem = (d, elig, pass) => ({
  departmentId: Number(d.department_id), code: d.department_code, name: d.department_name,
  students: d.students, sections: d.sections,
  attendancePercent: pct(d.present, d.total), belowMinStudents: d.below_min_students,
  iaApprovedSections: d.ia_approved_sections, attendanceFinalisedSections: d.attendance_finalised_sections,
  waitingOnHod: d.waiting_on_hod,
  subjects: d.subjects, ciePercentApproved: pct(d.subjects_approved, d.subjects), belowMinCie: d.below_min_cie,
  academicEligibility: elig.get(String(d.department_id)) || emptyElig(),
  lastResultsPassPercent: pass.has(String(d.department_id)) ? num(pass.get(String(d.department_id))) : null,
});

const workflowItem = (w) => ({
  sectionWorkflowId: Number(w.section_workflow_id), sectionId: Number(w.section_id), label: w.label,
  departmentId: Number(w.department_id), department: w.department_code, kind: w.kind, status: w.status,
  academicYear: w.academic_year, submittedAt: w.submitted_to_hod_at, decidedAt: w.decided_at,
  waitingOn: w.waiting_on, waitingDays: w.waiting_days == null ? null : Number(w.waiting_days), lastRemarks: w.last_remarks,
});

async function dashboard(principal, q) {
  const c = await context(q);
  const [stats, elig, pass, bottlenecks, requests] = await Promise.all([
    repo.departmentStats(c.year, c.minAttendance, c.minCie),
    repo.eligibilityCounts(c.year),
    repo.lastPassPercent(),
    repo.workflows(c.year, { status: 'submitted_to_hod', page: 1, pageSize: 10, timezone: TZ }),
    requestRepo.inboxCounts(pool, principal.userId),
  ]);
  const eligMap = eligibilityBy(elig, 'department_id');
  const passMap = new Map(pass.map((r) => [String(r.department_id), r.pass_percent]));
  const sum = (k) => stats.reduce((t, d) => t + Number(d[k]), 0);
  return {
    academicYear: c.year,
    labels: LABELS,
    thresholds: { minAttendance: c.minAttendance, minCie: c.minCie },
    college: {
      attendancePercent: pct(sum('present'), sum('total')), belowMinStudents: sum('below_min_students'),
      ciePercentApproved: pct(sum('subjects_approved'), sum('subjects')), belowMinCie: sum('below_min_cie'),
      sectionsWaitingOnHod: sum('waiting_on_hod'),
    },
    departments: stats.map((d) => deptItem(d, eligMap, passMap)),
    workflowBottlenecks: bottlenecks.map(workflowItem),
    requests,
  };
}

async function departmentAcademics(departmentId, q) {
  if (!(await repo.departmentExists(departmentId))) throw notFound('Department not found.');
  const c = await context(q);
  const [stats, sections, elig, pass] = await Promise.all([
    repo.departmentStats(c.year, c.minAttendance, c.minCie, departmentId),
    hodRepo.sections(departmentId, c.year),
    repo.sectionEligibility(c.year, departmentId),
    repo.lastPassPercent(),
  ]);
  const total = emptyElig();
  for (const r of elig) { const f = RESULTS[r.academic_result]; if (f) total[f] += r.n; }
  const deptElig = new Map([[String(departmentId), total]]);
  const secElig = eligibilityBy(elig, 'section_id');
  return {
    academicYear: c.year,
    labels: LABELS,
    department: deptItem(stats[0], deptElig, new Map(pass.map((r) => [String(r.department_id), r.pass_percent]))),
    sections: sections.map((s) => ({
      sectionId: Number(s.section_id), label: s.label, semester: s.semester_number, students: s.students,
      subjects: s.subjects, classTeacher: s.class_teacher, attendancePercent: num(s.attendance_percent),
      iaStatus: s.ia_status || 'open', attendanceStatus: s.attendance_status || 'open',
      academicEligibility: secElig.get(String(s.section_id)) || emptyElig(),
    })),
  };
}

async function sectionAcademics(sectionId, q) {
  const sec = await repo.section(sectionId);
  if (!sec) throw notFound('Section not found.');
  const c = await context(q);
  const [subjects, attendance, cie, elig] = await Promise.all([
    hodRepo.sectionSubjects(sectionId, c.year), hodRepo.sectionAttendance(sectionId, c.year),
    repo.approvedCie(sectionId, c.year), repo.studentEligibility(c.year, sectionId),
  ]);
  const cieBy = new Map();
  for (const r of cie) {
    if (!cieBy.has(r.library_id)) cieBy.set(r.library_id, {});
    cieBy.get(r.library_id)[r.subject_code] = num(r.cie);
  }
  const eligBy = new Map(elig.map((e) => [e.library_id, e]));
  return {
    academicYear: c.year,
    labels: LABELS,
    section: { sectionId: Number(sec.section_id), label: sec.label, departmentId: Number(sec.department_id), semester: sec.semester_number },
    thresholds: { minAttendance: c.minAttendance, minCie: c.minCie },
    subjects: subjects.map((s) => ({
      classId: Number(s.class_id), subjectCode: s.subject_code, subjectName: s.subject_name, faculty: s.faculty,
      periodsConducted: s.periods_conducted, attendancePercent: num(s.attendance_percent),
      iaStatus: s.ia_status || 'open', attendanceStatus: s.attendance_status || 'open',
      cieEntered: s.cie_entered, cieAverage: num(s.cie_average), cieBelowMin: s.cie_below_min,
    })),
    students: attendance.map((st) => {
      const e = eligBy.get(st.library_id);
      return {
        libraryId: st.library_id, usn: st.usn, name: st.name, attendancePercent: num(st.percent),
        belowMinAttendance: st.percent != null && Number(st.percent) < c.minAttendance,
        approvedCie: cieBy.get(st.library_id) || {},
        academicEligibility: e ? { result: e.academic_result, reasons: e.academic_reasons } : null,
      };
    }),
  };
}

async function listWorkflows(q) {
  const c = await context(q);
  const p = page(q);
  const rows = await repo.workflows(c.year, { ...q, ...p, timezone: TZ });
  return { items: rows.map(workflowItem), meta: { ...meta(rows, p), academicYear: c.year } };
}

async function eligibility(q) {
  const c = await context(q);
  const p = page(q);
  const [counts, rows] = await Promise.all([
    repo.eligibilityCounts(c.year, q.departmentId || null),
    repo.eligibilityList(c.year, { ...q, ...p }),
  ]);
  const total = emptyElig();
  for (const r of counts) { const f = RESULTS[r.academic_result]; if (f) total[f] += r.n; }
  return {
    academicYear: c.year,
    label: LABELS.academicEligibility,
    basis: 'academic',  // no fee data for the dean (Q3); official holds shown as non-academic
    labels: LABELS,
    counts: total,
    items: rows.map((r) => ({
      libraryId: r.library_id, usn: r.usn, name: r.name, section: r.section, result: r.academic_result, reasons: r.academic_reasons,
    })),
    meta: meta(rows, p),
  };
}

async function results(q) {
  const groupBy = q.groupBy || 'department';
  const rows = await repo.results({ year: q.academicYear, departmentId: q.departmentId, groupBy });
  return {
    academicYear: q.academicYear || null, groupBy, label: LABELS.subjectPassRate,
    rows: rows.map((r) => ({ [groupBy]: r.grp, appeared: r.appeared, passed: r.passed, passPercent: num(r.pass_percent) })),
  };
}

module.exports = { dashboard, departmentAcademics, sectionAcademics, listWorkflows, eligibility, results };
