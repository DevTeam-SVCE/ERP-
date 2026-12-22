# SVCE Unified ERP — Database Deliverables

PostgreSQL is the only data store. The backend talks to it with raw parameterized queries (`pg`); no ORM runs at runtime, and Prisma is not part of setup or runtime. All schema changes are applied through plain SQL files.

## A. Database Setup

**Required PostgreSQL version:** 13 or later (developed and verified on PostgreSQL 18.4).

**Required database name:** `education_erp`.

### Create the local database

```bash
psql -U postgres -c "CREATE DATABASE education_erp;"
```

### Apply the base schema and seed

From the repository root:

```bash
psql -U postgres -d education_erp -f database/unified_schema.sql
psql -U postgres -d education_erp -f database/unified_seed_empty.sql
```

`unified_schema.sql` creates the 25 core tables, functions, triggers and indexes. `unified_seed_empty.sql` seeds roles, departments, programs, semesters, sections, academic settings and the admin user.

### Run the migrations — exact execution order

The backend bootstrap (`unified_backend/src/config/dbBootstrap.js`) discovers every `.sql` file in both migration directories, de-duplicates by filename (backend directory wins), and executes them in alphabetical filename order. To reproduce that manually, run the files in exactly this order:

```bash
# Backend migrations (unified_backend/database/migrations/)
psql -U postgres -d education_erp -f unified_backend/database/migrations/add_audit_log_department_scope.sql
psql -U postgres -d education_erp -f unified_backend/database/migrations/add_faculty_documents_table.sql
psql -U postgres -d education_erp -f unified_backend/database/migrations/add_non_teaching_staff_tables.sql
psql -U postgres -d education_erp -f unified_backend/database/migrations/migrate_industry_projects.sql

# Root migrations (database/migrations/)
psql -U postgres -d education_erp -f database/migrations/add_meeting_management.sql
psql -U postgres -d education_erp -f database/migrations/add_meeting_management_external_url.sql
psql -U postgres -d education_erp -f database/migrations/add_schedules_idempotency_fix.sql
psql -U postgres -d education_erp -f database/migrations/add_schedules_table.sql
psql -U postgres -d education_erp -f database/migrations/remove_schedule_end_time.sql
psql -U postgres -d education_erp -f database/migrations/z_001_roles_and_user_roles.sql
psql -U postgres -d education_erp -f database/migrations/z_002_parents_and_cr.sql
psql -U postgres -d education_erp -f database/migrations/z_003_mentor_system.sql
psql -U postgres -d education_erp -f database/migrations/z_004_class_teacher.sql
psql -U postgres -d education_erp -f database/migrations/z_005_ia_submission_workflow.sql
psql -U postgres -d education_erp -f database/migrations/z_006_laboratories.sql
psql -U postgres -d education_erp -f database/migrations/z_007_fees.sql
psql -U postgres -d education_erp -f database/migrations/z_008_exam_results.sql
psql -U postgres -d education_erp -f database/migrations/z_009_placements.sql
psql -U postgres -d education_erp -f database/migrations/z_010_admissions.sql
psql -U postgres -d education_erp -f database/migrations/z_011_requests_and_approvals.sql
psql -U postgres -d education_erp -f database/migrations/z_012_announcements_and_tasks.sql
psql -U postgres -d education_erp -f database/migrations/z_013_integrity_corrections.sql
psql -U postgres -d education_erp -f database/migrations/z_014_dashboard_views.sql
psql -U postgres -d education_erp -f database/migrations/z_015_user_roles_null_uniqueness_fix.sql
psql -U postgres -d education_erp -f database/migrations/z_016_fee_category_rename.sql
psql -U postgres -d education_erp -f database/migrations/z_017_auth_and_identity.sql
psql -U postgres -d education_erp -f database/migrations/z_018_roles_single_source.sql
psql -U postgres -d education_erp -f database/migrations/z_019_academic_settings.sql
psql -U postgres -d education_erp -f database/migrations/z_020_cr_limit.sql
psql -U postgres -d education_erp -f database/migrations/z_021_attendance_periods.sql
psql -U postgres -d education_erp -f database/migrations/z_022_academic_workflow.sql
psql -U postgres -d education_erp -f database/migrations/z_023_fees_ledger.sql
psql -U postgres -d education_erp -f database/migrations/z_024_requests_routing.sql
psql -U postgres -d education_erp -f database/migrations/z_025_labs.sql
psql -U postgres -d education_erp -f database/migrations/z_026_admissions_intake.sql
psql -U postgres -d education_erp -f database/migrations/z_027_exam_results_guard.sql
psql -U postgres -d education_erp -f database/migrations/z_028_types_and_indexes.sql
psql -U postgres -d education_erp -f database/migrations/z_029_exam_feed.sql
```

