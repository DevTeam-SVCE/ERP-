-- =============================================================================
-- z_001_roles_and_user_roles.sql
-- =============================================================================
-- PURPOSE
--   1. Insert the seven new portal roles that the gap analysis identified as
--      missing (student, cr, parent, mentor, dean, principal, md).
--   2. Introduce a normalised user_roles join table so one user account can
--      carry multiple active roles and scoped assignments (department,
--      section, academic year) without breaking the existing single-role
--      users.role_id column or the existing JWT authentication flows.
--
-- DESIGN DECISIONS
--   • The existing users.role_id column and all authentication code are
--     deliberately left untouched. user_roles is additive only.
--   • user_roles.scope_department_id / scope_section_id / scope_academic_year
--     let the backend restrict data access to the correct slice when the same
--     person holds the same role in multiple contexts (e.g. a faculty member
--     who is a mentor in dept A for 2024-25 AND in dept B for 2025-26).
--   • is_active allows soft-disabling a role without history loss.
--   • The table does NOT enforce authorization itself — backend middleware
--     must still read and check these rows before granting access.
--
-- DEPENDENCIES  roles, users, departments, sections   (all in unified_schema.sql)
-- SAFE TO RERUN  yes — INSERT ... ON CONFLICT DO NOTHING; CREATE TABLE IF NOT EXISTS
-- =============================================================================

-- ─── 1. New role rows ─────────────────────────────────────────────────────────
INSERT INTO roles (role_name, description) VALUES
  ('student',   'Student portal access — own academic records'),
  ('cr',        'Class Representative — class-level coordination'),
  ('parent',    'Parent / guardian portal — linked child records'),
  ('mentor',    'Faculty mentor — assigned mentee management'),
  ('dean',      'Dean of a school/faculty — academic quality oversight'),
  ('principal', 'Principal — institution-wide academic and administrative oversight'),
  ('md',        'Managing Director — management-level institutional visibility')
ON CONFLICT (role_name) DO NOTHING;

-- ─── 2. user_roles — normalised multi-role join table ─────────────────────────
CREATE TABLE IF NOT EXISTS user_roles (
  user_role_id      BIGSERIAL   PRIMARY KEY,
  user_id           BIGINT      NOT NULL REFERENCES users(user_id)       ON DELETE CASCADE,
  role_id           BIGINT      NOT NULL REFERENCES roles(role_id)       ON DELETE RESTRICT,
  -- Optional scoping — NULL means institution-wide
  scope_department_id  BIGINT   REFERENCES departments(department_id)    ON DELETE SET NULL,
  scope_section_id     BIGINT   REFERENCES sections(section_id)          ON DELETE SET NULL,
  scope_academic_year  VARCHAR(20),
  is_active         BOOLEAN     NOT NULL DEFAULT TRUE,
  assigned_by       BIGINT      REFERENCES users(user_id)                ON DELETE SET NULL,
  assigned_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deactivated_at    TIMESTAMPTZ,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- A user can hold the same role in the same scope only once at a time
  CONSTRAINT uq_user_roles_active
    UNIQUE (user_id, role_id, scope_department_id, scope_section_id, scope_academic_year)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id    ON user_roles (user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id    ON user_roles (role_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_dept       ON user_roles (scope_department_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_active     ON user_roles (is_active);

-- updated_at trigger (reuses the shared fn_set_updated_at function from
-- unified_schema.sql which is guaranteed to already exist by the time
-- this migration runs)
DROP TRIGGER IF EXISTS trg_user_roles_updated_at ON user_roles;
CREATE TRIGGER trg_user_roles_updated_at
  BEFORE UPDATE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE  user_roles IS
  'Normalised multi-role assignments. Additive alongside users.role_id. '
  'Backend authorization must enforce scope restrictions — this table alone '
  'does not grant access.';
COMMENT ON COLUMN user_roles.scope_department_id IS
  'NULL = institution-wide. Set for HOD, Dean, Mentor etc.';
COMMENT ON COLUMN user_roles.scope_section_id IS
  'NULL = whole department. Set for CR, Class Teacher.';
COMMENT ON COLUMN user_roles.scope_academic_year IS
  'NULL = all years. Set for time-boxed assignments.';
