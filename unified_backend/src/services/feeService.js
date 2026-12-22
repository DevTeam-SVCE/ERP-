/**
 * Fees (Phase 3 step 9; docs/api/fees.md).
 *
 * Student (own) and parent (linked child): statement, online payment through
 * Razorpay TEST mode, receipts. Admin (admin portal): fee structures, demand
 * generation, offline payments, adjustments, refunds, collection report.
 *
 * Online payment:
 *   POST /fees/orders            → pending fee_payments row + fee_order_lines,
 *                                  Razorpay order for the outstanding amount
 *   POST /fees/orders/:id/verify → checkout signature checked here; completes
 *   POST /fees/webhooks/razorpay → payment.captured / order.paid complete too
 * Completion is idempotent (whichever arrives first wins; the other is a
 * no-op): status → completed, allocations from the order lines (capped at what
 * is still outstanding — any excess stays unallocated and is reported), a
 * frozen receipt, notifications, audit.
 *
 * Expiry and reconciliation: an unpaid order expires after
 * PAYMENTS_ORDER_TTL_HOURS (default 24) and can no longer be paid — the payer
 * creates a new order with the amount owed then. Before an order is expired,
 * Razorpay is asked about it: a captured payment is completed (money taken is
 * never dropped), an authorised one is left to settle. The reconciliation job
 * (runReconciliation, every PAYMENTS_RECONCILE_INTERVAL_MINUTES) does this for
 * every order pending longer than 15 minutes; one runner at a time (advisory
 * lock), each order under FOR UPDATE SKIP LOCKED.
 *
 * Money that still reaches an expired order (applyLatePayment): if the
 * order's fees are still owed it is recorded as its own completed payment,
 * applied up to what is owed, and receipted; only an excess is flagged for a
 * refund (audit FEE_LATE_PAYMENT_EXCESS, admins and payer notified; the admin
 * refunds it with `excess: true`). If nothing is owed any more, the whole
 * amount is flagged for a refund (audit FEE_LATE_PAYMENT).
 *
 * Never stored or returned: card / UPI / bank details, keys, signatures. The
 * gateway payment id is returned shortened.
 */

const crypto = require('crypto');
const { withTransaction, query, pool } = require('../config/db');
const config = require('../config');
const { ApiError } = require('../utils/response');
const { logger } = require('../utils/logger');
const repo = require('../repositories/feeRepository');
const parentRepo = require('../repositories/parentPortalRepository');
const facultyRepo = require('../repositories/facultyPortalRepository');
const gateway = require('./payments/razorpay');

const TZ = (config.college && config.college.timezone) || 'Asia/Kolkata';
const todayIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const notFound = (what = 'Not found.') => new ApiError(404, what, null, 'NOT_FOUND');
const conflict = (message, code) => new ApiError(409, message, null, code);
const badRequest = (message, code = 'VALIDATION_ERROR', details = null) => new ApiError(400, message, details, code);
const plain = { query };  // reads outside a transaction
const tx = (userId, fn) => withTransaction(fn, { actorUserId: userId });
const audit = (db, userId, action, id, details) => facultyRepo.audit(db, userId, action, 'fees', id, details);
const num = (v) => (v == null ? null : Number(v));
const ttlMinutes = () => Math.max(1, Math.round(config.payments.orderTtlHours * 60));
const expiresAt = (createdAt) => new Date(new Date(createdAt).getTime() + ttlMinutes() * 60000).toISOString();
const RECONCILE_LOCK_SQL = "hashtext('svce_erp_fee_reconcile')";

// ── Money: integer paise, never floats ────────────────────────────────────────

function paise(value) {
  const m = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(String(value).trim());
  if (!m) throw new Error(`not an amount: ${value}`);
  const p = Number(m[2]) * 100 + Number(((m[3] || '') + '00').slice(0, 2));
  return m[1] ? -p : p;
}
const rupees = (p) => (p / 100).toFixed(2);

/** "pay_Nx…3k": enough to match a bank statement, not the whole id. */
function shortRef(ref) {
  if (!ref) return null;
  const s = String(ref);
  return s.length <= 10 ? `${s.slice(0, 2)}…` : `${s.slice(0, 6)}…${s.slice(-2)}`;
}

const yy = (academicYear) => {
  const m = /^(\d{4})/.exec(academicYear || '');
  return (m ? m[1] : String(new Date().getFullYear())).slice(2);
};

// ── Who is paying ─────────────────────────────────────────────────────────────

/**
 * The student a fee call is about: a student session → itself (another
 * studentId → 404); a parent session → studentId, which must be a linked,
 * visible child (else 404).
 */
