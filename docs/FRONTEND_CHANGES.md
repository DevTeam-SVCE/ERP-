# Frontend changes needed — running checklist

The backend changes in Phase 3 that `unified-frontend/` (and the mobile app)
must follow. The backend does not touch the frontend; this list is updated
after every step. Tick an item when the frontend ships it.

Columns: **what** to change, the **API** it uses, and the **step** that
introduced it. API details are in `docs/api/*.md`.

**Target: the new frontend.** From 2026-12-22 the old `unified-frontend/` is
not changed any more (owner's decision): every open item below is for the new
frontend, including those that name old-frontend files (they say where the
old screen was).

---

## Changes already made to the old frontend — carry these to the new one

Our work changed the old frontend **once**: commit `2627771` (2026-12-22, z_039),
3 files. No other commit of this work touches `unified-frontend/`. The
team's earlier commits there built the old frontend, and the latest of them,
`58b33d3`, only changed `package-lock.json`.
This change was never run or type-checked: the old frontend had no test
setup and no `node_modules` here.

**1. Student form: sections by department and semester** (old file
`src/screens/admin/StudentRegistry/StudentForm.tsx`)

- **Data:**
  - API: `GET /dropdown/sections/:semesterId?departmentId=<id>` → `[{id, name}]`.
  - Old service `fetchSectionsByDepartmentAndSemester(departmentId, semesterId)`
    in `src/services/admin/dropdownService.ts`.
  - Old hook `useSectionsByDepartmentAndSemester(departmentId, semesterId)` in
    `src/hooks/admin/useDropdowns.ts`: it runs only once both are chosen, and
    nothing is cached (`staleTime: 0`, `gcTime: 0`).
  - Without `departmentId` the endpoint lists every department's sections,
    as before.
- **Behaviour:**
  1. The Section list shows only sections of the chosen department in the
     chosen semester. Until both are chosen, the label reads "Section (choose
     department and semester first)".
  2. Both are chosen and the list is empty → the Section field shows **"No
     sections for this department"**.
  3. Department or semester changes and the chosen section is not in the new
     list → the section is cleared.
  4. Editing an older student whose saved section belongs to another
     department, with department and semester unchanged: the saved section
     stays in the list as "<name> (saved — another department)". Without this
     the record can't be saved. The backend checks the rule only when section
     or department changes. (The 3 such students in the dev databases were
     deleted on 2026-12-22, so this case is rare.)
  5. The backend answers a mismatch with 400 `SECTION_DEPARTMENT_MISMATCH`,
     `details.field: "sectionId"`: show it on the Section field.
- **Where else:** the same filter is needed wherever a section is picked for
  a student: reassign (old `StudentListScreen.tsx`) and transfer (old
  `TransferStudentScreen.tsx`, using the *target* department). Listed below.

---

## All portals

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | **Log in with the portal login** and keep the session alive with refresh: 15-minute access token, 7-day refresh token (web: httpOnly cookie on `/api/auth`; app: in the body, keep it in secure storage). Refresh on `401 TOKEN_EXPIRED`, then retry once. On `401 SESSION_INVALID` (session ended, role removed, or a reused refresh token), go to the login screen. | `POST /auth/login {portal, identifier, password, client}`, `POST /auth/refresh`, `POST /auth/logout` | 1 |
| ☐ | **Move off the 8-hour legacy logins** (`/auth/admin/login`, `/auth/faculty/login`, `/hod/auth/login`, `/auth/login` without `portal`). They will be removed once every screen uses the item above. | as above | 1 (TODO in CHANGELOG) |
| ☐ | **Forced password change:** on `403 PASSWORD_CHANGE_REQUIRED`, show the change-password screen. Only `/auth/me`, `/auth/change-password` and `/auth/logout` work until then. Policy: 8–100 characters, a letter and a digit, not the username, not the current password. | `POST /auth/change-password` | 1 |
| ☐ | **Portal switcher** for people with several roles (e.g. faculty + HOD, student + CR). | `GET /auth/me` (`portals`), `POST /auth/switch-portal {portal}` | 1 |
| ☐ | **Lockout message:** show "try again in 15 minutes" on `429 ACCOUNT_LOCKED`. | `POST /auth/login` | 1 |
| ☐ | **Errors:** read `error.code` (not only `message`). On any 5xx, show the generic message and the **request id** (`error.requestId`, also in the `X-Request-Id` response header), so users can quote it. Raw database errors are no longer sent. | every route | A11 |
| ☐ | **403 vs 404:** a 403 means "your role can't do this"; a 404 means "not found or not yours". Don't retry either, and don't show the 404 as an error page inside lists. | every route | 1 |
| ☐ | **Notifications** bell and list (each portal has its own path, below). | `GET …/notifications`, `POST …/notifications/read {ids} / {all:true}` | 3, 5 |

