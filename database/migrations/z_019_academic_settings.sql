-- =============================================================================
-- z_019_academic_settings.sql                                   (Phase 1B — F6, D6)
-- =============================================================================
-- PURPOSE
--   Every attendance / IA / CIE / fee-clearance number lives in academic_settings,
--   per academic year. Nothing is hard-coded in views, functions or the backend.
--
--   CIE scheme (matches the exam module, SVCE-EXAM-ERP routes/academics.js):
--     tests_total         = IA1 + … + IA<ia_tests_counted>        (IA3 unused: 2 tests)
--     ia_marks_50         = tests_total / (ia_tests_counted × ia_test_max_marks)
--                           × ia_feed_out_of                        (exam module: /50)
--     assignment_marks_50 = 'sum':     Σ awarded / Σ max  × assignment_feed_out_of
--                           'average': mean(awarded/max)  × assignment_feed_out_of
--     ia_25               = ia_marks_50 × ia_scaled_max / ia_feed_out_of
--     assignment_25       = assignment_marks_50 × assignment_scaled_max / assignment_feed_out_of
--     cie_50              = ia_25 + assignment_25           (cie_max = 50)
--   Rounding: *_50 to component_decimals (2), *_25 and cie to cie_decimals (1) —
--   the exam module rounds /25 and CIE to one decimal.
--
--   ia_marks.ia1..ia3 now validate against ia_test_max_marks (trigger) instead of
--   the base schema's fixed CHECK 0..20, and assignment marks against the
--   assignment's own max marks.
--
-- SAFE TO RERUN  yes
-- =============================================================================

