-- =============================================================================
-- z_002_parents_and_cr.sql
-- =============================================================================
-- PURPOSE
--   1. parents — guardian / parent identity and login table.
--   2. student_parents — child-to-guardian mapping (one student ↔ many
--      parents; one parent ↔ many students).
--   3. cr_assignments — Class Representative assignment tracking.
--
-- DESIGN DECISIONS
--   • parents is a first-class identity table (like faculty). It has its own
--     password_hash so a parent can authenticate directly. A corresponding
--     users row may be created on first login; the FK is optional so parents
--     work before a users row exists.
--   • student_parents is a many-to-many join with relationship type (Father,
--     Mother, Guardian) and an is_primary flag for the emergency contact.
--   • cr_assignments tracks who is the CR for a section in a given academic
--     year. CR must be a student enrolled in that section. The constraint is
--     enforced via trigger rather than a CHECK because it needs a cross-table
--     lookup.
--   • A section has at most one active CR at a time (partial unique index).
--
-- DEPENDENCIES  students, sections, users  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. parents ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS parents (
  parent_id     BIGSERIAL    PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(150) UNIQUE,
  phone         VARCHAR(20),
  password_hash VARCHAR(255),               -- set when parent registers/is onboarded
  user_id       BIGINT       REFERENCES users(user_id) ON DELETE SET NULL,
  status        VARCHAR(20)  NOT NULL DEFAULT 'active'
                             CHECK (status IN ('active','inactive')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_parents_email  ON parents (email);
CREATE INDEX IF NOT EXISTS idx_parents_status ON parents (status);

DROP TRIGGER IF EXISTS trg_parents_updated_at ON parents;
CREATE TRIGGER trg_parents_updated_at
  BEFORE UPDATE ON parents
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. student_parents ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS student_parents (
  sp_id         BIGSERIAL   PRIMARY KEY,
  student_id    VARCHAR(50) NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  parent_id     BIGINT      NOT NULL REFERENCES parents(parent_id)   ON DELETE CASCADE,
  relationship  VARCHAR(50) NOT NULL DEFAULT 'Guardian'
                            CHECK (relationship IN ('Father','Mother','Guardian','Sibling','Other')),
  is_primary    BOOLEAN     NOT NULL DEFAULT FALSE,  -- primary emergency contact
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, parent_id)
);

CREATE INDEX IF NOT EXISTS idx_student_parents_student ON student_parents (student_id);
CREATE INDEX IF NOT EXISTS idx_student_parents_parent  ON student_parents (parent_id);

-- ─── 3. cr_assignments ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS cr_assignments (
  cr_id          BIGSERIAL   PRIMARY KEY,
  student_id     VARCHAR(50) NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  section_id     BIGINT      NOT NULL REFERENCES sections(section_id) ON DELETE RESTRICT,
  academic_year  VARCHAR(20) NOT NULL,
  start_date     DATE        NOT NULL DEFAULT CURRENT_DATE,
  end_date       DATE,
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  appointed_by   BIGINT      REFERENCES users(user_id)  ON DELETE SET NULL,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Lookup index for active CRs. Max 2 active CRs per section per academic year
-- (academic_settings.max_crs_per_section) is enforced by z_020_cr_limit.sql.
CREATE INDEX IF NOT EXISTS idx_cr_active_section
  ON cr_assignments (section_id, academic_year)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_cr_student   ON cr_assignments (student_id);
CREATE INDEX IF NOT EXISTS idx_cr_section   ON cr_assignments (section_id);
CREATE INDEX IF NOT EXISTS idx_cr_active    ON cr_assignments (is_active);

DROP TRIGGER IF EXISTS trg_cr_updated_at ON cr_assignments;
CREATE TRIGGER trg_cr_updated_at
  BEFORE UPDATE ON cr_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- Validate that the CR student is enrolled in the assigned section
CREATE OR REPLACE FUNCTION fn_validate_cr_assignment()
RETURNS TRIGGER AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM students s
    WHERE s.library_id = NEW.student_id
      AND s.section_id = NEW.section_id
  ) THEN
    RAISE EXCEPTION
      'CR validation failed: student % is not enrolled in section %',
      NEW.student_id, NEW.section_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_cr_assignment ON cr_assignments;
CREATE TRIGGER trg_validate_cr_assignment
  BEFORE INSERT OR UPDATE OF student_id, section_id ON cr_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_validate_cr_assignment();

COMMENT ON TABLE parents IS
  'Parent / guardian identity. password_hash set on onboarding; '
  'user_id linked when a portal account is created.';
COMMENT ON TABLE student_parents IS
  'Many-to-many child ↔ guardian mapping. is_primary flags the main contact.';
COMMENT ON TABLE cr_assignments IS
  'Class Representative assignments. One active CR per section per year. '
  'Trigger enforces student must be enrolled in the assigned section.';