async function payer(principal, studentId) {
  if (principal.portal === 'student' && principal.student) {
    const own = principal.student.libraryId;
    if (studentId != null && String(studentId) !== own) throw notFound();
    return own;
  }
  if (principal.portal === 'parent' && principal.parent) {
    if (studentId == null || studentId === '') {
      throw badRequest('studentId is required: choose the child to pay for.', 'STUDENT_REQUIRED', { field: 'studentId' });
    }
    if (!(await parentRepo.isVisibleChild(principal.parent.parentId, String(studentId)))) throw notFound();
    return String(studentId);
  }
  throw new ApiError(403, 'Only students and parents pay fees online.', null, 'FORBIDDEN');
}

// ── Statement ─────────────────────────────────────────────────────────────────

const demandItem = (d) => ({
  demandId: Number(d.demand_id), head: d.fee_category, description: d.description, academicYear: d.academic_year,
  amount: d.amount, concession: d.concession_amount, lateFee: d.late_fee_amount, net: d.net_amount,
  paid: d.paid_amount, balance: d.balance, dueDate: d.due_date, status: d.status, overdue: d.is_overdue,
});

const paymentItem = (p) => ({
  paymentId: Number(p.payment_id), receiptNumber: p.receipt_number, amount: p.amount_paid, refunded: p.refunded,
  mode: p.payment_mode, status: p.status, paidAt: p.paid_at, paidOn: p.payment_date,
  reference: shortRef(p.gateway_payment_id || p.transaction_ref),
});

async function statementOf(libraryId) {
  const [demands, pays] = await Promise.all([repo.dues(libraryId), repo.payments(libraryId)]);
  const sum = (rows, col, pred = () => true) => rupees(rows.filter(pred).reduce((t, r) => t + paise(r[col]), 0));
  const group = (g) => sum(demands, 'balance', (d) => d.clearance_group === g);
  const clearance = { academic: group('academic'), exam: group('exam'), other: group('other') };
  return {
    currency: 'INR',
    totals: {
      demanded: sum(demands, 'net_amount'), paid: sum(demands, 'paid_amount'),
      due: sum(demands, 'balance'), overdue: sum(demands, 'balance', (d) => d.is_overdue),
    },
    clearance: { ...clearance, examEligible: paise(clearance.academic) + paise(clearance.exam) === 0 },
    demands: demands.map(demandItem),
    payments: pays.map(paymentItem),
    onlinePayment: { available: !gateway.unavailableReason() },
  };
}

async function myStatement(principal) {
  return statementOf(await payer(principal, null));
}

async function childStatement(principal, studentId) {
  return statementOf(await payer(principal, studentId));
}

// ── Online orders ─────────────────────────────────────────────────────────────

async function createOrder(principal, { studentId, demandIds }) {
  const libraryId = await payer(principal, studentId);
  gateway.assertAvailable();
  const ids = [...new Set(demandIds.map(Number))];

  // Read and price the demands (no lock is held across the gateway call;
  // completion re-checks what is still outstanding).
  const demands = await repo.demandsOf(plain, libraryId, ids);
  if (demands.length !== ids.length) throw notFound('Fee demand not found.');
  const notOpen = demands.filter((d) => !['pending', 'partially_paid'].includes(d.status) || paise(d.balance) <= 0);
  if (notOpen.length) {
    throw conflict(`Nothing is due on demand ${notOpen.map((d) => d.demand_id).join(', ')}.`, 'NOTHING_DUE');
  }
  const total = demands.reduce((t, d) => t + paise(d.balance), 0);

  const order = await gateway.createOrder({
    amountPaise: total,
    receipt: `svce-${libraryId}-${Date.now()}`.slice(0, 40),
    notes: { studentId: libraryId, demands: ids.join(',') },
  });

  const payment = await tx(principal.userId, async (db) => {
    const p = await repo.createPendingOnline(db, {
      libraryId, amount: rupees(total), orderId: order.id, academicYear: demands[0].academic_year,
    });
    for (const d of demands) await repo.addOrderLine(db, p.payment_id, d.demand_id, d.balance, principal.userId);
    await audit(db, principal.userId, 'FEE_ORDER_CREATED', p.payment_id, {
      studentId: libraryId, orderId: order.id, amount: rupees(total), demands: ids,
    });
    return p;
  });

  return {
    orderId: order.id, paymentId: Number(payment.payment_id), amount: rupees(total), amountPaise: total,
    currency: 'INR', keyId: gateway.publicKeyId(), mode: 'test', expiresAt: expiresAt(payment.created_at),
    demands: demands.map((d) => ({ demandId: Number(d.demand_id), head: d.fee_category, amount: d.balance })),
  };
}

/**
 * Complete a pending online payment (verify endpoint or webhook). Idempotent:
 * already completed with the same gateway payment id → the existing receipt.
 */