## All portals – dates

Since commit "fix(api): DATE columns as YYYY-MM-DD", every `DATE` column comes
back as a plain string, `"2026-12-27"` — on every route, legacy and new.
Before, it came back as local midnight in UTC (`"2026-12-26T18:30:00.000Z"`
for 27 Dec). `TIMESTAMPTZ` fields (`createdAt`, `uploadedAt`, `submittedAt`,
`decidedAt` …) are unchanged: full ISO timestamps with `Z`.

**Rule for the frontend:** parse a date-only string with
`parseLocalDate()` from `src/utils/dateHelpers.ts` (local midnight). Never
`new Date("YYYY-MM-DD")` — that is UTC midnight and shows the previous day
west of UTC. Timestamps keep using `new Date(iso)`. When sending dates, send
`"YYYY-MM-DD"` built from local parts (as `todayLocal()` in
`screens/faculty/Assignments.tsx` already does).

Every place found in `unified-frontend/src` that parses or formats a date
(search: `new Date(`, `.slice(0, 10)`, `split('T')`, date-fns `format` /
`parseISO`, `toLocaleDateString`, `toISOString`):

| ✓ | File:line | Field (type) | Change |
|---|---|---|---|
| ☐ | `utils/faculty/formatters.ts:6` `formatDate` | used for `due_date`, `attendance_date`, `joiningDate`, `assignedAt` (DATE) | When the value matches `/^\d{4}-\d{2}-\d{2}$/`, use `parseLocalDate(value)` instead of `new Date(value)`; keep `new Date` for timestamps. Fixes the callers below. |
| ☐ | ↳ `screens/faculty/Assignments.tsx:230` | `item.due_date` (DATE) | fixed by the formatter change |
| ☐ | ↳ `screens/faculty/Attendance.tsx:73` | `rec.attendance_date` (DATE) | fixed by the formatter change |
| ☐ | ↳ `screens/faculty/MyProfile.tsx:144`, `:207` | `joiningDate`, `assignedAt` (DATE) | fixed by the formatter change |
| ☐ | `utils/hod/formatters.ts:7` `formatDate` | used by `screens/hod/FacultyProfile.tsx:283` (`joiningDate`) and `:586` (`assignedAt`) (DATE) | same change as the faculty formatter |
| ☐ | `screens/admin/FacultyRegistry/FacultyDetailsScreen.tsx:90` | `faculty.joiningDate` (DATE) | `parseLocalDate(...)?.toLocaleDateString()` |
| ☐ | `screens/admin/NonTeachingStaffRegistry/NonTeachingStaffDetailsScreen.tsx:88` | `staff.joiningDate` (DATE) | `parseLocalDate(...)?.toLocaleDateString()` |
| ☐ | `screens/admin/TransferredStudents/TransferredStudentsScreen.tsx:19` | `item.transferDate` (DATE) | `parseLocalDate(iso)` instead of `new Date(iso)` |
| ☐ | `screens/admin/StudentRegistry/StudentDetailsScreen.tsx:107` | `t.transferredAt` | No backend route returns `transferredAt`; the field is `transferDate` (DATE). Read `transferDate` and format with `parseLocalDate`. (Shows "Invalid Date" today.) |
| — | `utils/dateHelpers.ts:17` `parseLocalDate` (`slice(0, 10)`) and its callers (meetings, calendar, schedules, `DashboardScreen`) | DATE | **No change; now correct.** With the old ISO value, `slice(0, 10)` took the UTC day, one day early in IST. |
| — | `screens/{admin,hod}/…/MeetingManagement*.tsx:55-57`, `screens/faculty/Meetings.tsx:65-67` | `scheduled_date` (DATE) + `start_time` | No change: the meetings API already sent `"YYYY-MM-DD"`. |
| — | `components/faculty/ui/DocumentUpload.tsx:25`, `screens/faculty/ActivityLog.tsx:56`, `utils/{admin,hod}/auditFormat.ts`, `components/meeting/NotificationBell.tsx:124`, `screens/*/Analytics*.tsx` (`lastSuccessfulRefreshAt`) | timestamps | No change. |
| — | `components/calendar/MiniCalendar.tsx`, `components/meeting/MeetingDatePicker.tsx`, `MeetingTimePicker.tsx`, `hooks/useMeetings.ts`, `hooks/useSchedules.ts`, `Create/EditMeetingScreen.tsx` | built from local parts / pickers | No change. |