The bootstrap runs all of this in ONE transaction under an advisory lock (`pg_advisory_xact_lock`), so two backend instances starting together cannot interleave DDL, and any failure rolls the whole start back. Every migration is idempotent and re-runs on every start; one-time data backfills are recorded in `schema_backfills` and never repeat.

`add_schedules_idempotency_fix.sql` must run immediately before `add_schedules_table.sql` (its filename guarantees this order). It drops the schedules updated_at trigger so the older migration's plain `CREATE TRIGGER` succeeds on every startup, keeping the bootstrap transaction green so later migrations always apply.

### Automatic setup alternative

Starting the backend runs everything above automatically:

```bash
cd unified_backend
npm install
npm start
```

The startup bootstrap applies the schema, seeds and every migration in the order listed above, so a fresh clone reaches the full 81-table state with no manual SQL steps.

### Verify successful setup

```bash
psql -U postgres -d education_erp -c "
SELECT
  (SELECT COUNT(*) FROM information_schema.tables
   WHERE table_schema='public' AND table_type='BASE TABLE') AS tables,
  (SELECT COUNT(*) FROM information_schema.views
   WHERE table_schema='public') AS views,
  (SELECT COUNT(*) FROM information_schema.views
   WHERE table_schema='exam_feed') AS exam_feed_views,
  (SELECT COUNT(*) FROM roles) AS roles,
  (SELECT COUNT(*) FROM departments) AS departments,
  (SELECT COUNT(*) FROM users WHERE username='admin') AS admin_user;"
```

Expected result:

```
 tables | views | exam_feed_views | roles | departments | admin_user
--------+-------+-----------------+-------+-------------+------------
     81 |    17 |               6 |    17 |           8 |          1
```

### Restore the complete backup

```bash
psql -U postgres -c "CREATE DATABASE education_erp_restored;"
psql -U postgres -d education_erp_restored -f database/erp_complete_backup.sql
```

The backup predates Phase 1B: restored as-is it contains 59 tables, 9 views and 15 roles. Point the backend at it (or run the migrations above) and the bootstrap upgrades it in place to 81 tables, 17 + 6 views and 17 roles; existing faculty keep their passwords (D1, verified by `npm run test:db`).

## B. Previously Existing Tables

36 tables existed before the new migrations (verified against `unified_schema.sql`, the four backend migrations and the four root migrations that predate the `z_*` series):

`roles`, `users`, `refresh_tokens`, `departments`, `programs`, `semesters`, `sections`, `faculty`, `faculty_subjects`, `students`, `subjects`, `classes`, `timetable`, `attendance`, `ia_marks`, `assignments`, `assignment_submissions`, `activities`, `achievements`, `student_transfers`, `coordinator_assignments`, `academic_settings`, `notifications`, `settings`, `audit_logs`, `schedules`, `staff_departments`, `non_teaching_staff`, `faculty_documents`, `meetings`, `meeting_participants`, `meeting_approvals`, `meeting_notifications`, `meeting_documents`, `meeting_minutes`, `meeting_action_items`.

## C. Newly Added Tables

23 tables were created by the `z_*` migrations. `user_roles` and `roles` seeding extend existing objects and are not new tables; the tables below are all new.