async function completeOnline(db, payment, gatewayPaymentId, actorUserId, via) {
  if (payment.status === 'completed' || payment.status === 'refunded') {
    if (payment.gateway_payment_id === gatewayPaymentId) {
      return { payment, receipt: await repo.receiptOfPayment(db, payment.payment_id), alreadyDone: true };
    }
    throw conflict('This order has already been paid with another payment.', 'ORDER_ALREADY_PAID');
  }
  if (payment.status === 'failed') throw conflict('This order has expired.', 'ORDER_EXPIRED');
  if (payment.status !== 'pending') throw conflict(`This order is ${payment.status}.`, 'ORDER_NOT_PENDING');

  const done = await repo.completePayment(db, payment.payment_id, { gatewayPaymentId, paymentDate: todayIso() });
  const result = await allocateAndReceipt(db, done, await repo.orderLines(db, done.payment_id), actorUserId);
  await audit(db, actorUserId, 'FEE_PAYMENT_COMPLETED', done.payment_id, {
    studentId: done.student_id, amount: done.amount_paid, mode: 'Online', reference: shortRef(gatewayPaymentId),
    receiptNumber: result.receipt.receipt_number, unallocated: result.unallocated,
    via: via || (actorUserId == null ? 'webhook' : 'checkout'),
  });
  return { payment: done, receipt: result.receipt, alreadyDone: false };
}

/**
 * Ask Razorpay about a locked, pending order: a captured payment of the
 * order's amount completes it; past its time with nothing captured or still
 * authorised, it expires. Otherwise it stays pending.
 */
async function settleWithGateway(db, payment, actorUserId, via) {
  const items = await gateway.orderPayments(payment.gateway_order_id);
  const due = paise(payment.amount_paid);
  const captured = items.find((p) => p.status === 'captured' && p.amount === due && (p.currency || 'INR') === 'INR');
  if (captured) {
    return { outcome: 'completed', ...(await completeOnline(db, payment, captured.id, actorUserId, via)) };
  }
  if (payment.expired && !items.some((p) => p.status === 'authorized' || p.status === 'captured')) {
    await repo.expireOrder(db, payment.payment_id);
    await audit(db, actorUserId, 'FEE_ORDER_EXPIRED', payment.payment_id, {
      orderId: payment.gateway_order_id, studentId: payment.student_id, amount: payment.amount_paid, via,
    });
    return { outcome: 'expired' };
  }
  return { outcome: 'pending' };
}

/** Money reached an expired order: record it once and tell accounts and the payer. */
async function flagLatePayment(db, payment, gatewayPaymentId, via) {
  const reference = shortRef(gatewayPaymentId);
  if (await repo.lateFlagged(db, payment.payment_id, reference)) return;
  await audit(db, null, 'FEE_LATE_PAYMENT', payment.payment_id, {
    orderId: payment.gateway_order_id, studentId: payment.student_id, amount: payment.amount_paid, reference, via,
  });
  const head = await repo.studentHead(payment.student_id);
  for (const u of await repo.adminUsers()) {
    await facultyRepo.notify(db, u, 'Fee paid on an expired order',
      `₹${payment.amount_paid} for ${head.name} (${payment.student_id}) reached expired order ${payment.gateway_order_id} `
      + `(payment ${reference}). Refund it in Razorpay; the student pays again on a new order.`);
  }
  const payers = [await repo.studentUser(payment.student_id), ...(await repo.parentUsers(payment.student_id))];
  for (const u of new Set(payers.filter((x) => x != null).map(String))) {
    await facultyRepo.notify(db, u, 'Payment after the order expired',
      `₹${payment.amount_paid} arrived after the payment order expired. It will be refunded; please pay on a new order.`);
  }
}

/**
 * Money captured on an expired order. Still owed → record it as a new
 * completed payment, allocate up to what is owed (the order's demands),
 * receipt, flag any excess. Nothing owed → flag the whole amount for a
 * refund. Idempotent on the gateway payment id; the caller holds the expired
 * order's row lock.
 */
