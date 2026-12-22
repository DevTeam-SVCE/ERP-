/**
 * Data-quality check: students whose academic_year is not "YYYY-YY", with the
 * value z_038's normalisation would set. Read-only.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { SKIP, withRollback, closePool, srcRequire } = require('./_db');
const fixtures = require('./fixtures');

test.after(closePool);

test('academic_year check: proposed value only where there is one reading', { skip: SKIP }, async () => {
  await withRollback(async ({ sql }) => {
    const sec = await fixtures.makeSection(sql, { tag: 'DQ', year: '2026-27' });
    // Legacy values as before z_038 (its CHECK is dropped inside this rolled-back test).
    await sql('ALTER TABLE students DROP CONSTRAINT IF EXISTS chk_students_academic_year_format');
    const cases = {
      'DQ-A1': ['2026-27', undefined],      // standard → not listed
      'DQ-A2': ['2024-2025', '2024-25'],
      'DQ-A3': ['26-27', '2026-27'],
      'DQ-A4': ['2024/25', '2024-25'],
      'DQ-A5': [' 2025-26 ', '2025-26'],    // spaces
      'DQ-A6': ['26', null],
      'DQ-A7': ['555', null],
      'DQ-A8': ['2026-28', null],          // not consecutive
      'DQ-A9': ['abc-de', null],           // must not break the casts
      'DQ-A0': ['', null],
    };
    for (const [id, [year]] of Object.entries(cases)) {
      await sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year)
                 SELECT $1, 'DQ', gender, program_id, department_id, semester_id, section_id, $2 FROM students WHERE library_id = $3`,
      [id, year, sec.students[0]]);
    }
    const rows = await srcRequire('repositories/dataQualityRepository').nonStandardAcademicYears();
    const mine = Object.fromEntries(rows.filter((r) => r.libraryId.startsWith('DQ-A')).map((r) => [r.libraryId, r]));
    for (const [id, [year, proposed]] of Object.entries(cases)) {
      if (proposed === undefined) { assert.ok(!mine[id], `${year} is standard`); continue; }
      assert.ok(mine[id], `${year} listed`);
      assert.equal(mine[id].proposed, proposed, year);
      assert.equal(mine[id].action, proposed ? 'normalise' : 'manual', year);
    }
    assert.equal(mine['DQ-A6'].sectionYear, '2026-27', 'hint for manual cases');
  });
});