New portal APIs (`/student`, `/parent`, `/cr`, `/faculty-portal`, `/hod-portal`, `/lab`) follow the same rule: date-only fields (`dueDate`, `date`, `meetingDate`, `nextMeetingDate`, `identifiedDate`, `purchaseDate`, `nextDueOn`, `fromDate`, `toDate`, `nextDueDate` …) are `"YYYY-MM-DD"`.

## Files (any portal showing documents)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Faculty documents (`components/faculty/ui/DocumentUpload.tsx:96`, `screens/hod/FacultyProfile.tsx:648`): open `doc.downloadUrl` instead of `resolveFileUrl(doc.filePath)`. | `GET /files/faculty-documents/:id` | A10 |
| ☐ | Meeting documents (`services/meeting.service.ts`): open `doc.download_url` instead of `file_path`. | `GET /files/meeting-documents/:id` | A10 |
| ☐ | Transfer screens: open `documentDownloadUrl` instead of `documentUrl`. | `GET /files/transfers/:id` | A10 |
| ☐ | These links need the login: fetch with the `Authorization` header and show the result from a blob (web: `URL.createObjectURL`; app: `expo-file-system` `downloadAsync(url, path, { headers })`). The iframe document viewer should load the blob URL. A plain `<a href>` only works on web while a legacy `token` cookie exists. Photos need no change. | as above | A10 |

## Requests (every portal that raises or decides requests)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Request form: types come from the server, with `requiresDates` (show the date fields and require them) and `decisionRules` (show "decided by …"). Old "Transfer" is gone; offer **Section Change** and **Branch Change** instead. | `GET /requests/types`, `POST /requests` | 2, z_034 |
| ☐ | Request detail: show the chain, the current approver, `decidesAt` (lower levels "recommend"), the history and the due time (`dueAt`, `overdue`). | `GET /requests/:id` | 2 |
| ☐ | Approver inbox: pending / decided tabs; approve / reject / forward with remarks (required to reject). | `GET /requests/inbox`, `POST /requests/:id/decision` | 2 |

## Student portal

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | One-call dashboard (profile, today, attendance, CIE, assignments, fees, eligibility, announcements). | `GET /student/dashboard` | 3 |
| ☐ | Marks: show **"Pending"** when `status` is Pending — IA, CIE and eligibility values are `null` until HOD approval. Don't compute CIE on the client. | `GET /student/marks`, `/student/eligibility` | 3 |
| ☐ | Assignments: show the new **"Graded"** status, with marks and remarks, as soon as a teacher grades an assignment (the scaled assignment component stays "Pending"). | `GET /student/assignments` (`marksStatus`) | z_034 |
| ☐ | Attendance bands: OK / Warning / Condonation / Shortage / No classes yet, from the server. | `GET /student/attendance` | 3 |
| ☐ | Results: only published results are returned; no "draft" handling needed. | `GET /student/results` | 3 |
| ☐ | Fees screen: totals, clearance (`examEligible`), demands (oldest due first, overdue flag), payments with receipt numbers. Amounts are strings with 2 decimals; don't do money maths in floats. | `GET /fees/me` | 9 |
| ☐ | Pay online (test mode): select open demands → create order → open Razorpay Checkout (`keyId`, `orderId`, `amountPaise`; needs the Razorpay Checkout SDK / `react-native-razorpay`, not in the app yet) → send `razorpay_payment_id` + `razorpay_signature` to verify → show the receipt. Hide the button when `onlinePayment.available` is false; show 503 `PAYMENTS_UNAVAILABLE` / 502 `PAYMENT_GATEWAY_ERROR` messages as given. If verify fails because the app closed, the webhook completes it: refresh the statement. | `POST /fees/orders`, `POST /fees/orders/:orderId/verify` | 9 |
| ☐ | Order expiry: pass Checkout a `timeout` so it closes before `expiresAt`. On 409 `ORDER_EXPIRED` create a new order (the amount may have changed — show it). On 409 `PAYMENT_PROCESSING` show "being confirmed" and refresh the statement later. A "payment after the order expired" notification means the money will be refunded. Verify can also answer **200 with `lateAfterExpiry: true`**: the late money was applied to what was still owed — show the receipt and, when `excessToRefund` is not "0.00", "₹… will be refunded". | `POST /fees/orders` (`expiresAt`), `/fees/orders/:orderId/verify` | 9 |
| ☐ | Receipt view (and later PDF). Show `unallocated` when not 0 ("accounts will refund"). | `GET /fees/receipts/:receiptNumber` | 9 |