async function applyLatePayment(db, expired, gatewayPaymentId, amountPaise, via) {
  const existing = await repo.paymentByGatewayPayment(db, gatewayPaymentId);
  if (existing) {
    return {
      applied: true, payment: existing, receipt: await repo.receiptOfPayment(db, existing.payment_id), alreadyDone: true,
      excess: await repo.unallocatedRefundable(db, existing.payment_id),
    };
  }
  if (paise(await repo.owedOnOrder(db, expired.payment_id)) <= 0) {
    await flagLatePayment(db, expired, gatewayPaymentId, via);
    return { applied: false };
  }
  const payment = await repo.insertLateOnlinePayment(db, {
    libraryId: expired.student_id, amount: rupees(amountPaise), gatewayPaymentId, academicYear: expired.academic_year,
    paymentDate: todayIso(), orderId: expired.gateway_order_id,
  });
  const r = await allocateAndReceipt(db, payment, await repo.orderLines(db, expired.payment_id), null);
  const reference = shortRef(gatewayPaymentId);
  await audit(db, null, 'FEE_LATE_PAYMENT_APPLIED', payment.payment_id, {
    expiredPaymentId: Number(expired.payment_id), orderId: expired.gateway_order_id, studentId: expired.student_id,
    amount: payment.amount_paid, applied: rupees(amountPaise - paise(r.unallocated)), excess: r.unallocated,
    receiptNumber: r.receipt.receipt_number, reference, via,
  });
  if (paise(r.unallocated) > 0) {
    await audit(db, null, 'FEE_LATE_PAYMENT_EXCESS', payment.payment_id, {
      orderId: expired.gateway_order_id, studentId: expired.student_id, excess: r.unallocated, reference, via,
    });
    const head = await repo.studentHead(expired.student_id);
    for (const u of await repo.adminUsers()) {
      await facultyRepo.notify(db, u, 'Excess fee payment to refund',
        `₹${r.unallocated} of payment ${reference} for ${head.name} (${expired.student_id}) is more than was owed `
        + `(it reached expired order ${expired.gateway_order_id}). Refund the excess: payment ${payment.payment_id}.`);
    }
    const payers = [await repo.studentUser(expired.student_id), ...(await repo.parentUsers(expired.student_id))];
    for (const u of new Set(payers.filter((x) => x != null).map(String))) {
      await facultyRepo.notify(db, u, 'Part of your payment will be refunded',
        `Receipt ${r.receipt.receipt_number}: ₹${r.unallocated} was more than the fee owed and will be refunded.`);
    }
  }
  return { applied: true, payment, receipt: r.receipt, alreadyDone: false, excess: r.unallocated };
}

/** Allocate a completed payment to demand lines (capped at what is outstanding) and issue the receipt. */
async function allocateAndReceipt(db, payment, lines, actorUserId) {
  let left = paise(payment.amount_paid);
  for (const line of lines) {
    const d = await repo.demandForUpdate(db, line.demand_id);
    if (!d || !['pending', 'partially_paid'].includes(d.status)) continue;
    const amount = Math.min(paise(line.amount), paise(d.balance), left);
    if (amount <= 0) continue;
    await repo.allocate(db, payment.payment_id, d.demand_id, rupees(amount), actorUserId);
    left -= amount;
  }
  const head = await repo.studentHead(payment.student_id);
  const allocated = await repo.allocations(db, payment.payment_id);
  const receiptNumber = await repo.nextReceiptNumber(db, yy(payment.academic_year));
  const snapshot = {
    receiptNumber,
    college: 'Sri Venkateswara College of Engineering',
    student: {
      libraryId: head.library_id, usn: head.usn, name: head.name, program: head.program_code,
      department: head.department_code, semester: head.semester_number, section: head.section_name,
    },
    amount: payment.amount_paid, currency: payment.currency || 'INR', mode: payment.payment_mode,
    reference: shortRef(payment.gateway_payment_id || payment.transaction_ref),
    paidAt: payment.paid_at, paidOn: payment.payment_date,
    lines: allocated.map((a) => ({ demandId: Number(a.demand_id), head: a.fee_category, academicYear: a.academic_year, amount: a.amount })),
    unallocated: rupees(left),
    issuedAt: new Date().toISOString(),
  };
  await repo.insertReceipt(db, payment.payment_id, receiptNumber, snapshot, actorUserId);
  if (left > 0) {
    logger.warn(`Fee payment ${payment.payment_id}: ${rupees(left)} not allocated (demands already settled)`);
  }
  const title = 'Fee payment received';
  const body = `₹${payment.amount_paid} received for ${head.name}. Receipt ${receiptNumber}.`;
  const recipients = [await repo.studentUser(payment.student_id), ...(await repo.parentUsers(payment.student_id))];
  for (const u of new Set(recipients.filter((x) => x != null).map(String))) await facultyRepo.notify(db, u, title, body);
  return { receipt: { receipt_number: receiptNumber, snapshot }, unallocated: rupees(left) };
}

async function verifyOrder(principal, orderId, { razorpayPaymentId, razorpaySignature }) {
  const payment = await repo.paymentByOrder(plain, orderId);
  // The order must belong to a student this caller pays for (else 404).
  if (!payment) throw notFound('Order not found.');
  await payer(principal, payment.student_id);

  if (!gateway.verifyPaymentSignature(orderId, razorpayPaymentId, razorpaySignature)) {
    await tx(principal.userId, (db) => audit(db, principal.userId, 'FEE_SIGNATURE_INVALID', payment.payment_id, {
      orderId, reference: shortRef(razorpayPaymentId),
    }));
    throw badRequest('The payment could not be verified.', 'INVALID_SIGNATURE');
  }

  const r = await tx(principal.userId, async (db) => {
    const locked = await repo.paymentByOrder(db, orderId, { lock: true, ttlMinutes: ttlMinutes() });
    if (locked.status === 'failed') {
      // Expired earlier. If Razorpay took the money anyway: apply it while the
      // fee is still owed, otherwise flag it for a refund.
      const items = await gateway.orderPayments(orderId).catch(() => []);
      const paid = items.find((p) => p.id === razorpayPaymentId && p.status === 'captured' && (p.currency || 'INR') === 'INR');
      if (!paid) return { expired: true };
      const late = await applyLatePayment(db, locked, paid.id, paid.amount, 'checkout');
      return late.applied ? late : { expired: true, late: true };
    }
    if (locked.status === 'pending' && locked.expired) {
      const s = await settleWithGateway(db, locked, principal.userId, 'checkout');
      if (s.outcome === 'completed') return s;
      return s.outcome === 'expired' ? { expired: true } : { processing: true };
    }
    return completeOnline(db, locked, razorpayPaymentId, principal.userId, 'checkout');
  });
  if (r.expired) {
    throw conflict(r.late
      ? 'This order had expired; the payment will be refunded. Create a new order to pay.'
      : 'This order has expired. Create a new order (the amount owed is recalculated).', 'ORDER_EXPIRED');
  }
  if (r.processing) {
    throw conflict('Razorpay is still processing this payment; the receipt appears once it is confirmed.', 'PAYMENT_PROCESSING');
  }
  return receiptResult(r);
}

