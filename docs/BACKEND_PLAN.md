# SVCE ERP — Backend Plan (Phase 2)

Status: **approved** (Phase 2). Phase 3 progress: A1 hotfix done; step 1 (auth and guards), step 2 (requests engine), A10, step 3 (student portal), A11, step 4 (CR), step 5 (parent), step 6 (faculty), step 7 (HOD), step 8 (lab), step 9 (fees, Razorpay test mode), step 10 (dean), step 11 (principal), step 12 (MD) and step 13 (admin) done — see `CHANGELOG_BACKEND.md`.
API reference per portal: [`docs/api/`](api/README.md).
Database it builds on: Phase 1B (`database/README.md` §L, `CHANGELOG_BACKEND.md`).

---

## 1. Login-path audit — "a valid password alone must never grant a role the user doesn't actively hold"

Every way to obtain or use a token was checked, by reading the code and by
calling the **running server** (bootstrapped on the restored backup, `erp_p1_backup`,
2026-12-22). Roles and statuses changed for the probes were restored afterwards.

### 1.1 Login paths that exist today

| Path | Who | Checks the role is actively held? |
|---|---|---|
| `POST /api/auth/admin/login` | admin | **Yes** since Phase 1B (`user_roles` admin / super_admin, active). |
| `POST /api/auth/login` (no `departmentCode`) | admin | Same function as above — yes. |
| `POST /api/auth/faculty/login` (no `departmentCode`) | faculty | Faculty row linked to an active `users` row — yes for *faculty*. |
| `POST /api/auth/faculty/login` + `departmentCode` (= HOD portal) | HOD | **No.** |
| `POST /api/hod/auth/login` (email) | HOD | **No.** |
| student, parent, lab technician, CR, dean, principal, MD | — | **No login exists.** These are built in Phase 3 on the design in §2, which makes the role check structural. |

### 1.2 Findings (all reproduced live)

