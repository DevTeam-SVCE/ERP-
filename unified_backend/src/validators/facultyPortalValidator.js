const { body, param, query } = require('express-validator');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isoDate = (chain) => chain.matches(DATE).withMessage('Use YYYY-MM-DD').bail().isISO8601({ strict: true });
const kind = body('kind').isIn(['IA', 'ATTENDANCE']).withMessage('kind must be IA or ATTENDANCE');
const studentId = (path) => body(path).isString().trim().isLength({ min: 1, max: 50 });
const id = (name) => param(name).isInt({ min: 1 }).toInt();
const sectionIdQuery = query('sectionId').optional().isInt({ min: 1 }).toInt();
const sectionIdBody = body('sectionId').optional().isInt({ min: 1 }).toInt();
const text = (path, max) => body(path).optional({ nullable: true }).isString().trim().isLength({ max });

const classId = [id('classId')];
const assignmentPath = [id('classId'), id('assignmentId')];

const attendanceQuery = [id('classId'), isoDate(query('date').optional())];

const attendanceRules = [
  id('classId'),
  isoDate(body('date')),
  body('periods').isArray({ min: 1, max: 8 }),
  body('periods.*').isInt({ min: 1, max: 8 }).toInt(),
  body('records').isArray({ min: 1, max: 500 }),
  studentId('records.*.studentId'),
  body('records.*.status').isIn(['Present', 'Absent']),
];

const iaMark = (k) => body(`records.*.${k}`).optional({ nullable: true }).isInt({ min: 0 }).withMessage(`${k} must be a whole number`).toInt();
const marksRules = [
  id('classId'),
  body('records').isArray({ min: 1, max: 500 }),
  studentId('records.*.studentId'),
  iaMark('ia1'), iaMark('ia2'), iaMark('ia3'),
];

const assignmentCreate = [
  id('classId'),
  body('title').isString().trim().isLength({ min: 3, max: 200 }),
  text('description', 5000),
  isoDate(body('dueDate').optional({ nullable: true })),
  body('marks').isInt({ min: 1, max: 100 }).toInt(),
];

const assignmentUpdate = [
  ...assignmentPath,
  body('title').optional().isString().trim().isLength({ min: 3, max: 200 }),
  text('description', 5000),
  isoDate(body('dueDate').optional({ nullable: true })),
  body('marks').optional().isInt({ min: 1, max: 100 }).toInt(),
  body('status').optional().isIn(['Open', 'Closed', 'Graded']),
  body().custom((b) => ['title', 'description', 'dueDate', 'marks', 'status'].some((k) => k in b))
    .withMessage('Nothing to change'),
];

const gradeRules = [
  ...assignmentPath,
  body('grades').isArray({ min: 1, max: 500 }),
  studentId('grades.*.studentId'),
  body('grades.*.marks').optional({ nullable: true }).isInt({ min: 0 }).toInt(),
  text('grades.*.remarks', 500),
  body('markGraded').optional().isBoolean().toBoolean(),
];

const submitRules = [id('classId'), kind, text('remarks', 1000)];

const returnRules = [id('classId'), kind, body('remarks').isString().trim().isLength({ min: 3, max: 1000 })];
const forwardRules = [kind, text('remarks', 1000), sectionIdBody];
const crsRules = [
  sectionIdBody,
  body('studentIds').isArray({ max: 10 }),
  studentId('studentIds.*'),
];

const menteePath = [param('studentId').isString().trim().isLength({ min: 1, max: 50 })];
const meetingRules = [
  ...menteePath,
  isoDate(body('meetingDate')),
  body('meetingTime').optional({ nullable: true }).matches(/^\d{2}:\d{2}$/),
  body('durationMinutes').optional({ nullable: true }).isInt({ min: 1, max: 600 }).toInt(),
  body('mode').isIn(['In-Person', 'Online', 'Phone']),
  body('status').optional().isIn(['scheduled', 'completed', 'missed', 'cancelled']),
  text('discussionSummary', 5000),
  text('actionPoints', 5000),
  isoDate(body('nextMeetingDate').optional({ nullable: true })),
  body().custom((b) => !b.nextMeetingDate || b.nextMeetingDate > b.meetingDate)
    .withMessage('nextMeetingDate must be after meetingDate'),
];
const riskRules = [
  ...menteePath,
  body('riskCategory').isIn(['Academic', 'Attendance', 'Behavioral', 'Financial', 'Health', 'Disciplinary', 'Placement', 'Other']),
  body('riskLevel').isIn(['Low', 'Medium', 'High', 'Critical']),
  body('reason').isString().trim().isLength({ min: 5, max: 2000 }),
];
const riskUpdateRules = [
  ...menteePath,
  id('riskId'),
  body('reviewStatus').isIn(['open', 'under_review', 'resolved', 'closed']),
  text('resolutionNotes', 2000),
  body().custom((b) => !['resolved', 'closed'].includes(b.reviewStatus) || (b.resolutionNotes || '').trim().length >= 3)
    .withMessage('resolutionNotes are required to resolve or close a risk'),
];

const issueStatusRules = [
  id('issueId'),
  body('status').isIn(['acknowledged', 'in_progress', 'resolved']),
  text('notes', 2000),
  body().custom((b) => b.status !== 'resolved' || (b.notes || '').trim().length >= 3)
    .withMessage('notes are required to resolve an issue'),
];
const escalateRules = [id('issueId'), body('reason').isString().trim().isLength({ min: 5, max: 2000 })];
const consumableRules = [
  id('requestId'),
  body('decision').isIn(['approve', 'reject']),
  text('remarks', 1000),
  body().custom((b) => b.decision !== 'reject' || (b.remarks || '').trim().length >= 3)
    .withMessage('remarks are required to reject'),
];

module.exports = {
  classId, attendanceQuery, attendanceRules, marksRules, assignmentCreate, assignmentUpdate, gradeRules, submitRules,
  sectionIdQuery, returnRules, forwardRules, crsRules,
  menteePath, meetingRules, riskRules, riskUpdateRules,
  issueStatusRules, escalateRules, consumableRules,
  yearQuery: [query('year').optional().matches(/^\d{4}-\d{2}$/)],
};