const receiptResult = ({ payment, receipt, alreadyDone, excess }) => ({
  paymentId: Number(payment.payment_id), status: payment.status, amount: payment.amount_paid,
  receiptNumber: receipt && receipt.receipt_number, receipt: receipt && receipt.snapshot, alreadyRecorded: !!alreadyDone,
  ...(excess !== undefined ? { lateAfterExpiry: true, excessToRefund: excess } : {}),
});

// ── Webhook ───────────────────────────────────────────────────────────────────

const PAYMENT_FIELDS = ['id', 'entity', 'amount', 'currency', 'status', 'order_id', 'method', 'captured', 'error_code', 'error_reason', 'created_at'];
const REFUND_FIELDS = ['id', 'entity', 'amount', 'currency', 'status', 'payment_id', 'created_at'];
const ORDER_FIELDS = ['id', 'entity', 'amount', 'amount_paid', 'currency', 'status'];
const pick = (o, keys) => (o ? Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) : undefined);

/** Only ids, amounts and statuses are kept: no card, VPA, bank, wallet, email or phone. */
function sanitize(evt) {
  const p = evt.payload || {};
  return {
    event: evt.event, created_at: evt.created_at,
    payload: {
      payment: p.payment && { entity: pick(p.payment.entity, PAYMENT_FIELDS) },
      refund: p.refund && { entity: pick(p.refund.entity, REFUND_FIELDS) },
      order: p.order && { entity: pick(p.order.entity, ORDER_FIELDS) },
    },
  };
}

async function handleWebhook({ rawBody, signature, eventId }) {
  if (!gateway.webhookConfigured()) {
    throw Object.assign(new ApiError(503, 'Payment webhooks are not configured.', null, 'PAYMENTS_UNAVAILABLE'), { expose: true });
  }
  // Unsigned / wrongly signed events are never stored: storing them could let
  // someone claim a real event id before Razorpay sends it.
  if (!gateway.verifyWebhookSignature(rawBody, signature)) {
    logger.warn('Razorpay webhook with an invalid signature rejected');
    throw badRequest('Invalid webhook signature.', 'INVALID_SIGNATURE');
  }
  let evt;
  try { evt = JSON.parse(rawBody.toString('utf8')); } catch { throw badRequest('Invalid webhook body.'); }
  const clean = sanitize(evt);
  const payEntity = clean.payload.payment && clean.payload.payment.entity;
  const refundEntity = clean.payload.refund && clean.payload.refund.entity;
  const orderId = (payEntity && payEntity.order_id) || (clean.payload.order && clean.payload.order.entity && clean.payload.order.entity.id) || null;
  const id = eventId || crypto.createHash('sha256').update(rawBody).digest('hex');

  const claim = (db) => repo.claimEvent(db, { eventId: id, eventType: String(evt.event || 'unknown'), orderId, payload: clean });
  try {
    return await tx(null, async (db) => {
      const row = await claim(db);
      if (row.processed_at) return { received: true, duplicate: true };
      const note = await applyEvent(db, evt.event, payEntity, refundEntity, orderId);
      await repo.finishEvent(db, row.event_id, note || null);
      return { received: true, duplicate: false, applied: !note };
    });
  } catch (err) {
    // Anything unexpected (database down …): nothing was stored, answer 500
    // and Razorpay retries. A business rule refusing it (unknown order, wrong
    // amount, paid differently) would fail the same way on every retry:
    // store the event with the reason, in a fresh transaction, and answer 200.
    const business = err instanceof ApiError || (err && /^E[A-Z0-9]{4}$/.test(err.code || ''));
    if (!business) throw err;
    logger.warn(`Razorpay webhook ${evt.event} not applied: ${err.message}`);
    return tx(null, async (db) => {
      const row = await claim(db);
      if (row.processed_at) return { received: true, duplicate: true };
      await repo.finishEvent(db, row.event_id, err.message);
      return { received: true, duplicate: false, applied: false };
    });
  }
}