ALTER TABLE academic_settings
  ADD COLUMN IF NOT EXISTS min_attendance_percent     NUMERIC(5,2) NOT NULL DEFAULT 85,
  ADD COLUMN IF NOT EXISTS attendance_warning_percent NUMERIC(5,2) NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS condonation_percent        NUMERIC(5,2) NOT NULL DEFAULT 75,
  ADD COLUMN IF NOT EXISTS ia_tests_counted           SMALLINT     NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS ia_test_max_marks          NUMERIC(6,2) NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS ia_feed_out_of             NUMERIC(6,2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS ia_scaled_max              NUMERIC(6,2) NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS assignment_feed_out_of     NUMERIC(6,2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS assignment_scaled_max      NUMERIC(6,2) NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS assignment_combine_method  VARCHAR(20)  NOT NULL DEFAULT 'sum',
  ADD COLUMN IF NOT EXISTS cie_max                    NUMERIC(6,2) NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS min_cie                    NUMERIC(6,2) NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS component_decimals         SMALLINT     NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS cie_decimals               SMALLINT     NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS fee_clearance_required     BOOLEAN      NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS max_crs_per_section        SMALLINT     NOT NULL DEFAULT 2;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_academic_settings_rules' AND conrelid = 'academic_settings'::regclass) THEN
    ALTER TABLE academic_settings ADD CONSTRAINT chk_academic_settings_rules CHECK (
          condonation_percent > 0
      AND condonation_percent <= attendance_warning_percent
      AND attendance_warning_percent <= min_attendance_percent
      AND min_attendance_percent <= 100
      AND ia_tests_counted BETWEEN 1 AND 3
      AND ia_test_max_marks > 0 AND ia_feed_out_of > 0 AND ia_scaled_max >= 0
      AND assignment_feed_out_of > 0 AND assignment_scaled_max >= 0
      AND ia_scaled_max + assignment_scaled_max = cie_max
      AND min_cie BETWEEN 0 AND cie_max
      AND component_decimals BETWEEN 0 AND 4 AND cie_decimals BETWEEN 0 AND 4
      AND assignment_combine_method IN ('sum','average')
      AND max_crs_per_section BETWEEN 1 AND 10
    );
  END IF;
END;
$$;

COMMENT ON COLUMN academic_settings.min_attendance_percent     IS 'At or above: attendance OK (exam module min_attendance).';
COMMENT ON COLUMN academic_settings.attendance_warning_percent IS 'Below this the student/parent dashboards show a warning band.';
COMMENT ON COLUMN academic_settings.condonation_percent        IS 'From this up to min_attendance: condonation; below: shortage (exam module condonation_min).';
COMMENT ON COLUMN academic_settings.ia_tests_counted           IS 'How many IA tests count towards CIE, taken in order IA1, IA2, IA3. SVCE: 2.';
COMMENT ON COLUMN academic_settings.ia_test_max_marks          IS 'Raw maximum of one IA test (validates ia_marks.ia1..ia3).';
COMMENT ON COLUMN academic_settings.ia_feed_out_of             IS 'The IA tests total is expressed out of this for the exam module (ia_marks_50).';
COMMENT ON COLUMN academic_settings.ia_scaled_max              IS 'IA tests component of CIE (ia_25).';
COMMENT ON COLUMN academic_settings.assignment_feed_out_of     IS 'Assignments total is expressed out of this for the exam module (assignment_marks_50).';
COMMENT ON COLUMN academic_settings.assignment_scaled_max      IS 'Assignments component of CIE (assignment_25).';
COMMENT ON COLUMN academic_settings.assignment_combine_method  IS 'sum = total awarded / total max; average = mean of each assignment''s fraction.';
COMMENT ON COLUMN academic_settings.cie_max                    IS 'CIE maximum = ia_scaled_max + assignment_scaled_max.';
COMMENT ON COLUMN academic_settings.min_cie                    IS 'Minimum CIE for exam eligibility.';
COMMENT ON COLUMN academic_settings.fee_clearance_required     IS 'Academic + exam fee balance must be zero for exam eligibility.';
COMMENT ON COLUMN academic_settings.max_crs_per_section        IS 'Maximum active class representatives per section per academic year.';

-- Settings for a year; falls back to the most recent configured year so a new
-- academic year never silently runs without rules.
CREATE OR REPLACE FUNCTION fn_academic_settings(p_year TEXT) RETURNS academic_settings
LANGUAGE plpgsql STABLE AS $$
DECLARE s academic_settings;
BEGIN
  SELECT * INTO s FROM academic_settings WHERE academic_year = p_year;
  IF NOT FOUND THEN
    SELECT * INTO s FROM academic_settings ORDER BY academic_year DESC LIMIT 1;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'academic_settings has no rows; configure the academic year first'
      USING ERRCODE = 'EVAL1';
  END IF;
  RETURN s;
END;
$$;

-- ─── IA marks validated against settings (replaces the fixed 0..20 CHECKs) ──
ALTER TABLE ia_marks DROP CONSTRAINT IF EXISTS ia_marks_ia1_check;
ALTER TABLE ia_marks DROP CONSTRAINT IF EXISTS ia_marks_ia2_check;
ALTER TABLE ia_marks DROP CONSTRAINT IF EXISTS ia_marks_ia3_check;

CREATE OR REPLACE FUNCTION fn_validate_ia_marks() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE s academic_settings; v_max NUMERIC;
BEGIN
  s := fn_academic_settings((SELECT academic_year FROM classes WHERE class_id = NEW.class_id));
  v_max := s.ia_test_max_marks;
  IF (NEW.ia1 IS NOT NULL AND (NEW.ia1 < 0 OR NEW.ia1 > v_max))
  OR (NEW.ia2 IS NOT NULL AND (NEW.ia2 < 0 OR NEW.ia2 > v_max))
  OR (NEW.ia3 IS NOT NULL AND (NEW.ia3 < 0 OR NEW.ia3 > v_max)) THEN
    RAISE EXCEPTION 'IA marks must be between 0 and % (academic_settings.ia_test_max_marks)', v_max
      USING ERRCODE = 'EVAL1';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_ia_marks ON ia_marks;
CREATE TRIGGER trg_validate_ia_marks
  BEFORE INSERT OR UPDATE OF ia1, ia2, ia3, class_id ON ia_marks
  FOR EACH ROW EXECUTE FUNCTION fn_validate_ia_marks();

COMMENT ON COLUMN ia_marks.average IS
  'LEGACY: (ia1+ia2+ia3)/3. Not used for CIE — SVCE counts 2 tests. CIE is computed by '
  'v_cie_marks from academic_settings.';
COMMENT ON COLUMN ia_marks.ia3 IS
  'Unused while academic_settings.ia_tests_counted = 2; never required, never averaged.';

-- ─── Assignment marks within the assignment's maximum ───────────────────────
CREATE OR REPLACE FUNCTION fn_validate_assignment_marks() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_max INTEGER;
BEGIN
  IF NEW.marks IS NULL THEN RETURN NEW; END IF;
  SELECT marks INTO v_max FROM assignments WHERE assignment_id = NEW.assignment_id;
  IF NEW.marks < 0 OR (v_max IS NOT NULL AND v_max > 0 AND NEW.marks > v_max) THEN
    RAISE EXCEPTION 'assignment marks must be between 0 and %', v_max USING ERRCODE = 'EVAL1';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_assignment_marks ON assignment_submissions;
CREATE TRIGGER trg_validate_assignment_marks
  BEFORE INSERT OR UPDATE OF marks, assignment_id ON assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION fn_validate_assignment_marks();

COMMENT ON COLUMN assignments.marks IS 'Maximum marks of this assignment (awarded marks are in assignment_submissions.marks).';
