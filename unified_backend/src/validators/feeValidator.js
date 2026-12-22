const { body, param, query } = require('express-validator');

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR = /^\d{4}-\d{2}$/;
const AMOUNT = /^\d{1,10}(\.\d{1,2})?$/;
const isoDate = (chain) => chain.matches(DATE).withMessage('Use YYYY-MM-DD').bail().isISO8601({ strict: true });
const amount = (chain) => chain
  .custom((v) => AMOUNT.test(String(v)) && Number(v) > 0).withMessage('A positive amount with at most 2 decimals')
  .customSanitizer((v) => Number(v).toFixed(2));
const year = (chain) => chain.matches(YEAR).withMessage('Use an academic year like 2026-27');
const optId = (path) => body(path).optional({ nullable: true }).isInt({ min: 1 }).toInt();
const text = (path, max) => body(path).optional({ nullable: true }).isString().trim().isLength({ max });
const studentId = (chain) => chain.isString().trim().isLength({ min: 1, max: 50 });

const HEADS = ['Academic', 'Transportation', 'Examination', 'Laboratory', 'Library', 'Hostel', 'Development', 'Sports', 'Miscellaneous', 'Fine'];
const OFFLINE_MODES = ['Cash', 'Cheque', 'DD', 'NEFT', 'RTGS', 'UPI', 'Card', 'Other'];

module.exports = {
  createOrder: [
    studentId(body('studentId').optional({ nullable: true })),
    body('demandIds').isArray({ min: 1, max: 50 }).withMessage('Choose at least one fee demand'),
    body('demandIds.*').isInt({ min: 1 }).toInt(),
  ],
  verifyOrder: [
    param('orderId').isString().matches(/^order_[A-Za-z0-9]{6,40}$/),
    body('razorpayPaymentId').isString().matches(/^pay_[A-Za-z0-9]{6,40}$/),
    body('razorpaySignature').isString().matches(/^[0-9a-f]{64}$/i),
  ],
  receipt: [param('receiptNumber').isString().matches(/^SVCE-\d{2}-\d{6,}$/)],
  child: [param('studentId').isString().trim().isLength({ min: 1, max: 50 })],

  structureList: [year(query('academicYear').optional()), query('programId').optional().isInt({ min: 1 }).toInt()],
  structureCreate: [
    year(body('academicYear')), body('programId').isInt({ min: 1 }).toInt(), optId('departmentId'), optId('semesterId'),
    body('feeCategory').isIn(HEADS), amount(body('amount')), isoDate(body('dueDate').optional({ nullable: true })),
    text('description', 500),
  ],
  structureUpdate: [
    param('id').isInt({ min: 1 }).toInt(),
    amount(body('amount').optional()), isoDate(body('dueDate').optional({ nullable: true })), text('description', 500),
    body('isActive').optional().isBoolean().toBoolean(),
    body().custom((b) => ['amount', 'dueDate', 'description', 'isActive'].some((k) => k in b)).withMessage('Nothing to change'),
  ],
  generate: [year(body('academicYear')), optId('programId'), optId('departmentId'), optId('semesterId')],
  student: [studentId(param('studentId'))],
  offline: [
    studentId(body('studentId')), amount(body('amount')), body('mode').isIn(OFFLINE_MODES),
    isoDate(body('paidOn')), text('reference', 100), text('remarks', 1000),
    body('allocations').optional().isArray({ min: 1, max: 50 }),
    body('allocations.*.demandId').isInt({ min: 1 }).toInt(),
    amount(body('allocations.*.amount')),
  ],
  adjustment: [
    body('demandId').isInt({ min: 1 }).toInt(),
    body('kind').isIn(['concession', 'waiver', 'late_fee', 'late_fee_waiver']),
    amount(body('amount')), body('reason').isString().trim().isLength({ min: 5, max: 1000 }),
  ],
  refund: [
    body('paymentId').isInt({ min: 1 }).toInt(), amount(body('amount')),
    body('reason').isString().trim().isLength({ min: 5, max: 1000 }), optId('demandId'),
    body('excess').optional().isBoolean().toBoolean(),
  ],
  collection: [year(query('academicYear')), query('groupBy').optional().isIn(['department', 'program', 'head'])],
};
