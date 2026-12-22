# 2026-12-22 — two test students deleted from `erp_p1_backup`

Approved by the project owner on 2026-12-22 (after the z_038 report). Scope:
**the `erp_p1_backup` database only**. `database/erp_complete_backup.sql` was
not changed, so rebuilding `erp_p1_backup` from that dump brings both rows back.
No other database was touched.

| library_id | USN | name | phone | gender | status | academic_year | program | department | section |
|---|---|---|---|---|---|---|---|---|---|
| 555555555555 | 555555555 | as | 1234556677 | Female | Enrolled | 555 | 1 (Bachelor of Engineering) | 7 (CIVIL) | 1 ("A", belongs to department 1) |
| 56676 | 5467986 | hhh | 6875755658 | Female | Enrolled | 26 | 3 (Master of Business Administration) | 2 (CSE-AI) | 1 ("A", belongs to department 1) |

Both were created on 2026-09-19 and had no linked records.

**Before the delete**
- Backup: `ERP main/db_backups/erp_p1_backup_before_student_delete_20261222_130028.dump`
  (pg_dump custom format, SHA-256 `f7c00243…ee7fa35af`).
- The backup was checked by restoring it into a scratch database: row counts
  were identical in all 85 tables. The scratch database was then dropped.

**The delete** (`2026-12-22_erp_p1_backup_delete_test_students.sql`) ran as one transaction:
1. Lock the two rows.
2. Re-check references and abort on any:
   - all 22 foreign keys to `students`;
   - every other table's `student_id` / `library_id` / `usn` /
     `student_library_id` / `record_id` column, matching either library id
     or USN;
   - logins in `users`.

   All were clean.
3. Write one `audit_logs` row per student (`action = STUDENT_DELETED`,
   `module = data_cleanup`, `old_value` = the full row, `new_value` = reason
   and backup file). These are audit ids 546 and 547.
4. Delete exactly those 2 rows; abort unless exactly 2 are deleted.

An earlier attempt the same minute rolled back before changing anything:
its row-count guard `(1/0)` is folded to a constant when the query is
planned, so it always fails. It was replaced by the `GET DIAGNOSTICS` check.

**Undo**
- Restore the dump above.
- Or re-insert from `audit_logs.old_value`:

  ```sql
  INSERT INTO students SELECT * FROM jsonb_populate_record(NULL::students, old_value)
  ```

  for audit ids 546 and 547. With z_038's CHECK in place, drop or relax it
  first: the stored years are not standard.