**Roles and user-role assignments**
- `user_roles` — normalized multi-role assignments per user with optional scope columns and activation state.

**Parents and student-parent relationships**
- `parents` — guardian identity with optional portal login credentials.
- `student_parents` — junction table linking students to guardians with relationship type and primary-contact flag.

**CR assignments**
- `cr_assignments` — Class Representative assignment per section and academic year, with history and an active-flag uniqueness rule.

**Mentor system**
- `mentor_assignments` — faculty-to-student mentor assignments per academic year with history.
- `mentor_activities` — mentor-recorded advisory observations with optional follow-up tracking.
- `mentor_meetings` — lightweight 1:1 mentor-student meeting log.
- `student_risk_records` — actionable risk flags with review and resolution tracking.

**Class teacher assignments**
- `class_teacher_assignments` — historical class teacher assignment per section per year (complements the existing `classes.class_teacher_id` pointer).

**IA submission workflow**
- `ia_submission_status` — per-class, per-assessment-cycle submission states (draft/submitted/approved/returned) with approver identity and JSONB history.

**Laboratories and bookings**
- `laboratories` — laboratory inventory per department.
- `lab_bookings` — time-slot reservations with a trigger that rejects overlapping active bookings.

**Fee management**
- `fee_structures` — fee line items per program, academic year, optional semester and category.
- `fee_payments` — individual student payment events with mode, references and status.

**Examination results**
- `exam_results` — SEE/backlog result rows per student, subject, attempt, distinct from IA marks.

**Placements**
- `placement_drives` — recruitment drives with eligibility, coordinator and status.
- `placements` — individual placement outcomes linked to drives.

**Admissions**
- `admission_applications` — prospective applicants kept separate from enrolled students, with conversion link to `students`.

**Requests and approvals**
- `request_types` — master request categories (9 rows seeded).
- `requests` — student or faculty request submissions.
- `request_approvals` — multi-level approval chain per request.

**Announcements and administrative tasks**
- `announcements` — broadcast messages scoped to section, department or institution.
- `administrative_tasks` — workspace tasks with assignee, priority, due date and status.

## D. Modified Existing Tables

- `students` — added column `is_cr BOOLEAN NOT NULL DEFAULT FALSE` (denormalized cache; `cr_assignments` is authoritative) plus a partial index on `is_cr`.
- `activities` — column `student_id` made nullable by the pre-existing `migrate_industry_projects.sql`; migration `z_013` added trigger `trg_guard_activity_student_id` rejecting NULL `student_id` for any activity type except `IndustryProject`.
- `audit_logs` — columns `department_id` and `performed_by_employee_id` added by the pre-existing `add_audit_log_department_scope.sql`, with supporting indexes.
- `fee_structures` — the `fee_category` CHECK constraint was dropped and recreated by `z_016` with the corrected category names.

## E. Roles and Scope

`roles` holds 15 rows: the original 8 (`super_admin`, `admin`, `hod`, `faculty`, `timetable_coordinator`, `exam_coordinator`, `cultural_coordinator`, `placement_coordinator`) and 7 added by `z_001` (`student`, `cr`, `parent`, `mentor`, `dean`, `principal`, `md`).

`user_roles` is the normalized multi-role mapping. One user may hold several roles; each row can be scoped:

- `scope_department_id` — restricts the role to one department (NULL = institution-wide).
- `scope_section_id` — narrows further to one section (used for CR and class-teacher style roles).
- `scope_academic_year` — time-boxes the assignment.
- `is_active` — enables or disables the assignment without deleting history.

The original `users.role_id` single-role column is kept for backward compatibility; since `z_018` its admin / super_admin values are mirrored into `user_roles`, which is the single source of truth (see section L). Role rows in the database never grant access by themselves; backend authorization must consult `user_roles` (or the token claims derived from it) and enforce scope.

## F. Fee Management

The three required categories are enforced by the live CHECK constraint on `fee_structures.fee_category` (verified via `pg_get_constraintdef`):