async function applyEvent(db, type, payEntity, refundEntity, orderId) {
  if (type === 'payment.captured' || type === 'order.paid') {
    if (!payEntity || !payEntity.id || !orderId) throw badRequest('The event has no payment.');
    const payment = await repo.paymentByOrder(db, orderId, { lock: true, ttlMinutes: ttlMinutes() });
    if (!payment) throw notFound(`Unknown order ${orderId}.`);
    if (payEntity.amount !== paise(payment.amount_paid) || (payEntity.currency || 'INR') !== 'INR') {
      throw conflict(`Amount ${payEntity.amount} paise does not match order ${orderId}.`, 'AMOUNT_MISMATCH');
    }
    if (payment.status === 'failed') {
      const late = await applyLatePayment(db, payment, payEntity.id, payEntity.amount, 'webhook');
      return late.applied ? null : 'paid after the order expired and nothing is owed: refund needed';
    }
    // Captured before the job expired it: the money was taken, so it counts.
    await completeOnline(db, payment, payEntity.id, null, 'webhook');
    return null;
  }
  if (type === 'refund.processed' || type === 'refund.failed') {
    if (!refundEntity || !refundEntity.id) throw badRequest('The event has no refund.');
    const r = await repo.refundByGatewayId(db, refundEntity.id);
    if (!r) throw notFound(`Unknown refund ${refundEntity.id}.`);
    if (r.status !== 'pending') return;
    const status = type === 'refund.processed' ? 'processed' : 'failed';
    await repo.setRefundStatus(db, r.refund_id, status);
    if (status === 'processed') await repo.markRefundedIfFull(db, r.payment_id);
    await audit(db, null, status === 'processed' ? 'FEE_REFUND_PROCESSED' : 'FEE_REFUND_FAILED', r.refund_id, {
      paymentId: Number(r.payment_id), amount: r.amount, via: 'webhook',
    });
  }
  // payment.failed and other events are stored only: a failed attempt does
  // not fail the order (the payer can retry on the same order).
  return null;
}

// ── Reconciliation job ────────────────────────────────────────────────────────

/**
 * Settle every online order pending for 15+ minutes with Razorpay. Safe to
 * run concurrently: a session advisory lock admits one runner, and each order
 * is re-read under FOR UPDATE SKIP LOCKED in its own transaction. Does
 * nothing while online payment is off (an order is never expired without
 * asking Razorpay first).
 */
async function runReconciliation({ limit = 200 } = {}) {
  const result = { locked: false, skipped: null, checked: 0, completed: 0, expired: 0, pending: 0, failed: 0 };
  const off = gateway.unavailableReason();
  if (off) return { ...result, skipped: off };
  const client = await pool.connect();
  try {
    const { rows } = await client.query(`SELECT pg_try_advisory_lock(${RECONCILE_LOCK_SQL}) AS ok`);
    if (!rows[0].ok) return { ...result, locked: true };
    try {
      const ids = await repo.stalePendingOrders(client, config.payments.reconcileMinAgeMinutes, limit);
      for (const id of ids) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await client.query('BEGIN');
          // eslint-disable-next-line no-await-in-loop
          const p = await repo.lockPendingOrder(client, id, ttlMinutes());
          if (p) {
            result.checked += 1;
            // eslint-disable-next-line no-await-in-loop
            const s = await settleWithGateway(client, p, null, 'reconcile');
            result[s.outcome] += 1;
          }
          // eslint-disable-next-line no-await-in-loop
          await client.query('COMMIT');
        } catch (err) {
          // eslint-disable-next-line no-await-in-loop
          await client.query('ROLLBACK').catch(() => {});
          result.failed += 1;
          logger.error(`Fee reconciliation failed for payment ${id}: ${err.message}`);
        }
      }
    } finally {
      await client.query(`SELECT pg_advisory_unlock(${RECONCILE_LOCK_SQL})`);
    }
  } finally {
    client.release();
  }
  if (result.completed || result.expired || result.failed) logger.info(`Fee reconciliation: ${JSON.stringify(result)}`);
  return result;
}

let reconcileTimer = null;
function startReconciliationJob(intervalMinutes) {
  if (reconcileTimer || !intervalMinutes) return;
  reconcileTimer = setInterval(() => {
    runReconciliation().catch((err) => logger.error(`Fee reconciliation run failed: ${err.message}`));
  }, intervalMinutes * 60 * 1000);
  if (reconcileTimer.unref) reconcileTimer.unref();
}
function stopReconciliationJob() {
  if (reconcileTimer) clearInterval(reconcileTimer);
  reconcileTimer = null;
}

// ── Receipts ──────────────────────────────────────────────────────────────────

