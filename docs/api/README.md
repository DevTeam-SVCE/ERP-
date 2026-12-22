# SVCE ERP — API Reference (Phase 2 draft)

Base URL: `/api`. Design and rules: [`../BACKEND_PLAN.md`](../BACKEND_PLAN.md).

| File | Portal / area | Who |
|---|---|---|
| [auth.md](auth.md) | Login, refresh, logout, me, change password | everyone |
| [requests.md](requests.md) | Requests engine (raise, approve, escalate) | everyone, scoped |
| [student.md](student.md) | Student portal | student |
| [cr.md](cr.md) | CR features inside the student portal | student with active `cr` role |
| [parent.md](parent.md) | Parent portal | parent (linked children) |
| [faculty.md](faculty.md) | Faculty portal (own classes, class teacher, mentor, lab in-charge) | faculty |
| [hod.md](hod.md) | HOD portal | hod (own department) |
| [lab.md](lab.md) | Lab portal | lab technician (assigned labs) |
| [fees.md](fees.md) | Fees, Razorpay test mode, receipts, refunds | student, parent, admin, principal |
| [dean.md](dean.md) | Dean portal | dean (college-wide academics) |
| [principal.md](principal.md) | Principal portal | principal |
| [md.md](md.md) | MD portal | md (totals only) |
| [admin.md](admin.md) | Accounts, roles, master data, imports, audit | admin / super_admin |
| [exam-integration.md](exam-integration.md) | Exam module feed and results import | integration client (API key) |

## Conventions

**Envelope**

```json
{ "success": true, "data": {}, "meta": { "page": 1, "pageSize": 20, "total": 134 } }
{ "success": false, "error": { "code": "FORBIDDEN", "message": "…", "details": null } }
```

`meta` appears on lists only. Query `?page=1&pageSize=20` (max 100) on every list.

**Auth.** `Authorization: Bearer <accessToken>` (or the `token` cookie). The
token names a portal; every request re-loads the user's active roles from the
database, so a revoked role or deactivated account stops working at once.

**Access column.** Each endpoint lists who may call it and for which records:

- `role` — must hold that role **actively** (from `user_roles`).
- `scope` — the record must be inside the role's scope; otherwise `404`.
- Wrong role → `403 FORBIDDEN`. No token / invalid session → `401`.

**Dashboards.** `GET /api/<portal>/dashboard` returns the whole landing screen
in one response. Numbers are display-ready: percentages 0–100 with one decimal,
money as `"12500.00"` strings with `currency: "INR"`, dates `YYYY-MM-DD`.

Every response carries an `X-Request-Id` header (a well-formed incoming one is
kept). A server error (5xx) always has the same generic body —
`{ success: false, message: "Internal Server Error", error: { code: "INTERNAL", message, requestId } }`
— and never database or driver text; the details are in the server log under
that request id.

**Errors** (full table in BACKEND_PLAN §3.2): `VALIDATION_FAILED` 400,
`INVALID_VALUE` 400, `INVALID_CREDENTIALS` 401, `SESSION_INVALID` 401,
`FORBIDDEN` 403, `NOT_PERMITTED` 403, `PASSWORD_CHANGE_REQUIRED` 403,
`NOT_FOUND` 404, `DUPLICATE` 409, `WORKFLOW_STEP_NOT_ALLOWED` 409,
`FINANCIAL_RECORD_IMMUTABLE` 409, `LIMIT_EXCEEDED` 409, `LOCKED` 423,
`ACCOUNT_LOCKED` / `RATE_LIMITED` 429.

**Audit.** Every create / update / delete / approve / reject / reopen writes
`audit_logs`. Marked per endpoint with ✎.

**Never returned:** passwords, hashes, tokens other than the caller's own,
card / UPI / bank details.

**Legacy routes.** The existing routes (`/api/attendance`, `/api/ia-marks`,
`/api/students`, `/api/faculty`, `/api/hod/*`, …) keep working with their
current shapes for the existing frontend. Phase 3 puts them behind the new
access checks (BACKEND_PLAN §2.4) and the portal APIs below replace them
screen by screen.

## Dates and times

- `DATE` columns are plain `"YYYY-MM-DD"` strings (no time, no zone) on every
  route — parse them as local dates.
- `TIMESTAMPTZ` columns are ISO 8601 instants in UTC (`"2026-12-27T04:45:30.000Z"`).
- Send dates as `"YYYY-MM-DD"`.
