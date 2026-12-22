const { body, param, query } = require('express-validator');
const { COORDINATOR_ROLES, DAYS } = require('../repositories/hodPortalRepository');

const id = (name) => param(name).isInt({ min: 1 }).toInt();
const common = [
  query('departmentId').optional().isInt({ min: 1 }).toInt(),
  query('year').optional().matches(/^\d{4}-\d{2}$/).withMessage('Use YYYY-YY'),
];
const page = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('pageSize').optional().isInt({ min: 1, max: 200 }).toInt(),
];
const kindParam = param('kind').isIn(['IA', 'ATTENDANCE']).withMessage('kind must be IA or ATTENDANCE');
const text = (path, max) => body(path).optional({ nullable: true }).isString().trim().isLength({ max });

module.exports = {
  common,
  section: [...common, id('sectionId')],
  approvalsList: [...common, query('view').optional().isIn(['waiting', 'all'])],
  review: [...common, id('sectionId'), kindParam],
  decision: [
    ...common, id('sectionId'), kindParam,
    body('decision').isIn(['approve', 'return']),
    text('remarks', 1000),
    body().custom((b) => b.decision !== 'return' || (b.remarks || '').trim().length >= 3)
      .withMessage('remarks are required to return a section'),
  ],
  reopen: [...common, id('sectionId'), kindParam, body('reason').isString().trim().isLength({ min: 10, max: 1000 })],
  classTeacher: [...common, id('sectionId'), body('facultyId').isInt({ min: 1 }).toInt()],
  crs: [...common, id('sectionId'), body('studentIds').isArray({ max: 10 }), body('studentIds.*').isString().trim().isLength({ min: 1, max: 50 })],
  coordinatorRoles: [
    ...common, id('facultyId'),
    body('roles').isArray({ max: COORDINATOR_ROLES.length }),
    body('roles.*').isIn(COORDINATOR_ROLES).withMessage(`roles: ${COORDINATOR_ROLES.join(', ')}`),
  ],
  timetableGet: [...common, query('sectionId').isInt({ min: 1 }).toInt()],
  slotCreate: [
    ...common,
    body('classId').isInt({ min: 1 }).toInt(),
    body('dayOfWeek').isIn(DAYS),
    body('period').isInt({ min: 1, max: 8 }).toInt(),
    body('roomNumber').optional({ nullable: true }).isString().trim().isLength({ max: 20 }),
  ],
  slotUpdate: [
    ...common, id('timetableId'),
    body('classId').optional().isInt({ min: 1 }).toInt(),
    body('dayOfWeek').optional().isIn(DAYS),
    body('period').optional().isInt({ min: 1, max: 8 }).toInt(),
    body('roomNumber').optional({ nullable: true }).isString().trim().isLength({ max: 20 }),
    body().custom((b) => ['classId', 'dayOfWeek', 'period', 'roomNumber'].some((k) => k in b)).withMessage('Nothing to change'),
  ],
  slotDelete: [...common, id('timetableId')],
  fees: [...common, ...page, query('sectionId').optional().isInt({ min: 1 }).toInt(), query('overdueOnly').optional().isBoolean().toBoolean()],
  issueStatus: [
    ...common, id('issueId'),
    body('status').isIn(['in_progress', 'resolved', 'closed']),
    text('notes', 2000),
    body().custom((b) => (b.notes || '').trim().length >= 3).withMessage('notes are required'),
  ],
};
