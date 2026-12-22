#!/usr/bin/env node
/**
 * Data-quality check (read-only): students whose academic_year is not in the
 * standard "YYYY-YY" form, with the value the proposed normalisation would
 * set. Usage: npm run check:academic-year  (uses PG_* from .env)
 */
process.env.DUCKDB_ENABLED = 'false';
const { nonStandardAcademicYears } = require('../src/repositories/dataQualityRepository');
const { pool } = require('../src/config/db');

nonStandardAcademicYears()
  .then((rows) => {
    if (!rows.length) {
      console.log('All students have a standard academic year (YYYY-YY).');
      return;
    }
    console.table(rows);
    const fix = rows.filter((r) => r.action === 'normalise').length;
    console.log(`${rows.length} non-standard: ${fix} can be normalised, ${rows.length - fix} need a decision.`);
    process.exitCode = 1;
  })
  .catch((err) => { console.error(err.message); process.exitCode = 2; })
  .finally(() => pool.end());
