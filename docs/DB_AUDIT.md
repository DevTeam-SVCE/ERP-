# SVCE ERP: database audit (Phase 1A)

**Date:** 2026-12-21. **Scope:** `database/unified_schema.sql`, all 25 migrations, `database/README.md`, `database/ER_DIAGRAM_SCHEMA.md`, and the **live** database after a real `initializeDatabase()` bootstrap.

**Status:** this is a read-only audit. Nothing in the schema has changed yet.

| Artifact | Purpose |
|---|---|
| `docs/audit/phase1a_evidence.sql` | 32 statements that prove or disprove each issue. They run inside a transaction and roll back. |
| `docs/audit/catalog_snapshot.md` | Full live catalog: 59 tables by module, every FK with its delete rule and types, unique indexes, triggers, functions, FKs without an index. |

Reproduce the evidence with:

```bash
psql -U postgres -d <db> -v ON_ERROR_STOP=1 -f docs/audit/phase1a_evidence.sql
```

---

## 1. Live database summary

| Object | Count | Notes |
|---|---|---|
| Base tables | **59** | 36 from the base schema and older migrations, 23 from `z_001` to `z_016` |
| Views | **9** | All in `z_014_dashboard_views.sql`: `v_student_attendance_summary`, `v_ia_marks_summary`, `v_department_headcount`, `v_placement_summary`, `v_department_performance_summary`, `v_fee_collection_summary`, `v_admission_summary`, `v_mentor_student_summary`, `v_hod_department_summary` |
| Triggers (user) | 48 | 39 are `updated_at` triggers. The 9 business triggers are listed below. |
| Functions | 10 | |
| Indexes | 260 | 46 of them unique (excluding primary keys) |
| FKs with no index on the referencing column | **48** | Listed in the catalog appendix |
| Roles seeded | 15 | No `lab_technician` |

**Business triggers:**

- `trg_validate_cr_assignment`: a CR must be in the section.
- `trg_validate_student_section`: a student's section must belong to the student's semester. It does **not** check the department.
- `trg_lab_booking_overlap`
- `trg_prevent_faculty_double_booking` (timetable)
- `trg_guard_activity_student_id`: installed only if the existing data is clean (see §3.4).
- Four meeting / schedule `updated_at` variants.

**Fresh vs backup.** A fresh database and `erp_complete_backup.sql` (dumped by PG 18.4, restored on PG 17.11) are **structurally identical** after bootstrap. `pg_dump -s` differs only in how CHECK constraints are printed. Both bootstrap twice without error since the Phase 0 fix.

---

## 2. Known issues: verdicts with evidence

The "Evidence" column refers to the row numbers printed by `phase1a_evidence.sql`.

