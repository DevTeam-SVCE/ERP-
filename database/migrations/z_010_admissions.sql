-- =============================================================================
-- z_010_admissions.sql
-- =============================================================================
-- PURPOSE
--   Prospective applicant tracking separate from enrolled students.
--   No admission tables currently exist in the schema.
--
-- DESIGN DECISIONS
--   • admission_applications stores applicant data only until admission is
--     confirmed. After confirmation the admin creates a students row; the
--     enrolled_student_id FK links the two records.
--   • Keeping applicants in a separate table avoids polluting the students
--     table with rejected/withdrawn applications, and avoids null-heavy rows
--     for students who never complete enrollment.
--   • program_id references the existing programs table.
--   • status values cover the common college admission lifecycle.
--   • documents_url stores a path/URL to uploaded documents (consistent with
--     the existing pattern of storing file URLs in VARCHAR columns).
--
-- DEPENDENCIES  programs  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS admission_applications (
  application_id      BIGSERIAL    PRIMARY KEY,
  applicant_name      VARCHAR(150) NOT NULL,
  email               VARCHAR(150),
  phone               VARCHAR(20),
  date_of_birth       DATE,
  gender              VARCHAR(10)  CHECK (gender IN ('Male','Female','Other')),
  program_id          BIGINT       NOT NULL REFERENCES programs(program_id) ON DELETE RESTRICT,
  academic_year       VARCHAR(20)  NOT NULL,
  applied_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  status              VARCHAR(30)  NOT NULL DEFAULT 'applied'
                      CHECK (status IN (
                        'applied','document_pending','shortlisted',
                        'counselling','admitted','rejected','withdrawn'
                      )),
  merit_rank          INTEGER,
  category            VARCHAR(30)
                      CHECK (category IN ('General','OBC','SC','ST','EWS','PH','NRI','Management','Other')),
  qualifying_exam     VARCHAR(100),
  qualifying_marks    NUMERIC(6,2),
  qualifying_percent  NUMERIC(5,2) CHECK (qualifying_percent BETWEEN 0 AND 100),
  documents_url       VARCHAR(500),
  remarks             TEXT,
  -- Set when applicant is admitted and a students record is created
  enrolled_student_id VARCHAR(50)  REFERENCES students(library_id)      ON DELETE SET NULL,
  processed_by        BIGINT       REFERENCES users(user_id)             ON DELETE SET NULL,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admission_program ON admission_applications (program_id);
CREATE INDEX IF NOT EXISTS idx_admission_year    ON admission_applications (academic_year);
CREATE INDEX IF NOT EXISTS idx_admission_status  ON admission_applications (status);
CREATE INDEX IF NOT EXISTS idx_admission_email   ON admission_applications (email);

DROP TRIGGER IF EXISTS trg_admission_updated_at ON admission_applications;
CREATE TRIGGER trg_admission_updated_at
  BEFORE UPDATE ON admission_applications
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE admission_applications IS
  'Prospective applicant tracking. Separate from enrolled students table. '
  'enrolled_student_id is set when an applicant is confirmed and a students '
  'row is created by the admin.';
