/**
 * Razorpay client — TEST MODE ONLY (Phase 3 step 9).
 *
 * Online payment is available only when PAYMENTS_MODE=test and the key id is
 * a test key (rzp_test_…); otherwise every call fails with 503
 * PAYMENTS_UNAVAILABLE. Card / UPI / bank details never reach this server:
 * Razorpay Checkout collects them, we only see order and payment ids.
 *
 * Signatures (Razorpay docs):
 *   checkout  HMAC-SHA256(key_secret,     "<order_id>|<payment_id>") hex
 *   webhook   HMAC-SHA256(webhook_secret, raw request body)          hex
 *
 * The key secret and webhook secret are never logged or returned.
 */

const crypto = require('crypto');
const config = require('../../config');
const { logger } = require('../../utils/logger');
const { ApiError } = require('../../utils/response');

const settings = () => config.payments;

/** 502 / 503 with a message written here (safe to show; see errorHandler). */
const gatewayError = (status, message, code) => Object.assign(new ApiError(status, message, null, code), { expose: true });
const rz = () => config.payments.razorpay;

/** Why online payment is off, or null when it is on. */
function unavailableReason() {
  if (settings().mode !== 'test') return 'Only Razorpay test mode is supported (PAYMENTS_MODE=test).';
  if (!rz().keyId || !rz().keySecret) return 'Razorpay test keys are not configured.';
  if (!rz().keyId.startsWith('rzp_test_')) return 'Only Razorpay test keys (rzp_test_…) are accepted.';
  return null;
}

function assertAvailable() {
  const reason = unavailableReason();
  if (reason) throw gatewayError(503, `Online payment is not available. ${reason}`, 'PAYMENTS_UNAVAILABLE');
}

/** Constant-time compare of two hex strings. */
function sameHex(expected, given) {
  if (typeof given !== 'string' || !/^[0-9a-f]+$/i.test(given)) return false;
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(given, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');

function verifyPaymentSignature(orderId, paymentId, signature) {
  if (!rz().keySecret) return false;
  return sameHex(hmac(rz().keySecret, `${orderId}|${paymentId}`), signature);
}

function webhookConfigured() {
  return !!rz().webhookSecret && settings().mode === 'test';
}

function verifyWebhookSignature(rawBody, signature) {
  if (!webhookConfigured() || !Buffer.isBuffer(rawBody)) return false;
  return sameHex(hmac(rz().webhookSecret, rawBody), signature);
}

// ── HTTP transport (replaceable in tests) ─────────────────────────────────────

async function fetchTransport(method, path, body) {
  const where = `${method} ${path.replace(/pay_[A-Za-z0-9]+/, 'pay_…')}`;  // no full payment id in logs
  const auth = Buffer.from(`${rz().keyId}:${rz().keySecret}`).toString('base64');
  let res;
  try {
    res = await fetch(`${rz().apiBase}${path}`, {
      method,
      headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(rz().timeoutMs),
    });
  } catch (err) {
    logger.error(`Razorpay ${where} failed: ${err.name}`);
    throw gatewayError(502, 'The payment gateway could not be reached. Try again.', 'PAYMENT_GATEWAY_ERROR');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const description = data && data.error && data.error.description;
    logger.error(`Razorpay ${where} → ${res.status}${description ? `: ${description}` : ''}`);
    throw gatewayError(502, 'The payment gateway refused the request.', 'PAYMENT_GATEWAY_ERROR');
  }
  return data;
}

let transport = fetchTransport;

/** Tests only: replace the HTTP call. Pass null to restore. */
function setTransport(fn) {
  transport = fn || fetchTransport;
}

/** Create an order. amountPaise is an integer number of paise. */
async function createOrder({ amountPaise, receipt, notes }) {
  assertAvailable();
  const order = await transport('POST', '/orders', { amount: amountPaise, currency: 'INR', receipt, notes });
  if (!order || typeof order.id !== 'string' || order.amount !== amountPaise) {
    throw gatewayError(502, 'The payment gateway returned an unexpected order.', 'PAYMENT_GATEWAY_ERROR');
  }
  return { id: order.id, amount: order.amount, currency: order.currency };
}

/** Refund (part of) a captured payment. Returns { id, status } — status pending | processed | failed. */
async function refund(paymentId, amountPaise, notes) {
  assertAvailable();
  const r = await transport('POST', `/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, notes });
  if (!r || typeof r.id !== 'string') {
    throw gatewayError(502, 'The payment gateway returned an unexpected refund.', 'PAYMENT_GATEWAY_ERROR');
  }
  return { id: r.id, status: ['processed', 'failed'].includes(r.status) ? r.status : 'pending' };
}

/** Payments made on an order: [{ id, status, amount, currency }] (status created | authorized | captured | refunded | failed). */
async function orderPayments(orderId) {
  assertAvailable();
  const r = await transport('GET', `/orders/${encodeURIComponent(orderId)}/payments`);
  if (!r || !Array.isArray(r.items)) {
    throw gatewayError(502, 'The payment gateway returned an unexpected payment list.', 'PAYMENT_GATEWAY_ERROR');
  }
  return r.items.map((p) => ({ id: p.id, status: p.status, amount: p.amount, currency: p.currency }));
}

module.exports = {
  orderPayments,
  unavailableReason, assertAvailable, verifyPaymentSignature, verifyWebhookSignature, webhookConfigured,
  createOrder, refund, setTransport,
  publicKeyId: () => rz().keyId,
};