- **Academic** — tuition and academic charges (renamed from `Tuition` by `z_016`).
- **Transportation** — transport fees (renamed from `Transport` by `z_016`).
- **Examination** — exam and assessment fees.

Additional allowed values: `Laboratory`, `Library`, `Hostel`, `Development`, `Sports`, `Miscellaneous`, `Fine`.

`fee_structures` defines one line item per academic year + program (+ optional semester) + category, with amount, due date and active flag. Two partial unique indexes keep those combinations unique whether or not a semester is set. `fee_payments` references `fee_structures.fee_structure_id` and stores per-payment events (amount, mode, transaction and receipt references, status). Partial payments are supported because amounts are per event; outstanding balances are computed as the sum of applicable fee lines minus completed payments — never stored. Payments in `pending` status are treated as unconfirmed and do not count as collected.

## G. Relationships and Constraints

Primary keys: every table has a single-column primary key except the junction tables `faculty_subjects` (faculty_id, subject_id) and `student_parents` (student_id, parent_id). `students` is keyed by `library_id` (VARCHAR) rather than a sequence. `users.student_id` references `students.library_id`; faculty references use the numeric `faculty.faculty_id`, except `faculty_documents`, `audit_logs.performed_by_employee_id` and `meeting_notifications.recipient_employee_id`, which reference `faculty.employee_id` directly.

Foreign keys: 137 declared relationships (full list with ON DELETE/ON UPDATE actions in `ER_DIAGRAM_SCHEMA.md`, section B). Representative rules:

- Ownership cascade: attendance, IA marks, submissions, activities, achievements and mentoring rows cascade with their student.
- Master-data protection: departments, programs, semesters, sections, subjects and classes are referenced with RESTRICT.
- Audit preservation: `exam_results`, `fee_payments` and `placements` RESTRICT on `students` so financial and academic records are never silently deleted; approver and recorder identities use SET NULL to keep history when accounts are removed.

Unique constraints and indexes (46 non-PK unique indexes, full list in `ER_DIAGRAM_SCHEMA.md`, section C) include: timetable slot uniqueness per class; one attendance row per student/class/date; one IA mark row per student/class; composite uniqueness on `classes` (semester, section, subject, year) and `sections` (name, semester, department); junction uniqueness on `faculty_subjects`, `student_parents`, `coordinator_assignments` and `user_roles`; and partial unique indexes enforcing one active CR, class teacher and mentor per section/student/year, one fee line per year/program/category (with and without semester), one IA submission workflow per class/cycle/year, one exam result per student/subject/year/type/attempt, and one un-scoped role row per user/role.

## H. Dashboard Views

Nine views exist (verified in `information_schema.views`):

- `v_student_attendance_summary` — per student per class attendance counts and percentage.
- `v_ia_marks_summary` — per student per class IA marks with submission workflow status.
- `v_department_headcount` — per department faculty and student counts by status.
- `v_placement_summary` — per department per year placement statistics.
- `v_department_performance_summary` — per department per year attendance and IA averages.
- `v_fee_collection_summary` — per program per year billed versus collected fees.
- `v_admission_summary` — per program per year application funnel counts.
- `v_mentor_student_summary` — per mentor active mentee, risk and meeting counts.
- `v_hod_department_summary` — composite per-department HOD dashboard summary.

`v_md_dashboard_summary`, `v_principal_dashboard_summary` and `v_dean_dashboard_summary` do **not** physically exist. The MD, Principal and Dean portals compose the views above directly with role-appropriate filters. Views enforce no access control; backend queries must scope rows per role.

## I. Migration History

25 migration files total: 4 in `unified_backend/database/migrations/` and 21 in `database/migrations/`, executed in the alphabetical order shown in section A.