| # | Issue | Verdict | Evidence |
|---|---|---|---|
| 1 | More than one active Dean / Principal / MD | **Confirmed** | Row 1: two users get `dean` with NULL scope, and the insert succeeds. Nothing limits a role to one holder. HOD isn't limited either: row 3 shows two users as active HOD of CSE. |
| 2 | `uq_user_roles_active` ignores `is_active`; NULL scopes are distinct | **Confirmed, two ways** | (a) Row 2: the same user gets `hod` scoped to CSE twice. The `scope_section_id` NULL makes the rows "distinct", and `z_015` only covers the case where *all three* scopes are NULL. (b) Row 4: after a role is deactivated, re-granting it fails on `uq_user_roles_null_scope`, because the inactive row still counts. |
| 3 | Only 1 active CR per section/year; the college needs 2 | **Confirmed** | Row 6 fails on `uq_cr_active_section`. Row 7: the existing check that a CR belongs to the section works and must be kept. |
| 4 | Roles stored in too many places | **Confirmed** | Rows 8, 9 and 30 show they can drift apart. Full list in §4. |
| 5 | `parents.password_hash` exists | **Confirmed** | Row 10: a parent can hold its own password hash and have no `users` row. No backend code reads it today (grep). |
| 6 | Lab technicians can't log in | **Confirmed** | Rows 11 and 12: there is no `users.staff_id` and no `lab_technician` role. `non_teaching_staff` has no credentials and nothing links to it. |
| 7 | Labs have no faculty in-charge, equipment, issues or consumables | **Confirmed** | Rows 13 and 14. Row 15: the double-booking trigger works and must be kept. |
| 8 | IA workflow: no class-teacher stage, JSONB history, no lock | **Confirmed** | Row 16: the CHECK allows only 4 states. Row 17: after IA-1 is `approved`, `UPDATE ia_marks SET ia1 = 20` and then `DELETE` both succeed. `z_005` says the lock is "enforced in API layer". It isn't, and `/ia-marks` writes directly. Also `ia_submission_status.academic_year` duplicates `classes.academic_year` and can disagree with it. |
| 9 | Fees: payments mutable; no dues, gateway ids or refunds | **Confirmed** | Row 18: a `completed` payment's amount can be changed to 1 and the row deleted. Row 19: a duplicate `receipt_number` is accepted (no UNIQUE). Row 20: no gateway columns. Also: `fee_payments.fee_structure_id` is NOT NULL, so one payment can't cover several dues, and there are no per-student demands, concessions, late fees or refunds. |
| 10 | Requester FKs `SET NULL` conflict with the "exactly one" CHECK | **Confirmed** | Row 21: deleting a faculty member who raised a request fails with `violates check constraint "chk_request_requester"`, a confusing message. Row 22: there's no `requester_user_id`, so parents, lab technicians and a CR acting for a class can't raise requests. **The same flaw affects `announcements`** (row 23: `chk_announcement_author`). `request_approvals.chk_approver_identity` is the same pattern but tolerates NULLs only while `status = 'pending'`. |
| 11 | `academic_settings` has no attendance / CIE settings | **Confirmed** | Row 24. The table has only `academic_year` and `current_semester_type`. The DuckDB analytics thresholds live in `.env` (`ATTENDANCE_THRESHOLD_*`), a second source of truth. |
| 12 | No `exam_feed` views; no intake / seat matrix | **Confirmed** | Rows 25 and 26. `v_admission_summary` counts applications but has no sanctioned seats to compare against. |
| 13 | `exam_results` can be typed by anyone | **Confirmed** | Row 27: any DB writer can insert a result and change `fail` → `pass`. There's no source column and no guard. `entered_by` is `SET NULL`, so even who did it can be lost. `attempt_number` exists and is in the unique key, which is good. |

### Things that turned out fine

- **Subject identity:** `subjects.subject_code` is already globally **UNIQUE** (row 28), so the exam feed can key subjects on it.
- **Migration order:** the README's manual list (lines 33–60) **matches** the bootstrap's sorted order exactly. The suspected mismatch isn't real.
- **Schedules migrations:** `add_schedules_idempotency_fix.sql` runs *before* `add_schedules_table.sql`. That's intentional and harmless. It only does `DROP TRIGGER IF EXISTS … ON schedules`, which is a no-op notice on a fresh DB, so that the older file's plain `CREATE TRIGGER` doesn't fail on the second boot. A fresh DB bootstraps.

---

## 3. Other findings

### 3.1 Bootstrap behaviour that constrains every future migration

1. **Every migration re-runs on every start, in one transaction.** This has three consequences:
   - **A later migration can't relax an earlier unique index.** For example, `z_002` runs `CREATE UNIQUE INDEX IF NOT EXISTS uq_cr_active_section` on every boot. If `z_018` dropped it and a section then had 2 CRs, the next boot would fail in `z_002` and the server would not start. This decides how issue 3 can be fixed (see decision **D3**).
   - **Data-changing statements re-run.** `z_015` deletes duplicate NULL-scope `user_roles` rows on every boot, and `z_016` drops and re-adds a CHECK on every boot. Any design that keeps inactive history rows in `user_roles` would have them **silently deleted** by `z_015`. The fix list avoids that: history goes in its own table.
   - **No lock against concurrent starts.** Two backend instances starting together run the same DDL at the same time and can deadlock. Fix: `pg_advisory_xact_lock` at the start of the bootstrap transaction. That's a JS change, proposed as fix F0.
