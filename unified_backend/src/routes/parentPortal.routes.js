/**
 * Parent portal — /api/parent (docs/api/parent.md).
 *
 * Access: role `parent` on a parent-portal session. `:studentId` must be a
 * child linked in student_parents and enrolled / on leave — checked on every
 * request, otherwise 404 (an unlinked student is never revealed).
 * Requests about a child: POST /api/requests with aboutStudentId.
 * Fees: /parent/children/:studentId/fees (statement); paying goes through
 * POST /api/fees/orders with studentId.
 */

const express = require('express');
const { param } = require('express-validator');
const ctrl = require('../controllers/parentPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/parentPortalRepository');
const v = require('../validators/studentPortalValidator');
const feeCtrl = require('../controllers/feeController');

const router = express.Router();

const parentPortalOnly = (req, res, next) => {
  if (req.principal.portal !== 'parent' || !req.principal.parent) {
    return next(new ApiError(403, 'Open the parent portal to use this.', null, 'FORBIDDEN'));
  }
  return next();
};
router.use(access({ roles: ['parent'] }), parentPortalOnly);

const parent = access({ roles: ['parent'] });
const linkedChild = access({
  roles: ['parent'],
  scope: (req, principal) => repo.isVisibleChild(principal.parent.parentId, String(req.params.studentId)),
});
const childParam = validate([param('studentId').isString().trim().isLength({ min: 1, max: 50 })]);

router.get('/dashboard', parent, ctrl.dashboard);
router.get('/notifications', parent, validate(v.notificationsQuery), ctrl.notifications);
router.post('/notifications/read', parent, validate(v.markReadRules), ctrl.markRead);
router.get('/children/:studentId/summary', childParam, linkedChild, ctrl.summary);
router.get('/children/:studentId/attendance', childParam, linkedChild, validate(v.attendanceQuery), ctrl.attendance);
router.get('/children/:studentId/marks', childParam, linkedChild, ctrl.marks);
router.get('/children/:studentId/results', childParam, linkedChild, ctrl.results);
router.get('/children/:studentId/eligibility', childParam, linkedChild, ctrl.eligibility);
router.get('/children/:studentId/fees', childParam, linkedChild, feeCtrl.child);

module.exports = router;