**Original migrations (8)**
1. `add_audit_log_department_scope.sql` — adds department and faculty-actor columns plus indexes to `audit_logs`.
2. `add_faculty_documents_table.sql` — creates `faculty_documents`.
3. `add_non_teaching_staff_tables.sql` — creates `staff_departments` and `non_teaching_staff`.
4. `migrate_industry_projects.sql` — drops NOT NULL on `activities.student_id`.
5. `add_meeting_management.sql` — creates the seven meeting tables with triggers and indexes.
6. `add_meeting_management_external_url.sql` — adds `external_meeting_url` to `meetings`.
7. `add_schedules_table.sql` — creates `schedules` with indexes and updated-at trigger.
8. `remove_schedule_end_time.sql` — drops `schedules.end_time`.

**Original `z_*` feature migrations (14)**
9. `z_001_roles_and_user_roles.sql` — inserts 7 roles; creates `user_roles`.
10. `z_002_parents_and_cr.sql` — creates `parents`, `student_parents`, `cr_assignments` with CR validation trigger.
11. `z_003_mentor_system.sql` — creates the four mentor/risk tables.
12. `z_004_class_teacher.sql` — creates `class_teacher_assignments`.
13. `z_005_ia_submission_workflow.sql` — creates `ia_submission_status`.
14. `z_006_laboratories.sql` — creates `laboratories` and `lab_bookings` with the overlap trigger.
15. `z_007_fees.sql` — creates `fee_structures` and `fee_payments`.
16. `z_008_exam_results.sql` — creates `exam_results`.
17. `z_009_placements.sql` — creates `placement_drives` and `placements`.
18. `z_010_admissions.sql` — creates `admission_applications`.
19. `z_011_requests_and_approvals.sql` — creates `request_types` (9 seeded rows), `requests`, `request_approvals`.
20. `z_012_announcements_and_tasks.sql` — creates `announcements` and `administrative_tasks`.
21. `z_013_integrity_corrections.sql` — adds `students.is_cr`, installs the activities NULL-guard trigger, removes a malformed fee uniqueness constraint.
22. `z_014_dashboard_views.sql` — creates the nine views.

**Schedules idempotency correction (1)**
23. `add_schedules_idempotency_fix.sql` — drops `schedules_updated_at_trigger` so the older `add_schedules_table.sql` re-applies cleanly on every bootstrap run.

**user_roles uniqueness correction (1)**
24. `z_015_user_roles_null_uniqueness_fix.sql` — removes duplicate un-scoped `user_roles` rows and adds partial unique index `uq_user_roles_null_scope`.

**Fee category update (1)**
25. `z_016_fee_category_rename.sql` — renames `Tuition`→`Academic` and `Transport`→`Transportation` and recreates the `fee_structures.fee_category` CHECK constraint.

**Count reconciliation:** earlier reports cited 22 migrations because they predate the last three files (the schedules fix and `z_015`/`z_016`). The verified total is **25**: 8 original + 14 feature + 1 schedules fix + 1 user_roles fix + 1 fee category update.

## J. Testing and Verification

All items below were executed against the live local PostgreSQL 18.4 instance during this phase.

**PASS**
- Fresh database build: schema, seed and all 25 migrations applied in order to a disposable database; final state 59 tables, 9 views, 15 roles, admin user present.
- Repeat execution (idempotency): the complete sequence was run a second time against the same database; every file re-ran without error, including `add_schedules_table.sql` after the idempotency fix.
- Existing database compatibility: all three new files (`add_schedules_idempotency_fix.sql`, `z_015`, `z_016`) applied to the populated `education_erp` database without error.
- Foreign-key checks: catalog extraction returned 137 FKs with zero data-type mismatches between FK columns and referenced keys.
- Unique constraint checks: the `user_roles` duplicate un-scoped role insert that previously succeeded is now rejected by `uq_user_roles_null_scope`; partial unique indexes for CR, class teacher, mentor, fees, IA submission and exam results are present with verified definitions.
- Fee category checks: the live CHECK constraint on `fee_structures.fee_category` contains `Academic`, `Transportation` and `Examination`; the pre-rename value `Tuition` is absent from the retained backup.
- Existing data preservation: after all migrations, `education_erp` retained 8 departments, 8 faculty, 6 students, 4 users including the active admin account, and 15 roles.
- Backup restoration: `erp_complete_backup.sql` restored into a disposable database with no critical errors; verification confirmed 59 tables, 9 views and 15 roles before the disposable database was dropped.

