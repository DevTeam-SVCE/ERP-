-- =============================================================================
-- z_008_exam_results.sql
-- =============================================================================
-- PURPOSE
--   University / SEE (Semester End Examination) result storage.
--   The existing ia_marks table covers internal assessment (CIE).
--   This table covers external examination (SEE), re-examinations, and
--   backlogs — entirely separate from IA.
--
-- DESIGN DECISIONS
--   • exam_results references students, subjects, semesters — the same
--     dimension tables already used for ia_marks and attendance.
--   • exam_type distinguishes CIE-consolidated (the aggregated IA score
--     submitted to the university), SEE, and backlog attempts.
--     "CIE-consolidated" is distinct from individual IA entries so there is
--     NO overlap with ia_marks rows.
--   • attempt_number supports multiple attempts (backlog). First normal
--     attempt = 1; first backlog = 2 etc.
--   • grade and result_status are stored as entered by the admin/exam cell.
--     Grade calculations vary by university regulation and are not enforced
--     by the database.
--   • published_at is set when results are released — NULL means unpublished.
--   • UNIQUE (student_id, subject_id, academic_year, exam_type, attempt_number)
--     prevents duplicate result entries for the same attempt.
--
-- DEPENDENCIES  students, subjects, semesters  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS exam_results (
  result_id        BIGSERIAL    PRIMARY KEY,
  student_id       VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE RESTRICT,
  subject_id       BIGINT       NOT NULL REFERENCES subjects(subject_id) ON DELETE RESTRICT,
  semester_id      BIGINT       NOT NULL REFERENCES semesters(semester_id) ON DELETE RESTRICT,
  academic_year    VARCHAR(20)  NOT NULL,
  exam_type        VARCHAR(30)  NOT NULL
                   CHECK (exam_type IN ('CIE-Consolidated','SEE','Backlog','Supplementary','Practical')),
  attempt_number   SMALLINT     NOT NULL DEFAULT 1 CHECK (attempt_number >= 1),
  marks_obtained   NUMERIC(6,2) CHECK (marks_obtained >= 0),
  max_marks        NUMERIC(6,2) CHECK (max_marks > 0),
  grade            VARCHAR(10),
  result_status    VARCHAR(20)  NOT NULL DEFAULT 'pending'
                   CHECK (result_status IN ('pending','pass','fail','absent','withheld','cancelled')),
  published_at     TIMESTAMPTZ,
  entered_by       BIGINT       REFERENCES users(user_id)                ON DELETE SET NULL,
  remarks          TEXT,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_exam_result
    UNIQUE (student_id, subject_id, academic_year, exam_type, attempt_number),
  CONSTRAINT chk_marks_range
    CHECK (marks_obtained IS NULL OR max_marks IS NULL OR marks_obtained <= max_marks)
);

CREATE INDEX IF NOT EXISTS idx_exam_student    ON exam_results (student_id);
CREATE INDEX IF NOT EXISTS idx_exam_subject    ON exam_results (subject_id);
CREATE INDEX IF NOT EXISTS idx_exam_semester   ON exam_results (semester_id);
CREATE INDEX IF NOT EXISTS idx_exam_year       ON exam_results (academic_year);
CREATE INDEX IF NOT EXISTS idx_exam_type       ON exam_results (exam_type);
CREATE INDEX IF NOT EXISTS idx_exam_status     ON exam_results (result_status);
CREATE INDEX IF NOT EXISTS idx_exam_published  ON exam_results (published_at) WHERE published_at IS NOT NULL;

DROP TRIGGER IF EXISTS trg_exam_updated_at ON exam_results;
CREATE TRIGGER trg_exam_updated_at
  BEFORE UPDATE ON exam_results
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE exam_results IS
  'University/SEE examination results. Entirely separate from ia_marks '
  '(internal assessment). CIE-Consolidated = aggregated IA submitted to university.';
COMMENT ON COLUMN exam_results.published_at IS
  'NULL = results not yet released to students. Set by exam cell when publishing.';
COMMENT ON COLUMN exam_results.attempt_number IS
  '1 = first normal attempt, 2+ = backlog/supplementary attempts.';
