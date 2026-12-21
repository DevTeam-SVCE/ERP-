# Fees — `/api/fees`

Ledger from z_023: demands per student and fee head; payments allocated to
demands; receipts frozen; refunds and adjustments never edit history. Online
payment uses **Razorpay in test mode** (keys in `.env`; `.env.example` gets
`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
`PAYMENTS_MODE=test`). Card / UPI / bank details are never stored or returned.

## Student / parent

| Method | Path | Access | |
|---|---|---|---|
| GET | `/fees/me` | student (own) | dues, payments, receipts |
| GET | `/parent/children/:studentId/fees` | parent (linked child) | same shape |
| POST | `/fees/orders` | student (own) / parent (`studentId` = linked child) | ✎ `{ studentId?, demandIds: [..] }` → Razorpay order for the outstanding amount of those demands |
| POST | `/fees/orders/:orderId/verify` | the same caller | ✎ `{ razorpayPaymentId, razorpaySignature }` — HMAC verified server-side; idempotent |
| GET | `/fees/receipts/:receiptNumber` | owner / linked parent / admin | receipt snapshot (PDF later) |

### GET /fees/me

```json
{
  "success": true,
  "data": {
    "currency": "INR",
    "totals": { "demanded": "152000.00", "paid": "107000.00", "due": "45000.00", "overdue": "0.00" },
    "clearance": { "academic": "40000.00", "exam": "5000.00", "other": "0.00", "examEligible": false },
    "demands": [
      { "demandId": 812, "head": "Academic", "academicYear": "2026-27", "amount": "100000.00", "concession": "0.00",
        "lateFee": "0.00", "net": "100000.00", "paid": "60000.00", "balance": "40000.00",
        "dueDate": "2026-10-15", "status": "partially_paid", "overdue": false }
    ],
    "payments": [
      { "receiptNumber": "SVCE-26-000123", "amount": "60000.00", "mode": "Online", "status": "completed",
        "paidAt": "2026-08-02T06:41:00Z", "reference": "pay_Nx…3k" }
    ]
  }
}
```

`reference` is the gateway payment id, shortened; nothing else about the
instrument is kept.

### POST /fees/orders → 201

```json
{ "success": true, "data": { "orderId": "order_Nx…", "amount": "45000.00", "currency": "INR",
  "keyId": "rzp_test_…", "receiptHint": "SVCE-26-pending", "demands": [812, 815] } }
```

## Gateway

| Method | Path | Access | |
|---|---|---|---|
| POST | `/fees/webhooks/razorpay` | public, `X-Razorpay-Signature` verified | stored in `payment_gateway_events` (unique per event id → replays are no-ops); `payment.captured` completes the payment, allocates, issues the receipt |

## Admin / accounts (role `admin`)

| Method | Path | |
|---|---|---|
| GET · POST · PUT | `/fees/structures` | ✎ fee structure lines |
| POST | `/fees/demands/generate` | ✎ `{ academicYear, programId?, departmentId?, semesterId? }` — creates demands from structures (idempotent) |
| POST | `/fees/payments/offline` | ✎ cash / DD / NEFT entry with allocation |
| POST | `/fees/adjustments` | ✎ concession / waiver / late fee, reason required |
| POST | `/fees/refunds` | ✎ refund against a payment (Razorpay test refund for online payments) |
| GET | `/fees/reports/collection?academicYear=&groupBy=department|program|head` | totals |

Ledger errors surface as `409 FINANCIAL_RECORD_IMMUTABLE` with the database
message (e.g. "over-refund: payment 41 has 500.00 refundable").

Principal (college-wide) and HOD (own department) fee views are in
[principal.md](principal.md) and [hod.md](hod.md); MD gets totals only.
