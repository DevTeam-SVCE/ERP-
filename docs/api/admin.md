# Admin — `/api/admin`

Phase 3 step 13. Code: `routes/adminPortal.routes.js` → `controllers/adminPortalController.js`
→ `services/adminPortalService.js` → `repositories/adminPortalRepository.js`.
Tests: `tests/db/adminPortal.test.js`.

**Access:** role `admin` or `super_admin` on an **admin-portal session**
(`POST /auth/login { portal: "admin" }`). Any other portal's token → 403.
These actions also need `super_admin`:
- granting or revoking `admin` / `super_admin`;
- resetting, deactivating or editing an account that holds `admin` / `super_admin`.

Nobody can deactivate, reset or remove the admin role of their own account
(409 `OWN_ACCOUNT`), and the last active super admin cannot be removed
(409 `LAST_SUPER_ADMIN`).

**Audit:** every write (✎) goes to `audit_logs`. A temporary password is
returned once, in the response, and is never logged, audited or stored
except as a bcrypt hash. No response carries a password hash or token.

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/dashboard` | One call; shape below. |
| GET | `/admin/accounts?kind=&status=&role=&search=&page=&pageSize=` | `kind` ∈ faculty, student, staff, parent, officer. |
| POST | `/admin/accounts` | ✎ `{ kind, facultyId \| studentId \| staffId \| parentId }`, or `{ kind: "officer", username, email }`. Optional `username` / `email` override. Returns `{ account, temporaryPassword, shownOnce }`. |
| PATCH | `/admin/accounts/:userId` | ✎ `{ username?, email? }`; 409 `DUPLICATE` (`details.field`). |
| POST | `/admin/accounts/:userId/reset-password` | ✎ New temporary password; every session of that user ends at once. |
| PATCH | `/admin/accounts/:userId/status` | ✎ `{ status: active \| inactive }`; deactivation ends sessions and the next request is refused. |
| GET | `/admin/roles/assignments?role=&departmentId=` | Current holders (staff roles; students / parents left out). |
| PUT | `/admin/roles/college/:role` | ✎ `role` ∈ md, principal, dean. `{ userId }` hands over: the old holder loses the role in the same transaction; both are notified. |
| PUT | `/admin/roles/hod/:departmentId` | ✎ `{ facultyId }` hand-over. The faculty member must be in that department (400 `WRONG_DEPARTMENT`), have a login (409 `NO_LOGIN`) and be active. |
| POST / DELETE | `/admin/roles/grants` | ✎ Body for both: `{ userId, role, departmentId? }`; rules below. |
| GET | `/admin/parents?search=&page=` | With linked children. |
| POST | `/admin/parents` | ✎ `{ name, phone?, email?, children?: [{ studentId, relationship? }] }`; same phone (last 10 digits) → 409. |
| PUT | `/admin/parents/:parentId` | ✎ `{ name?, phone?, email?, status? }`; `inactive` also deactivates the parent's login. |
| PUT | `/admin/parents/:parentId/children` | ✎ `{ children: [{ studentId, relationship?, isPrimary? }] }` **replaces** the set; answers `{ children, removed }`. `relationship` ∈ Father, Mother, Guardian (default), Sibling, Other. |
| GET · POST | `/admin/labs` | ✎ `{ labName, labCode?, departmentId, capacity?, location?, facultyInchargeId? }`. |
| PUT | `/admin/labs/:labId` | ✎ Any of the above plus `isActive`. |
| PUT | `/admin/labs/:labId/staff` | ✎ `{ staffIds: [...] }` replaces the active technicians (`{ added, removed }`). The lab technician role follows automatically. |
| GET | `/admin/lab-issues/unassigned` | Open lab issues nobody can act on. `problem` is one of:<br>• `nobody_assigned`: no in-charge, HOD or principal when it was raised;<br>• `escalated_to_inactive_account`;<br>• `incharge_without_active_login`.<br>Each item also has `canRouteNow` and a `message`. The dashboard shows the count (`labs.unassignedIssues`), and admins are notified when such an issue is raised. |
| POST | `/admin/lab-issues/:issueId/route` | ✎ Routes the issue again after an appointment: in-charge (active login), else HOD, else principal. The new holder is notified. 409 `NO_ONE_TO_ROUTE_TO` if there is still nobody, 409 `ISSUE_CLOSED`. |
| GET | `/admin/academic-settings` · `/admin/academic-settings/:academicYear` | All years / one year (404 if none). |
| PUT | `/admin/academic-settings/:academicYear` | ✎ Changed fields only (camelCase of the `academic_settings` columns). A new year copies the latest year's values first. Breaking a DB rule → 400 `SETTINGS_INVALID`. The audit keeps the previous values. |
| GET · POST | `/admin/master/:kind` | ✎ `kind` ∈ departments, programs, sections, subjects. `?departmentId=` filter. Duplicate code / name → 409 `DUPLICATE`. |
| PUT | `/admin/master/:kind/:id` | ✎ |
| GET | `/admin/requests/config` | Request types with their decision rules and type routes, plus the category routes. |
| PUT | `/admin/requests/types/:typeId` | ✎ `{ isActive?, decisionLevel?, requiresDates?, allowsSectionRequests?, description? }`. |
| POST | `/admin/requests/decision-rules` | ✎ `{ requestTypeId, requesterKind?, maxDays?, decisionRole, notes? }`. `decisionRole` must be in the type's approval chain (400 `DECISION_ROLE_NOT_IN_CHAIN`, which lists the chains). |
| DELETE | `/admin/requests/decision-rules/:ruleId` | ✎ Deactivates the rule. |
| PUT | `/admin/requests/routes/:kind/:id` | ✎ `kind` ∈ category, type. `{ approverRole?, scopeRule?, escalateAfterDays?, isActive? }`; `md` is never an approver. |
| GET · POST | `/admin/admissions/intake` | ✎ `{ academicYear, programId, departmentId?, quota, sanctionedSeats }` upsert. GET adds filled seats and fill %. |
| GET | `/admin/audit-logs?userId=&module=&action=&from=&to=&recordId=&page=` | Newest first. |
| POST | `/admin/imports/:kind?dryRun=true` | ✎ `kind` ∈ students, faculty, parents, exam-results. Send `multipart/form-data` with `file` (CSV / XLSX, first sheet, header row) or JSON `{ rows: [...] }`. |

Request-routing edits apply to requests raised afterwards. A request already
in flight keeps the decision point fixed when it was raised.

## Role grants (`/admin/roles/grants`)

**Accepted roles**
- `md`, `principal`, `dean`: only while vacant; otherwise 409 `ROLE_EXCLUSIVE` (use the hand-over).
- `hod` + `departmentId`: only while vacant; the person must be a faculty member of that department.
- Coordinators (`exam_coordinator`, `placement_coordinator`, `timetable_coordinator`, `cultural_coordinator`) + `departmentId`: faculty only. They are stored in `coordinator_assignments`.
- `admin`, `super_admin`: `super_admin` callers only.

**Refused** (409 `ROLE_MANAGED_ELSEWHERE`): `class_teacher`, `cr`, `mentor`, `faculty`, `student`, `parent`, `lab_technician`.
- Class teachers and CRs: HOD / class teacher.
- `lab_technician`: `PUT /admin/labs/:labId/staff`.
- `faculty`, `student`, `parent`: follow their records.

A missing `departmentId` → 400 `DEPARTMENT_REQUIRED`. The answer is
`{ userId, role, departmentId, active, changed }`. Granting twice is a no-op
(`changed: false`).

**Effect:** roles are re-read on every request, so a grant, revoke or
hand-over applies on the holder's next request. An old holder's token for that
portal stops working (401 / 403); no re-login is needed for the remaining roles.

## Accounts

- **Default usernames** (override with `username`):
  - faculty: the faculty record's username;
  - students: `stu_<libraryId>`;
  - lab / non-teaching staff: `staff_<employeeId>`;
  - parents: `parent_<parentId>`.
  - With no e-mail: `<username>@no-email.invalid`.
- **Faculty** get a login automatically when the faculty row is created (DB
  trigger). For them, POST answers 409 `ACCOUNT_EXISTS`: use reset-password to
  issue a temporary password. POST creates a login only for old faculty rows
  without one.
- **Temporary password:**
  - 12 letters and digits;
  - `must_change_password = true`: the holder can only change their password until they do;
  - **valid for 72 hours** (`temp_password_expires_at`). After that, login with
    it answers **401 `TEMP_PASSWORD_EXPIRED`** (enforced at login since step 13);
    a wrong password still answers `INVALID_CREDENTIALS`.

## Imports

All or nothing, in one transaction.
1. With `?dryRun=true`, the import checks every row (required fields, codes,
   duplicates within the file and against the database) and answers
   `{ rows, errors, errorList: [{ row, field, message }] }`. `row` is the
   spreadsheet row number (header = row 1).
2. A real run with any error answers **422 `IMPORT_HAS_ERRORS`** (same list
   in `details.errors`) and writes nothing.
3. Limits: at most 5000 rows and 10 MB.

Headers match case-insensitively and ignore spaces and punctuation
("Library ID" = `libraryId`).

| kind | Columns (* required) | Notes |
|---|---|---|
| students | libraryId\*, usn, name\*, gender\* (Male/Female/Other), email, phone, programCode\*, departmentCode\*, semester\* (1–8), section\*, academicYear\*, admissionYear, admissionQuota | academicYear normalised to `YYYY-YY` (z_038 rules). No login is created: use POST /admin/accounts. |
| faculty | employeeId\*, name\*, email\*, phone, designation\*, departmentCode\*, username (default: employeeId lower-case) | The login is created by the DB trigger; issue passwords with reset-password. |
| parents | name\*, phone\*, email, studentLibraryId\*, relationship | Rows with the same phone (last 10 digits) are one parent with several children. An existing parent with that phone is reused (its name is kept). **Name check:** see "Parent name mismatch" below. |
| exam-results | libraryId\*, subjectCode\*, academicYear\*, examType\* (SEE/Backlog/Supplementary/Practical/CIE-Consolidated), attempt (default 1), marksObtained, maxMarks, grade, resultStatus\* (pending/pass/fail/absent/withheld/cancelled), publish (yes/true/1) | Written through the controlled writer (`source = admin_import`), upsert on (student, subject, year, exam type, attempt). Answers `batchId` (`import_batch_id`). A published result stays published. |

Answer `{ kind, rows, errors, warnings, dryRun, committed, created, linked?, batchId?, errorList, warningList }`.

### Parent name mismatch (parents import)

A warning `{ row, field: "name", code: "PARENT_NAME_MISMATCH", name, existingName, existingParentId | sameAsRow, message }`
appears for a row whose phone matches:
- an **existing parent** with a different name, or
- an **earlier row in the file** with a different name (both would become one parent).

Names are compared ignoring case, full stops and extra spaces.

1. The dry run lists the warnings.
2. A real run with any warned row not confirmed answers **409
   `PARENT_CONFIRMATION_REQUIRED`** (`details.warnings` = the unconfirmed
   rows) and writes nothing.
3. To confirm, send the row numbers: `?confirmRows=3,5` (works with file
   uploads too) or `confirmRows: [3, 5]` in a JSON body. Every warned row
   must be confirmed.

Confirmed rows link to the matched parent. The audit entry lists them, with
both names, under `confirmedNameMismatches`.
Audited as `IMPORT_<KIND>` (counts only, no row data).

## GET /admin/dashboard

```json
{
  "success": true,
  "data": {
    "accounts": { "active": 2614, "inactive": 31, "mustChangePassword": 120, "lockedNow": 2,
                  "withoutLogin": { "faculty": 0, "students": 14, "parents": 210, "labStaff": 1 } },
    "roles": { "md": "Dr. …", "principal": "Dr. …", "dean": "Dr. …",
               "hodsMissing": ["CIVIL"], "sectionsWithoutClassTeacher": 3 },
    "academicSettings": { "academicYear": "2026-27", "semesterType": "ODD", "minAttendance": 85, "minCie": 20 },
    "imports": [ { "kind": "students", "at": "2026-08-01T05:00:00Z", "by": "admin", "rows": 640, "errors": 0 } ],
    "labs": { "unassignedIssues": 1 },
    "recentAudit": [ { "at": "2026-10-01T06:00:00Z", "user": "admin", "action": "ROLE_HANDOVER", "module": "roles", "recordId": "812" } ]
  }
}
```

The older admin routes stay for the current frontend, behind the access checks:
- `/api/students`
- `/api/admin/faculty` and `/api/admin/non-teaching-staff` (mounted before this router)
- `/api/admin-users`
- `/api/export`
- `/api/transfer`
- `/api/settings`
- `/api/audit-logs`
