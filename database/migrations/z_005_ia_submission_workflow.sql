-- =============================================================================
-- z_005_ia_submission_workflow.sql
-- =============================================================================
-- PURPOSE
--   Add an IA marks submission and approval workflow alongside the existing
--   ia_marks table without touching it.
--
-- EXISTING STATE
--   ia_marks(ia_id, student_id, class_id, ia1, ia2, ia3, average [GENERATED],
--            created_at, updated_at) — faculty can freely enter and update
--   marks. There is no submission state, approval, or lock.
--
-- NEW TABLE: ia_submission_status
--   Each row represents one submission cycle for one class.
--   "Assessment cycle" is ia_number (1, 2, or 3), one cycle per IA per class.
--   Once approved the backend SHOULD prevent mark changes (enforced in API
--   layer, not database — the DB cannot know which ia_number column is
--   "locked" without further schema work).
--
--   Workflow states:
--     draft      → Faculty has started entering marks, not yet submitted
--     submitted  → Faculty submitted for HOD review
--     approved   → HOD approved; marks are locked by API
--     returned   → HOD returned with remarks; faculty must correct & resubmit
--
-- DESIGN DECISIONS
--   • ia_number CHECK 1-3 matches the existing ia1/ia2/ia3 columns.
--   • submission_history JSONB captures the full audit trail of state
--     transitions (who changed what and when) without a separate audit table.
--   • UNIQUE (class_id, ia_number) so each assessment cycle has exactly one
--     workflow record.
--   • submitted_by and approved_by reference faculty.faculty_id (consistent
--     with the base schema FK convention for faculty references).
--
-- DEPENDENCIES  classes, faculty  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

CREATE TABLE IF NOT EXISTS ia_submission_status (
  submission_id      BIGSERIAL   PRIMARY KEY,
  class_id           BIGINT      NOT NULL REFERENCES classes(class_id)   ON DELETE RESTRICT,
  ia_number          SMALLINT    NOT NULL CHECK (ia_number BETWEEN 1 AND 3),
  academic_year      VARCHAR(20) NOT NULL,
  status             VARCHAR(20) NOT NULL DEFAULT 'draft'
                     CHECK (status IN ('draft','submitted','approved','returned')),
  submitted_by       BIGINT      REFERENCES faculty(faculty_id)          ON DELETE SET NULL,
  submitted_at       TIMESTAMPTZ,
  approved_by        BIGINT      REFERENCES faculty(faculty_id)          ON DELETE SET NULL,
  approved_at        TIMESTAMPTZ,
  remarks            TEXT,
  submission_history JSONB       NOT NULL DEFAULT '[]'::JSONB,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Each assessment cycle has exactly one workflow record
  CONSTRAINT uq_ia_submission UNIQUE (class_id, ia_number, academic_year),
  -- Timestamps must be consistent with status
  CONSTRAINT chk_ia_submitted_at
    CHECK (status = 'draft' OR submitted_at IS NOT NULL),
  CONSTRAINT chk_ia_approved_at
    CHECK (status NOT IN ('approved') OR approved_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_ia_sub_class  ON ia_submission_status (class_id);
CREATE INDEX IF NOT EXISTS idx_ia_sub_status ON ia_submission_status (status);
CREATE INDEX IF NOT EXISTS idx_ia_sub_year   ON ia_submission_status (academic_year);

DROP TRIGGER IF EXISTS trg_ia_sub_updated_at ON ia_submission_status;
CREATE TRIGGER trg_ia_sub_updated_at
  BEFORE UPDATE ON ia_submission_status
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE ia_submission_status IS
  'IA marks submission and approval workflow per class per assessment cycle. '
  'Does not store marks — those remain in ia_marks. '
  'The API layer must prevent editing ia_marks rows for approved cycles.';
COMMENT ON COLUMN ia_submission_status.ia_number IS
  '1 = IA-1, 2 = IA-2, 3 = IA-3 — matches ia_marks.ia1/ia2/ia3 columns.';
COMMENT ON COLUMN ia_submission_status.submission_history IS
  'JSON array of state-transition events: [{status, actor_faculty_id, '
  'timestamp, remarks}, ...]. Append-only audit trail managed by backend.';
