const test = require('node:test');
const assert = require('node:assert/strict');
const { attendanceStatus, marksStatus } = require('../../src/services/studentPortalService');

const S = { min_attendance_percent: '85.00', attendance_warning_percent: '80.00', condonation_percent: '75.00' };

test('attendance status bands come from settings', () => {
  assert.equal(attendanceStatus(null, S), 'No classes yet');
  assert.equal(attendanceStatus(85, S), 'OK');
  assert.equal(attendanceStatus(84.99, S), 'Warning');
  assert.equal(attendanceStatus(80, S), 'Warning');
  assert.equal(attendanceStatus(79.99, S), 'Condonation');
  assert.equal(attendanceStatus(75, S), 'Condonation');
  assert.equal(attendanceStatus(74.99, S), 'Shortage');
  assert.equal(attendanceStatus(90, { ...S, min_attendance_percent: '95' }), 'Warning');
});

test('Q4: marks status', () => {
  assert.equal(marksStatus(true, { show_provisional_marks: false }), 'Final');
  assert.equal(marksStatus(false, { show_provisional_marks: false }), 'Pending');
  assert.equal(marksStatus(false, { show_provisional_marks: true }), 'Provisional');
  assert.equal(marksStatus(true, { show_provisional_marks: true }), 'Final');
});
