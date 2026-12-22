/**
 * Fees: money in paise, shortened references, webhook payload sanitising,
 * Razorpay signatures and test-mode-only (no database).
 */
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const config = require('../../src/config');
const fee = require('../../src/services/feeService');
const gw = require('../../src/services/payments/razorpay');

test('paise / rupees are exact', () => {
  assert.equal(fee.paise('50000.00'), 5000000);
  assert.equal(fee.paise('0.1'), 10);
  assert.equal(fee.paise('19.99'), 1999);
  assert.equal(fee.paise(2500), 250000);
  assert.equal(fee.rupees(fee.paise('0.10') + fee.paise('0.20')), '0.30');
  assert.throws(() => fee.paise('1.234'));
});

test('references are shortened', () => {
  assert.equal(fee.shortRef('pay_TESTPAY0001'), 'pay_TE…01');
  assert.equal(fee.shortRef('DD-1'), 'DD…');
  assert.equal(fee.shortRef(null), null);
});

test('webhook payload keeps ids, amounts and statuses only', () => {
  const clean = fee.sanitize({
    event: 'payment.captured',
    payload: { payment: { entity: {
      id: 'pay_1', amount: 100, currency: 'INR', status: 'captured', order_id: 'order_1', method: 'upi',
      vpa: 'x@upi', email: 'a@b.c', contact: '+91999', card: { last4: '1111' }, bank: 'HDFC', notes: { a: 1 },
    } } },
  });
  assert.deepEqual(clean.payload.payment.entity,
    { id: 'pay_1', amount: 100, currency: 'INR', status: 'captured', order_id: 'order_1', method: 'upi' });
});

test('signatures and test mode only', () => {
  const saved = { ...config.payments.razorpay, mode: config.payments.mode };
  try {
    Object.assign(config.payments.razorpay, { keyId: 'rzp_test_K', keySecret: 's3cret', webhookSecret: 'wh' });
    config.payments.mode = 'test';
    const sig = crypto.createHmac('sha256', 's3cret').update('order_1|pay_1').digest('hex');
    assert.equal(gw.verifyPaymentSignature('order_1', 'pay_1', sig), true);
    assert.equal(gw.verifyPaymentSignature('order_1', 'pay_2', sig), false);
    assert.equal(gw.verifyPaymentSignature('order_1', 'pay_1', sig.slice(0, 62)), false);
    assert.equal(gw.verifyPaymentSignature('order_1', 'pay_1', 'zz'), false);
    const body = Buffer.from('{"a":1}');
    assert.equal(gw.verifyWebhookSignature(body, crypto.createHmac('sha256', 'wh').update(body).digest('hex')), true);
    assert.equal(gw.verifyWebhookSignature(Buffer.from('{"a":2}'), crypto.createHmac('sha256', 'wh').update(body).digest('hex')), false);
    assert.equal(gw.unavailableReason(), null);
    config.payments.razorpay.keyId = 'rzp_live_K';
    assert.match(gw.unavailableReason(), /test keys/);
    config.payments.razorpay.keyId = 'rzp_test_K';
    config.payments.mode = 'live';
    assert.match(gw.unavailableReason(), /test mode/);
    assert.equal(gw.webhookConfigured(), false);
  } finally {
    config.payments.mode = saved.mode;
    Object.assign(config.payments.razorpay, { keyId: saved.keyId, keySecret: saved.keySecret, webhookSecret: saved.webhookSecret });
  }
});
