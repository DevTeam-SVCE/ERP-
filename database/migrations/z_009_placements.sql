-- =============================================================================
-- z_009_placements.sql
-- =============================================================================
-- PURPOSE
--   Placement drive management and individual placement outcome recording.
--
-- TABLES
--   placement_drives   — company visit / recruitment drive metadata
--   placements         — individual student placement outcomes
--
-- DESIGN DECISIONS
--   • placement_drives can be department-scoped or institution-wide
--     (department_id nullable). The coordinator is a faculty member.
--   • A student can have multiple placement outcomes (internship + full-time,
--     multiple offers). No unique constraint on (student_id) so multiple
--     offers are allowed; the backend/portal can mark a preferred offer.
--   • placement_type covers on_campus, off_campus, internship, ppo (Pre
--     Placement Offer).
--   • package_lpa is NUMERIC(8,2) — supports values up to 999999.99 LPA.
--   • drive_id is nullable on placements because off-campus or walk-in
--     placements do not have a formal drive record.
--   • student eligibility criteria (CGPA etc.) are stored on the drive row
--     for reference; actual eligibility check is done by the backend.
--
-- DEPENDENCIES  departments, faculty, students  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. placement_drives ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS placement_drives (
  drive_id           BIGSERIAL    PRIMARY KEY,
  company_name       VARCHAR(200) NOT NULL,
  company_sector     VARCHAR(100),
  visit_date         DATE         NOT NULL,
  registration_deadline DATE,
  department_id      BIGINT       REFERENCES departments(department_id) ON DELETE SET NULL,
  academic_year      VARCHAR(20)  NOT NULL,
  job_role           VARCHAR(200),
  package_lpa        NUMERIC(8,2) CHECK (package_lpa >= 0),
  package_stipend    NUMERIC(8,2) CHECK (package_stipend >= 0),
  drive_type         VARCHAR(30)  NOT NULL DEFAULT 'on_campus'
                     CHECK (drive_type IN ('on_campus','off_campus','virtual','internship','ppo')),
  eligibility_cgpa   NUMERIC(4,2) CHECK (eligibility_cgpa BETWEEN 0 AND 10),
  eligibility_notes  TEXT,
  coordinator_id     BIGINT       REFERENCES faculty(faculty_id)        ON DELETE SET NULL,
  status             VARCHAR(20)  NOT NULL DEFAULT 'upcoming'
                     CHECK (status IN ('upcoming','active','completed','cancelled')),
  venue              VARCHAR(200),
  jd_url             VARCHAR(500),
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_drive_dept    ON placement_drives (department_id);
CREATE INDEX IF NOT EXISTS idx_drive_year    ON placement_drives (academic_year);
CREATE INDEX IF NOT EXISTS idx_drive_date    ON placement_drives (visit_date);
CREATE INDEX IF NOT EXISTS idx_drive_status  ON placement_drives (status);

DROP TRIGGER IF EXISTS trg_drive_updated_at ON placement_drives;
CREATE TRIGGER trg_drive_updated_at
  BEFORE UPDATE ON placement_drives
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. placements ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS placements (
  placement_id    BIGSERIAL    PRIMARY KEY,
  student_id      VARCHAR(50)  NOT NULL REFERENCES students(library_id)    ON DELETE RESTRICT,
  drive_id        BIGINT       REFERENCES placement_drives(drive_id)        ON DELETE SET NULL,
  company_name    VARCHAR(200) NOT NULL,
  job_role        VARCHAR(200),
  package_lpa     NUMERIC(8,2) CHECK (package_lpa >= 0),
  offer_date      DATE,
  joining_date    DATE,
  placement_type  VARCHAR(30)  NOT NULL
                  CHECK (placement_type IN ('on_campus','off_campus','internship','ppo','lateral')),
  status          VARCHAR(30)  NOT NULL DEFAULT 'offered'
                  CHECK (status IN ('offered','accepted','declined','joined','revoked')),
  academic_year   VARCHAR(20)  NOT NULL,
  offer_letter_url VARCHAR(500),
  is_primary      BOOLEAN      NOT NULL DEFAULT TRUE,
  remarks         TEXT,
  recorded_by     BIGINT       REFERENCES faculty(faculty_id)              ON DELETE SET NULL,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_placement_dates
    CHECK (joining_date IS NULL OR offer_date IS NULL OR joining_date >= offer_date)
);

CREATE INDEX IF NOT EXISTS idx_placement_student ON placements (student_id);
CREATE INDEX IF NOT EXISTS idx_placement_drive   ON placements (drive_id);
CREATE INDEX IF NOT EXISTS idx_placement_year    ON placements (academic_year);
CREATE INDEX IF NOT EXISTS idx_placement_status  ON placements (status);

DROP TRIGGER IF EXISTS trg_placement_updated_at ON placements;
CREATE TRIGGER trg_placement_updated_at
  BEFORE UPDATE ON placements
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE placement_drives IS
  'Company recruitment drives. department_id = NULL means institution-wide.';
COMMENT ON TABLE placements IS
  'Individual student placement outcomes. Multiple records per student are '
  'allowed (multiple offers). is_primary = TRUE flags the accepted offer.';
