-- =============================================================================
-- z_013_integrity_corrections.sql
-- =============================================================================
-- PURPOSE
--   Addresses the verified integrity gaps from the architecture audit
--   that can be corrected through additive SQL without modifying existing
--   tables in a destructive way.
--
-- CORRECTIONS APPLIED
--
--   1. activities.student_id NULL guard
--      The migrate_industry_projects.sql migration dropped NOT NULL from
--      activities.student_id for all activity types. The database now permits
--      NULL student_id for ANY activity_type, not just IndustryProject.
--      We add a trigger that enforces the original intent: only IndustryProject
--      activity rows may have student_id = NULL.
--      SAFE: We first verify no existing non-IndustryProject rows have NULL
--      student_id before installing the trigger.
--
--   2. students.is_cr flag (additive column)
--      The cr_assignments table (z_002) is the authoritative source for CR
--      status. This column is a denormalized fast-read cache, consistent with
--      the existing coordinator_roles cache on faculty.
--
--   3. No correction to schedules.user_id FK
--      schedules.user_id is a loose VARCHAR(50) that stores employee_id or
--      admin username strings. Adding a FK is NOT safe because:
--        a) The column stores two different identity types (employee_id from
--           faculty, username from users) with no way to disambiguate at the
--           DB level without a schema redesign.
--        b) The bootstrap runs every startup and the schedule rows predate
--           the users/faculty rows in the transaction, potentially causing
--           FK violations.
--      This requires a backend identity-design decision. Documented in the
--      handoff report. No DB change is made here.
--
--   4. No correction to programs.department_id seeding
--      BE, MCA, MBA, MTECH are all seeded under the CSE department as
--      placeholders. Correcting this requires verified institution-specific
--      mapping data that is not available in the repository. A data migration
--      without that data would introduce incorrect relationships.
--      Documented in the handoff report.
--
-- DEPENDENCIES  activities  (unified_schema.sql + migrate_industry_projects.sql)
--               students    (unified_schema.sql)
-- SAFE TO RERUN  yes (trigger CREATE OR REPLACE; ADD COLUMN IF NOT EXISTS)
-- =============================================================================

-- ─── 1. activities.student_id NULL guard ─────────────────────────────────────

-- Safety check: confirm no non-IndustryProject rows currently have NULL
-- student_id. If any exist, we log a warning via RAISE NOTICE and skip the
-- trigger to avoid blocking startup on data already in the DB.
DO $$
DECLARE
  v_bad_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_bad_count
  FROM activities
  WHERE student_id IS NULL
    AND activity_type <> 'IndustryProject';

  IF v_bad_count > 0 THEN
    RAISE NOTICE
      'INTEGRITY WARNING: % non-IndustryProject activity rows have NULL student_id. '
      'The null-guard trigger will NOT be installed until these rows are corrected. '
      'Review activities table and set student_id for the affected rows.',
      v_bad_count;
  ELSE
    -- Safe to install the trigger
    EXECUTE $trigger$
      CREATE OR REPLACE FUNCTION fn_guard_activity_student_id()
      RETURNS TRIGGER AS $fn$
      BEGIN
        IF NEW.student_id IS NULL AND NEW.activity_type <> 'IndustryProject' THEN
          RAISE EXCEPTION
            'activity_type % requires a non-null student_id. '
            'Only IndustryProject activities may omit student_id.',
            NEW.activity_type;
        END IF;
        RETURN NEW;
      END;
      $fn$ LANGUAGE plpgsql;
    $trigger$;

    EXECUTE $trigger$
      DROP TRIGGER IF EXISTS trg_guard_activity_student_id ON activities;
      CREATE TRIGGER trg_guard_activity_student_id
        BEFORE INSERT OR UPDATE OF student_id, activity_type ON activities
        FOR EACH ROW EXECUTE FUNCTION fn_guard_activity_student_id();
    $trigger$;

    RAISE NOTICE 'activities student_id null-guard trigger installed successfully.';
  END IF;
END;
$$;

-- ─── 2. students.is_cr denormalized flag ──────────────────────────────────────
-- Additive column — denormalized cache matching the coordinator_roles
-- pattern on faculty. cr_assignments is the authoritative source.
ALTER TABLE students ADD COLUMN IF NOT EXISTS is_cr BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_students_is_cr ON students (is_cr) WHERE is_cr = TRUE;

COMMENT ON COLUMN students.is_cr IS
  'Denormalized cache. cr_assignments is the authoritative source. '
  'Backend must keep this in sync when cr_assignments changes.';

-- ─── 3. fee_structures UNIQUE constraint cleanup ──────────────────────────────
-- The z_007 migration included a UNIQUE constraint using COALESCE in the
-- column list which PostgreSQL does NOT support (expression uniqueness in
-- constraint must use an index, not inline). The two partial unique indexes
-- (uq_fee_struct_no_sem and uq_fee_struct_with_sem) in z_007 already handle
-- this correctly. We drop the malformed constraint if it was somehow created.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fee_structures_academic_year_program_id_coalesce_fee_categor_key'
      AND conrelid = 'fee_structures'::regclass
  ) THEN
    ALTER TABLE fee_structures DROP CONSTRAINT
      "fee_structures_academic_year_program_id_coalesce_fee_categor_key";
    RAISE NOTICE 'Dropped malformed COALESCE unique constraint from fee_structures.';
  END IF;
EXCEPTION
  WHEN undefined_table THEN
    NULL; -- fee_structures doesn't exist yet on this run
END;
$$;
