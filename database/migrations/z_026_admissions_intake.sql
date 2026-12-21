-- =============================================================================
-- z_026_admissions_intake.sql                                        (Phase 1B — F11)
-- =============================================================================
-- PURPOSE
--   1. admission_intake — the seat matrix: academic year × program × department ×
--      quota → sanctioned seats.
--   2. Filled seats come from students: students.admission_year + admission_quota
--      (set when a student is admitted / imported).
--   3. MD views with TOTALS ONLY — no names, USNs, library ids or other personal
--      data: v_md_admission_intake, v_md_dashboard_summary.
--
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS admission_intake (
  intake_id        BIGSERIAL    PRIMARY KEY,
  academic_year    VARCHAR(20)  NOT NULL,
  program_id       BIGINT       NOT NULL REFERENCES programs(program_id)       ON DELETE RESTRICT,
  department_id    BIGINT       REFERENCES departments(department_id)          ON DELETE RESTRICT,
  quota            VARCHAR(30)  NOT NULL
                   CHECK (quota IN ('KCET','COMEDK','Management','NRI','SNQ','Lateral','Other')),
  sanctioned_seats INTEGER      NOT NULL CHECK (sanctioned_seats >= 0),
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_admission_intake
  ON admission_intake (academic_year, program_id, COALESCE(department_id, 0), quota);
DROP TRIGGER IF EXISTS trg_admission_intake_updated_at ON admission_intake;
CREATE TRIGGER trg_admission_intake_updated_at BEFORE UPDATE ON admission_intake
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
COMMENT ON TABLE admission_intake IS
  'Seat matrix: sanctioned seats per academic year × program × department (branch) × quota.';

ALTER TABLE students ADD COLUMN IF NOT EXISTS admission_year  VARCHAR(20);
ALTER TABLE students ADD COLUMN IF NOT EXISTS admission_quota VARCHAR(30);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_students_admission_quota' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE students ADD CONSTRAINT chk_students_admission_quota CHECK (
      admission_quota IS NULL OR admission_quota IN ('KCET','COMEDK','Management','NRI','SNQ','Lateral','Other'));
  END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_students_admission ON students (admission_year, program_id, department_id, admission_quota);

ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS quota VARCHAR(30);
ALTER TABLE admission_applications ADD COLUMN IF NOT EXISTS department_id BIGINT
  REFERENCES departments(department_id) ON DELETE RESTRICT;

-- ─── MD views: totals only ───────────────────────────────────────────────────
CREATE OR REPLACE VIEW v_md_admission_intake AS
SELECT ai.academic_year,
       p.program_name,
       d.department_code,
       ai.quota,
       ai.sanctioned_seats,
       COALESCE(f.filled, 0)                                         AS filled_seats,
       GREATEST(ai.sanctioned_seats - COALESCE(f.filled, 0), 0)      AS vacant_seats,
       ROUND(COALESCE(f.filled, 0) * 100.0 / NULLIF(ai.sanctioned_seats, 0), 1) AS fill_percent
  FROM admission_intake ai
  JOIN programs p ON p.program_id = ai.program_id
  LEFT JOIN departments d ON d.department_id = ai.department_id
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::INT AS filled FROM students s
     WHERE s.admission_year = ai.academic_year AND s.program_id = ai.program_id
       AND (ai.department_id IS NULL OR s.department_id = ai.department_id)
       AND s.admission_quota = ai.quota
  ) f ON TRUE;

CREATE OR REPLACE VIEW v_md_dashboard_summary AS
WITH years AS (
  SELECT academic_year FROM academic_settings
  UNION SELECT academic_year FROM admission_intake
  UNION SELECT academic_year FROM student_fee_demands
  UNION SELECT academic_year FROM placements
  UNION SELECT academic_year FROM exam_results
), intake AS (
  SELECT academic_year, SUM(sanctioned_seats) AS sanctioned, SUM(filled_seats) AS filled
    FROM v_md_admission_intake GROUP BY academic_year
), apps AS (
  SELECT academic_year, COUNT(*) AS received, COUNT(*) FILTER (WHERE status = 'admitted') AS admitted
    FROM admission_applications GROUP BY academic_year
), fees AS (
  SELECT academic_year, SUM(net_amount) AS demanded, SUM(paid_amount) AS collected,
         SUM(net_amount - paid_amount) AS outstanding
    FROM student_fee_demands WHERE status <> 'cancelled' GROUP BY academic_year
), latest AS (            -- latest published SEE attempt per student × subject
  SELECT DISTINCT ON (student_id, subject_id, academic_year) student_id, academic_year, result_status
    FROM exam_results
   WHERE exam_type IN ('SEE','Backlog','Supplementary') AND published_at IS NOT NULL
   ORDER BY student_id, subject_id, academic_year, attempt_number DESC
), per_student AS (
  SELECT academic_year, student_id, bool_and(result_status = 'pass') AS all_passed
    FROM latest WHERE result_status IN ('pass','fail','absent') GROUP BY academic_year, student_id
), results AS (
  SELECT academic_year, COUNT(*) AS appeared, COUNT(*) FILTER (WHERE all_passed) AS passed
    FROM per_student GROUP BY academic_year
), plc AS (
  SELECT academic_year,
         COUNT(*) FILTER (WHERE status IN ('offered','accepted','joined'))                   AS offers,
         COUNT(DISTINCT student_id) FILTER (WHERE status IN ('offered','accepted','joined')) AS students_placed,
         MAX(package_lpa) FILTER (WHERE status IN ('offered','accepted','joined'))           AS highest_package_lpa,
         ROUND(AVG(package_lpa) FILTER (WHERE status IN ('offered','accepted','joined')), 2) AS average_package_lpa
    FROM placements GROUP BY academic_year
)
SELECT y.academic_year,
       COALESCE(i.sanctioned, 0)   AS intake_sanctioned,
       COALESCE(i.filled, 0)       AS intake_filled,
       COALESCE(a.received, 0)     AS applications_received,
       COALESCE(a.admitted, 0)     AS applications_admitted,
       COALESCE(f.demanded, 0)     AS fee_demanded,
       COALESCE(f.collected, 0)    AS fee_collected,
       COALESCE(f.outstanding, 0)  AS fee_outstanding,
       COALESCE(r.appeared, 0)     AS results_appeared,
       COALESCE(r.passed, 0)       AS results_passed,
       ROUND(r.passed * 100.0 / NULLIF(r.appeared, 0), 1) AS results_pass_percent,
       COALESCE(pl.offers, 0)          AS placement_offers,
       COALESCE(pl.students_placed, 0) AS students_placed,
       pl.highest_package_lpa,
       pl.average_package_lpa
  FROM years y
  LEFT JOIN intake  i  ON i.academic_year  = y.academic_year
  LEFT JOIN apps    a  ON a.academic_year  = y.academic_year
  LEFT JOIN fees    f  ON f.academic_year  = y.academic_year
  LEFT JOIN results r  ON r.academic_year  = y.academic_year
  LEFT JOIN plc     pl ON pl.academic_year = y.academic_year;

COMMENT ON VIEW v_md_admission_intake IS 'MD: intake vs filled per program / branch / quota. Totals only.';
COMMENT ON VIEW v_md_dashboard_summary IS
  'MD: per academic year totals for admissions, fees, VTU results and placements. No personal data.';
