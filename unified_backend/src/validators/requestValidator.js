const { body, param, query } = require('express-validator');

const idParam = [param('id').isInt({ min: 1 }).withMessage('Invalid request id').toInt()];

const listQuery = [
  query('page').optional().isInt({ min: 1 }).toInt(),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).toInt(),
];

const createRules = [
  body('requestTypeId').isInt({ min: 1 }).withMessage('requestTypeId is required').toInt(),
  body('subject').isString().trim().isLength({ min: 3, max: 255 }).withMessage('Subject must be 3-255 characters'),
  body('description').optional({ nullable: true }).isString().isLength({ max: 5000 }),
  body('fromDate').optional({ nullable: true }).isISO8601({ strict: true }).withMessage('fromDate must be YYYY-MM-DD'),
  body('toDate').optional({ nullable: true }).isISO8601({ strict: true }).withMessage('toDate must be YYYY-MM-DD')
    .custom((to, { req }) => !!req.body.fromDate).withMessage('toDate needs a fromDate')
    .custom((to, { req }) => to >= req.body.fromDate).withMessage('toDate must not be before fromDate')
    .custom((to, { req }) => (Date.parse(to) - Date.parse(req.body.fromDate)) / 86400000 < 366)
    .withMessage('A request can span at most one year'),
  body('onBehalfOfSectionId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('aboutStudentId').optional({ nullable: true }).isString().trim().isLength({ min: 1, max: 50 }),
  body('labId').optional({ nullable: true }).isInt({ min: 1 }).toInt(),
  body('attachmentUrl').optional({ nullable: true }).isURL({ require_protocol: true }).isLength({ max: 500 }),
];

const decisionRules = [
  ...idParam,
  body('decision').isIn(['approve', 'reject', 'forward']).withMessage('decision must be approve, reject or forward'),
  body('remarks').optional({ nullable: true }).isString().trim().isLength({ max: 1000 }),
  body('remarks').if(body('decision').isIn(['reject', 'forward']))
    .isString().trim().isLength({ min: 3 }).withMessage('Remarks are required to reject or forward'),
];

const inboxQuery = [
  ...listQuery,
  query('status').optional().isIn(['pending', 'decided']),
  query('category').optional().isIn(['academic', 'fees', 'administrative']),
];

const mineQuery = [
  ...listQuery,
  query('status').optional().isIn(['submitted', 'under_review', 'approved', 'rejected', 'withdrawn', 'cancelled']),
];

module.exports = { idParam, createRules, decisionRules, inboxQuery, mineQuery };
