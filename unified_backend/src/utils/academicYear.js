/**
 * Academic year in the standard form "YYYY-YY" (e.g. "2026-27"), the second
 * year following the first. Used on every student create / update (z_038's
 * CHECK only accepts this form), so whatever the admin form sends is stored
 * the same way.
 *
 * Accepted (spaces, "-", "/", "–", "—" as separator):
 *   "2026-27", "2026-2027", "2026/27", "2026/2027", "26-27", "26/27"
 * Not accepted (no single reading): "26", "555", "2026-28", "2026", ""
 */

const PATTERN = /^\s*(\d{2}|\d{4})\s*[-/–—]\s*(\d{2}|\d{4})\s*$/;

/** The standard form, or null when the value has no single reading. */
function normaliseAcademicYear(value) {
  if (value == null) return null;
  const m = PATTERN.exec(String(value));
  if (!m) return null;
  const [, a, b] = m;
  const start = a.length === 4 ? Number(a) : 2000 + Number(a);
  if (start < 2000 || start > 2099) return null;
  const end = b.length === 4 ? Number(b) : null;
  if (end != null ? end !== start + 1 : Number(b) !== (start + 1) % 100) return null;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

const isStandardAcademicYear = (value) => typeof value === 'string' && normaliseAcademicYear(value) === value;

module.exports = { normaliseAcademicYear, isStandardAcademicYear };