| # | Finding | Evidence (HTTP status from the running server) | Severity |
|---|---|---|---|
| A1 | **`/api/export/*` has no authentication.** Anyone can download the full student, faculty and non-teaching-staff registers (names, phones, emails) as Excel. | `POST /api/export/students` with **no token** → `200`, a 7 KB `.xlsx`; `GET /api/export/students/preview` → `200` with student rows. | **Critical** |
| A2 | **Role claims are frozen in the token for 8 h.** Revoking a role does nothing until the token expires. | HOD token → HOD route `200`; HOD role revoked in `user_roles` (cache `is_hod` = false) → same token, same route `200`. Admin token after admin role revoked → `/api/admin-users` `200`. | **High** |
| A3 | **Deactivated accounts keep working** with an existing token. | Faculty set `INACTIVE` (`users.status = inactive`) → old token, `/api/attendance` `200`. | **High** |
| A4 | **HOD portals log in non-HODs.** | `POST /api/hod/auth/login` as a non-HOD faculty member → `200` + token. `POST /api/auth/faculty/login` with `departmentCode` as a non-HOD → `200`. (The HOD-only routes then refuse the token, so this is not yet a privilege gain — but the portal accepts a login for a role the user does not hold.) | Medium |
| A5 | **The HOD-email token works on every `authenticate`-only route.** It is a faculty-wide token with no role. | Non-HOD HOD-email token → `/api/students/list` `200`. | Medium |
| A6 | **Any faculty member can read any student.** `authenticate` only, no scope. | Non-HOD faculty → `/api/students/<any id>/profile` `200`, `/api/students/list` `200`. (Re-checked in step 1: `/api/analytics/overview` `200` is the faculty member's **own-class** overview — already scoped by role, not a leak.) | High (data scope) |
| A7 | `/api/ai-checker/extract` and `/api/dropdown/*` have no authentication. | `ai-checker` without token → `400` (reaches the handler); `dropdown/department` → `200`. Dropdown is master data (low); ai-checker lets anyone use server CPU for PDF parsing. | Low |
| A8 | `requireRole` / `requireHOD` / `requireAdmin` read only token claims; `requireAdmin` also accepts `role === 'admin'` from any token shape. | Code reading (`middleware/authenticate.js`). | Root cause of A2 |
| A10 | **`/uploads` is served without login** (found in step 1). Photos and faculty documents use random UUID names (not guessable); **meeting documents** are stored as `<timestamp>-<original name>`, so a URL can be guessed. | Code reading (`app.js` static `/uploads`, `meetingDocument.controller.js`). **Fixed** before step 3: only photos stay public; documents go through `/api/files/<kind>/:id` with access checks; new meeting / transfer uploads get random names (`docs/api/files.md`). Frontend change needed (see CHANGELOG). | Medium |
| A11 | **Meeting documents, minutes, action items and participants failed for every faculty / HOD session** (found in step 3): the controllers used `req.user.id`, which is the employee id for faculty sessions, as a `users.user_id` → 500 with the raw database error in the body. Action items also failed for everyone (insert missed a NOT NULL column; update named a column that does not exist). | Reproduced in a test. **Fixed** before step 4: session user id everywhere; action-item queries corrected; every 5xx answered with a generic body + request id, details only in the server log. | High |
| A9 | No lockout. `login_attempts` exists (z_017) but is unused; only an IP rate limit (50 / 15 min). Refresh tokens are never issued. | Code reading. | Medium |

**Recommendation:** A1 is a live data leak. I recommend fixing it **before**
Phase 3 starts as a one-line hotfix (`authenticate, requireAdmin` on the export
router) — it needs your go-ahead since Phase 2 is docs only. Everything else is
fixed structurally in Phase 3 step 1 (§2), with a regression test for each row
above.

---

## 2. Authentication and access design

### 2.1 One identity, many roles

- Every person who can log in has exactly one `users` row (z_017): faculty
  (`users.faculty_id`), students (`users.student_id`), lab technicians and other
  staff (`users.staff_id`), parents (`parents.user_id`), and pure accounts
  (admin, MD, principal, dean when not faculty).
- **Roles come only from active `user_roles` rows**, with their scope
  (department / section / academic year). The legacy columns (`faculty.is_hod`,
  `users.role_id`, …) are never used for a decision.
- A dean, principal or HOD who is also a faculty member uses the same login and
  holds several roles.

### 2.2 Login

`POST /api/auth/login { identifier, password, portal }`

1. Look up the `users` row by username (or email, or USN for students). Generic
   `401 INVALID_CREDENTIALS` for unknown user, wrong password, inactive account
   or locked account — no account enumeration.
2. Lockout: 5 failures per identifier → locked 15 min (`login_attempts`); the IP
   rate limit stays.
3. **Portal gate (the fix for the class of bug in §1):** after the password is
   verified, the user must hold an **active** role that opens the requested
   portal:

   | Portal | Active role required | Extra condition |
   |---|---|---|
   | `admin` | `admin` or `super_admin` | |
   | `md` | `md` | |
   | `principal` | `principal` | |
   | `dean` | `dean` | |
   | `hod` | `hod` (department scope) | |
   | `faculty` | `faculty` | linked faculty row `ACTIVE` |
   | `lab` | `lab_technician` | linked staff row active, ≥ 1 active lab assignment |
   | `student` | `student` | linked student `Enrolled` (or other allowed status) |
   | `parent` | `parent` | ≥ 1 linked child (`student_parents`) |

   CR is **not** a separate portal: CR features live in the student portal and
   are offered only while the student holds an active `cr` role.
   Failing the gate returns the same generic `401` (the password is never
   confirmed for a portal the user cannot open) and counts as a failed attempt.
4. Issue an **access token (15 min)** with only `{ sub: user_id, sid, portal }`
   and a **refresh token (7 days, httpOnly cookie or body for the app)** stored
   hashed in `refresh_tokens` with a `family_id`. Refresh rotates the token;
   reuse of a rotated token revokes the whole family.
5. `must_change_password` → the token only allows `/auth/change-password`,
   `/auth/me`, `/auth/logout` until the password is changed.

Legacy endpoints stay for the existing frontend and become thin wrappers:
`/auth/admin/login` → portal `admin`; `/auth/faculty/login` → portal `faculty`,
or `hod` when `departmentCode` is sent; `/hod/auth/login` → portal `hod`.
Their response shapes are unchanged (legacy fields are filled from the DB).

### 2.3 Every request re-checks the database (fixes A2, A3, A5, A8)

`authenticate` verifies the signature and then loads the **principal** from the
database in one indexed query:

```
principal = {
  userId, portal, status,                  // users.status must be 'active'
  faculty:  { facultyId, employeeId, departmentId } | null,
  student:  { libraryId, sectionId, departmentId } | null,
  staffId,  parentId,
  roles: [ { role, departmentId, sectionId, academicYear } ... ]   // active only
}
```

- Inactive user, revoked session or a role that no longer opens the token's
  portal → `401 SESSION_INVALID`. Revocation is effective on the next request.
- Legacy tokens (faculty `id` = employee_id, admin `id` = user_id, HOD-email
  `id` = faculty_id) are accepted during the transition: the middleware maps
  them to the `users` row and loads roles from the database, ignoring the
  claims. `req.user` keeps its legacy fields (`id`, `departmentCode`, `isHOD`,
  `roles`, `isAdmin`), now **computed from the database**, so existing
  controllers keep working unchanged.
- Cost: one query per request (≈ 1 ms on the indexed `user_roles`). No cache in
  Phase 3; a 30-second in-process cache can be added later without changing
  the API.

### 2.4 Access rules — deny by default

Every route declares an access rule; a route without one cannot start:

```js
router.get('/sections/:sectionId/attendance',
  access({ roles: ['hod'], scope: hodOfSection('sectionId') }),
  asyncHandler(controller.sectionAttendance));
```

- `access({ roles, scope })` — the principal must hold one of `roles`
  (active), and the scope resolver must confirm the target is inside that
  role's scope (e.g. the section's department = the HOD's department).
- A boot-time check walks the Express router stack and throws if any `/api`
  route has no `access(...)` (or an explicit `access.public()` for login /
  health). The same check runs as a test.
- **Wrong role → `403 FORBIDDEN`. Right role, target outside scope → `404
  NOT_FOUND`** (existence of other departments' records is not revealed).
- Legacy routers get a router-level rule in `routes/index.js` (e.g. faculty
  routers require `faculty` or `hod`; student / parent / lab tokens never reach
  them). Their per-class ownership checks stay.

### 2.5 Scope by role (the role table)

| Role | Sees / acts on | Never |
|---|---|---|
| **MD** | College **totals only**: intake vs filled, fee collected / outstanding, results pass %, placements — per year and per department / program. | Any name, USN, phone, email or single-student row. |
| **Principal** | Department summaries (attendance, CIE, eligibility, results, faculty load); fees college-wide incl. defaulter lists; requests escalated to principal (fees / administrative); lab escalations beyond HOD. | Editing marks or attendance. |
| **Dean** | Academics college-wide: attendance, IA / CIE, approval-workflow status per department and section, eligibility, results; requests escalated to dean (academic). | Fees beyond eligibility clearance, staff admin. |
| **HOD** | Their department — the **section's** department: sections, classes, faculty, IA / attendance approval, CR and class-teacher appointment, timetable, department requests, lab escalations, department fees status. | Other departments. |
| **Faculty** | Own classes (attendance, IA, assignments); as **class teacher** their section (subject approvals, CR appointment, section requests); as **mentor** their mentees; as **lab in-charge** their labs (technician issues and requests). | Students outside their classes / section / mentees. |
| **Lab technician** | Labs they are assigned to: equipment, bookings (read), issues and consumable requests — routed to the lab's **faculty in-charge**. | Student academic data. |
| **CR** | Student portal + requests on behalf of their section, class announcements, section timetable. | Other students' marks or attendance. |
| **Student** | Own profile, timetable, attendance, IA / CIE (approved values marked as final), assignments, fees and payments, requests, results, eligibility. | Anyone else. |
| **Parent** | Linked children only (`student_parents`): the student's read-only view plus fees payment and parent requests. | Unlinked students. |
| **Admin** | Accounts, role assignment (HOD, dean, principal, MD, class teacher), master data, imports, settings, audit log. | — |

### 2.6 Service accounts (exam module)

`/api/integration/exam/*` uses an API key (`X-Integration-Key`), stored hashed
in a new `integration_clients` table (step 14 migration) with allowed scopes
(`exam_feed:read`, `exam_results:write`). It reads `exam_feed` views and writes
results only through `withExamResultsWriter('exam_module', …)`.

---

## 3. Conventions

### 3.1 Response envelope

```json
{ "success": true,  "data": { }, "meta": { "page": 1, "pageSize": 20, "total": 134 } }
{ "success": false, "error": { "code": "LOCKED", "message": "IA marks of class 3 are locked …", "details": null } }
```

- `meta` only on lists. `page` starts at 1; `pageSize` default 20, max 100.
- New routes use the envelope from day one. Legacy routes keep their shapes
  until their portal step rewrites them (listed per portal in `docs/api`).
- **Dashboards: one request per screen.** `GET /api/<portal>/dashboard` returns
  every card, chart series and "needs attention" list of the landing screen in
  one object with flat, display-ready fields (numbers already rounded, labels
  already formatted, percentages 0–100 with one decimal). No N+1 calls from the
  frontend.
- Dates `YYYY-MM-DD`, timestamps ISO-8601 UTC, money as strings with two
  decimals (`"12500.00"`) plus `currency: "INR"`.

### 3.2 Error codes

| HTTP | `error.code` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | express-validator; `details` = field errors |
| 400 | `INVALID_VALUE` | DB `EVAL1` |
| 401 | `INVALID_CREDENTIALS`, `SESSION_INVALID`, `TOKEN_EXPIRED` | |
| 403 | `FORBIDDEN`, `NOT_PERMITTED` (DB `EPR03`), `PASSWORD_CHANGE_REQUIRED` | |
| 404 | `NOT_FOUND` | missing or outside scope |
| 409 | `DUPLICATE`, `WORKFLOW_STEP_NOT_ALLOWED` (`EWF01`), `FINANCIAL_RECORD_IMMUTABLE` (`EFN01`), `LIMIT_EXCEEDED` (`ELIM1`), `REFERENCE_CONFLICT` | |
| 423 | `LOCKED` | DB `EL423` |
| 429 | `RATE_LIMITED`, `ACCOUNT_LOCKED` | |
| 500 | `INTERNAL` | generic message + `error.requestId` (also the `X-Request-Id` header); never SQL, driver text, stack or secrets — enforced for every route, including handlers that answer 500 themselves |

### 3.3 Layers

Route (validation + `access`) → Controller (HTTP only) → Service (rules,
transactions, audit, notifications) → Repository (parameterised SQL only).
Existing `asyncHandler`, `ApiError`, response helpers, express-validator and
Winston logger are reused. Services that change data run in one transaction
and set `erp.actor_user_id` so DB history rows carry the actor.

### 3.4 Audit and notifications

- `audit_logs` row for every create / update / delete / approve / reject /
  reopen / role change / login success and failure (no secrets: passwords,
  hashes, tokens and payment instrument details are never logged or returned).
- Workflow steps already notify in the DB (z_022). Other services insert into
  `notifications` (z_031 adds `category`, `entity_type`, `entity_id` for
  deep links).

### 3.5 Database changes expected in Phase 3

New migrations only, numbered in build order (`z_030_auth_sessions` in step 1;
integration clients, notification links, the provisional-marks setting (Q4) and
portal additions follow in their steps, each listed in the step's commit).

---

## 4. Phase 3 — build order (one commit per step, tests in every step)

| Step | Scope | Main tests |
|---|---|---|
| 1 | **Auth and guards** (§2): unified login with portal gate, refresh rotation, lockout, change-password, `authenticate` loading the principal from DB, `access()` + boot-time coverage check, legacy wrappers, router-level rules on legacy routers, fix A1 / A7. | Every row of §1.2 as a regression test; portal × role login matrix (valid password + role not held → 401 for all 9 portals); revoked role / inactive user rejected on the next request; route-coverage test. |
| 2 | **Requests engine**: create (any login, CR on behalf, parent about child), routing from `request_routes`, approve / reject / forward, escalation job (`escalate_after`), notifications, history. | Routing per requester kind × category; MD never in chain; escalation timing; scope of approver lists. |
| 3 | **Student portal** | Own data only; IA shown as provisional until HOD-approved. |
| 4 | **CR** (inside student portal) | Only active CRs; on-behalf requests for own section only. |
| 5 | **Parent portal** + parent accounts | Linked children only; unlinking revokes access immediately. |
| 6 | **Faculty portal** (own classes, class teacher, mentor, lab in-charge, IA / attendance submit) | Own-class rule; 423 after submission; class-teacher actions only for own section. |
| 7 | **HOD portal** (department; approvals; CR / class-teacher appointment) | Section's department rule (ECE teacher teaching CSE → CSE HOD). |
| 8 | **Lab portal** (technician) + lab in-charge actions | Technician sees assigned labs only; issues reach the in-charge, escalation to HOD. |
| 9 | **Fees + Razorpay test mode** (demands, order, verify, webhook, receipts, refunds) | Signature verification; idempotent webhook; no card / UPI data stored or returned; ledger guards surface as 409. |
| 10 | **Dean portal** | College-wide academics, no fee detail. |
| 11 | **Principal portal** | Department summaries, fees, escalated requests. |
| 12 | **MD portal** | Totals only — a test asserts no personal field appears in any MD response. |
| 13 | **Admin** (accounts, role assignment incl. HOD / dean / principal / MD, master data, imports, audit) | Exclusive roles (second dean → 409); role change takes effect on next request. |
| 14 | **Exam integration** (`exam_feed` read API, results import) | API-key scope; only approved IA / finalised attendance; results written with `source = exam_module`. |

Every step: route-level access tests (allowed role → 2xx, other roles → 403,
out-of-scope target → 404), `npm run test:unit`, `npm run test:db` on a fresh
and on the restored backup database, and a bootstrap run.

Phase 4 (unchanged): seed `database/seed_phase1_test_data.sql`, Postman
collection, docs, `CHANGELOG_BACKEND.md`, final report.

---

## 5. Decisions (approved)

| # | Question | Decision |
|---|---|---|
| Q1 | Hotfix A1 (unauthenticated export) now, before Phase 3? | **Approved:** fixed in `af5526f`; A2–A7 fixed in step 1, each with a regression test. |
| Q2 | Login identifiers? | **Approved:** students by USN, falling back to library_id while the USN is empty; parents by phone (primary) or e-mail. Staff by username or e-mail. |
| Q3 | Who sees named fee defaulters? | **Approved:** principal college-wide; HOD own department only; dean no fee data; MD totals only. |
| Q4 | Provisional IA marks before HOD approval? | **Approved: no.** Students and parents see IA, CIE and eligibility only after HOD approval ("Pending" before). An `academic_settings` switch (default off) allows provisional display later. |
| Q5 | Token lifetimes? | **Approved:** 15-minute access, 7-day rotating refresh (httpOnly cookie on web, body on app). Legacy login endpoints keep `JWT_EXPIRES_IN` until the frontends call `/auth/refresh`; their sessions are still re-checked on every request and revocable. |
| Q6 | Request escalation? | **Approved:** automatic after 3 days (configurable per route); resolved / withdrawn requests skipped; "escalate now" only for the requester and only after 24 hours; old and new approver notified; the job must never double-run. |
