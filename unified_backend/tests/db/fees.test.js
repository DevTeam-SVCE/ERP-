/**
 * Phase 3 step 9 — fees and Razorpay test mode (docs/api/fees.md).
 *
 * The Razorpay HTTP calls are replaced by a fake transport; signatures are
 * real HMACs with test secrets. Covers: who may see / pay for whom, the
 * statement, orders, checkout verification (bad signature, idempotent
 * repeat), the webhook (bad signature never stored, sanitised payload, replay,
 * amount mismatch, unknown order), a stale order (excess left unallocated and
 * refunded online), admin structures / demands / offline payments /
 * refunds / adjustments / report, receipts, and test-mode-only.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { SKIP, withApp, closePool, srcRequire } = require('./_db');
const { makeAccounts } = require('./authFixtures');

test.after(closePool);

async function login(http, sql, portal, identifier, password) {
  await sql("DELETE FROM login_attempts WHERE attempt_key LIKE 'login:%'");
  const res = await http('POST', '/auth/login', { body: { portal, identifier, password, client: 'app' } });
  assert.equal(res.status, 200, res.text);
  return res.body.data.accessToken;
}

const hmac = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest('hex');
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const YEAR = '2031-32';
const KEY = { keyId: 'rzp_test_FAKEKEY1234', keySecret: 'test_key_secret_xyz', webhookSecret: 'test_webhook_secret' };

test('fees and Razorpay test mode', { skip: SKIP }, async (t) => {
  const config = srcRequire('config');
  const gateway = srcRequire('services/payments/razorpay');
  const saved = { ...config.payments.razorpay, mode: config.payments.mode };
  Object.assign(config.payments.razorpay, KEY);
  config.payments.mode = 'test';
  const calls = [];
  let seq = 0;
  gateway.setTransport(async (method, path, body) => {
    calls.push({ method, path, body });
    if (path === '/orders') return { id: `order_TEST${String(++seq).padStart(8, '0')}`, amount: body.amount, currency: 'INR', status: 'created' };
    if (path.endsWith('/refund')) return { id: `rfnd_TEST${String(++seq).padStart(8, '0')}`, status: 'processed', amount: body.amount };
    throw new Error(`unexpected ${method} ${path}`);
  });

  try {
    await withApp(async ({ http, sql, base }) => {
      const a = await makeAccounts(sql);
      const one = async (text, params) => (await sql(text, params)).rows[0];
      const [S1, S2, S3] = a.section.students;
      const st = await one('SELECT program_id, semester_id FROM students WHERE library_id = $1', [S1]);

      const admin = await login(http, sql, 'admin', a.admin.login, a.PASSWORD);
      const s1 = await login(http, sql, 'student', a.student.login, a.PASSWORD);
      const s2 = await login(http, sql, 'student', a.studentNoUsn.login, a.PASSWORD);
      const parent = await login(http, sql, 'parent', a.parent.login, a.PASSWORD);
      const teacher = await login(http, sql, 'faculty', a.teacher.login, a.PASSWORD);
      const as = (token) => (method, path, body) => http(method, `/fees${path}`, { token, body });
      const A = as(admin);

      const hook = async (evt, { sig, id } = {}) => {
        const raw = JSON.stringify(evt);
        const res = await fetch(`${base}/fees/webhooks/razorpay`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Razorpay-Signature': sig || hmac(KEY.webhookSecret, raw),
            ...(id ? { 'X-Razorpay-Event-Id': id } : {}),
          },
          body: raw,
        });
        return { status: res.status, body: await res.json().catch(() => null) };
      };
      const captured = (orderId, paymentId, amount, extra = {}) => ({
        event: 'payment.captured',
        payload: { payment: { entity: { id: paymentId, entity: 'payment', amount, currency: 'INR', status: 'captured', order_id: orderId, method: 'card', ...extra } } },
      });
      const payment = (orderId) => one('SELECT * FROM fee_payments WHERE gateway_order_id = $1', [orderId]);
      const sign = (orderId, payId) => hmac(KEY.keySecret, `${orderId}|${payId}`);

      // ── Set-up through the admin API ──────────────────────────────────────
      const mk = async (feeCategory, amount, dueDate) => {
        const r = await A('POST', '/structures', {
          academicYear: YEAR, programId: Number(st.program_id), departmentId: Number(a.section.departmentId),
          semesterId: Number(st.semester_id), feeCategory, amount, dueDate,
        });
        assert.equal(r.status, 201, r.text);
        return r.body.data;
      };
      const acad = await mk('Academic', '50000', '2031-08-15');
      await mk('Examination', 2500, '2026-01-10');
      assert.equal(acad.amount, '50000.00');
      assert.equal(acad.dueDate, '2031-08-15');
      assert.equal((await A('PUT', `/structures/${acad.feeStructureId}`, {})).status, 400, 'nothing to change');

      // A transferred student of the same class gets no demands.
      await sql(`INSERT INTO students (library_id, name, gender, program_id, department_id, semester_id, section_id, academic_year, status)
                 SELECT 'JT-S9', 'JT Gone', gender, program_id, department_id, semester_id, section_id, academic_year, 'Transferred'
                   FROM students WHERE library_id = $1`, [S1]);
      const gen = await A('POST', '/demands/generate', { academicYear: YEAR, departmentId: Number(a.section.departmentId) });
      assert.equal(gen.status, 201, gen.text);
      assert.equal(gen.body.data.created, 6, '3 students × 2 heads');
      assert.equal((await A('POST', '/demands/generate', { academicYear: YEAR })).body.data.created, 0, 'idempotent');
      const demandOf = async (sid, head) => Number((await one(
        `SELECT demand_id FROM student_fee_demands WHERE student_id = $1 AND fee_category = $2 AND academic_year = $3`,
        [sid, head, YEAR])).demand_id);
      const s1Exam = await demandOf(S1, 'Examination');
      const s1Acad = await demandOf(S1, 'Academic');
      const s2Exam = await demandOf(S2, 'Examination');

      await t.test('access: own fees, linked child, admin only on admin routes', async () => {
        assert.equal((await http('GET', '/fees/me')).status, 401);
        assert.equal((await as(s1)('GET', '/me')).status, 200);
        assert.equal((await as(parent)('GET', '/me')).status, 403, 'parent has no own fees');
        assert.equal((await as(teacher)('GET', '/me')).status, 403);
        assert.equal((await A('GET', '/me')).status, 403);
        assert.equal((await http('GET', `/parent/children/${S1}/fees`, { token: parent })).status, 200);
        assert.equal((await http('GET', `/parent/children/${S2}/fees`, { token: parent })).status, 404, 'unlinked child');
        for (const tok of [s1, parent, teacher]) {
          assert.equal((await as(tok)('GET', '/structures')).status, 403);
          assert.equal((await as(tok)('POST', '/payments/offline', { studentId: S1, amount: 1, mode: 'Cash', paidOn: today() })).status, 403);
          assert.equal((await as(tok)('POST', '/refunds', { paymentId: 1, amount: 1, reason: 'test refund' })).status, 403);
        }
        assert.equal((await as(teacher)('POST', '/orders', { demandIds: [s1Exam] })).status, 403);
        assert.equal((await A('POST', '/orders', { studentId: S1, demandIds: [s1Exam] })).status, 403, 'admin does not pay online');
      });

      await t.test('statement: totals, clearance, dates', async () => {
        const d = (await as(s1)('GET', '/me')).body.data;
        assert.deepEqual(d.totals, { demanded: '52500.00', paid: '0.00', due: '52500.00', overdue: '2500.00' });
        assert.deepEqual(d.clearance, { academic: '50000.00', exam: '2500.00', other: '0.00', examEligible: false });
        assert.equal(d.demands.length, 2);
        assert.equal(d.demands[0].head, 'Examination', 'oldest due first');
        assert.equal(d.demands[0].overdue, true);
        assert.equal(d.demands[1].dueDate, '2031-08-15');
        assert.equal(d.onlinePayment.available, true);
        const p = (await http('GET', `/parent/children/${S1}/fees`, { token: parent })).body.data;
        assert.deepEqual(p.totals, d.totals, 'parent sees the same statement');
      });

      let examOrder;
      await t.test('order: only own / linked demands', async () => {
        assert.equal((await as(s1)('POST', '/orders', { demandIds: [s2Exam] })).status, 404, "another student's demand");
        assert.equal((await as(s1)('POST', '/orders', { studentId: S2, demandIds: [s2Exam] })).status, 404, 'another studentId');
        const noChild = await as(parent)('POST', '/orders', { demandIds: [s1Exam] });
        assert.equal(noChild.status, 400);
        assert.equal(noChild.body.error.code, 'STUDENT_REQUIRED');
        assert.equal((await as(parent)('POST', '/orders', { studentId: S2, demandIds: [s2Exam] })).status, 404, 'unlinked child');
        assert.equal((await as(s1)('POST', '/orders', { demandIds: [] })).status, 400);

        const r = await as(s1)('POST', '/orders', { demandIds: [s1Exam] });
        assert.equal(r.status, 201, r.text);
        examOrder = r.body.data.orderId;
        assert.equal(r.body.data.amount, '2500.00');
        assert.equal(r.body.data.amountPaise, 250000);
        assert.equal(r.body.data.keyId, KEY.keyId);
        assert.ok(!r.text.includes(KEY.keySecret));
        assert.deepEqual(calls.at(-1).body.amount, 250000);
        const p = await payment(examOrder);
        assert.equal(p.status, 'pending');
        assert.equal((await one('SELECT COUNT(*)::int AS n FROM fee_order_lines WHERE payment_id = $1', [p.payment_id])).n, 1);
      });

      let examReceipt;
      await t.test('verify: signature checked, completes once', async () => {
        const payId = 'pay_TESTPAY0001';
        const bad = await as(s1)('POST', `/orders/${examOrder}/verify`, { razorpayPaymentId: payId, razorpaySignature: sign(examOrder, 'pay_OTHER00001') });
        assert.equal(bad.status, 400);
        assert.equal(bad.body.error.code, 'INVALID_SIGNATURE');
        assert.equal((await payment(examOrder)).status, 'pending');
        assert.equal((await as(s2)('POST', `/orders/${examOrder}/verify`, { razorpayPaymentId: payId, razorpaySignature: sign(examOrder, payId) })).status,
          404, "another student's order");

        const sig = sign(examOrder, payId);
        const r = await as(s1)('POST', `/orders/${examOrder}/verify`, { razorpayPaymentId: payId, razorpaySignature: sig });
        assert.equal(r.status, 200, r.text);
        examReceipt = r.body.data.receiptNumber;
        assert.match(examReceipt, /^SVCE-31-\d{6}$/);
        assert.equal(r.body.data.status, 'completed');
        assert.deepEqual(r.body.data.receipt.lines.map((l) => [l.head, l.amount]), [['Examination', '2500.00']]);
        assert.equal(r.body.data.receipt.unallocated, '0.00');
        assert.equal(r.body.data.receipt.reference, 'pay_TE…01');
        assert.ok(!r.text.includes(sig) && !r.text.includes(payId), 'no signature or full payment id returned');

        const again = await as(s1)('POST', `/orders/${examOrder}/verify`, { razorpayPaymentId: payId, razorpaySignature: sig });
        assert.equal(again.status, 200);
        assert.equal(again.body.data.alreadyRecorded, true);
        assert.equal(again.body.data.receiptNumber, examReceipt);
        // The webhook for the same payment afterwards is a no-op too.
        const p = await payment(examOrder);
        assert.equal((await hook(captured(examOrder, payId, 250000), { id: 'evt_TEST_dup1' })).body.data.applied, true);
        assert.equal((await one('SELECT COUNT(*)::int AS n FROM fee_payment_allocations WHERE payment_id = $1', [p.payment_id])).n, 1);

        const other = await as(s1)('POST', `/orders/${examOrder}/verify`, { razorpayPaymentId: 'pay_TESTPAY0099', razorpaySignature: sign(examOrder, 'pay_TESTPAY0099') });
        assert.equal(other.status, 409, 'a second payment for a paid order');

        const d = (await as(s1)('GET', '/me')).body.data;
        assert.equal(d.demands.find((x) => x.demandId === s1Exam).status, 'paid');
        assert.equal(d.clearance.exam, '0.00');
        assert.equal(d.payments[0].reference, 'pay_TE…01');
        const n = await one(`SELECT COUNT(*)::int AS n FROM notifications WHERE title = 'Fee payment received' AND user_id = ANY($1::bigint[])`,
          [[a.student.userId, a.parent.userId]]);
        assert.equal(n.n, 2, 'student and parent notified');
        assert.ok(await one(`SELECT 1 FROM audit_logs WHERE action = 'FEE_SIGNATURE_INVALID' AND user_id = $1`, [a.student.userId]));
        assert.ok(await one(`SELECT 1 FROM audit_logs WHERE action = 'FEE_PAYMENT_COMPLETED' AND record_id = $1`, [String(p.payment_id)]));
      });

      let parentOrder; let staleOrder;
      await t.test('webhook: signature, sanitised, replay, mismatch, unknown order', async () => {
        parentOrder = (await as(parent)('POST', '/orders', { studentId: S1, demandIds: [s1Acad] })).body.data.orderId;
        staleOrder = (await as(s1)('POST', '/orders', { demandIds: [s1Acad] })).body.data.orderId;
        assert.ok(parentOrder && staleOrder);
        const events = async () => (await one('SELECT COUNT(*)::int AS n FROM payment_gateway_events')).n;
        const before = await events();

        const forged = await hook(captured(parentOrder, 'pay_TESTPAY0002', 5000000), { sig: 'ab'.repeat(32), id: 'evt_TEST_forged' });
        assert.equal(forged.status, 400);
        assert.equal(await events(), before, 'a forged event is not stored');
        assert.equal((await payment(parentOrder)).status, 'pending');

        const wrong = await hook(captured(parentOrder, 'pay_TESTPAY0002', 100), { id: 'evt_TEST_wrong' });
        assert.equal(wrong.status, 200);
        assert.equal(wrong.body.data.applied, false);
        assert.match((await one(`SELECT processing_error FROM payment_gateway_events WHERE gateway_event_id = 'evt_TEST_wrong'`)).processing_error, /does not match/);
        assert.equal((await payment(parentOrder)).status, 'pending');

        const evt = captured(parentOrder, 'pay_TESTPAY0002', 5000000, {
          card: { last4: '1111', network: 'Visa', name: 'JT Parent' }, vpa: 'parent@upi', email: 'jt.parent@test.invalid',
          contact: '+919000011122', bank: 'HDFC', acquirer_data: { rrn: '123456789' },
        });
        const ok = await hook(evt, { id: 'evt_TEST_ok' });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.data.applied, true);
        const p = await payment(parentOrder);
        assert.equal(p.status, 'completed');
        assert.ok(p.receipt_number);
        const stored = JSON.stringify((await one(`SELECT payload FROM payment_gateway_events WHERE gateway_event_id = 'evt_TEST_ok'`)).payload);
        for (const secret of ['1111', 'Visa', 'parent@upi', 'jt.parent@', '9000011122', 'HDFC', '123456789']) {
          assert.ok(!stored.includes(secret), `payload keeps ${secret}`);
        }
        assert.ok(stored.includes('pay_TESTPAY0002'));

        const replay = await hook(evt, { id: 'evt_TEST_ok' });
        assert.equal(replay.body.data.duplicate, true);
        assert.equal((await one('SELECT COUNT(*)::int AS n FROM fee_receipts WHERE payment_id = $1', [p.payment_id])).n, 1);

        const unknown = await hook(captured('order_TESTNOPE0001', 'pay_TESTPAY0009', 100), { id: 'evt_TEST_unknown' });
        assert.equal(unknown.body.data.applied, false);
        assert.ok(await one(`SELECT 1 FROM audit_logs WHERE action = 'FEE_PAYMENT_COMPLETED' AND record_id = $1 AND user_id IS NULL`, [String(p.payment_id)]));
      });

      await t.test('stale order: paid twice → excess unallocated, refunded online', async () => {
        const payId = 'pay_TESTPAY0003';
        const r = await as(s1)('POST', `/orders/${staleOrder}/verify`, { razorpayPaymentId: payId, razorpaySignature: sign(staleOrder, payId) });
        assert.equal(r.status, 200, r.text);
        assert.equal(r.body.data.receipt.unallocated, '50000.00');
        assert.deepEqual(r.body.data.receipt.lines, []);
        const d = await one('SELECT paid_amount, status FROM student_fee_demands WHERE demand_id = $1', [s1Acad]);
        assert.deepEqual([d.paid_amount, d.status], ['50000.00', 'paid'], 'never over-allocated');

        const p = await payment(staleOrder);
        const rf = await A('POST', '/refunds', { paymentId: Number(p.payment_id), amount: '50000', reason: 'Paid twice for the same fee' });
        assert.equal(rf.status, 201, rf.text);
        assert.equal(rf.body.data.status, 'processed');
        assert.equal(rf.body.data.demandId, null);
        assert.equal(calls.at(-1).path, `/payments/${payId}/refund`);
        assert.equal(calls.at(-1).body.amount, 5000000);
        assert.equal((await payment(staleOrder)).status, 'refunded');
        const over = await A('POST', '/refunds', { paymentId: Number(p.payment_id), amount: 1, reason: 'one more rupee' });
        assert.equal(over.status, 409);
        assert.equal(over.body.error.code, 'FINANCIAL_RECORD_IMMUTABLE');

        // Partly paid at the counter while the online order was open: only
        // what is still outstanding is allocated.
        const o = (await as(s2)('POST', '/orders', { demandIds: [s2Exam] })).body.data.orderId;
        assert.equal((await A('POST', '/payments/offline', { studentId: S2, amount: 1000, mode: 'Cash', paidOn: today() })).status, 201);
        const v = await as(s2)('POST', `/orders/${o}/verify`, { razorpayPaymentId: 'pay_TESTPAY0004', razorpaySignature: sign(o, 'pay_TESTPAY0004') });
        assert.equal(v.status, 200, v.text);
        assert.deepEqual(v.body.data.receipt.lines.map((l) => l.amount), ['1500.00']);
        assert.equal(v.body.data.receipt.unallocated, '1000.00');
        const e = await one('SELECT paid_amount, status FROM student_fee_demands WHERE demand_id = $1', [s2Exam]);
        assert.deepEqual([e.paid_amount, e.status], ['2500.00', 'paid']);
      });

      let s3Payment; let s3Receipt;
      await t.test('admin: offline payment, refund, adjustment', async () => {
        const future = await A('POST', '/payments/offline', { studentId: S3, amount: 100, mode: 'Cash', paidOn: '2099-01-01' });
        assert.equal(future.status, 400);
        const tooMuch = await A('POST', '/payments/offline', { studentId: S3, amount: '60000', mode: 'Cash', paidOn: today() });
        assert.equal(tooMuch.status, 400);
        assert.equal(tooMuch.body.error.code, 'AMOUNT_EXCEEDS_DUE');
        assert.equal((await A('POST', '/payments/offline', { studentId: S3, amount: 1, mode: 'Online', paidOn: today() })).status, 400, 'online is not an offline mode');
        assert.equal((await A('POST', '/payments/offline', { studentId: 'NOPE-1', amount: 1, mode: 'Cash', paidOn: today() })).status, 404);

        const s3AcadId = await demandOf(S3, 'Academic');
        const explicit = (allocations, amount) => A('POST', '/payments/offline', { studentId: S3, amount, mode: 'Cash', paidOn: today(), allocations });
        let x = await explicit([{ demandId: s3AcadId, amount: 60000 }], 60000);
        assert.equal(x.status, 400);
        assert.equal(x.body.error.code, 'AMOUNT_EXCEEDS_DUE');
        x = await explicit([{ demandId: s1Acad, amount: 1 }], 1);
        assert.equal(x.status, 409, "another student's demand");
        assert.equal(x.body.error.code, 'NOTHING_DUE');
        assert.equal((await explicit([{ demandId: s3AcadId, amount: 100 }], 200)).status, 400, 'allocations must add up');

        const r = await A('POST', '/payments/offline', { studentId: S3, amount: '51000', mode: 'DD', paidOn: today(), reference: 'DD-778899001' });
        assert.equal(r.status, 201, r.text);
        s3Payment = r.body.data.paymentId;
        s3Receipt = r.body.data.receiptNumber;
        assert.deepEqual(r.body.data.receipt.lines.map((l) => [l.head, l.amount]), [['Examination', '2500.00'], ['Academic', '48500.00']]);
        assert.equal(r.body.data.receipt.reference, 'DD-778…01');

        const needDemand = await A('POST', '/refunds', { paymentId: s3Payment, amount: '2500', reason: 'Exam fee waived later' });
        assert.equal(needDemand.status, 400);
        assert.equal(needDemand.body.error.code, 'DEMAND_REQUIRED');
        assert.equal(needDemand.body.error.details.demands.length, 2);
        const s3Exam = await demandOf(S3, 'Examination');
        const rf = await A('POST', '/refunds', { paymentId: s3Payment, amount: '2500', reason: 'Exam fee waived later', demandId: s3Exam });
        assert.equal(rf.status, 201, rf.text);
        assert.equal(rf.body.data.status, 'processed');
        const ex = await one('SELECT paid_amount, status FROM student_fee_demands WHERE demand_id = $1', [s3Exam]);
        assert.deepEqual([ex.paid_amount, ex.status], ['0.00', 'pending']);
        assert.equal((await A('POST', '/refunds', { paymentId: s3Payment, amount: 1, reason: 'Exam fee again', demandId: s3Exam })).status, 409);

        const s2Acad = await demandOf(S2, 'Academic');
        assert.equal((await A('POST', '/adjustments', { demandId: s2Acad, kind: 'concession', amount: 5000, reason: 'ok' })).status, 400, 'reason too short');
        const adj = await A('POST', '/adjustments', { demandId: s2Acad, kind: 'concession', amount: 5000, reason: 'Merit scholarship' });
        assert.equal(adj.status, 201, adj.text);
        assert.equal(adj.body.data.demand.net, '45000.00');
        const s3Acad = await demandOf(S3, 'Academic');
        const bad = await A('POST', '/adjustments', { demandId: s3Acad, kind: 'concession', amount: 5000, reason: 'Too late for this' });
        assert.equal(bad.status, 409, 'concession below what is already paid');

        const view = (await A('GET', `/students/${S3}`)).body.data;
        assert.equal(view.student.libraryId, S3);
        assert.equal(view.totals.paid, '48500.00');
        for (const action of ['FEE_OFFLINE_PAYMENT', 'FEE_REFUND', 'FEE_ADJUSTMENT', 'FEE_STRUCTURE_CREATED', 'FEE_DEMANDS_GENERATED']) {
          assert.ok(await one('SELECT 1 FROM audit_logs WHERE action = $1 AND user_id = $2', [action, a.admin.userId]), action);
        }
      });

      await t.test('collection report', async () => {
        const r = await A('GET', `/reports/collection?academicYear=${YEAR}&groupBy=department`);
        assert.equal(r.status, 200, r.text);
        const row = r.body.data.rows.find((x) => x.department === `T${'JT'}`) || r.body.data.rows[0];
        // S1 52500 paid; S2 47500 (5000 concession), exam 2500 paid; S3 52500, 48500 paid.
        assert.deepEqual([row.students, row.demanded, row.collected, row.outstanding, row.overdue],
          [3, '152500.00', '103500.00', '49000.00', '2500.00']);
        assert.equal((await A('GET', '/reports/collection?academicYear=2031')).status, 400);
        assert.ok(!r.text.includes(S1), 'no student rows');
      });

      await t.test('receipts: owner, linked parent, admin', async () => {
        assert.equal((await as(s1)('GET', `/receipts/${examReceipt}`)).status, 200);
        const viaParent = await as(parent)('GET', `/receipts/${examReceipt}`);
        assert.equal(viaParent.status, 200);
        assert.equal(viaParent.body.data.student.libraryId, S1);
        assert.equal((await as(s2)('GET', `/receipts/${examReceipt}`)).status, 404);
        assert.equal((await as(s1)('GET', `/receipts/${s3Receipt}`)).status, 404);
        assert.equal((await as(teacher)('GET', `/receipts/${examReceipt}`)).status, 403);
        const ad = await A('GET', `/receipts/${s3Receipt}`);
        assert.equal(ad.status, 200);
        assert.equal(ad.body.data.refunded, '2500.00');
        assert.equal((await A('GET', '/receipts/SVCE-31-999999')).status, 404);
      });

      await t.test('test mode only', async () => {
        const s2Acad = await demandOf(S2, 'Academic');
        config.payments.razorpay.keyId = 'rzp_live_REALKEY123';
        let r = await as(s2)('POST', '/orders', { demandIds: [s2Acad] });
        assert.equal(r.status, 503);
        assert.equal(r.body.error.code, 'PAYMENTS_UNAVAILABLE');
        assert.equal((await as(s2)('GET', '/me')).body.data.onlinePayment.available, false);
        config.payments.razorpay.keyId = KEY.keyId;
        config.payments.mode = 'live';
        r = await as(s2)('POST', '/orders', { demandIds: [s2Acad] });
        assert.equal(r.status, 503);
        assert.equal((await hook(captured('order_TESTX0000001', 'pay_X000000001', 1), { id: 'evt_TEST_live' })).status, 503);
        config.payments.mode = 'test';
        assert.equal((await as(s2)('POST', '/orders', { demandIds: [s2Acad] })).status, 201);
      });
    });
  } finally {
    gateway.setTransport(null);
    config.payments.mode = saved.mode;
    Object.assign(config.payments.razorpay, { keyId: saved.keyId, keySecret: saved.keySecret, webhookSecret: saved.webhookSecret });
  }
});
