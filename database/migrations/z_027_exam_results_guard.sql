-- =============================================================================
-- z_027_exam_results_guard.sql                                   (Phase 1B — F12, D5)
-- =============================================================================
-- PURPOSE
--   Results come ONLY from the exam module integration or a controlled admin
--   import — never typed by faculty in the ERP.
--
--   A trigger rejects INSERT / UPDATE / DELETE on exam_results unless the
--   transaction declared its writer:
--       SELECT set_config('erp.exam_results_writer', 'exam_module' | 'admin_import', true);
--   Only unified_backend/src/repositories/examResults.writer.js does that
--   (withExamResultsWriter). The writer is stamped into exam_results.source.
--   Follow-up (noted in CHANGELOG): a separate DB role with GRANTs, which needs a
--   second connection pool.
--
--   entered_by → ON DELETE RESTRICT (the importer's identity must not vanish).
--   attempt_number is unchanged (part of the unique key).
--
-- SAFE TO RERUN  yes
-- =============================================================================

ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'legacy';
ALTER TABLE exam_results ADD COLUMN IF NOT EXISTS import_batch_id VARCHAR(100);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_exam_results_source' AND conrelid = 'exam_results'::regclass) THEN
    ALTER TABLE exam_results ADD CONSTRAINT chk_exam_results_source
      CHECK (source IN ('exam_module','admin_import','legacy'));
  END IF;
END;
$$;
CREATE INDEX IF NOT EXISTS idx_exam_results_student_year ON exam_results (student_id, academic_year);
CREATE INDEX IF NOT EXISTS idx_exam_results_batch        ON exam_results (import_batch_id) WHERE import_batch_id IS NOT NULL;

SELECT fn_set_fk_delete_rule('exam_results', 'entered_by', 'RESTRICT');

CREATE OR REPLACE FUNCTION fn_guard_exam_results() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_writer TEXT := COALESCE(current_setting('erp.exam_results_writer', true), '');
BEGIN
  IF v_writer NOT IN ('exam_module','admin_import') THEN
    RAISE EXCEPTION 'exam_results can only be written by the exam-module integration or an admin import'
      USING ERRCODE = 'EPR03';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  NEW.source := v_writer;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_guard_exam_results ON exam_results;
CREATE TRIGGER trg_guard_exam_results BEFORE INSERT OR UPDATE OR DELETE ON exam_results
  FOR EACH ROW EXECUTE FUNCTION fn_guard_exam_results();

COMMENT ON COLUMN exam_results.source IS
  'Who wrote the row: exam_module (integration), admin_import (controlled import) or legacy (pre-Phase 1B).';
COMMENT ON TABLE exam_results IS
  'University SEE / backlog results. Written only by the exam-module integration or an admin import '
  '(trg_guard_exam_results). Faculty never type results in the ERP.';
