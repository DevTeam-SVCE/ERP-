-- =============================================================================
-- z_004_class_teacher.sql
-- =============================================================================
-- PURPOSE
--   Formalise the class teacher assignment as an explicit, historically
--   tracked table.
--
-- EXISTING STATE
--   classes.class_teacher_id already links a faculty member to a class as the
--   homeroom/class teacher. That column is a soft pointer — it only records
--   the CURRENT teacher and carries no history or academic-year scoping.
--   The existing column is NOT touched.
--
-- NEW TABLE: class_teacher_assignments
--   • Records who was the class teacher for a section during each academic
--     year with start/end dates and history.
--   • Links to sections (not individual classes) because class teacher
--     responsibility covers the whole section, not one subject-class.
--   • Partial unique index: one active class teacher per section per year.
--   • The existing classes.class_teacher_id remains in place for backward
--     compatibility with existing backend queries.
--
-- DEPENDENCIES  faculty, sections  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS class_teacher_assignments (
  cta_id         BIGSERIAL   PRIMARY KEY,
  faculty_id     BIGINT      NOT NULL REFERENCES faculty(faculty_id)   ON DELETE RESTRICT,
  section_id     BIGINT      NOT NULL REFERENCES sections(section_id)  ON DELETE RESTRICT,
  academic_year  VARCHAR(20) NOT NULL,
  start_date     DATE        NOT NULL DEFAULT CURRENT_DATE,
  end_date       DATE,
  is_active      BOOLEAN     NOT NULL DEFAULT TRUE,
  assigned_by    BIGINT      REFERENCES faculty(faculty_id)            ON DELETE SET NULL,
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_cta_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

-- One active class teacher per section per academic year
CREATE UNIQUE INDEX IF NOT EXISTS uq_cta_active_section_year
  ON class_teacher_assignments (section_id, academic_year)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_cta_faculty  ON class_teacher_assignments (faculty_id);
CREATE INDEX IF NOT EXISTS idx_cta_section  ON class_teacher_assignments (section_id);
CREATE INDEX IF NOT EXISTS idx_cta_year     ON class_teacher_assignments (academic_year);

DROP TRIGGER IF EXISTS trg_cta_updated_at ON class_teacher_assignments;
CREATE TRIGGER trg_cta_updated_at
  BEFORE UPDATE ON class_teacher_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE class_teacher_assignments IS
  'Historical class teacher assignments per section per academic year. '
  'The existing classes.class_teacher_id column is preserved for backward '
  'compatibility with existing backend queries.';