async function receipt(principal, receiptNumber) {
  const r = await repo.receiptByNumber(receiptNumber);
  if (!r) throw notFound('Receipt not found.');
  const isAdmin = principal.portal === 'admin';
  if (!isAdmin) {
    try { await payer(principal, r.student_id); } catch (err) {
      if (err.statusCode === 403 || err.status === 403) throw err;
      throw notFound('Receipt not found.');
    }
  }
  return { ...r.snapshot, status: r.status, refunded: r.refunded };
}

// ── Admin ─────────────────────────────────────────────────────────────────────

const structureItem = (s) => ({
  feeStructureId: Number(s.fee_structure_id), academicYear: s.academic_year, programId: num(s.program_id),
  program: s.program_code, departmentId: num(s.department_id), department: s.department_code,
  semesterId: num(s.semester_id), semester: s.semester_number, head: s.fee_category, amount: s.amount,
  dueDate: s.due_date, description: s.description, isActive: s.is_active, demands: s.demands,
});

async function listStructures(q) {
  return (await repo.structures({ academicYear: q.academicYear, programId: q.programId })).map(structureItem);
}

async function createStructure(principal, body) {
  return tx(principal.userId, async (db) => {
    const id = await repo.createStructure(db, body);
    await audit(db, principal.userId, 'FEE_STRUCTURE_CREATED', id, body);
    return structureItem(await repo.structure(db, id));
  });
}

async function updateStructure(principal, id, body) {
  return tx(principal.userId, async (db) => {
    const before = await repo.structure(db, id, { lock: true });
    if (!before) throw notFound('Fee structure not found.');
    await repo.updateStructure(db, id, body);
    await audit(db, principal.userId, 'FEE_STRUCTURE_UPDATED', id, { before: structureItem(before), changes: body });
    return structureItem(await repo.structure(db, id));
  });
}

async function generateDemands(principal, body) {
  return tx(principal.userId, async (db) => {
    const created = await repo.generateDemands(db, { ...body, userId: principal.userId });
    await audit(db, principal.userId, 'FEE_DEMANDS_GENERATED', body.academicYear, { ...body, created });
    return { created };
  });
}

async function adminStatement(studentId) {
  if (!(await repo.studentExists(studentId))) throw notFound('Student not found.');
  const head = await repo.studentHead(studentId);
  return {
    student: { libraryId: head.library_id, usn: head.usn, name: head.name, department: head.department_code, status: head.status },
    ...(await statementOf(studentId)),
  };
}

/**
 * Cash / cheque / DD / NEFT … entered by accounts. Allocated to the given
 * demands (or the student's open demands, oldest due first); the amount may
 * not exceed what those demands still owe.
 */
async function offlinePayment(principal, body) {
  if (!(await repo.studentExists(body.studentId))) throw notFound('Student not found.');
  if (body.paidOn > todayIso()) throw badRequest('paidOn cannot be in the future.', 'VALIDATION_ERROR', { field: 'paidOn' });
  return tx(principal.userId, async (db) => {
    const explicit = Array.isArray(body.allocations) && body.allocations.length;
    const open = await repo.openDemandsForUpdate(db, body.studentId, explicit ? body.allocations.map((a) => Number(a.demandId)) : null);
    let lines;
    if (explicit) {
      const byId = new Map(open.map((d) => [Number(d.demand_id), d]));
      lines = body.allocations.map((a) => {
        const d = byId.get(Number(a.demandId));
        if (!d) throw conflict(`Demand ${a.demandId} is not an open demand of this student.`, 'NOTHING_DUE');
        if (paise(a.amount) > paise(d.balance)) {
          throw badRequest(`Demand ${a.demandId} owes ${d.balance}.`, 'AMOUNT_EXCEEDS_DUE', { demandId: Number(a.demandId) });
        }
        return { demand_id: d.demand_id, amount: a.amount, academic_year: d.academic_year };
      });
      const sumAlloc = lines.reduce((t, l) => t + paise(l.amount), 0);
      if (sumAlloc !== paise(body.amount)) {
        throw badRequest('The allocations must add up to the amount.', 'VALIDATION_ERROR', { field: 'allocations' });
      }
    } else {
      let left = paise(body.amount);
      lines = [];
      for (const d of open) {
        if (left <= 0) break;
        const a = Math.min(left, paise(d.balance));
        if (a > 0) { lines.push({ demand_id: d.demand_id, amount: rupees(a), academic_year: d.academic_year }); left -= a; }
      }
      if (left > 0) {
        throw badRequest(`The amount is more than the student owes (${rupees(paise(body.amount) - left)}).`, 'AMOUNT_EXCEEDS_DUE');
      }
    }
    const payment = await repo.insertOfflinePayment(db, {
      libraryId: body.studentId, amount: body.amount, paidOn: body.paidOn, mode: body.mode,
      reference: body.reference, remarks: body.remarks, userId: principal.userId, academicYear: lines[0].academic_year,
    });
    const r = await allocateAndReceipt(db, payment, lines, principal.userId);
    await audit(db, principal.userId, 'FEE_OFFLINE_PAYMENT', payment.payment_id, {
      studentId: body.studentId, amount: body.amount, mode: body.mode, reference: shortRef(body.reference),
      receiptNumber: r.receipt.receipt_number,
    });
    return receiptResult({ payment, receipt: r.receipt });
  });
}

