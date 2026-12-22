/**
 * MD portal (Phase 3 step 12; docs/api/md.md).
 *
 * TOTALS ONLY (decision Q3 and the MD brief): admissions, fees, results and
 * placements as college / department / program / head totals and a
 * five-year trend. No response carries a name, USN, library id, contact or
 * single-student row (tests/db/mdPortal.test.js scans every response).
 * Read-only.
 */

const { ApiError } = require('../utils/response');
const repo = require('../repositories/mdPortalRepository');

/** Display label for every MD pass percentage (students basis, not subject attempts). */
const RESULTS_LABEL = 'Students who passed all subjects';
const deanRepo = require('../repositories/deanPortalRepository');
const feeRepo = require('../repositories/feeRepository');
const { ROSTER } = require('../repositories/hodPortalRepository');
const { paise, rupees } = require('./feeService');

const TREND_YEARS = 5;
const num = (v) => (v == null ? null : Number(v));
const pct = (part, whole) => (whole > 0 ? Math.round((1000 * part) / whole) / 10 : null);

/** "2026-27" → ["2022-23", …, "2026-27"]. */
function trendYears(year) {
  const start = Number(year.slice(0, 4));
  return Array.from({ length: TREND_YEARS }, (_, i) => {
    const y = start - (TREND_YEARS - 1) + i;
    return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
  });
}

async function yearOf(q) {
  const year = q.academicYear || (await deanRepo.collegeYear());
  if (!year) throw new ApiError(404, 'No academic year has data yet.', null, 'NOT_FOUND');
  return year;
}

function feeTotals(rows) {
  const t = (col) => rows.reduce((s, r) => s + paise(r[col]), 0);
  return {
    currency: 'INR', demanded: rupees(t('demanded')), collected: rupees(t('collected')),
    outstanding: rupees(t('outstanding')), overdue: rupees(t('overdue')), collectionPercent: pct(t('collected'), t('demanded')),
  };
}

const feeRow = (key) => (r) => ({
  [key]: r.grp, demanded: r.demanded, collected: r.collected, outstanding: r.outstanding, overdue: r.overdue,
  collectionPercent: pct(paise(r.collected), paise(r.demanded)),
});

function sumBy(rows, year, fields) {
  const out = Object.fromEntries(fields.map((f) => [f, 0]));
  for (const r of rows) if (r.academic_year === year) for (const f of fields) out[f] += Number(r[f] || 0);
  return out;
}

const placementTotals = (rows) => {
  const offers = rows.reduce((s, r) => s + r.offers, 0);
  const sum = rows.reduce((s, r) => s + Number(r.sum_lpa || 0), 0);
  const highest = rows.reduce((m, r) => (r.highest_lpa != null && (m == null || Number(r.highest_lpa) > m) ? Number(r.highest_lpa) : m), null);
  return {
    offers, studentsPlaced: rows.reduce((s, r) => s + r.placed, 0), highestLpa: highest,
    averageLpa: offers > 0 ? Math.round((100 * sum) / offers) / 100 : null,
  };
};

