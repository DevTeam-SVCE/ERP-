# Fees — `/api/fees`

Built in Phase 3 step 9 on the z_023 ledger (+ z_036). Demands per student and
fee head; payments allocated to demands; receipts frozen; refunds and
adjustments never edit history. Demand totals and status are maintained by
the database. Every change is audited (`audit_logs`, module `fees`).
Frontend follow-ups: [FRONTEND_CHANGES.md](../FRONTEND_CHANGES.md).

**Online payment is Razorpay TEST MODE only.** It is on only when
`PAYMENTS_MODE=test` and `RAZORPAY_KEY_ID` is a test key (`rzp_test_…`) with
its secret; otherwise order / refund calls answer **503
`PAYMENTS_UNAVAILABLE`** and statements show `onlinePayment.available: false`.
Keys live in `.env` (see `.env.example`). Card / UPI / bank details never
reach this server (Razorpay Checkout collects them); the gateway payment id
is returned shortened (`pay_Nx…3k`). Keys and signatures are never logged or
returned.

Amounts are strings with two decimals (`"2500.00"`); dates are
`"YYYY-MM-DD"`; timestamps are ISO.

## Student / parent

| Method | Path | Access | |
|---|---|---|---|
| GET | `/fees/me` | student (student-portal session) | statement (below) |
| GET | `/parent/children/:studentId/fees` | parent, linked visible child (else 404) | same statement |
| POST | `/fees/orders` | student (own) / parent (`studentId` = linked child) | ✎ `{ studentId?, demandIds: [..] }` → Razorpay order for what those demands still owe |
| POST | `/fees/orders/:orderId/verify` | student / parent of the order's student (else 404) | ✎ `{ razorpayPaymentId, razorpaySignature }` from Checkout — HMAC checked here; idempotent |
| GET | `/fees/receipts/:receiptNumber` | the student, a linked parent, or admin (else 404) | receipt as issued + `status`, `refunded` |

Errors: another student's demand or `studentId` → 404; a parent without
`studentId` → **400 `STUDENT_REQUIRED`**; a demand with nothing due → **409
`NOTHING_DUE`**; a bad signature → **400 `INVALID_SIGNATURE`** (audited,
nothing changes); a second, different payment for a paid order → **409
`ORDER_ALREADY_PAID`**; an expired order → **409 `ORDER_EXPIRED`**; an
expired order whose payment Razorpay has authorised but not yet captured →
**409 `PAYMENT_PROCESSING`**; gateway down → **502 `PAYMENT_GATEWAY_ERROR`**.

### Statement — GET /fees/me

```json
{
  "success": true,
  "data": {
    "currency": "INR",
    "totals": { "demanded": "52500.00", "paid": "2500.00", "due": "50000.00", "overdue": "0.00" },
    "clearance": { "academic": "50000.00", "exam": "0.00", "other": "0.00", "examEligible": false },
    "demands": [
      { "demandId": 812, "head": "Examination", "description": null, "academicYear": "2026-27",
        "amount": "2500.00", "concession": "0.00", "lateFee": "0.00", "net": "2500.00", "paid": "2500.00",
        "balance": "0.00", "dueDate": "2026-10-15", "status": "paid", "overdue": false }
    ],
    "payments": [
      { "paymentId": 41, "receiptNumber": "SVCE-26-000123", "amount": "2500.00", "refunded": "0.00",
        "mode": "Online", "status": "completed", "paidAt": "2026-08-02T06:41:00.000Z", "paidOn": "2026-08-02",
        "reference": "pay_Nx…3k" }
    ],
    "onlinePayment": { "available": true }
  }
}
```

Demands are oldest due first. `examEligible` = nothing due in the academic
and exam clearance groups (`fee_heads.clearance_group`). Pending (unpaid)
orders are not listed.

### Paying online

1. `POST /fees/orders` → 201

   ```json
   { "orderId": "order_Nx…", "paymentId": 41, "amount": "2500.00", "amountPaise": 250000, "currency": "INR",
     "keyId": "rzp_test_…", "mode": "test", "expiresAt": "2026-12-23T04:41:00.000Z",
     "demands": [{ "demandId": 812, "head": "Examination", "amount": "2500.00" }] }
   ```

2. Open Razorpay Checkout with `keyId`, `orderId`, `amountPaise`.
3. On success Checkout returns `razorpay_payment_id`, `razorpay_signature`:
   `POST /fees/orders/:orderId/verify` → 200

   ```json
   { "paymentId": 41, "status": "completed", "amount": "2500.00", "receiptNumber": "SVCE-26-000123",
     "receipt": { "receiptNumber": "SVCE-26-000123", "student": { "libraryId": "…", "usn": "…", "name": "…" },
                  "amount": "2500.00", "mode": "Online", "reference": "pay_Nx…3k",
                  "lines": [{ "demandId": 812, "head": "Examination", "academicYear": "2026-27", "amount": "2500.00" }],
                  "unallocated": "0.00", "issuedAt": "…" },
     "alreadyRecorded": false }
   ```

Calling verify again (or the webhook arriving first) returns the same receipt
with `alreadyRecorded: true`. A failed attempt does not fail the order: the
payer can retry Checkout on the same order.

**Expiry.** An unpaid order expires `PAYMENTS_ORDER_TTL_HOURS` (default 24)
after it was created (`expiresAt`) and can no longer be paid: verify answers
409 `ORDER_EXPIRED` and the payer creates a new order, priced at what is
owed then. Before expiring an order the server asks Razorpay about it: a
payment already **captured** for the order's amount is completed (money
taken is never dropped); one only **authorised** keeps the order pending
until it settles.

**Money that still reaches an expired order** (webhook or checkout verify):