**NOT TESTED**
- Repeat-execution behaviour under the Node bootstrap process itself (the equivalent statement sequence was executed directly through `psql`, which exercises the same SQL files in the same order).
- Performance/load behaviour of the new indexes; no representative production data volumes exist yet.

**FAIL** — none.

## K. Final Database Inventory

| Measure | Count |
|---|---|
| Original tables | 36 |
| Newly created tables | 23 |
| Existing tables modified | 4 |
| Final base tables | 59 |
| Views | 9 |
| Roles | 15 |
| Migration files | 25 |

Reconciliation: 36 original + 23 new = 59 base tables. Views are counted separately and are not included in the table counts. The four modified tables (`students`, `activities`, `audit_logs`, `fee_structures`) are part of the 36 original tables, not the new set.

## L. Phase 1B — `z_017` … `z_029`

Approved decisions D1–D6 (see `CHANGELOG_BACKEND.md` and `docs/DB_AUDIT.md`). Every file is idempotent and runs on every start through the real bootstrap.

| File | What it does |
|---|---|
| `z_017_auth_and_identity` | **D1.** Faculty logins live in `users` (hashes copied, no password changes); `faculty.password_hash` is never read — a write is moved into `users` by `trg_faculty_credentials_to_users`. One login per person (`users.faculty_id / student_id / staff_id` unique, at most one set). `login_attempts`; refresh-token rotation columns. Parents never hold a password. |
| `z_018_roles_single_source` | **D2.** `user_roles` is authoritative. College roles (MD, principal, dean) one holder; HOD one per department; class teacher one per section/year (`uq_user_roles_exclusive`). Assignment tables drive `user_roles`; the legacy columns are trigger-kept read-only caches. `user_role_history`. New roles `lab_technician`, `class_teacher`. |
| `z_019_academic_settings` | **D6.** Every IA / CIE / attendance / fee number lives in `academic_settings` (tests counted 2, raw max 20, IA and assignments fed /50 and scaled to /25, CIE /50, min CIE 20, attendance 85 / 80 / 75, max CRs 2 …). IA marks are validated against it. |
| `z_020_cr_limit` | **D3.** Drops `uq_cr_active_section`; at most `max_crs_per_section` active CRs per section and year (ELIM1). |
| `z_021_attendance_periods` | **D4.** `attendance.period` 1–8; unique (student, class, date, period); existing rows backfilled from the timetable, else period 1. `v_attendance_period_summary`. |
| `z_022_academic_workflow` | IA and attendance approval: subject teacher → class teacher (can return with remarks, forwards only when every subject is in) → HOD of the **section's** department (approve / return; only the HOD reopens, reason ≥ 10 chars). Locks on every path (EL423). One history row and a notification per step. `attendance_final_summary` freezes the % at approval. `v_cie_marks`. |
| `z_023_fees_ledger` | `fee_heads`, `student_fee_demands`, `fee_payment_allocations`, `fee_receipts`, `fee_refunds`, `fee_adjustments`, `payment_gateway_events`; gateway ids and receipt numbers unique; payments, allocations, receipts immutable; no over-allocation or over-refund (EFN01). `v_student_fee_dues`. |
| `z_024_requests_routing` | `request_routes` (requester kind × category × level → role + scope; class teacher / lab in-charge → HOD → dean or principal; never MD). Any login can raise a request; a CR can raise one for the class. Requester / author FKs RESTRICT. |
| `z_025_labs` | Faculty in-charge per lab; technicians, equipment, issues (routed to the in-charge, escalated to the HOD), maintenance, consumables. `v_user_labs`. |
| `z_026_admissions_intake` | `admission_intake` seat matrix; MD views with totals only. |
| `z_027_exam_results_guard` | **D5.** `exam_results` writable only inside a transaction declared as `exam_module` or `admin_import` (`unified_backend/src/repositories/examResults.writer.js`); `source` stamped. |
| `z_028_types_and_indexes` | Lossless type widening (audit §3.2) and indexes on FK / dashboard columns. |
| `z_029_exam_feed` | Schema `exam_feed`: rules, students, **HOD-approved** IA / CIE, **finalised** attendance, fee clearance, eligibility (`Eligible` / `Condonation` / `Not Eligible` / `Marks pending` with reasons) in the exam module's field names. |

