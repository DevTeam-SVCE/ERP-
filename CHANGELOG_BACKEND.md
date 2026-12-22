# Backend / Database Changelog

## Phase 3 — backend build

Plan and API reference: `docs/BACKEND_PLAN.md`, `docs/api/`. Decisions Q1–Q6
approved with the plan (recorded in BACKEND_PLAN §5).

### Hotfix before step 1 — A1 (commit `af5526f`)

- `/api/export/*` had no authentication (anyone could download the student,
  faculty and staff registers). Now `authenticate + requireAdmin`.

### Step 1 — auth and access guards (`z_030_auth_sessions`)

Fixes A2–A9 from the login-path audit (BACKEND_PLAN §1); each has a
regression test in `tests/db/securityRegressions.test.js`.

- **One credential check for every portal** (`services/authService.js`,
  `services/portalGate.js`): password + an **active** role that opens the
  portal (admin, md, principal, dean, hod, faculty, lab, student, parent).
  Extra gates: faculty / HOD record ACTIVE, lab technician with an active lab
  assignment, student Enrolled or On Leave, parent with a linked child. Any
  failure → the same `401 INVALID_CREDENTIALS`. Identifiers (Q2): students by
  USN, or library_id while the USN is empty; parents by phone (any format,
  last 10 digits) or e-mail; everyone else by username or e-mail.
- **Lockout** (A9): 5 failures per identifier in 15 minutes → locked 15
  minutes (`login_attempts`, `429 ACCOUNT_LOCKED`). Per-IP limit now
  `AUTH_RATE_LIMIT_MAX`, also on `/auth/refresh`.
- **Sessions** (Q5): `POST /api/auth/login {portal, identifier, password,
  client}` → 15-minute access token `{sub, sid, portal}` + 7-day refresh token
  (httpOnly cookie on `/api/auth` for web, body for app), stored hashed in
  `refresh_tokens`, rotated on every refresh; reuse of a rotated token revokes
  the whole session. New: `/auth/refresh`, `/auth/switch-portal`,
  `/auth/change-password`; `/auth/logout` now ends the session server-side.
- **Every request re-checks the database** (A2, A3, A5, A8): `authenticate`
  loads account status, session and active roles in one query; a revoked
  role, deactivated account or logged-out session fails on the next request.
  `req.user` keeps its legacy fields but is computed from the database;
  `requireHOD` / `requireAdmin` therefore no longer trust token claims. Admin
  roles count only on an admin-portal session.
- **Forced password change:** `users.must_change_password` blocks every route
  except `/auth/me`, `/auth/change-password`, `/auth/logout`
  (`403 PASSWORD_CHANGE_REQUIRED`). Policy: 8–100 chars, a letter and a digit,
  not the username, not the current password. Changing it ends the user's other
  sessions.
- **Legacy logins** (`/auth/admin/login`, `/auth/faculty/login`, `/auth/login`
  without `portal`, `/hod/auth/login`) keep their response shapes and the
  `JWT_EXPIRES_IN` lifetime (the current frontends do not refresh yet), but go
  through the same check and open a revocable session. The HOD portal (with
  `departmentCode`, or by e-mail) now requires an active HOD of that
  department (A4).
- **Deny by default** (`middleware/access.js`): every `/api` mount and route
  names an `access({ roles, scope })` rule or `access.public()`; the app
  refuses to start if any route has none. Wrong role → 403, outside scope →
  404. Legacy routers: staff routers need `faculty` or an admin role (students,
  parents, lab technicians, pure MD / principal / dean accounts are refused);
  admin registries need an admin session; `/dropdown` and `/ai-checker` now
  need a session (A7).
- **Student data scope** (A6): `/students/list`, `/students`, `/students/:id`
  admin only; `/students/search` and the semester/section structure HOD or
  admin; `/students/:id/profile` admin, dean, principal, or staff who teach the
  section, are its class teacher, its department's HOD or the student's mentor
  (otherwise 404); `/students/by-section` returns only visible sections.
  (Re-check of the audit: `/analytics/overview` was already scoped by role —
  a faculty member gets their own classes — so it needed no change.)
- **No secrets echoed:** validation errors no longer return the value of
  password / token fields. Auth audit rows (`LOGIN_SUCCESS`, `LOGIN_FAILED`,
  `LOGIN_LOCKED`, `LOGOUT`, `PASSWORD_CHANGED`, `PORTAL_SWITCH`,
  `REFRESH_TOKEN_REUSED`) never contain a password, hash or token.
- **Errors** now always carry `error.code` (BACKEND_PLAN §3.2); `ApiError`
  takes an optional code.
- `.env.example`: `AUTH_ACCESS_TTL`, `AUTH_REFRESH_TTL_DAYS`,
  `AUTH_MAX_FAILED_LOGINS`, `AUTH_LOCK_MINUTES`, `AUTH_RATE_LIMIT_MAX`.

Tests: `tests/db/securityRegressions.test.js` (A1–A9, portal × account login
matrix, route coverage incl. a negative check), `tests/db/authSessions.test.js`
(refresh rotation and reuse, logout, forced password change, identifiers,
`/auth/me`, portal switching, no secrets). Mutation checks: removing the
per-request role check, the session check, the status check, the parent child
check or the student scope each makes tests fail.

### Step 2 — requests engine (`z_031_requests_engine`)

- `/api/requests`: types, raise, mine, inbox, detail, decision
  (approve / reject / forward), withdraw, escalate — new response envelope
  (`docs/api/requests.md`).
- Routing from `request_routes`: student / CR / parent → class teacher →
  HOD → dean (academic) or principal (fees, administrative); faculty → HOD →
  dean / principal; lab technician → lab in-charge → HOD → dean / principal.
  MD never routes (database CHECK). Levels without an active approver, or
  whose only approver is the requester, are recorded as `skipped`.
