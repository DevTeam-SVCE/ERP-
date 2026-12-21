# Backend / Database Changelog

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
  with a trigger. The comment above the edited line in `z_002` still says
  "Only one active CR per section"; it was left unchanged because only the
  one-line edit was approved.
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