## CR (inside the student portal)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Show the CR menu only when `/auth/me` lists the `cr` role; hide it again on a 403 from `/cr/*` (CR removed or moved). | `GET /auth/me` | 4 |
| ☐ | CR dashboard: `section.coCRs` is a **list** of names (was a single `coCR` in the draft). | `GET /cr/dashboard` | 4 |
| ☐ | Class request form: offer only types allowed for the section (Class Request). Don't send a section id — the server uses the CR's own. | `POST /cr/requests` | 4 |
| ☐ | Section requests list with `currentApprover`. | `GET /cr/requests` | 4 |

## Parent portal

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Dashboard with every linked child. The parent's phone number comes back masked (`98xxxxxx21`). | `GET /parent/dashboard` | 5 |
| ☐ | Child pages reuse the student screens (same shapes, same "Pending" rule). | `GET /parent/children/:studentId/{summary,attendance,marks,results,eligibility}` | 5 |
| ☐ | A 404 on a child means the child was unlinked or left: refresh the dashboard. A 401 with no children left means the parent portal is closed. | — | 5 |
| ☐ | Parent concern / leave for a child: the generic request form with `aboutStudentId`. | `POST /requests` | 2, 5 |
| ☐ | Fees per child: same statement and payment flow as the student, with `studentId` in the order body (400 `STUDENT_REQUIRED` without it). Receipts of linked children open too. | `GET /parent/children/:studentId/fees`, `POST /fees/orders` (`studentId`), `/fees/orders/:orderId/verify`, `/fees/receipts/:n` | 9 |

