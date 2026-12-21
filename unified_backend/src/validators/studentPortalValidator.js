const { body, query } = require('express-validator');

const page = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).toInt(),
];

const attendanceQuery = [
  ...page,
  query('subjectCode').optional().isString().trim().isLength({ min: 1, max: 30 }),
];

const notificationsQuery = [...page, query('unread').optional().isIn(['true', 'false'])];

const markReadRules = [
  body('all').optional().isBoolean().toBoolean(),
  body('ids').optional().isArray({ min: 1, max: 200 }),
  body('ids.*').isInt({ min: 1 }).toInt(),
  body().custom((b) => b.all === true || Array.isArray(b.ids)).withMessage('Send ids or all: true'),
];

module.exports = { page, attendanceQuery, notificationsQuery, markReadRules };
