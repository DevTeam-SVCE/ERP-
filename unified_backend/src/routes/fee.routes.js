/**
 * Fees — /api/fees (docs/api/fees.md). Phase 3 step 9.
 *
 * Access:
 *   student (student-portal session) — own fees;
 *   parent (parent-portal session)   — a linked, visible child (studentId);
 *     any other student → 404;
 *   receipts — the owner, a linked parent, or admin;
 *   admin / super_admin on an admin-portal session — structures, demands,
 *     offline payments, adjustments, refunds, reports.
 * The Razorpay webhook is mounted separately (public, signature-checked):
 * see webhookRouter below.
 */

const express = require('express');
const ctrl = require('../controllers/feeController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/feeValidator');

const PAYER_ROLES = ['student', 'parent'];
const ADMIN = ['admin', 'super_admin'];
const FEE_ROLES = [...PAYER_ROLES, ...ADMIN];

const router = express.Router();

/** Student role on a student session, or parent role on a parent session. */
const payerSession = (req, res, next) => {
  const pr = req.principal;
  if ((pr.portal === 'student' && pr.student) || (pr.portal === 'parent' && pr.parent)) return next();
  return next(new ApiError(403, 'Open the student or parent portal to pay fees.', null, 'FORBIDDEN'));
};
const studentSession = (req, res, next) => (req.principal.portal === 'student' && req.principal.student
  ? next() : next(new ApiError(403, 'Open the student portal to use this.', null, 'FORBIDDEN')));

const payer = access({ roles: PAYER_ROLES });
const student = access({ roles: ['student'] });
const admin = access({ roles: ADMIN });
const anyFeeRole = access({ roles: FEE_ROLES });

// Student / parent
router.get('/me', student, studentSession, ctrl.me);
router.post('/orders', payer, payerSession, validate(v.createOrder), ctrl.createOrder);
router.post('/orders/:orderId/verify', payer, payerSession, validate(v.verifyOrder), ctrl.verifyOrder);
router.get('/receipts/:receiptNumber', anyFeeRole, validate(v.receipt), ctrl.receipt);

// Admin / accounts
router.get('/structures', admin, validate(v.structureList), ctrl.structures);
router.post('/structures', admin, validate(v.structureCreate), ctrl.createStructure);
router.put('/structures/:id', admin, validate(v.structureUpdate), ctrl.updateStructure);
router.post('/demands/generate', admin, validate(v.generate), ctrl.generateDemands);
router.get('/students/:studentId', admin, validate(v.student), ctrl.student);
router.post('/payments/offline', admin, validate(v.offline), ctrl.offlinePayment);
router.post('/adjustments', admin, validate(v.adjustment), ctrl.adjustment);
router.post('/refunds', admin, validate(v.refund), ctrl.refund);
router.get('/reports/collection', admin, validate(v.collection), ctrl.collection);

// Razorpay → us. No session: the X-Razorpay-Signature over the raw body is
// the credential (checked in the service before anything is stored).
const webhookRouter = express.Router();
webhookRouter.post('/razorpay', access.public(), ctrl.webhook);

module.exports = router;
module.exports.webhookRouter = webhookRouter;
module.exports.FEE_ROLES = FEE_ROLES;
