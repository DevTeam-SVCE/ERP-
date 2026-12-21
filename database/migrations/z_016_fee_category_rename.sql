-- =============================================================================
-- z_016_fee_category_rename.sql
-- =============================================================================
-- PURPOSE
--   Rename three fee_category values in fee_structures to match the
--   institution's exact terminology:
--     Tuition   -> Academic
--     Transport -> Transportation
--     Examination stays as Examination (already correct)
--
-- APPROACH
--   The fee_category column has a CHECK constraint. In PostgreSQL you cannot
--   alter a CHECK constraint in place — the constraint must be dropped and
--   recreated with the new allowed values.
--
--   Steps:
--     1. Drop the existing CHECK constraint.
--     2. Update any existing fee_structures rows with old category names.
--        (On the current database there are no rows, but this is safe either way.)
--     3. Add the new CHECK constraint with the correct category names.
--
--   The final allowed set is:
--     Academic, Transportation, Examination, Laboratory, Library,
--     Hostel, Development, Sports, Miscellaneous, Fine
--
-- SAFE TO RERUN
--   Constraint drop uses IF EXISTS equivalent (DO block checks first).
--   UPDATE affects 0 rows on empty table — no error.
--   ADD CONSTRAINT is guarded by a DO block to skip if already present.
-- =============================================================================

-- Step 1: Drop the old CHECK constraint
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fee_structures_fee_category_check'
      AND conrelid = 'fee_structures'::regclass
  ) THEN
    ALTER TABLE fee_structures DROP CONSTRAINT fee_structures_fee_category_check;
  END IF;
END;
$$;

-- Step 2: Rename any existing rows with old category values
UPDATE fee_structures SET fee_category = 'Academic'       WHERE fee_category = 'Tuition';
UPDATE fee_structures SET fee_category = 'Transportation'  WHERE fee_category = 'Transport';

-- Step 3: Add the new CHECK constraint with correct category names
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'fee_structures_fee_category_check'
      AND conrelid = 'fee_structures'::regclass
  ) THEN
    ALTER TABLE fee_structures
      ADD CONSTRAINT fee_structures_fee_category_check
      CHECK (fee_category IN (
        'Academic',
        'Transportation',
        'Examination',
        'Laboratory',
        'Library',
        'Hostel',
        'Development',
        'Sports',
        'Miscellaneous',
        'Fine'
      ));
  END IF;
END;
$$;

COMMENT ON COLUMN fee_structures.fee_category IS
  'Fee category. The three primary categories are: '
  'Academic (tuition and academic charges), '
  'Transportation (bus and transport fees), '
  'Examination (exam and assessment fees). '
  'Additional categories: Laboratory, Library, Hostel, Development, '
  'Sports, Miscellaneous, Fine.';