**One approved edit to an existing migration:** `z_002_parents_and_cr.sql` line 80 — the unique index `uq_cr_active_section` became the plain index `idx_cr_active_section` (it is re-created on every start, so `z_020` alone could not lift the one-CR limit).

**New tables (22):** `schema_backfills`, `login_attempts`, `user_role_history`, `section_workflows`, `class_workflows`, `academic_workflow_history`, `attendance_final_summary`, `fee_heads`, `student_fee_demands`, `fee_payment_allocations`, `fee_receipts`, `fee_refunds`, `fee_adjustments`, `payment_gateway_events`, `request_routes`, `lab_staff_assignments`, `lab_equipment`, `lab_issue_reports`, `lab_maintenance_logs`, `lab_consumables`, `lab_consumable_requests`, `admission_intake`.

**New views (14):** public `v_attendance_period_summary`, `v_cie_marks`, `ia_workflow_history`, `attendance_workflow_history`, `v_student_fee_dues`, `v_user_labs`, `v_md_admission_intake`, `v_md_dashboard_summary`; `exam_feed.v_rules`, `v_students`, `v_final_ia_marks`, `v_attendance_summary`, `v_fee_clearance`, `v_exam_eligibility`.

**Deprecated columns** (kept, never written by the app; full list in `ER_DIAGRAM_SCHEMA.md` section H): `faculty.password_hash`, `parents.password_hash`, `faculty.is_hod`, `faculty.coordinator_roles`, `students.is_cr`, `classes.class_teacher_id`, `departments.hod_faculty_id` (caches, refreshed one-way by triggers; a direct write fails with EPR03), `ia_marks.average` and `ia_marks.ia3` (not used for CIE), `users.role_id`.

**Database error codes** raised by triggers and workflow functions, mapped to HTTP by `unified_backend/src/utils/dbErrors.js`:

| SQLSTATE | Meaning | HTTP |
|---|---|---|
| `EL423` | record locked (submitted / approved IA or attendance) | 423 |
| `EWF01` | workflow step not allowed now | 409 |
| `EFN01` | financial record immutable / over-allocation / over-refund | 409 |
| `EPR03` | not permitted (wrong actor, read-only cache, guarded table) | 403 |
| `ELIM1` | limit exceeded | 409 |
| `EVAL1` | invalid value | 400 |

**Tests**

- `database/tests/phase1_constraints.sql` — 152 must-succeed / must-fail cases, all in one rolled-back transaction: `psql -U postgres -d <db> -v ON_ERROR_STOP=1 -v nullout=/dev/null -f database/tests/phase1_constraints.sql` (use `nullout=NUL` on Windows).
- `cd unified_backend && TEST_PG_DATABASE=<bootstrapped db> npm run test:db` — runs the SQL suite plus login (every faculty / HOD keeps its password; admin portal rejects non-admins), per-period attendance through the controllers (incl. 423 when locked) and CIE parity with the exam module. All rolled back.
- Verified: fresh database bootstrapped twice and the restored backup bootstrapped twice through `initializeDatabase()`; all tests pass on both.

**Phase 1B inventory**

| Measure | Before | After |
|---|---|---|
| Base tables | 59 | 81 |
| Views (public) | 9 | 17 |
| Views (exam_feed) | 0 | 6 |
| Roles | 15 | 17 |
| Foreign keys | 137 | 196 |
| Migration files | 25 | 38 |