- **The order's fees are still owed** (in part or in full): the money is
  recorded as its own completed online payment (remark "Late payment on
  expired order …"; the expired order stays expired), applied to the
  order's demands **up to what is owed now**, and receipted. Verify answers
  200 with the receipt plus `lateAfterExpiry: true` and `excessToRefund`.
  Audit `FEE_LATE_PAYMENT_APPLIED` (applied, excess). If more arrived than
  was owed, the excess is shown on the receipt as `unallocated`, recorded
  once (audit `FEE_LATE_PAYMENT_EXCESS`), admins are notified ("Excess fee
  payment to refund") and the payer is told it will be refunded. The admin
  refunds it with `POST /fees/refunds { paymentId, amount, reason, excess: true }`.
- **Nothing is owed any more:** not applied; recorded once (audit
  `FEE_LATE_PAYMENT`), admins are notified to refund it in Razorpay, the
  payer is told so; verify answers 409 `ORDER_EXPIRED`.

Both cases are idempotent on the Razorpay payment id.

**Reconciliation job.** Every `PAYMENTS_RECONCILE_INTERVAL_MINUTES` (default
10, 0 = off) orders pending for 15+ minutes are checked with Razorpay
(`GET /orders/:id/payments`): captured → completed (receipt, notifications,
audit `via: reconcile`); past `expiresAt` with nothing captured or
authorised → expired (`fee_payments.status = failed`, remark "Expired: not
paid in time", audit `FEE_ORDER_EXPIRED`); otherwise left pending. One
runner at a time (database advisory lock), each order locked with `FOR
UPDATE SKIP LOCKED`, completion idempotent; a Razorpay error on one order
leaves it pending for the next run. While online payment is off the job does
nothing (orders are never expired without asking Razorpay).

**Stale orders.** If a demand is paid some other way while an order is open,
completing the order allocates only what is still outstanding; the rest is
shown as `receipt.unallocated` (and logged) for accounts to refund. A demand
is never over-paid.

Receipt numbers: `SVCE-<yy>-<6 digits>`, `yy` from the academic year.
Student and linked parents are notified when a payment completes.

## Gateway

| Method | Path | Access | |
|---|---|---|---|
| POST | `/fees/webhooks/razorpay` | public; `X-Razorpay-Signature` = HMAC-SHA256 of the raw body with `RAZORPAY_WEBHOOK_SECRET` | stored in `payment_gateway_events`, once per `X-Razorpay-Event-Id` |

- Wrong or missing signature → **400**, and nothing is stored (so a forged
  event can never claim a real event id).
- Stored payload keeps ids, amounts and statuses only (no card, VPA, bank,
  wallet, e-mail or phone).
- `payment.captured` / `order.paid` complete the order (amount must match the
  order, else recorded as not applied); `refund.processed` / `refund.failed`
  settle a pending refund; other events are stored only.
- Replays → `200 { duplicate: true }`. A rule refusing the event (unknown
  order, amount mismatch) → `200 { applied: false }` with the reason in
  `processing_error`. An unexpected server error → 500 with nothing stored,
  so Razorpay retries.
- Configure in the Razorpay dashboard (test mode) → Webhooks → URL
  `https://<host>/api/fees/webhooks/razorpay`, events `payment.captured`,
  `order.paid`, `refund.processed`, `refund.failed`.

## Admin / accounts (role `admin` or `super_admin`, admin-portal session)

| Method | Path | |
|---|---|---|
| GET | `/fees/structures?academicYear=&programId=` | fee structure lines (+ how many demands each has) |
| POST | `/fees/structures` | ✎ `{ academicYear: "2026-27", programId, departmentId?, semesterId?, feeCategory, amount, dueDate?, description? }` |
| PUT | `/fees/structures/:id` | ✎ `{ amount?, dueDate?, description?, isActive? }` — existing demands keep their amount |
| POST | `/fees/demands/generate` | ✎ `{ academicYear, programId?, departmentId?, semesterId? }` → `{ created }`: a demand per active structure line × **Enrolled** student of the line's program (and department / semester when the line names one); existing demands untouched (idempotent) |
| GET | `/fees/students/:studentId` | student header + the statement |
| POST | `/fees/payments/offline` | ✎ `{ studentId, amount, mode: Cash|Cheque|DD|NEFT|RTGS|UPI|Card|Other, paidOn (not future), reference?, remarks?, allocations?: [{ demandId, amount }] }` → receipt. Without `allocations`: the student's open demands, oldest due first. Never more than is owed (**400 `AMOUNT_EXCEEDS_DUE`**); allocations must add up to `amount`; a demand that is not open for this student → **409 `NOTHING_DUE`** |
| POST | `/fees/adjustments` | ✎ `{ demandId, kind: concession|waiver|late_fee|late_fee_waiver, amount, reason (≥ 5) }` |
| POST | `/fees/refunds` | ✎ `{ paymentId, amount, reason (≥ 5), demandId?, excess? }` — online payments through Razorpay (test), others recorded as processed. `demandId` required when the payment paid several demands (**400 `DEMAND_REQUIRED`** lists them); `excess: true` refunds the part that paid no demand (late payment above what was owed; more than that → **400 `AMOUNT_EXCEEDS_EXCESS`**), the fee stays paid; a payment fully refunded becomes `refunded` |
| GET | `/fees/reports/collection?academicYear=&groupBy=department|program|head` | totals per group: students, demanded, collected, outstanding, overdue — no names |

Ledger errors surface as **409 `FINANCIAL_RECORD_IMMUTABLE`** with the
database message (e.g. "over-refund: payment 41 has 0.00 refundable, 1.00
requested", "adjustment would make demand … inconsistent").

Principal (college-wide) and HOD (own department) fee views are in
[principal.md](principal.md) and [hod.md](hod.md); MD gets totals only.
