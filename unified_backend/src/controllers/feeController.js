const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/feeService');

const ok = (fn, status = 200) => asyncHandler(async (req, res) => success(res, await fn(req), null, status));
const p = (req) => req.principal;

module.exports = {
  me: ok((req) => svc.myStatement(p(req))),
  child: ok((req) => svc.childStatement(p(req), req.params.studentId)),
  createOrder: ok((req) => svc.createOrder(p(req), req.body), 201),
  verifyOrder: ok((req) => svc.verifyOrder(p(req), req.params.orderId, req.body)),
  receipt: ok((req) => svc.receipt(p(req), req.params.receiptNumber)),

  webhook: ok((req) => svc.handleWebhook({
    rawBody: req.rawBody,
    signature: req.get('x-razorpay-signature'),
    eventId: req.get('x-razorpay-event-id'),
  })),

  structures: ok((req) => svc.listStructures(req.query)),
  createStructure: ok((req) => svc.createStructure(p(req), req.body), 201),
  updateStructure: ok((req) => svc.updateStructure(p(req), req.params.id, req.body)),
  generateDemands: ok((req) => svc.generateDemands(p(req), req.body), 201),
  student: ok((req) => svc.adminStatement(req.params.studentId)),
  offlinePayment: ok((req) => svc.offlinePayment(p(req), req.body), 201),
  adjustment: ok((req) => svc.addAdjustment(p(req), req.body), 201),
  refund: ok((req) => svc.refund(p(req), req.body), 201),
  collection: ok((req) => svc.collectionReport(req.query)),
};
