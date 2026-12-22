const test = require('node:test');
const assert = require('node:assert/strict');
const { normaliseAcademicYear, isStandardAcademicYear } = require('../../src/utils/academicYear');

test('academic year: one reading → "YYYY-YY", anything else → null', () => {
  const ok = {
    '2026-27': '2026-27', '2024-2025': '2024-25', '2024/2025': '2024-25', '2024/25': '2024-25',
    '26-27': '2026-27', '26/27': '2026-27', ' 2025 - 26 ': '2025-26', '2026–27': '2026-27', '2099-00': '2099-00',
    '99-00': '2099-00',
  };
  for (const [input, want] of Object.entries(ok)) assert.equal(normaliseAcademicYear(input), want, input);
  for (const bad of ['26', '555', '2026-28', '2026', '', 'abc-de', '2026-2028', '1999-00', '26-28', null, undefined, '2026-27-28']) {
    assert.equal(normaliseAcademicYear(bad), null, String(bad));
  }
  assert.equal(isStandardAcademicYear('2026-27'), true);
  assert.equal(isStandardAcademicYear('2026-2027'), false);
});