`ER_DIAGRAM_SCHEMA.md` is generated from the live catalog: `node database/tools/generate_er_schema.js <database>`.

## M. Phase 3 — `z_030` onward

| Migration | What it does |
|---|---|
| `z_030_auth_sessions` | Parent logins get the `parent` role from `parents.user_id` (revoked on unlink / deactivation; every-boot grant for linked parents that never had one). Indexes for login identifiers (lower e-mail, last 10 phone digits, upper USN) and the per-request session check (`refresh_tokens.family_id` where not revoked). |
| `z_031_requests_engine` | `request_types.decision_level` (level whose approval decides; defaults by type, admin edits kept). `request_approvals` statuses `forwarded` / `escalated` / `skipped` / `withdrawn` (system steps need no approver). `requests.current_scope_rule` and FK on `current_lab_id`. `notifications.category / entity_type / entity_id` for deep links. Indexes for parent / student request lookups and unread notifications. |
| `z_032_request_decision_rules` | `request_decision_rules` (type × requester kind × max days → decision role; MD excluded; one active rule per band). Defaults seeded once per type (`request_types.decision_rules_seeded_at`), admin edits kept on re-run. New types Attendance Condonation, Re-test, Subject Change, Transfer Certificate. `request_types.requires_dates` (Leave, Duty Leave). `requests.decides_at_level / decides_at_role` fixed when raised. |
| `z_033_student_portal` | `academic_settings.show_provisional_marks` (Q4, default FALSE): students / parents see IA and CIE only after HOD approval unless switched on. No new indexes (existing ones cover the portal's reads). |
| `z_034_branch_change_and_assignment_marks` | `request_type_routes` (approval chain per request type × requester kind; replaces the category chain for that type; MD excluded). Types Section Change (HOD decides) and Branch Change (class teacher → HOD → dean → principal; principal decides); Transfer deactivated once. `academic_settings.show_graded_assignment_marks` (default TRUE). `request_routes` unchanged. |
| `z_035_cr_portal` | `request_types.allows_section_requests` — types a CR may raise for the whole section (set once for Class Request; admin changes kept). |
| `z_036_fee_orders` | `fee_order_lines` (which demands an online order is meant to pay; insert-only, allocated when the payment completes) and `fee_receipt_seq` (receipt numbers `SVCE-<yy>-<000001>`). |
| `z_037_lab_issue_principal_fallback` | Fix for z_025: a new issue for a lab with no in-charge whose department has no HOD was refused (escalated to nobody). Now it goes to the principal (`fn_principal_user()`); with no principal account it stays open and unassigned. |
| `z_038_normalise_student_academic_year` | `students.academic_year` → `YYYY-YY` where there is one reading ("2024-2025" → "2024-25", "26-27" → "2026-27"); old values in `student_academic_year_fixes` (undo); the rest left and listed (NOTICE); `CHECK chk_students_academic_year_format … NOT VALID` for new writes (`VALIDATE CONSTRAINT` once the manual rows are fixed). The backend normalises on every student write. |
| `z_039_student_section_department` | A student's section must belong to the student's department: checked on INSERT and when `section_id` / `department_id` changes (unrelated updates to older mismatched rows still work; existing rows are not checked). A section with students cannot move to another department. SQLSTATE `ESEC1` → 400 `SECTION_DEPARTMENT_MISMATCH`. |
| `z_040_program_departments` | `program_departments (program_id, department_id)`: the departments that offer a program, created **empty** (filled after the owner approves the pairs). `programs.total_semesters` (CHECK 1–12): BE 8, MTECH 4, MCA 4, MBA 4, set only where empty. A student's program must be offered by their department, checked on INSERT and when `program_id` / `department_id` changes; a program with no pairs yet is not checked. A pair used by students cannot be removed. SQLSTATE `EPRG1` → 400 `PROGRAM_NOT_IN_DEPARTMENT`. `programs.department_id` stays as the owning department. |