## Admin portal — fees

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | `screens/admin/Fee/FeeScreen.tsx`, `AcademicFeeScreen.tsx`, `FeeStubScreen.tsx` are stubs with no API: wire them to the fee API. | `/fees/*` (docs/api/fees.md) | 9 |
| ☐ | Fee structures per academic year / program / semester (list, add, edit amount / due date / active). Editing does not change demands already raised. | `GET·POST /fees/structures`, `PUT /fees/structures/:id` | 9 |
| ☐ | "Raise demands" for a year (optionally program / department / semester); shows how many were created; safe to run again. | `POST /fees/demands/generate` | 9 |
| ☐ | Student fee lookup and counter payment (cash / DD / NEFT …) with optional per-demand split; prints the receipt. Show `AMOUNT_EXCEEDS_DUE`, `NOTHING_DUE`. | `GET /fees/students/:studentId`, `POST /fees/payments/offline` | 9 |
| ☐ | Excess late payments: the "Excess fee payment to refund" notification names the payment; offer "Refund excess" (sends `excess: true`, amount = the receipt's `unallocated`; 400 `AMOUNT_EXCEEDS_EXCESS`). | `POST /fees/refunds` | 9+ |
| ☐ | Concession / waiver / late fee with a reason. Refunds: ask for the demand when the API answers `DEMAND_REQUIRED` (it lists them). Show 409 `FINANCIAL_RECORD_IMMUTABLE` messages as given. | `POST /fees/adjustments`, `POST /fees/refunds` | 9 |
| ☐ | Collection report by department / program / head. | `GET /fees/reports/collection` | 9 |
| ☐ | "Fee paid on an expired order" notifications: refund that payment in the Razorpay dashboard (test mode). | notifications | 9 |
| ☐ | Student form (`StudentRegistry/StudentForm.tsx`) joins two free-text boxes into `academicYear`. The backend now stores `YYYY-YY` whatever readable form is sent ("2024-2025", "2024/25", "26-27" → "2024-25" / "2026-27"; z_038) — nothing breaks, but better one field / picker showing `2026-27`. Values with no single reading ("26", "555", "2026-28") → **400 `ACADEMIC_YEAR_INVALID`**: show the message. Editing a student whose stored year is still non-standard also answers 400 `ACADEMIC_YEAR_INVALID` until `academicYear` is sent with the change. | `POST/PUT /students` | 9, 11+ |
| ✓ (old frontend only; carry over, see the top section) | **Done in `StudentForm.tsx`** (2026-12-22): Section list filtered by department **and** semester (`GET /dropdown/sections/:semester?departmentId=`); "No sections for this department" when the list is empty; a chosen section is cleared when department / semester change; an older record whose saved section is in another department keeps it as "(saved — another department)" while department and semester are unchanged. Not run here (no frontend test setup / node_modules): please check it in the app. | `GET /dropdown/sections/:semesterId?departmentId=` | z_039 |
| ☐ | New frontend: same filter for reassign (old `StudentListScreen.tsx`) and transfer (old `TransferStudentScreen.tsx`); the old screens they list every department's sections; picking one of another department now answers **400 `SECTION_DEPARTMENT_MISMATCH`** (`details.field: "sectionId"`). Pass `departmentId` (the target department for transfers). | `GET /dropdown/sections/:semesterId?departmentId=`, `POST /transfer` | z_039 |
| ☐ | Admin › Master data › Programs: show and edit **Semesters** (`totalSemesters`, 1–12) and **Offered by** (departments, multi-select). Saving the departments can answer **409 `PROGRAM_DEPARTMENT_IN_USE`** with `details.students: [{departmentCode, students}]`: show which departments still have students. | `GET /admin/master/programs`, `PUT /admin/master/programs/:id`, `PUT /admin/programs/:programId/departments` | z_040 |
| ☐ | Student create / edit / import / transfer: show **400 `PROGRAM_NOT_IN_DEPARTMENT`** next to Program (`details.field: "programId"`; import errors name `programCode`). Department list for a program: `GET /dropdown/departments/:programId` (the listed pairs once filled). | `POST/PUT /students`, `POST /transfer`, `/admin/imports/students` | z_040 |
| ☐ | Student create / edit / import: show **400 `SECTION_DEPARTMENT_MISMATCH`** next to Section. Admin import errors already name the row and `section`. | `POST/PUT /students`, `/admin/imports/students` | z_039 |
| ☐ | Student edit form: show Library ID **read-only**. A different `libraryId` on update → **400 `LIBRARY_ID_IMMUTABLE`** (sending the current value is fine). Required fields missing on create → 400 with `details[].field` per field: show them next to the inputs. | `PUT /students/:id`, `POST /students` | 13+ |

## Admin portal — administration (step 13)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Admin login with `portal: "admin"`. The new `/admin/*` endpoints refuse tokens from other portals (403). | `POST /auth/login` | 1, 13 |
| ☐ | Dashboard: account counts (incl. "without login" per kind), role holders, departments without HOD, sections without class teacher, current settings, recent imports and audit. | `GET /admin/dashboard` | 13 |
| ☐ | Accounts screen: list / search / filter (kind, status, role); "Create login" for a faculty / student / staff / parent / officer; "Reset password"; "Deactivate / Activate"; edit username / e-mail. **Show the temporary password once** (copy button, warn it is not shown again; it expires in 72 h). Errors: `ACCOUNT_EXISTS` (offer reset), `DUPLICATE` (`details.field`), `OWN_ACCOUNT`, 403 for admin accounts unless super admin. | `/admin/accounts…` | 13 |
| ☐ | Login screens (every portal): show **401 `TEMP_PASSWORD_EXPIRED`** as "Your temporary password has expired — ask the admin office for a new one" (not "wrong password"). | `POST /auth/login` | 13 |
| ☐ | Roles screen: holders per role; hand over MD / Principal / Dean, HOD per department (pick a faculty member of that department); grant / revoke coordinators (per department) and, for super admins only, admin roles. Show `ROLE_EXCLUSIVE` ("use hand-over"), `ROLE_MANAGED_ELSEWHERE` (message says where), `WRONG_DEPARTMENT`, `NO_LOGIN`, `LAST_SUPER_ADMIN`. Replaces the old `/admin-users` role editing. | `/admin/roles/…` | 13 |
| ☐ | Parents screen: list / search, add, edit, link children (the PUT replaces the whole list — send every child; relationship picker Father / Mother / Guardian / Sibling / Other). | `/admin/parents…` | 13 |
| ☐ | Labs screen: add / edit labs, in-charge, active; assign technicians (replaces the list). | `/admin/labs…` | 13 |
| ☐ | Academic settings per year (all IA / CIE / attendance / fee / CR numbers) — replaces the settings parts that write these numbers; show `SETTINGS_INVALID` with its message. | `/admin/academic-settings/:year` | 13 |
| ☐ | Master data: departments, programs, sections, subjects (list / add / edit). | `/admin/master/:kind` | 13 |
| ☐ | Request settings: per request type — active, needs dates, section requests; decision rules ("up to N days decided by HOD"; `DECISION_ROLE_NOT_IN_CHAIN` lists the allowed roles); per route — approver, escalation days, active. Note on screen: changes apply to new requests. | `/admin/requests/…` | 13 |
| ☐ | Admissions intake (seat matrix per year / program / branch / quota) with filled seats. | `/admin/admissions/intake` | 13 |
| ☐ | Imports: upload CSV / XLSX for students, faculty, parents, exam results → **dry run first** showing the error table (row, field, message) → "Import" enabled only with 0 errors; 422 `IMPORT_HAS_ERRORS` shows the same table. Offer template files with the column names in docs/api/admin.md. | `POST /admin/imports/:kind?dryRun=true` | 13 |
| ☐ | Parents import: show `warningList` (`PARENT_NAME_MISMATCH`: "phone matches *existing name*, row says *name*") with a tick box per row; "Import" sends the ticked rows as `confirmRows` and stays disabled until every warned row is ticked. 409 `PARENT_CONFIRMATION_REQUIRED` shows the rows still to confirm. | `POST /admin/imports/parents?dryRun=true`, then `?confirmRows=3,5` | 13+ |
| ☐ | Dashboard tile "Lab issues with nobody to handle them" (`labs.unassignedIssues`) → list with the problem message; "Route now" button (enabled when `canRouteNow`) after appointing an in-charge / HOD / principal. Admins also get a notification when such an issue is raised. | `GET /admin/lab-issues/unassigned`, `POST /admin/lab-issues/:issueId/route` | 13+ |
| ☐ | Audit log screen with filters (user, module, action, dates, record). | `GET /admin/audit-logs` | 13 |

## MD portal (new — no screens exist yet)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | MD login (`portal: "md"`) and an MD portal shell with a year picker (`YYYY-YY`). | `POST /auth/login` | 1, 12 |
| ☐ | Dashboard: headline tiles (intake, fees, results, placements), five-year trend chart, department table. Show `null` percentages as "—". Totals only: no drill-down to students exists. | `GET /md/dashboard` | 12 |
| ☐ | Admissions (by program / branch / quota), fees (by department / head), results (by department; title every MD pass % **"Students who passed all subjects"** — `labels.passPercent`, `headline.results.label`, `label`), placements (by department). | `GET /md/admissions`, `/md/fees`, `/md/results`, `/md/placements` | 12 |

## Principal portal (new — no screens exist yet)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Principal login (`portal: "principal"`) and a principal portal shell. | `POST /auth/login` | 1, 11 |
| ☐ | Dashboard: college counts, department table (attendance, CIE, official eligibility, pass % titled **"Subject pass rate"** (`labels.resultsPassPercent`, also on `/principal/departments…`), fees outstanding / overdue, open requests), fees by head, requests waiting, lab escalations count, placements. | `GET /principal/dashboard` | 11 |
| ☐ | Department list and drill-down (per-section rows, department fees). | `GET /principal/departments`, `GET /principal/departments/:id` | 11 |
| ☐ | Fees report with group-by switch (department / program / head) and department filter. | `GET /principal/fees` | 11 |
| ☐ | Named defaulters list (college-wide), filters: department, minimum overdue; paginated. | `GET /principal/fees/defaulters` | 11 |
| ☐ | Lab issues the HOD has not settled (3+ days, or no HOD). | `GET /principal/labs/escalations` | 11 |
| ☐ | Requests inbox with decide action (TC, Branch Change, …). | `GET /requests/inbox`, `POST /requests/:id/decision` | 2, 11 |

## Dean portal (new — no screens exist yet)

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Dean login (`portal: "dean"`) and a dean portal shell. A faculty member who is dean logs in to the dean portal for these screens. | `POST /auth/login` | 1, 10 |
| ☐ | Dashboard: college figures, department table, workflow bottlenecks (who it waits on, days), request counts. | `GET /dean/dashboard` | 10 |
| ☐ | Department → sections → section drill-down (subjects, students with approved CIE and academic eligibility). | `GET /dean/departments/:id/academics`, `GET /dean/sections/:id/academics` | 10 |
| ☐ | Workflow list with status / kind / department filters. | `GET /dean/workflows` | 10 |
| ☐ | Eligibility everywhere in the dean portal: title **"Academic eligibility"** (use `labels.academicEligibility`). Show the result as given, including **"Not Eligible – non-academic hold"** (own colour, never shown as eligible); don't mention fees. Counts include `notEligibleNonAcademicHold`. Field names: `academicEligibility`. | `GET /dean/eligibility`, `/dean/dashboard`, `/dean/departments/:id/academics`, `/dean/sections/:id/academics` | 10+ |
| ☐ | Results pass % by department / semester / subject, titled **"Subject pass rate"** (`label`; dashboard `labels.subjectPassRate`). | `GET /dean/results` | 10, 13+ |
| ☐ | Requests inbox (academic requests escalated to the dean). | `GET /requests/inbox` | 2, 10 |

## HOD portal

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | HOD screens need a **HOD-portal** session (`POST /auth/login {portal: "hod"}` or `switch-portal`); the same person's faculty session gets 403 here (and uses `/faculty-portal` for their own classes). | `/hod-portal/*` | 7 |
| ☐ | **HOD of several departments:** show a department picker and send `?departmentId=` on every call; without it → `400 DEPARTMENT_REQUIRED` with `error.details.departments`. Optional `?year=` everywhere. | `/hod-portal/*` | 7 |
| ☐ | Approvals: list (`view=waiting|all`), the review screen (every subject, every student, history), approve / return (remarks required) and reopen (reason ≥ 10 characters). Replace any screen that approved IA / attendance through older routes. | `/hod-portal/approvals[/:sectionId/:kind[/decision|/reopen]]` | 7 |
| ☐ | Sections list and section detail (subjects incl. teachers from other departments, CIE summary, low-attendance list). | `GET /hod-portal/sections[/:sectionId]` | 7 |
| ☐ | Appointments: class teacher (department faculty only), CRs (full list), coordinator roles (full set). | `PUT /hod-portal/sections/:id/class-teacher`, `/crs`, `PUT /hod-portal/faculty/:id/coordinator-roles` | 7 |
| ☐ | Timetable: move from the legacy `/hod/academic/timetable` to the HOD portal; show `409 TIMETABLE_CLASH` messages (section or teacher already busy). | `GET/POST/PUT/DELETE /hod-portal/timetable` | 7 |
| ☐ | Fees: department summary and named defaulters (filters: section, overdue only; paged). | `GET /hod-portal/fees` | 7 |
| ☐ | Labs: escalated issues — resolve / close (notes required) or send back to the in-charge. | `GET /hod-portal/labs`, `POST /hod-portal/labs/issues/:id/status` | 7 |
| ☐ | Department requests stay in the common inbox. | `GET /requests/inbox` | 2 |

## Lab technician portal

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Lab screens need a **lab-portal** session (`portal: "lab"`). A 404 on a lab means the technician was taken off it: refresh the dashboard. A 401 with no labs left means the lab portal is closed. | `/lab/*` | 8 |
| ☐ | Dashboard per lab: equipment counts, open issues (with who has them), low stock, maintenance due, today's bookings. | `GET /lab/dashboard` | 8 |
| ☐ | Equipment register and edit; condemned items are read-only (409). Maintenance log form with an optional "set status" (e.g. back to working). | `/lab/labs/:labId/equipment[/:id[/maintenance]]` | 8 |
| ☐ | Report an issue (severity; optional equipment). Show who it went to: the in-charge, or the HOD when the lab has no in-charge. | `POST /lab/labs/:labId/issues` | 8 |
| ☐ | Stock count screen (existing items by id, new by name) and consumable requests with cancel / mark fulfilled. Show `409 NO_LAB_INCHARGE`. | `PUT /lab/labs/:labId/consumables`, `/consumable-requests[/:id/cancel|/fulfil]` | 8 |
| ☐ | Bookings are read-only. | `GET /lab/labs/:labId/bookings?date=` | 8 |
| ☐ | Technician requests: the generic form with `labId` (400 without it). | `POST /requests` | 2, 8 |

## Faculty portal

| ✓ | What | API | Step |
|---|---|---|---|
| ☐ | Move faculty screens from the legacy `/attendance`, `/ia-marks`, `/assignments` routes to the faculty portal. The legacy routes use the employee id from the session; the new ones scope everything to the logged-in faculty member. | `/faculty-portal/*` | 6 |
| ☐ | Dashboard: sections that don't apply to the user (`classTeacher`, `mentees`, `labs`) are `null` — hide them. | `GET /faculty-portal/dashboard` | 6 |
| ☐ | Attendance: send **one record per enrolled student** and every period at once (`periods: [3,4]`). A 400 lists the `missing` students. Future dates are refused. | `GET/PUT /faculty-portal/classes/:classId/attendance` | 6 |
| ☐ | IA marks: whole numbers 0..`settings.iaTestMaxMarks`; send only the tests you change (`null` clears one). Enter 0 for an absent student — submission is refused (409) while any mark is missing. | `GET/PUT /faculty-portal/classes/:classId/marks` | 6 |
| ☐ | **Locked (423)** after submission: show the class as read-only (`locked: true`). If returned, show the class teacher's `returnedRemarks`. | marks / attendance / assignments | 6 |
| ☐ | Assignments: create, edit, grade (`markGraded: true` makes it count in CIE). | `/faculty-portal/classes/:classId/assignments[/:id[/grades]]` | 6 |
| ☐ | Submit a class to the class teacher (IA or attendance). | `POST /faculty-portal/classes/:classId/submit` | 6 |
| ☐ | Class teacher screens: section overview (`workflows.IA.canForward`), return a subject (remarks required), forward to the HOD, section students. | `/faculty-portal/class-teacher/*` | 6 |
| ☐ | **Class teacher of several sections:** show a section picker and always send `sectionId` (query on GET, body on POST/PUT). Without it the server returns `400 SECTION_REQUIRED` with `error.details.sections` — use that list to build the picker. Dashboard `classTeacher` is a **list** of per-section summaries. | `/faculty-portal/class-teacher/*`, `GET /faculty-portal/dashboard` | 6 |
| ☐ | CR appointment: send the **full list** of CRs (0–2); 409 `LIMIT_EXCEEDED` above the limit. | `PUT /faculty-portal/class-teacher/crs {studentIds}` | 6 |
| ☐ | Mentor screens: mentees, mentee detail (meetings and risks), add meeting, add / update risk (notes required to resolve). The CIE in mentor lists counts HOD-approved subjects only. | `/faculty-portal/mentees[/:studentId[/meetings|/risks[/:riskId]]]` | 6 |
| ☐ | Lab in-charge screens: labs with open issues and pending consumables; issue status, escalate to HOD (reason ≥ 5 characters), approve / reject consumables (remarks required to reject). | `/faculty-portal/labs/*` | 6 |