async function dashboard(q) {
  const year = await yearOf(q);
  const years = trendYears(year);
  const [summaries, results, placements, students, intakeDept, ...fees] = await Promise.all([
    repo.yearSummaries(years), repo.results(years), repo.placements(years),
    repo.studentsByDepartment(ROSTER), repo.intakeByDepartment(year),
    ...years.map((y) => feeRepo.collection({ academicYear: y, groupBy: 'department' })),
  ]);
  const feesBy = Object.fromEntries(years.map((y, i) => [y, fees[i]]));
  const summ = Object.fromEntries(summaries.map((s) => [s.academic_year, s]));
  const intakeOf = (y) => summ[y] || { sanctioned: 0, filled: 0, applications: 0, admitted: 0 };
  const resultOf = (y) => sumBy(results, y, ['appeared', 'passed']);
  const placementsOf = (y) => placementTotals(placements.filter((r) => r.academic_year === y));

  const now = intakeOf(year);
  const r = resultOf(year);
  const deptCodes = students.map((s) => s.department_code);
  const byCode = (rows, code) => rows.find((x) => (x.department_code ?? x.grp) === code);
  return {
    academicYear: year,
    labels: { passPercent: RESULTS_LABEL },
    headline: {
      intake: { sanctioned: now.sanctioned, filled: now.filled, fillPercent: pct(now.filled, now.sanctioned),
        applications: now.applications, admitted: now.admitted },
      fees: feeTotals(feesBy[year]),
      results: { label: RESULTS_LABEL, basis: 'students passing every subject', appeared: r.appeared, passed: r.passed, passPercent: pct(r.passed, r.appeared) },
      placements: placementsOf(year),
    },
    trend: years.map((y) => {
      const i = intakeOf(y); const ry = resultOf(y); const f = feeTotals(feesBy[y]);
      return {
        academicYear: y, fillPercent: pct(i.filled, i.sanctioned), collectionPercent: f.collectionPercent,
        passPercent: pct(ry.passed, ry.appeared), studentsPlaced: placementsOf(y).studentsPlaced,
      };
    }),
    byDepartment: deptCodes.map((code) => {
      const it = byCode(intakeDept, code); const f = byCode(feesBy[year], code);
      const rr = results.find((x) => x.academic_year === year && x.department_code === code);
      const pl = placements.filter((x) => x.academic_year === year && x.department_code === code);
      return {
        code, students: byCode(students, code).students,
        fillPercent: it ? pct(it.filled, it.sanctioned) : null,
        collectionPercent: f ? pct(paise(f.collected), paise(f.demanded)) : null,
        passPercent: rr ? pct(rr.passed, rr.appeared) : null,
        studentsPlaced: pl.reduce((s, x) => s + x.placed, 0),
      };
    }),
  };
}

async function admissions(q) {
  const year = await yearOf(q);
  const [rows, [summary]] = await Promise.all([repo.admissions(year), repo.yearSummaries([year])]);
  const s = summary || { sanctioned: 0, filled: 0, applications: 0, admitted: 0 };
  return {
    academicYear: year,
    totals: { sanctioned: s.sanctioned, filled: s.filled, vacant: Math.max(s.sanctioned - s.filled, 0),
      fillPercent: pct(s.filled, s.sanctioned), applications: s.applications, admitted: s.admitted },
    rows: rows.map((x) => ({
      program: x.program_name, department: x.department_code, quota: x.quota, sanctioned: x.sanctioned,
      filled: x.filled, vacant: x.vacant, fillPercent: num(x.fill_percent),
    })),
  };
}

async function fees(q) {
  const year = await yearOf(q);
  const [byDept, byHead] = await Promise.all([
    feeRepo.collection({ academicYear: year, groupBy: 'department' }),
    feeRepo.collection({ academicYear: year, groupBy: 'head' }),
  ]);
  return {
    academicYear: year, ...feeTotals(byDept),
    byDepartment: byDept.map(feeRow('department')), byHead: byHead.map(feeRow('head')),
  };
}

async function results(q) {
  const year = await yearOf(q);
  const rows = await repo.results([year]);
  const t = sumBy(rows, year, ['appeared', 'passed']);
  return {
    academicYear: year, label: RESULTS_LABEL, basis: 'students passing every subject',
    totals: { appeared: t.appeared, passed: t.passed, passPercent: pct(t.passed, t.appeared) },
    byDepartment: rows.map((x) => ({ department: x.department_code, appeared: x.appeared, passed: x.passed, passPercent: pct(x.passed, x.appeared) }))
      .sort((a, b) => String(a.department).localeCompare(String(b.department))),
  };
}

async function placementReport(q) {
  const year = await yearOf(q);
  const rows = await repo.placements([year]);
  return {
    academicYear: year,
    totals: placementTotals(rows),
    byDepartment: rows.map((x) => ({ department: x.department_code, ...placementTotals([x]) }))
      .sort((a, b) => String(a.department).localeCompare(String(b.department))),
  };
}

module.exports = { dashboard, admissions, fees, results, placements: placementReport, trendYears };