- `request_types.decision_level`: approval at that level decides; lower
  levels recommend and move the request up. Defaults: 1 for most types, 2 for
  NOC / Transfer, 3 for Fee Waiver / Scholarship.
- CR may raise for their own section only; class teachers for their section;
  parents only about a linked child (and see the child's own requests).
- Visibility: requester, linked parent, past deciders and approvers of levels
  the request reached; approvers of later levels cannot see it (404).
- Escalation (Q6): job every `REQUEST_ESCALATION_INTERVAL_MINUTES` (10);
  overdue open requests move up one level, the old and new approvers and the
  requester are notified; closed / withdrawn requests are skipped; at the top
  the timer stops. A session advisory lock admits one runner and rows are
  re-checked under `FOR UPDATE SKIP LOCKED`, so it never double-escalates.
  "Escalate now": requester only, 24 h after reaching the current level.
- Audit row for every step; notifications carry `category / entity_type /
  entity_id` (new columns) for deep links.
- `config/db.withTransaction(fn, { actorUserId })` helper.
- z_031: `request_types.decision_level`; `request_approvals` statuses
  forwarded / escalated / skipped / withdrawn (approver optional for system
  steps); `requests.current_scope_rule`, FK on `current_lab_id`;
  notification link columns; indexes.

Tests: `tests/db/requests.test.js` (19 cases: routing per requester kind,
scope, decision levels, reject / forward / withdraw, CR, parent, faculty
self-skip, lab in-charge, MD rule, escalation once / never for closed / top
level / lock against a second runner, escalate-now 24 h rule, notifications,
audit). Mutation checks: section scope in the inbox, the job lock, the
status filter, self-approval, the decision level and the 24 h rule are each
caught.

### Hotfix after step 2 — A10: uploaded files no longer public

- `/uploads` now serves **staff photos only** (random names, images,
  `nosniff`). Any other `/uploads/...` path → 404.
- New `GET /api/files/faculty-documents/:id` (owner, HOD of the owner's
  department, admin), `/api/files/meeting-documents/:id` (creator,
  participants, admin, meeting's department — same rule as the list),
  `/api/files/transfers/:id` (admin). Not allowed → 404. Stored paths are
  resolved inside the upload folder only. `docs/api/files.md`.
- New meeting uploads are named `mtg_<uuid>`; transfer uploads go to
  `uploads/transfers/trf_<uuid>`. Meeting document delete now removes the
  file (it looked in the wrong folder before).
- Lists return the link: `downloadUrl` (faculty documents), `download_url`
  (meeting documents), `documentDownloadUrl` (transfers).
- Checked every other upload type: assignments, submissions, fee receipts,
  achievements, placements and request attachments have no upload endpoint
  (link columns only), so nothing is on disk for them.

**Frontend change needed** (not made — `unified-frontend/` is out of scope):

1. `components/faculty/ui/DocumentUpload.tsx:96` and
   `screens/hod/FacultyProfile.tsx:648`: open `doc.downloadUrl` instead of
   `resolveFileUrl(doc.filePath)`.
2. Meeting documents (`services/meeting.service.ts`): open
   `doc.download_url` instead of `file_path`.
3. Transfer screens: open `documentDownloadUrl` instead of `documentUrl`.
4. These routes need the login: fetch with the `Authorization` header and
   show the result from a blob (web: `URL.createObjectURL`; app:
   `expo-file-system` `downloadAsync(url, path, { headers })` and open it).
   A plain `<a href>` / `window.open` works on web only while the `token`
   cookie is set (legacy web logins). The iframe document viewer should load
   the blob URL.
5. Photos (`resolveFileUrl(photoUrl)` in avatars) need no change.

Tests: `tests/db/files.test.js` (7 cases: static lockdown incl. traversal,
faculty / meeting / transfer access matrix, HOD of another department,
path escape, upload → download for faculty and meeting documents, random
meeting names). Mutation checks: serving all of `/uploads`, any-HOD access,
no path containment and no meeting check are each caught.

### Requests: who decides is configurable (`z_032_request_decision_rules`)

- `request_decision_rules`: request type × requester kind (or any) × length
  in days (or any) → decision role. Most specific rule wins; a role not in
  the chain means the top of the chain; no rule → first level. Resolved once
  when a request is raised (`requests.decides_at_level / decides_at_role`,
  `decidesAt` in the API), so edits affect new requests only.
- Defaults: student leave ≤ 2 days → class teacher, longer → HOD; Attendance
  Condonation, Re-test, Subject Change, Transfer (inter-section /
  department) → dean; Transfer Certificate → principal; NOC → HOD; Fee
  Waiver, Scholarship → principal; others → first level. Seeded once per
  type; admin edits survive re-runs.
- New types: Attendance Condonation, Re-test, Subject Change, Transfer
  Certificate. Leave and Duty Leave require dates (`requiresDates`).
- `GET /requests/types` lists each type's rules for the caller.
- Tests: 10 more cases in `tests/db/requests.test.js` (each default, leave
  length bands, dates required, TC end to end, rule edit vs. requests in
  flight, role missing from chain, z_032 re-run keeps edits, MD refused);
  mutation checks on length bands, missing-role fallback, stored decision
  point and required dates.

### Step 3 — student portal (`z_033_student_portal`)

- `/api/student`: dashboard (one call), profile, timetable, attendance
  (per subject; `?subjectCode=` per-period log), marks, assignments,
  published results, eligibility, announcements, notifications + mark read
  (`docs/api/student.md`).
- Access: role `student` on a student-portal session only (a student role on
  another portal's session → 403); the student is always the session's own
  record — ids in the URL / body are ignored.
- Q4: IA, assignment marks and CIE appear only after HOD approval (status
  `Pending`, numbers `null`, also inside eligibility).
  `academic_settings.show_provisional_marks` (z_033, default off) shows them
  as `Provisional`. Eligibility is always the official `exam_feed` result.
- Attendance live per period with thresholds from `academic_settings`;
  frozen numbers and `finalised: true` after HOD approval.
- Announcements: own section, department and college; active, not expired;
  author shown as faculty name or "College office" (no usernames).
- Notifications: own only; mark-read touches only the caller's rows and
  writes one audit row (`NOTIFICATIONS_READ`).
- `COLLEGE_TIMEZONE` (default Asia/Kolkata) for "today".
- Service functions take a library_id so the parent portal (step 5) reuses
  them for a linked child.

Tests: `tests/db/studentPortal.test.js` (11 cases: portal / role matrix,
student role on another portal, own record only, Q4 pending / provisional /
final incl. eligibility and assignments, attendance live → finalised and
per-period log, other section's subject 404, dashboard, announcement scope,
notifications, status change) and `tests/unit/studentPortalRules.test.js`.
Mutation checks: approval gate, CIE in eligibility, assignment marks gate,
portal check, announcement scope, unpublished results, mark-read scope and
finalised attendance are each caught.

### Hotfix after step 3 — A11: meetings for faculty / HOD; no raw errors to clients

- Meeting documents, minutes, action items and participants use the
  session's `users.user_id` (faculty / HOD sessions sent the employee id →
  500 for every faculty call). Admin check uses `isAdmin`; the
  same-department rule needs a department on both sides.
- Action items: insert sets `updated_by_user_id` (NOT NULL); update writes
  the existing `completion_notes` (there is no `progress_notes` column) and
  `completed_at` (given date or now). Both failed for every user before.
- Every request gets an id (`X-Request-Id`, kept when a well-formed one is
  sent). Every 5xx response is the same generic body with `error.requestId`
  — from the error handler and, via a `res.json` safety net, from older
  controllers that answer `500 { message: err.message }` themselves. Details
  go to the server log with the request id. No stack in any response (also
  not in development). Malformed JSON → 400 "Malformed JSON body".
- Role bulk update reports database business rules as before and anything
  else as "This role could not be changed." (logged).

Tests: `tests/db/meetingsA11.test.js` (9 cases: documents, minutes, action
items and participants as HOD creator / faculty participant / outsider;
forced database errors through the error handler and through a legacy
controller — generic body, request id in header and body, details logged;
malformed JSON). Mutation checks: safety net off, handler echoing the error,
employee id instead of user id — each caught.

### Follow-ups to step 3 (`z_034_branch_change_and_assignment_marks`)

- Transfer split: **Section Change** (same department → HOD decides) and
  **Branch Change** (class teacher → HOD → dean recommend, principal
  decides). Both are rule-table rows; Branch Change has its own chain in the
  new `request_type_routes` (a type's chain replaces the category chain for
  that requester kind). Transfer is deactivated once; Transfer Certificate
  unchanged.
- Assignments: each graded assignment's marks and remarks are shown at once
  (`academic_settings.show_graded_assignment_marks`, default on); the scaled
  component, CIE and eligibility still wait for HOD approval.
- Tests: branch change end to end (principal cannot see it before level 4;
  dean's approval is a recommendation), old Transfer not offered, default
  rules, assignment marks with the setting on / off; mutation checks on the
  type chain and the setting.

### Step 4 — CR features (`z_035_cr_portal`)

- `/api/cr`: dashboard (section facts, section request counts and recent,
  today's section timetable, section announcements), section requests list,
  raise a class request, timetable, section announcements
  (`docs/api/cr.md`).
- Access: active `cr` role for the student's current section on a
  student-portal session, re-checked every request (revoked or moved → 403).
  The section always comes from the role; a section id in the body is
  ignored.
- Only types with `request_types.allows_section_requests` (z_035; Class
  Request) can be raised for the section — enforced in the requests engine,
  so `POST /requests` follows the same rule.
- Both CRs of a section see the section's requests (`GET /requests/:id`
  now also allows an active CR of the request's section); only the
  requester withdraws.
- No other student's marks, attendance or contact details in any CR response.

Tests: `tests/db/crPortal.test.js` (9 cases: role / portal matrix, own
section only, section request types, co-CR visibility, classmate and other
section's CR denied, dashboard without other students' data, section-only
announcements, revocation and section move take effect next call).
Mutation checks: any-section CR role, body section honoured, CR seeing any
section's requests, missing type flag — each caught.

### Step 5 — parent portal

- `/api/parent`: dashboard (every linked child: attendance, CIE, fees,
  eligibility, open requests, recent announcements; masked parent phone),
  per-child summary / attendance / marks / results / eligibility, and the
  parent's own notifications (`docs/api/parent.md`). Fees endpoints come with
  step 9; requests about a child already use `POST /requests`.
- Access: role `parent` on a parent-portal session; `:studentId` must be
  linked in `student_parents` and Enrolled / On Leave, re-checked on every
  request (404 otherwise). Unlinking, the child leaving, or the parent going
  inactive take effect on the next call; no linked child left → session ends.
- The child views reuse the student-portal service: same Q4 gate, published
  results only, no CR data, no staff contact details. No migration.

Tests: `tests/db/parentPortal.test.js` (9 cases: portal matrix incl. the
parent's own account on another portal, masked phone and no contact leaks,
linked child vs other parent's child vs unknown id on every child endpoint,
Q4 gate, requests about the child, child who left, unlinking, inactive
parent). Mutation checks: any parent's child, left children visible, missing
portal check, CR flag in the summary — each caught.

### Step 6 — faculty portal (own classes, class teacher, mentor, lab in-charge)

- `/api/faculty-portal` (`docs/api/faculty.md`): dashboard; own classes
  (roster, attendance per day and period, IA marks, assignments and grading,
  submit to the class teacher); class teacher (section overview, return a
  subject with remarks, forward to the HOD, set CRs, section students);
  mentor (mentees, detail, meetings, risk records); lab in-charge (labs with
  open issues and pending consumables, issue status, escalate to HOD,
  consumable decisions).
- Access: role `faculty` on a faculty or HOD session; `class_teacher` /
  `mentor` for those groups. Objects are scoped to the logged-in faculty
  member (own class, own active class-teacher section, own active mentee,
  lab in-charge) — anything else 404. The workflow steps call the database
  functions (`fn_wf_submit_class`, `fn_wf_return_class`,
  `fn_wf_forward_section`), so locks (423), state checks (409) and mark
  ranges stay enforced in the database too.
- Attendance: every enrolled student exactly once, same records for each
  period sent, no future dates, upsert per (student, class, date, period).
  IA: only the tests sent change. CRs: the class teacher sends the full list;
  revoked and appointed students are notified.
- Notifications to the subject teacher, HOD, lab technician and students as
  each action happens; every change audited.
- A class teacher of several sections must send `sectionId` on every
  class-teacher endpoint: otherwise `400 SECTION_REQUIRED` with the list of
  their sections in `error.details.sections`. Dashboard `classTeacher` is a
  list of per-section summaries.
- Fix: the class-teacher student list now uses the student portal's
  attendance bands (≥ minimum OK, ≥ warning Warning, ≥ condonation
  Condonation, else Shortage); it had the minimum and warning levels swapped.
- `requestRepository.inboxCount` (pending approvals on dashboards).
- New `docs/FRONTEND_CHANGES.md`: one checklist of every frontend change so
  far, grouped by portal with the API used; updated after each step.
- No migration.

Tests: `tests/db/facultyPortal.test.js` (13 cases: session matrix incl. HOD
and dean sessions, own-class 404s for the class teacher and another
department's teacher, attendance completeness / foreign student / future
date / upsert, IA range and partial update, 409 on missing marks,
assignments, 423 after submission, return with remarks then resubmit,
forward and HOD notification, CR limit / foreign student / revoke, section
students, mentor scope with a mentee of another mentor, risk resolution
notes, lab scope / status / escalation to the HOD / consumables / 409 on
re-decision, class-teacher dashboard and removal). Mutation checks — any
class, section parameter ignored, return without section check, any mentee,
any lab issue, any consumable request, partial attendance, future date,
missing portal check, re-deciding a consumable, CR list truncated — each
caught.

### Step 7 — HOD portal

- `/api/hod-portal` (`docs/api/hod.md`): dashboard (counts, attendance,
  CIE, approvals, requests pending / overdue, escalated lab issues, fees,
  eligibility); sections and section detail; approvals (list, full review,
  approve / return, reopen) through `fn_wf_hod_decide` / `fn_wf_reopen`;
  department faculty; appointments (class teacher, CRs, coordinator roles);
  department timetable with section and teacher clash checks; fees summary
  and named defaulters (Q3); labs and escalated issues.
- Access: role `hod` on a HOD-portal session; scope = the department
  (sections.department_id, faculty.department_id,
  laboratories.department_id), anything else 404. A HOD of several
  departments must send `departmentId` (`400 DEPARTMENT_REQUIRED`).
- CR setting is shared with the class teacher (`setSectionCrs`);
  `requestRepository.inboxCounts` gives pending and overdue counts.
- Notifications on every change (class teachers old and new, coordinator,
  lab reporter and in-charge); every change audited. No migration.

Tests: `tests/db/hodPortal.test.js` (11 cases: session matrix incl. the
HOD's own faculty session, department boundary both ways for a teacher from
another department, review / return / approve / lock / student sees Final /
reopen, attendance review, class teacher appointment and role hand-over, CR
limit, coordinator roles, timetable clashes and department-only slots, named
defaulters per department, escalated lab issues, two-department HOD).
Mutation checks: any section, approvals of all departments, any faculty,
any class / slot in the timetable, no teacher clash, college-wide
defaulters, any lab issue, defaulting a multi-department HOD, any
departmentId, missing portal check — each caught. Deciding a section that
is not waiting is also refused by the database function (409), so removing
the service check changes nothing.

### Step 8 — lab technician portal

- `/api/lab` (`docs/api/lab.md`): dashboard (per lab: equipment counts, open
  issues, low stock, maintenance due, today's bookings); lab detail;
  equipment register / update (condemned is final); maintenance logs (with
  an optional equipment status change); issue reports; stock counts;
  consumable requests with cancel and fulfil (fulfil adds to stock);
  read-only bookings.
- Access: role `lab_technician` on a lab-portal session; scope = labs with an
  active, unexpired assignment, re-checked every request (404 otherwise).
- Issues go to the in-charge, or straight to the HOD when the lab has none
  (existing trigger); the receiver is notified. Consumable requests need an
  in-charge (`409 NO_LAB_INCHARGE`); the in-charge decides in the faculty
  portal and is notified. Every change audited. No migration.

Tests: `tests/db/labPortal.test.js` (9 cases: session matrix incl. the
technician's dean session, assigned labs only vs a lab with another
technician, equipment and maintenance, condemned is final, issue routing to
in-charge / HOD with notifications, stock and the full request cycle with the
in-charge's approval, request of another lab, bookings, staff request in the
in-charge's inbox, ended assignment). Mutation checks: any lab, expired
assignment, equipment / request of another lab, reviving condemned
equipment, fulfilling an unapproved request, request without an in-charge,
stock not added, missing portal check, HOD not notified — each caught.

`DATE` serialisation: approved and fixed in the next entry.

### Dates: `DATE` columns as `"YYYY-MM-DD"` (all routes)

- `config/db.js` sets the `pg` type parsers for `DATE` (1082) to return the
  stored text and `DATE[]` (1182) to the `text[]` parser. Before, a `DATE`
  was a local-midnight `Date` that serialised in UTC as the previous day in
  IST (`2026-12-26T18:30:00.000Z` for 27 Dec). `TIMESTAMPTZ` is unchanged.
- Call sites that relied on a `Date` were fixed: meeting action items
  `due_date` (`.toISOString()` would now fail — and gave the previous day
  before), admin faculty / non-teaching staff `joiningDate` (same), transfer
  export `formatDate` (parses `YYYY-MM-DD` as a local date). Other uses
  already handled strings.
- `docs/FRONTEND_CHANGES.md` → "All portals – dates": every frontend place
  that parses or formats these fields, with the change needed.
- Tests: `tests/db/dateTypes.test.js` — driver (`DATE`, `DATE[]`, `NULL`,
  `TIMESTAMPTZ` keeps time and zone) and API (`dueDate` exactly
  `"2026-12-27"` on the faculty and student portals, `createdAt` a full ISO
  timestamp); fails without the parser. The lab test's workaround removed.

### Step 9 — fees and Razorpay (test mode only)

- `/api/fees` (`docs/api/fees.md`): student statement (`/fees/me`), parent
  statement per linked child (`/parent/children/:studentId/fees`), online
  orders and checkout verification, receipts; admin fee structures, demand
  generation (Enrolled students of the line's program / department /
  semester; idempotent), offline payments with allocation, adjustments,
  refunds (online through Razorpay), collection report.
- Razorpay client (`services/payments/razorpay.js`, plain `fetch`, no new
  dependency): **test mode only** — `PAYMENTS_MODE=test` and an
  `rzp_test_…` key, otherwise 503 `PAYMENTS_UNAVAILABLE`. Checkout and
  webhook signatures are HMAC-SHA256, compared in constant time.
- Webhook `POST /api/fees/webhooks/razorpay` (public, signature over the raw
  body, kept by the JSON parser for that path only): unsigned events are never
  stored; stored payloads keep ids, amounts and statuses only; one row per
  event id (replays are no-ops); `payment.captured` / `order.paid` complete
  the order when the amount matches; refund events settle refunds.
- Completion is idempotent (checkout or webhook, whichever is first):
  allocations capped at what is still owed (excess reported as
  `unallocated` on the receipt, for a refund), frozen receipt, student and
  parents notified, audited. No card / UPI / bank data stored or returned;
  gateway ids shortened in responses.
- `z_036_fee_orders`: `fee_order_lines`, `fee_receipt_seq`.
- `.env.example`: `PAYMENTS_MODE`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`,
  `RAZORPAY_WEBHOOK_SECRET`.
- Error handler: an `ApiError` marked `expose` (gateway 502 / 503 written
  by us) keeps its message and code; every other 5xx stays generic (A11).

Tests: `tests/db/fees.test.js` (11 cases, fake Razorpay transport, real
HMACs), `tests/unit/feeRules.test.js` (money in paise, short references,
payload sanitising, signatures, test mode). 30 mutation checks (who may pay
for whom, signatures, sanitising, amount match, idempotency, outstanding cap,
replay, receipt access, offline rules, refund demand, test-mode checks, route
rules, Enrolled-only demands) — each caught.

### Step 9 follow-up — order expiry, reconciliation, academic-year check

- **Order expiry** (`PAYMENTS_ORDER_TTL_HOURS`, default 24): orders return
  `expiresAt`; an expired order cannot be paid (409 `ORDER_EXPIRED`; a new
  order is priced at what is owed then). Razorpay is asked before an order
  is expired: captured → completed, authorised → left pending (409
  `PAYMENT_PROCESSING` at checkout). Money reaching an already-expired order
  is not applied: audit `FEE_LATE_PAYMENT` once, admins and payer notified.
- **Reconciliation job** (`PAYMENTS_RECONCILE_INTERVAL_MINUTES`, default
  10, 0 = off; started / stopped in `server.js`): orders pending 15+
  minutes are completed or expired after asking Razorpay
  (`GET /orders/:id/payments`); advisory lock (one runner) + `FOR UPDATE
  SKIP LOCKED` per order; idle while online payment is off. Signature
  verification unchanged.
- **Data-quality check** `npm run check:academic-year` (read-only,
  `repositories/dataQualityRepository.js`): students whose `academic_year`
  is not `YYYY-YY`, with the proposed value. Proposal (NOT applied):
  `database/proposals/normalise_student_academic_year.sql`.
- Tests: fees.test.js now 14 cases (expiry, late payment, captured-in-time,
  reconciliation: completes / expires / leaves in-flight, too-young and
  failing orders; second runner refused; idle when off),
  dataQuality.test.js; 11 more mutation checks, each caught.

### Step 10 — dean portal

- `/api/dean` (`docs/api/dean.md`): dashboard (college and per-department
  attendance, below-minimum counts, IA / attendance approvals, CIE progress,
  academic eligibility, last pass %, workflow bottlenecks with who / how
  long, request counts); department and section academics; workflows
  (filters); eligibility (counts + list); results pass % (published only,
  latest attempt).
- Dean-portal sessions only; read-only; college-wide.
- **No fee data (Q3):** eligibility on an academic basis — fee reasons
  removed and the result recomputed without them; no amounts anywhere; no
  fee API. Per-student marks are approved CIE only.
- No migration. Tests: `tests/db/deanPortal.test.js` (7 cases, including a
  student blocked only by fees who shows as Eligible to the dean while
  exam_feed says Not Eligible, and a no-fee-words check on every response).
  Mutation checks: portal check, fee reason shown, raw result, unapproved
  CIE, unpublished results, status filter, threshold — each caught.

### Step 11 — principal portal

- `/api/principal` (`docs/api/principal.md`): dashboard (college counts;
  per department attendance, CIE, official eligibility, pass %, fees
  outstanding / overdue, open requests; fees by head; requests waiting on
  the principal; lab escalations; placements), departments list and detail,
  fees report (group by department / program / head, department filter),
  named defaulters college-wide (Q3), lab issues the HOD has not settled
  (3+ days or no HOD).
- Principal-portal sessions only; read-only.
- `feeRepository.collection` takes an optional `departmentId`.
- No migration. Tests: `tests/db/principalPortal.test.js` (7 cases);
  12 mutation checks, each caught.

### Follow-up — late payments after expiry applied while owed

- Money captured on an expired order is applied when the order's fees are
  still owed: recorded as its own completed online payment, allocated up to
  what is owed now, receipted (audit `FEE_LATE_PAYMENT_APPLIED`). Only an
  excess is flagged for a refund (audit `FEE_LATE_PAYMENT_EXCESS`, admins and
  payer notified). Nothing owed → the full-refund flag as before.
- Verify answers 200 with `lateAfterExpiry` / `excessToRefund` in that case.
- `POST /fees/refunds` takes `excess: true` to refund the unallocated part
  only (400 `AMOUNT_EXCEEDS_EXCESS`).
- No migration (the expired order stays `failed`; the ledger's status rules
  are unchanged). Tests: fees expiry case rewritten (applied with excess,
  idempotent verify, excess refund limits, nothing-owed refund); 7 mutation
  checks caught.

### Follow-up — dean "Academic eligibility"

- Dean eligibility is labelled "Academic eligibility" (`labels`, key
  `academicEligibility`). A student whom exam_feed holds for a non-academic
  reason (fees) shows as "Not Eligible – non-academic hold" (reason
  "Non-academic hold"), never "Eligible"; fees are not named. New count
  `notEligibleNonAcademicHold`; `result` filter accepts the new value.
- Tests: dean cases updated, plus "never Eligible where exam_feed says Not
  Eligible" over every student; 3 mutation checks caught.

### Follow-up — z_037 lab issue routing fallback

- Bug in z_025: an issue reported for a lab with no faculty in-charge, in a
  department with no HOD, was refused (escalated to nobody, CHECK failed).
  `z_037_lab_issue_principal_fallback.sql` replaces `fn_route_lab_issue()`:
  no in-charge → HOD; no HOD → principal (`fn_principal_user()`, new); no
  principal account → kept open and unassigned. The principal is notified
  and sees it in `/principal/labs/escalations` at once.
- The in-charge's own "escalate to HOD" still answers 409 when the
  department has no HOD (unchanged).
- Tests: `tests/db/labIssueRouting.test.js` (fails without z_037; 4 cases).
  Boot matrix: z_037 applied twice on fresh and backup.

### Follow-up — z_038 academic_year normalised (approved proposal)

- `z_038_normalise_student_academic_year.sql` (the proposal, moved from
  `database/proposals/`): safe readings normalised and recorded in
  `student_academic_year_fixes`; the rest listed; CHECK NOT VALID.
  On `erp_p1_backup`: 4 normalised (213434, 2341, 2344, 245), 2 left for a
  person (555555555555 "555", 56676 "26").
- Backend: `src/utils/academicYear.js`; every student create / update stores
  `YYYY-YY` (validator and repository); no single reading → 400
  `ACADEMIC_YEAR_INVALID`; editing a not-yet-fixed row without
  `academicYear` → the same 400 with the stored value; the CHECK itself maps
  to that code on any other write path; list filter accepts the same forms.
- Tests: `tests/unit/academicYear.test.js`, `tests/db/academicYear.test.js`
  (6 cases incl. the migration on legacy rows and its rerun);
  `dataQuality.test.js` drops the CHECK inside its rolled-back test to
  create legacy rows. Mutation checks caught.

### Step 12 — MD portal

- `/api/md` (`docs/api/md.md`): dashboard (headline intake / fees / results /
  placements, five-year trend, per department), admissions, fees, results,
  placements. MD-portal sessions only; read-only; **totals only**.
- Results on a students basis (passed every subject, published, latest
  attempt); placements with the principal portal's rules.
- No migration. Tests: `tests/db/mdPortal.test.js` (5 cases; every response
  scanned for personal keys and for the seeded students' / applicants'
  names, USNs, library ids, phones, emails). 10 mutation checks caught
  (incl. leaking a value, leaking a key).

### Step 13 — admin portal

- `/api/admin` (`docs/api/admin.md`), admin-portal sessions only (`admin` /
  `super_admin`). It sits after the legacy `/api/admin/faculty` and
  `/admin/non-teaching-staff` routers, which keep their paths.
- **Accounts**
  - Create a login for a faculty member / student / staff member / parent /
    officer, with a temporary password shown once.
  - Reset password and deactivate: sessions end at once.
  - Edit username / e-mail.
  - Admin accounts can be changed only by a super admin. Your own account
    can't be deactivated or reset (`OWN_ACCOUNT`).
- **Temporary passwords now expire at login**: 72 hours after issue →
  401 `TEMP_PASSWORD_EXPIRED` (`authService.verifyCredentials`,
  `authRepository.loadPrincipal`). This closes the observation from step 1.
- **Roles**
  - MD / principal / dean / HOD hand-over in one transaction, with both
    people notified.
  - Grants and revokes of exclusive roles → 409 `ROLE_EXCLUSIVE`.
  - A HOD must belong to the department.
  - Coordinators go through `coordinator_assignments`.
  - Admin roles can be granted only by a super admin; the last super admin
    stays.
  - Derived roles → 409 `ROLE_MANAGED_ELSEWHERE`.
- **Records**
  - Parents (one per phone; the children list is replaced as a set).
  - Labs and technicians.
  - Academic settings: a new year copies the latest year's values; a DB
    CHECK failure → 400 `SETTINGS_INVALID`; the audit keeps the previous
    values.
  - Master data.
  - Admissions intake.
- **Requests:** type settings; decision rules (the role must be in the
  approval chain); route edits (`md` is never an approver).
- **Imports** (students, faculty, parents, exam results)
  - CSV / XLSX or JSON, with a dry run; all or nothing; 422
    `IMPORT_HAS_ERRORS` with an error table.
  - Exam results go through `withExamResultsWriter('admin_import')`.
- Audit-log search.
- No migration. Tests: `tests/db/adminPortal.test.js` (11 cases, including
  that no response carries a hash / token and that no temporary password
  reaches the audit log). 14 mutation checks caught.

### Follow-ups after step 13

- **Student validation** (`validators/studentValidator.js`):
  - **The bug:** `updateStudentRules` called `.optional()` on the create
    chains. express-validator changes chains in place, so every required
    create field became optional. A create without `libraryId` answered 500,
    and one without `name` etc. reached the database.
  - **The fix:** rules are now built fresh per use (`studentFieldRules({ create })`).
    The `libraryId` filter in the old update rules never matched; the update
    rules still accept and validate `libraryId` when it is sent, as before.
  - No other validator reuses or modifies another list's chains (checked).
  - Test: `tests/db/studentValidation.test.js` (each required field missing
    or empty → 400 naming it).
- **z_040 — which departments offer a program; programs.total_semesters.**
  - `program_departments` table, created empty: the pairs are filled after
    the owner's approval. `programs.total_semesters`: BE 8, MTECH 4, MCA 4, MBA 4.
  - A student's program must be offered by their department: checked on
    create, import, transfer, and on update only when program or department
    changes; also a DB trigger (`EPRG1` → 400 `PROGRAM_NOT_IN_DEPARTMENT`).
    A program with no pairs yet is not checked, so nothing changes before
    the fill.
  - `PUT /admin/programs/:programId/departments` `{departmentIds}` replaces
    the set (409 `PROGRAM_DEPARTMENT_IN_USE` while students are in a
    department left out; audited `PROGRAM_DEPARTMENTS_SET`).
    `/admin/master/programs` returns `total_semesters` and
    `offered_by_department_ids` and accepts `totalSemesters`.
  - The HOD program list / subject check and `GET /dropdown/departments/:programId`
    use the pairs once a program has them; before that they behave as before.
  - Tests: `tests/db/programDepartments.test.js` (11); 10 mutation checks
    caught (one more was a comment-only change, not a real check).
- **z_039 — a student's section must belong to the student's department.**
  - Checked on create, import (sections are looked up within the
    department), transfer, and on update only when `sectionId` or
    `departmentId` changes. Unrelated updates to older mismatched rows still
    work.
  - A trigger enforces it in the database (SQLSTATE `ESEC1` → 400
    `SECTION_DEPARTMENT_MISMATCH`). A section with students cannot move to
    another department.
  - Existing rows are not checked or changed.
  - `GET /dropdown/sections/:semesterId?departmentId=` filters by department.
  - `StudentForm.tsx` uses it (frontend change approved by the project owner).
  - Tests: `tests/db/sectionDepartment.test.js` (8); 5 mutation checks caught.
  - The sections migration for departments without sections waits for the
    programs decision (semester count).
- **Production config guard** (`src/config/productionCheck.js`,
  `docs/CONFIGURATION.md`):
  - With `NODE_ENV=production` the server refuses to start while
    `JWT_SECRET` (≥ 32 chars), `PG_PASSWORD`, the DB connection settings or
    (once a key id is set) the Razorpay secrets are missing or a
    default / placeholder.
  - In production a JWT secret is no longer generated: before, a missing
    secret was silently generated, so every session ended on restart.
  - It warns on `CORS_ORIGIN=*` and a localhost `BASE_URL`.
  - Messages never contain values.
  - `.env.example` uses placeholders only. Its `DATABASE_URL` had a real
    password in it; that is removed from the file but stays in git history
    (commit `a8a4404`), so rotate it if it is used anywhere.
  - Tests: `tests/unit/productionConfig.test.js` (8, including real process
    starts); 6 mutation checks caught.
- **library_id cannot change on update** (decision 2026-12-22):
  - A different `libraryId` answers 400 `LIBRARY_ID_IMMUTABLE`; the same
    value (after trimming) is accepted.
  - Checked in `studentService.updateStudent` and again in
    `studentRepository.update` (`assertLibraryIdUnchanged`).
  - `library_id` is no longer an updatable column.
  - Tests in `studentValidation.test.js`.
- **Data:** two test students (555555555555, 56676) were deleted from the
  `erp_p1_backup` database only, after a backup and a link re-check. Record:
  `docs/audit/2026-12-22_erp_p1_backup_delete_test_students.md`.
- **Results labels:** MD pass percentages are labelled "Students who passed
  all subjects"; principal and dean ones "Subject pass rate" (`labels` /
  `label` fields; no key renamed).
- **Parent import name check:** a phone that matches an existing parent (or
  an earlier row) with a different name → `PARENT_NAME_MISMATCH` warning in
  the dry run. The real run needs those rows in `confirmRows`, else 409
  `PARENT_CONFIRMATION_REQUIRED` and nothing is written. Confirmations are
  audited with both names. Tests in `adminPortal.test.js`; 4 mutation checks
  caught.
- **Lab issues nobody can act on** (z_037's no-principal case):
  - Every active admin is notified when such an issue is raised, and the
    audit entry records `unassigned: true`.
  - `GET /admin/lab-issues/unassigned` lists them, plus issues escalated to
    an inactive account or held by an in-charge without an active login.
    The admin dashboard shows the count.
  - `POST /admin/lab-issues/:issueId/route` routes again after an
    appointment.
  - Tests in `labIssueRouting.test.js`; 5 mutation checks caught.

### TODO

- **Remove the 8-hour legacy login path** (`/api/auth/admin/login`,
  `/api/auth/faculty/login`, `/api/hod/auth/*`, `POST /api/auth/login`
  without `portal`; `JWT_EXPIRES_IN`) once the frontend uses portal logins
  with refresh. New portal logins already use 15-minute access / 7-day
  rotating refresh. Legacy sessions are re-checked against the database on
  every request and end on logout or role / account changes.

## Phase 1B — database fixes (z_017 … z_029)

Decisions D1–D6 and the IA / attendance approval flow were approved after the
Phase 1A audit (`docs/DB_AUDIT.md`). Details per file: `database/README.md`
section L. Schema reference: `database/ER_DIAGRAM_SCHEMA.md` (generated).

### Edit to an existing migration (approved, D3)

- **`database/migrations/z_002_parents_and_cr.sql`, line 80** —
  `CREATE UNIQUE INDEX IF NOT EXISTS uq_cr_active_section` →
  `CREATE INDEX IF NOT EXISTS idx_cr_active_section` (same columns and predicate).
  Reason: the bootstrap re-runs every migration on every start, so the unique
  index (one active CR per section) would be re-created after `z_020` dropped
  it. `z_020` also runs `DROP INDEX IF EXISTS uq_cr_active_section` for
  databases that already have it, and enforces the real rule (at most
  `academic_settings.max_crs_per_section` = 2 active CRs per section and year)
  with a trigger. A second approved, comment-only edit updated the comment
  above that line to say max 2 is enforced by `z_020`.
- No other existing migration and not `unified_schema.sql` was changed.

### Decisions implemented

- **D1** Faculty logins moved into `users`; every existing hash copied, no
  password changed. Login reads only `users`; `faculty.password_hash` is never
  read (a write is moved into `users` by a trigger). Verified: every faculty and
  HOD account in `LOGIN_CREDENTIALS.md` logs in with its old password
  (`tests/db/authLogin.test.js`, and over HTTP against the real server).
- **D2** `user_roles` is the single source of truth. `faculty.is_hod`,
  `faculty.coordinator_roles`, `students.is_cr`, `classes.class_teacher_id`,
  `departments.hod_faculty_id` are one-way caches refreshed by triggers; a
  direct write fails with EPR03. Marked deprecated in the docs.
- **D3** See above.
- **D4** Attendance per period (1–8). Unique (student, class, date, period).
  Existing rows: period from the matching timetable slot, else 1; no row lost.
  % = periods attended / periods conducted. Finalised through the same flow as
  IA; only finalised % reaches `exam_feed`. Routes, bulk marking, class
  statistics, student profile, analytics extract and DuckDB fact updated.
- **D5** `exam_results` writable only by the exam-module integration or an admin
  import (`repositories/examResults.writer.js` + `trg_guard_exam_results`).
- **D6** Only IA1 and IA2 count; IA3 never required, never divided by 3. All
  numbers in `academic_settings`. CIE computed in `v_cie_marks` with the exam
  module's arithmetic (tests and assignments each /50 → /25, CIE /50);
  verified identical over every IA1 × IA2 pair (`tests/db/cieParity.test.js`).
  `ia_marks.average` is legacy and no longer used by any query.

### Security fixes found on the way

- **Admin login accepted any `users` row** and issued an `isAdmin: true`
  token without checking the role. After D1 every faculty member has a `users`
  row, so this was fixed in the same change: admin login now requires an active
  `admin` / `super_admin` grant in `user_roles`.
- `config/index.js` wrote a generated `JWT_SECRET` into `.env` whenever any
  script loaded the config. It now writes only on a normal server start
  (`server.js` entry, `NODE_ENV` ≠ `test`).
- `meeting.controller.js` could create a `users` row with the literal
  password `faculty_placeholder`; it now calls `fn_faculty_ensure_user`.

### Other

- Bootstrap takes `pg_advisory_xact_lock` so concurrent starts cannot
  interleave DDL.
- `utils/dbErrors.js` maps the new SQLSTATEs (EL423 → 423, EWF01 / EFN01 /
  ELIM1 → 409, EPR03 → 403, EVAL1 → 400).
- New npm script `test:db`; new commented keys `TEST_PG_*` in `.env.example`.

### Follow-ups (not done in Phase 1B)

- Separate PostgreSQL role that alone may write `exam_results`, used through
  its own pool (D5 code-level guard is in place now).
- HOD / dean / principal / MD assignment currently means changing `user_roles`
  (e.g. `fn_set_user_role`); the admin endpoints come in Phase 3.
- `login_attempts` and refresh-token rotation columns exist; the auth
  service uses them from Phase 3.
- `exam_feed` role `exam_reader` is created only when the bootstrap user may
  create roles; otherwise the exam module uses the integration API (Phase 3).
- Legacy controllers still contain SQL (e.g. attendance, meetings); they move
  to Route → Controller → Service → Repository as their portals are rebuilt in
  Phase 3.