2. **`z_013` installs `trg_guard_activity_student_id` only if the existing data is clean.** Otherwise it logs a NOTICE and skips silently. The fresh and backup DBs both have it installed today.
3. **Default admin:** the bootstrap recreates `admin` / `Admin@123` (a hard-coded bcrypt hash) if it's missing, and `LOGIN_CREDENTIALS.md` documents that password. Nothing forces a change on first login. This is addressed by `must_change_password` in Phase 1B and Phase 3.1.
4. **The README's order of steps is wrong.** Line 75 says the bootstrap "applies the schema, seeds and every migration". The real order is **schema → migrations → seed → admin**. Line 283 admits the Node bootstrap itself was never tested, and it was in fact broken at `z_013` until the Phase 0 fix.

### 3.2 Type mismatches

| Column | Type | References | Type there | Safe fix |
|---|---|---|---|---|
| `audit_logs.department_id` | `integer` | `departments.department_id` | `bigint` | Widen to `bigint` (lossless) |
| `audit_logs.performed_by_employee_id` | `varchar(20)` | `faculty.employee_id` | `varchar(50)` | Widen to `varchar(50)` (lossless; no view depends on it) |
| `faculty_documents.employee_id` | `varchar(20)` | `faculty.employee_id` | `varchar(50)` | Widen to `varchar(50)` |
| `faculty_documents.document_id`, `staff_departments.staff_dept_id` | `serial` (int) | n/a | the convention is `bigserial` | Document only. Widening a PK changes the sequence and FK types for no real gain at this size. |
| `schedules.user_id` | `varchar(50)` | none: a "loose" mix of `employee_id` and admin username | n/a | Document only. Needs an identity decision; `z_013` already documented this. |
| `audit_logs.department_id` / `performed_by_employee_id` | FK `NO ACTION` | | | Fine for an audit table. Records stay as long as the referenced rows exist. |

Other observations:

- `students.department_id` vs `sections.department_id`: `trg_validate_student_section` checks the semester only, so a student can belong to an ECE section while recorded as CSE.
- `ia_marks.ia1..ia3` are `INTEGER CHECK 0..20`, so half marks are impossible and the maximum is hard-coded. That clashes with "IA max marks from `academic_settings`". The fix list adds the setting but keeps 20 as the DB ceiling (decision **D6**).
- `attendance` allows **one row per student × class × date** (row 29). Two periods of the same subject on one day (common for labs) can't be recorded separately. See decision **D4**.

### 3.3 Duplicate sources of truth

| Fact | Stored in | Read by today |
|---|---|---|
| **Login credentials** | `users.password_hash` (admin), **`faculty.password_hash` + `faculty.username`** (faculty / HOD), `parents.password_hash` (unused) | `authService` and `slFacultyRepository` read **faculty.password_hash** for faculty and HOD logins. `users` is used only for admin. |
| **Role / permission** | `users.role_id`, `user_roles`, `faculty.is_hod`, `faculty.coordinator_roles` (a CSV string), `coordinator_assignments`, `students.is_cr`, `cr_assignments`, `classes.class_teacher_id`, `class_teacher_assignments`, `departments.hod_faculty_id`, `mentor_assignments` | Auth builds roles from `faculty.coordinator_roles` + `faculty.is_hod`. **`user_roles` isn't read anywhere.** |
| **HOD of a department** | `departments.hod_faculty_id`, `faculty.is_hod`, `user_roles(hod, dept)` | Row 9 shows they can disagree. |
| **Class teacher** | `classes.class_teacher_id` (per *subject class*), `class_teacher_assignments` (per *section*) | Row 30: different teachers can be recorded for the same section. |
| **CR** | `students.is_cr`, `cr_assignments`, `user_roles(cr)` | Row 8: a student can be flagged as CR with no assignment. |
| **User ↔ person link** | `users.faculty_id`, `users.student_id`, `parents.user_id` | Rows 31 and 32: one user can be both faculty and student, and two users can point at the same faculty member (no UNIQUE, no CHECK). |
| **Academic year of an IA cycle** | `classes.academic_year`, `ia_submission_status.academic_year` | |
| **Attendance thresholds** | `.env` `ATTENDANCE_THRESHOLD_*` (DuckDB analytics) | Will gain a DB home in `academic_settings`. |

