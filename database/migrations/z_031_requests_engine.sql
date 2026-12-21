-- ════════════════════════════════════════════════════════════════════════════
-- z_031_requests_engine.sql — Phase 3 step 2: requests engine.
--
--   1. request_types.decision_level — the route level whose approval decides
--      the request. Approval below it is a recommendation that moves the
--      request up; reject at any level closes it. Defaults by type (only for
--      rows that have no value yet, so later admin changes survive re-runs).
--   2. request_approvals: one row per level reached. New terminal statuses
--      forwarded / escalated / skipped / withdrawn (system steps need no
--      approver).
--   3. requests.current_scope_rule — how the current approver is matched
--      (copied from the route), so the inbox needs no route lookup.
--   4. notifications.category / entity_type / entity_id — deep links.
--   5. Escalation lookup index.
--
-- Idempotent: runs on every bootstrap.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. decision level per request type ─────────────────────────────────────
ALTER TABLE request_types ADD COLUMN IF NOT EXISTS decision_level SMALLINT;

UPDATE request_types SET decision_level = CASE type_name
         WHEN 'NOC'         THEN 2   -- HOD (student) / dean-principal (faculty)
         WHEN 'Transfer'    THEN 2
         WHEN 'Fee Waiver'  THEN 3   -- principal (student / parent chains)
         WHEN 'Scholarship' THEN 3
         ELSE 1 END
 WHERE decision_level IS NULL;

ALTER TABLE request_types ALTER COLUMN decision_level SET DEFAULT 1;
ALTER TABLE request_types ALTER COLUMN decision_level SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_request_types_decision_level' AND conrelid = 'request_types'::regclass) THEN
    ALTER TABLE request_types ADD CONSTRAINT chk_request_types_decision_level
      CHECK (decision_level BETWEEN 1 AND 5);
  END IF;
END;
$$;

COMMENT ON COLUMN request_types.decision_level IS
  'Route level whose approval decides the request (capped at the chain length). Lower levels recommend and forward.';

-- ─── 2. request_approvals statuses ──────────────────────────────────────────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conname = 'request_approvals_status_check' AND conrelid = 'request_approvals'::regclass
                AND pg_get_constraintdef(oid) NOT LIKE '%escalated%') THEN
    ALTER TABLE request_approvals DROP CONSTRAINT request_approvals_status_check;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'request_approvals_status_check' AND conrelid = 'request_approvals'::regclass) THEN
    ALTER TABLE request_approvals ADD CONSTRAINT request_approvals_status_check
      CHECK (status IN ('pending','approved','rejected','delegated',
                        'forwarded','escalated','skipped','withdrawn'));
  END IF;

  -- A human decision names its approver; system steps (pending, escalated,
  -- skipped, withdrawn) may have none.
  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conname = 'chk_approver_identity' AND conrelid = 'request_approvals'::regclass
                AND pg_get_constraintdef(oid) NOT LIKE '%escalated%') THEN
    ALTER TABLE request_approvals DROP CONSTRAINT chk_approver_identity;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_approver_identity' AND conrelid = 'request_approvals'::regclass) THEN
    ALTER TABLE request_approvals ADD CONSTRAINT chk_approver_identity CHECK (
          NOT (approver_faculty_id IS NOT NULL AND approver_user_id IS NOT NULL)
      AND (approver_faculty_id IS NOT NULL OR approver_user_id IS NOT NULL
           OR status IN ('pending','escalated','skipped','withdrawn')));
  END IF;
END;
$$;

-- ─── 3. how the current approver is matched ────────────────────────────────
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_scope_rule VARCHAR(30);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_requests_current_scope_rule' AND conrelid = 'requests'::regclass) THEN
    ALTER TABLE requests ADD CONSTRAINT chk_requests_current_scope_rule CHECK (
      current_scope_rule IS NULL
      OR current_scope_rule IN ('section_class_teacher','lab_incharge','department','college'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'fk_requests_current_lab' AND conrelid = 'requests'::regclass) THEN
    ALTER TABLE requests ADD CONSTRAINT fk_requests_current_lab
      FOREIGN KEY (current_lab_id) REFERENCES laboratories(lab_id) ON DELETE RESTRICT;
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_requests_about_student ON requests (about_student_id)
  WHERE about_student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_requests_requester_student ON requests (requester_student_id)
  WHERE requester_student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_req_approvals_request ON request_approvals (request_id, approval_level);

-- ─── 4. notification deep links ─────────────────────────────────────────────
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS category    VARCHAR(30);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS entity_type VARCHAR(30);
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS entity_id   VARCHAR(50);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications (user_id, created_at DESC)
  WHERE read_status = 'Unread';
