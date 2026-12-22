# 2026-12-22 — three students whose section was in another department, deleted

Approved by the project owner on 2026-12-22, after the read-only report on
section / department mismatches (z_039). Scope: **`education_erp` (2 rows)
and `erp_p1_backup` (1 row) only**. `database/erp_complete_backup.sql` was not
changed. No other database was touched.

| DB | library_id | USN | name | phone | gender | department | section | program |
|---|---|---|---|---|---|---|---|---|
| education_erp | 24cs100 | 1ve24cs133 | vishnu | 8050082001 | Male | 3 (CSE-DS) | 9 "B", sem 1 (belongs to CSE) | 1 (BE) |
| education_erp | 24cs123 | 1ve24cs122 | vishnu | 8050082001 | Male | 7 (CIVIL) | 9 "B", sem 1 (belongs to CSE) | 1 (BE) |
| erp_p1_backup | 2344 | 214435 | subhi | 1234567898 | Female | 2 (CSE-AI) | 17 "C", sem 1 (belongs to CSE) | 1 (BE) |

Each had exactly one linked row: its z_038 academic-year undo row in
`student_academic_year_fixes` (fix ids 2, 1 and 3). There were no logins,
parents, fees, attendance, marks, audit entries or other references.

**Before the delete**
- Backups (pg_dump custom format), in `ERP main/db_backups/`:
  - `education_erp_before_student_delete_20261222_194315.dump`, SHA-256 `efebfa32…49976327`;
  - `erp_p1_backup_before_student_delete_20261222_194315.dump`, SHA-256 `a8c5513c…30bebb61`.
- Each backup was checked by restoring it into a scratch database: row counts
  were identical in all tables (92 and 85). The scratch database was then dropped.

**The delete**
- Scripts: `2026-12-22_education_erp_delete_section_mismatch_students.sql` and
  `2026-12-22_erp_p1_backup_delete_section_mismatch_students.sql`.
- Each was first run with `ROLLBACK` in place of `COMMIT`. All checks passed
  and nothing changed. That dry run used audit ids 223, 224 and 1737 from the
  sequence, so those ids do not exist.
- Then each ran as one transaction:
  1. Lock the rows.
  2. Re-check references and abort on any:
     - the fix rows must be exactly the expected ids;
     - every other foreign key to `students` (24 tables in education_erp, 21 in
       erp_p1_backup);
     - every other table's `student_id` / `library_id` / `usn` /
       `student_library_id` / `record_id` column, matching library id or USN;
     - logins in `users`.
  3. Write one `audit_logs` row per student (`STUDENT_DELETED`, module
     `data_cleanup`). `old_value` holds the full row plus its fix rows
     (`_academic_year_fixes`); `new_value` holds the reason and the backup file.
     Audit ids: **225** (24cs123) and **226** (24cs100) in education_erp, **1738**
     (2344) in erp_p1_backup.
  4. Delete the fix rows, then the students. Abort unless exactly 2 (1) rows
     are deleted at each step.

**Undo**
- Restore the dump.
- Or re-insert from `audit_logs.old_value`:

  ```sql
  INSERT INTO students
  SELECT * FROM jsonb_populate_record(NULL::students, old_value - '_academic_year_fixes')
  ```

  then the fix rows from `old_value->'_academic_year_fixes'`. Since z_039 the
  trigger rejects these rows (section of another department), so disable
  `trg_students_section_department` for that insert.
