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
`ORDER_ALREADY_PAID`**; gateway down → **502 `PAYMENT_GATEWAY_ERROR`**.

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
     "keyId": "rzp_test_…", "mode": "test", "demands": [{ "demandId": 812, "head": "Examination", "amount": "2500.00" }] }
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
| POST | `/fees/refunds` | ✎ `{ paymentId, amount, reason (≥ 5), demandId? }` — online payments through Razorpay (test), others recorded as processed. `demandId` required when the payment paid several demands (**400 `DEMAND_REQUIRED`** lists them); a payment fully refunded becomes `refunded` |
| GET | `/fees/reports/collection?academicYear=&groupBy=department|program|head` | totals per group: students, demanded, collected, outstanding, overdue — no names |

Ledger errors surface as **409 `FINANCIAL_RECORD_IMMUTABLE`** with the
database message (e.g. "over-refund: payment 41 has 0.00 refundable, 1.00
requested", "adjustment would make demand … inconsistent").

Principal (college-wide) and HOD (own department) fee views are in
[principal.md](principal.md) and [hod.md](hod.md); MD gets totals only.