async function addAdjustment(principal, body) {
  return tx(principal.userId, async (db) => {
    const d = await repo.demand(db, body.demandId);
    if (!d) throw notFound('Fee demand not found.');
    const id = await repo.insertAdjustment(db, { ...body, userId: principal.userId });
    await audit(db, principal.userId, 'FEE_ADJUSTMENT', id, { ...body, studentId: d.student_id });
    return { adjustmentId: Number(id), demand: demandItem({ ...(await repo.demand(db, body.demandId)), description: null }) };
  });
}

/**
 * Refund against a payment. Online payments are refunded through Razorpay
 * (test mode); others are recorded as processed. When the payment went to
 * more than one demand, demandId says which.
 */
async function refund(principal, { paymentId, amount, reason, demandId, excess }) {
  const prep = await tx(principal.userId, async (db) => {
    const p = await repo.paymentForUpdate(db, paymentId);
    if (!p) throw notFound('Payment not found.');
    if (excess) {
      // The part that paid no demand (e.g. a late payment above what was owed).
      if (demandId != null) throw badRequest('Give either excess or demandId.', 'VALIDATION_ERROR', { field: 'demandId' });
      const left = await repo.unallocatedRefundable(db, paymentId);
      if (paise(amount) > paise(left)) {
        throw badRequest(`Only ${left} of this payment is unallocated.`, 'AMOUNT_EXCEEDS_EXCESS', { unallocated: left });
      }
    }
    const allocated = excess ? [] : await repo.allocations(db, paymentId);
    let target = demandId != null ? Number(demandId) : null;
    if (target == null && allocated.length === 1) target = Number(allocated[0].demand_id);
    if (target == null && allocated.length > 1) {
      throw badRequest('This payment paid several demands: give demandId.', 'DEMAND_REQUIRED', {
        demands: allocated.map((a) => ({ demandId: Number(a.demand_id), head: a.fee_category, amount: a.amount })),
      });
    }
    if (target != null && !allocated.some((a) => Number(a.demand_id) === target)) {
      throw badRequest('This payment did not pay that demand.', 'VALIDATION_ERROR', { field: 'demandId' });
    }
    const online = p.gateway === repo.ONLINE_GATEWAY;
    if (online) gateway.assertAvailable();
    const r = await repo.insertRefund(db, {
      paymentId, demandId: target, amount, reason, status: online ? 'pending' : 'processed', userId: principal.userId,
    });
    if (!online) await repo.markRefundedIfFull(db, paymentId);
    await audit(db, principal.userId, 'FEE_REFUND', r.refund_id, {
      paymentId: Number(paymentId), demandId: target, amount, reason, mode: p.payment_mode, excess: !!excess,
    });
    return { refund: r, payment: p, online };
  });

  let r = prep.refund;
  if (prep.online) {
    try {
      const g = await gateway.refund(prep.payment.gateway_payment_id, paise(amount), { refundId: String(r.refund_id) });
      r = await tx(principal.userId, async (db) => {
        const row = await repo.setRefundGateway(db, r.refund_id, g.id, g.status);
        if (g.status === 'processed') await repo.markRefundedIfFull(db, paymentId);
        return row;
      });
    } catch (err) {
      await tx(principal.userId, async (db) => {
        await repo.setRefundStatus(db, r.refund_id, 'failed');
        await audit(db, principal.userId, 'FEE_REFUND_FAILED', r.refund_id, { paymentId: Number(paymentId), via: 'gateway' });
      });
      throw err;
    }
  }
  return {
    refundId: Number(r.refund_id), paymentId: Number(r.payment_id), demandId: num(r.demand_id), amount: r.amount,
    status: r.status, reference: shortRef(r.gateway_refund_id),
  };
}

async function collectionReport({ academicYear, groupBy = 'department' }) {
  const rows = await repo.collection({ academicYear, groupBy });
  const total = (col) => rupees(rows.reduce((t, r) => t + paise(r[col]), 0));
  return {
    academicYear, groupBy, currency: 'INR',
    rows: rows.map((r) => ({
      [groupBy]: r.grp, students: r.students, demanded: r.demanded, collected: r.collected,
      outstanding: r.outstanding, overdue: r.overdue,
    })),
    totals: { demanded: total('demanded'), collected: total('collected'), outstanding: total('outstanding'), overdue: total('overdue') },
  };
}

module.exports = {
  paise, rupees, shortRef, sanitize,
  myStatement, childStatement, createOrder, verifyOrder, handleWebhook, receipt,
  listStructures, createStructure, updateStructure, generateDemands, adminStatement, offlinePayment,
  addAdjustment, refund, collectionReport,
  runReconciliation, startReconciliationJob, stopReconciliationJob,
};
