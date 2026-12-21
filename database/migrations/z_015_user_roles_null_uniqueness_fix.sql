-- =============================================================================
-- z_015_user_roles_null_uniqueness_fix.sql
-- =============================================================================
-- PURPOSE
--   The UNIQUE constraint on user_roles(user_id, role_id,
--   scope_department_id, scope_section_id, scope_academic_year) does not
--   prevent duplicate rows when all three scope columns are NULL.
--   PostgreSQL treats NULL != NULL, so two rows with the same user_id +
--   role_id and all-NULL scope columns do not violate the constraint.
--   This was confirmed by live testing: a duplicate institution-wide role
--   assignment inserted without error.
--
-- FIX
--   Add a partial unique index covering the NULL-scope case:
--     (user_id, role_id) WHERE all scope columns are NULL
--   This prevents a user from holding the same institution-wide role twice.
--
-- SAFETY CHECK
--   Before adding the index, detect and remove any duplicate null-scope
--   rows that already exist (keeping the lowest user_role_id).
--   On a clean database this removes nothing.
--
-- SAFE TO RERUN
--   CREATE UNIQUE INDEX IF NOT EXISTS is idempotent.
--   The duplicate-cleanup CTE is also safe to rerun (deletes 0 rows if
--   no duplicates exist).
-- =============================================================================

-- Step 1: Remove any duplicate null-scope rows (keep lowest user_role_id)
DELETE FROM user_roles
WHERE user_role_id IN (
  SELECT user_role_id
  FROM (
    SELECT
      user_role_id,
      ROW_NUMBER() OVER (
        PARTITION BY user_id, role_id
        ORDER BY user_role_id
      ) AS rn
    FROM user_roles
    WHERE scope_department_id IS NULL
      AND scope_section_id    IS NULL
      AND scope_academic_year IS NULL
  ) ranked
  WHERE rn > 1
);

-- Step 2: Add the partial unique index for null-scope rows
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_null_scope
  ON user_roles (user_id, role_id)
  WHERE scope_department_id IS NULL
    AND scope_section_id    IS NULL
    AND scope_academic_year IS NULL;

COMMENT ON INDEX uq_user_roles_null_scope IS
  'Prevents a user from holding the same institution-wide (un-scoped) role '
  'twice. Complements the existing UNIQUE constraint which cannot prevent '
  'NULL-scope duplicates due to standard NULL != NULL comparison.';