### 3.4 Missing indexes for dashboards and filters

There are 48 FK columns with no index (full list in the appendix). The ones that matter for planned screens:

- `requests (status, created_at)`
- `request_approvals (approver_user_id, status)`
- `announcements (author_user_id)`
- `fee_payments (student_id, status)` (currently separate single-column indexes)
- `attendance (student_id, attendance_date)` (only the 3-column unique index exists)
- `attendance (class_id, attendance_date)`
- `ia_submission_status (approved_by, submitted_by)`
- `users (faculty_id)`, `users (student_id)`
- `parents (user_id)`
- `lab_bookings (class_id)`
- `exam_results (student_id, academic_year)`

### 3.5 Docs

- `ER_DIAGRAM_SCHEMA.md` and `database/README.md` mention all 59 tables and 9 views, so their counts are correct.
- `PROJECT_CONTEXT.txt` is missing **26 tables and all 9 views**: every table from `z_001` to `z_012`, plus `faculty_documents`, `non_teaching_staff` and `staff_departments`.
- `LOGIN_CREDENTIALS.md` says "8 roles". There are 15.

---

## 4. Proposed fixes (Phase 1B)

Each line gives the fix and the file it goes in. Nothing existing is edited unless decision **D3** is approved.

| Fix | What | File |
|---|---|---|
| **F0** | Bootstrap: take `pg_advisory_xact_lock(…)` first, so two instances can't run DDL concurrently (JS only) | `unified_backend/src/config/dbBootstrap.js` |
| **F1** | Roles: add `lab_technician`. Add `roles.exclusivity` (`college` for md/principal/dean, `department` for hod, NULL otherwise). Add `user_roles.exclusive_key`, set by a trigger (e.g. `dean` or `hod:3` while active, NULL otherwise), with a **real UNIQUE index** on it: one active Dean/Principal/MD and one HOD per department, race-safe. Add a UNIQUE expression index on `(user_id, role_id, COALESCE(dept,0), COALESCE(section,0), COALESCE(year,''))`: one row per user/role/scope, and re-granting reactivates that row. Add a `user_role_history` table (one row per grant/revoke/handover; kept out of `user_roles` because of `z_015`). Backfill `user_roles` from the legacy columns. | `z_017_roles_single_source.sql` |
| **F2** | Legacy role columns become **caches**: one-way triggers from `user_roles` keep `faculty.is_hod`, `departments.hod_faculty_id`, `faculty.coordinator_roles` and `students.is_cr` in sync. `cr_assignments` and `class_teacher_assignments` stay as the **assignment records** (with dates), and their triggers upsert the matching scoped `user_roles` row. `classes.class_teacher_id` is documented as deprecated. | `z_017_roles_single_source.sql` |
| **F3** | Logins: add `users.staff_id → non_teaching_staff` (nullable, UNIQUE), `users.parent_id → parents` (UNIQUE), UNIQUE `users.faculty_id` and `users.student_id`, and a CHECK that a user links to at most one person. Add `must_change_password`, `temp_password_expires_at`, `password_changed_at`, `login_attempts(identifier, portal, failed_count, locked_until, …)`, and rotation columns on `refresh_tokens` (`family_id`, `replaced_by_token_id`, `revoked_at`, `revoked_reason`, `last_used_at`, `portal`, `ip`, `user_agent`). Set `parents.password_hash` to NULL and add a COMMENT marking it deprecated. Backfill a `users` row for each faculty member who lacks one (decision **D1**). | `z_018_auth_hardening.sql` |
| **F4** | CR: allow up to **2** active CRs per section per year with a trigger (row lock on the section, so concurrent inserts can't both pass), keeping the membership check. Relaxing the index needs decision **D3**. | `z_019_cr_limit.sql` |
| **F5** | Labs: add `laboratories.faculty_incharge_id`, `lab_staff_assignments`, `lab_equipment`, `lab_issue_reports` (routed to the in-charge and escalatable to the HOD; status and escalation columns), `lab_maintenance_logs`, `lab_consumables`, `lab_consumable_requests`. The booking overlap trigger is kept. | `z_020_labs.sql` |
| **F6** | `academic_settings`: `min_attendance_percent` 85, `attendance_warning_percent` 80, `condonation_percent` 75, `ia_max_marks` 20, `cie_out_of` 50, `cie_ia_weight` 25, `cie_assignment_weight` 25, `min_cie` 20, `fee_clearance_required` true. Each gets a CHECK for range and ordering. | `z_021_academic_settings.sql` |
| **F7** | IA workflow: replace the status CHECK with `draft`, `submitted_to_class_teacher`, `returned_to_faculty`, `submitted_to_hod`, `returned_to_class_teacher`, `approved`, `reopened`. A **transition trigger** allows only legal moves. The HOD is the HOD of the **section's** department, recorded on the row. Reopen needs a reason of at least 10 characters. Add an `ia_workflow_history` table (one row per step, with actor user and remarks); the JSONB column is kept and frozen. Add an **`ia_marks` lock trigger**: while cycle *n* of a class is `submitted_to_hod` or `approved`, block INSERT/UPDATE of `ia<n>` and block DELETE. | `z_022_ia_workflow.sql` |
| **F8** | Attendance finalisation: `attendance_finalisation` (class × semester, same states and history), `attendance_final_summary` (a frozen snapshot), and a **lock trigger** on `attendance` once finalised. | `z_023_attendance_finalisation.sql` |
| **F9** | Fees: add `fee_heads` (maps each of the 10 `fee_category` values to a clearance group `academic` / `exam` / `other`), `student_fee_demands` (student × structure × term; amount, concession, late fee, `net_amount` generated, `paid_amount`, `status` maintained by the DB), `fee_payment_allocations`, gateway columns on `fee_payments` (`gateway`, UNIQUE `gateway_order_id`, UNIQUE `gateway_payment_id`, UNIQUE `receipt_number`), `fee_receipts` (a frozen JSONB snapshot), `fee_refunds`, `fee_adjustments`, and `payment_gateway_events` (webhook idempotency). `fee_payments.fee_structure_id` becomes nullable; new payments allocate through `fee_payment_allocations`. **Triggers:** amounts, allocations, receipts and refunds can't be updated or deleted; the only allowed status moves are `pending → completed / failed` and `completed → refunded`; over-allocation and over-refund are blocked. | `z_024_fees_ledger.sql` |
| **F10** | Requests: requester FKs change to **RESTRICT**. Add `requester_user_id` (any role) and `on_behalf_of_section_id` (for a CR acting for a class). The CHECK becomes "at least one requester". Add `request_types.category` (`academic` / `fees` / `administrative`), a `request_routes` table (type category → level → role → scope rule), and `requests.current_level`, `current_role`, `escalate_after`. Indexes on status and approver. **Announcements:** author FKs change to RESTRICT for the same reason. | `z_025_requests_routing.sql` |
| **F11** | Admissions: an `admission_intake` table (academic year × program × quota → sanctioned seats; UNIQUE). Add `v_md_admission_intake` (intake vs filled) and `v_md_dashboard_summary` (totals only: no names, USNs or ids). | `z_026_admissions_intake.sql` |
| **F12** | `exam_results`: add a `source` column (`exam_module` / `admin_import`) and an `import_batch_id`. A guard trigger rejects INSERT/UPDATE/DELETE unless the transaction has set `SET LOCAL erp.exam_results_writer = 'exam_module' \| 'admin_import'`, which only the integration and import services do. `entered_by` changes to RESTRICT. | `z_027_exam_results_guard.sql` |
| **F13** | Types: widen the three columns in §3.2. Add the indexes in §3.4. | `z_028_types_and_indexes.sql` |
| **F14** | Exam feed: `CREATE SCHEMA IF NOT EXISTS exam_feed`, with views `v_rules`, `v_students`, `v_final_ia_marks` (approved only; CIE out of 50), `v_attendance_summary` (live or frozen, plus `is_final`), `v_fee_clearance`, and `v_exam_eligibility` (`Eligible` / `Condonation` / `Not Eligible` / `Marks pending`, plus `reasons`). Students are keyed by `usn` and `library_id`, subjects by `subject_code`. An `exam_reader` role gets SELECT only. Adapted from the reference implementation's `docs/EXAM_MODULE_INTEGRATION.md`. | `z_029_exam_feed.sql` |
| **T** | `database/tests/phase1_constraints.sql`: must-fail and must-succeed cases for every fix above, plus the 13 issues. Runs against a fresh DB (bootstrapped twice) and the backup DB. | new |
| **Docs** | Update `database/README.md` and `ER_DIAGRAM_SCHEMA.md`. | n/a |

---

## 5. Decisions needed before Phase 1B

**D1. Faculty logins move into `users`.**
- **Recommended:** yes. Backfill one `users` row per faculty member, with username = `faculty.username` and the **same bcrypt hash** copied over, so nobody's password changes, and link it with `users.faculty_id`.
- This is the precondition for `user_roles` being the single source of truth, because `user_roles` needs a `user_id`.
- `faculty.password_hash` / `faculty.username` stay, marked deprecated. Phase 3.1 switches login to read `users`.
- Until then, the current faculty login keeps working unchanged.

**D2. Legacy role columns.**
- **Recommended:** keep them as caches, synced one way by triggers from `user_roles`.
- The alternative is to only mark them deprecated, which leaves existing screens reading stale data.

**D3. Relaxing the CR index created by `z_002`.** Because `z_002` re-creates `uq_cr_active_section` on every boot, the choices are:
- **(a) Recommended:** approve a one-line edit to `z_002_parents_and_cr.sql`, changing the index from `UNIQUE` to a normal index. This is the only edit to an existing migration I'm asking for.
- **(b)** Without editing `z_002`, `z_019` replaces the index with a **non-unique index of the same name**. `z_002`'s `IF NOT EXISTS` then skips it on later boots. This works but leaves a misleading `uq_` name.

**D4. Attendance granularity.**
- **Recommended:** keep one row per student × class × day for now, and document the limitation. Changing it affects the existing `/attendance` routes and DuckDB analytics.
- Choose "per period" if the college counts lab hours separately. I'd then add a `period_no` to the key in a migration with a backfill of 1.

**D5. Who may write `exam_results`.**
- **Recommended:** the transaction-setting guard in F12.
- The alternative is a separate DB role with GRANTs. That's stronger, but the backend connects as a single DB user today, so it would need a second connection pool.

**D6. IA scale.** The base schema allows integers 0–20 for `ia1`–`ia3`.
- **Recommended:** keep that ceiling and store `ia_max_marks = 20` in settings, with a CHECK keeping them consistent.
- Say so if the college uses half marks or a different maximum; the columns would then change to `NUMERIC(5,2)`.
