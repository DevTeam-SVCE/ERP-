/**
 * Read-only data-quality checks. Nothing here changes data.
 */

const { query } = require('../config/db');

/**
 * Standard academic year: "YYYY-YY" with YY = YYYY + 1 (e.g. "2026-27").
 * The same rules as database/migrations/z_038_normalise_student_academic_year.sql:
 * "2024-2025", "2024/25", "2024/2025" and "26-27" have one safe reading;
 * anything else ("26", "555", "2026-28", empty) needs a person to decide.
 */
const NORMALISED_SQL = `
  CASE
    WHEN v ~ '^20\\d{2}-\\d{2}$' THEN
      CASE WHEN right(v, 2)::int = (left(v, 4)::int + 1) % 100 THEN v END
    WHEN v ~ '^20\\d{2}[-/]20\\d{2}$' THEN
      CASE WHEN right(v, 4)::int = left(v, 4)::int + 1 THEN left(v, 4) || '-' || right(v, 2) END
    WHEN v ~ '^20\\d{2}/\\d{2}$' THEN
      CASE WHEN right(v, 2)::int = (left(v, 4)::int + 1) % 100 THEN left(v, 4) || '-' || right(v, 2) END
    WHEN v ~ '^\\d{2}[-/]\\d{2}$' THEN
      CASE WHEN right(v, 2)::int = (left(v, 2)::int + 1) % 100 THEN '20' || left(v, 2) || '-' || right(v, 2) END
  END`;  // nested CASE: casts run only on strings the pattern has checked

/** Students whose academic_year is not "YYYY-YY", with the proposed value (null = decide by hand). */
async function nonStandardAcademicYears() {
  const { rows } = await query(
    `WITH s AS (
       SELECT st.library_id, st.usn, st.name, st.status, st.section_id, st.academic_year AS current_value,
              btrim(st.academic_year) AS v
         FROM students st
     )
     SELECT s.library_id, s.usn, s.name, s.status, s.current_value,
            ${NORMALISED_SQL} AS proposed,
            (SELECT c.academic_year FROM classes c WHERE c.section_id = s.section_id
              ORDER BY c.academic_year DESC LIMIT 1) AS section_year
       FROM s
      WHERE s.current_value IS DISTINCT FROM (${NORMALISED_SQL})
         OR s.current_value IS NULL
      ORDER BY s.library_id`,
  );
  return rows.map((r) => ({
    libraryId: r.library_id, usn: r.usn, name: r.name, status: r.status, current: r.current_value,
    proposed: r.proposed, action: r.proposed ? 'normalise' : 'manual',
    // Only a hint for the manual cases: the year of the classes of the student's section.
    sectionYear: r.section_year,
  }));
}

module.exports = { NORMALISED_SQL, nonStandardAcademicYears };
