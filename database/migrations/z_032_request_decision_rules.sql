-- =============================================================================
-- z_032_request_decision_rules.sql — who makes the final decision, as data
-- =============================================================================
-- Phase 3 (approved after step 2, answer 1). Which approver's approval is
-- final is configurable per request type, per requester kind and by length
-- (days) — not hard-coded. Approval below that point is a recommendation and
-- moves the request up (unchanged).
--
--   request_decision_rules  (type, requester kind or any, max days or any) →
--                           decision role. The most specific rule wins: a
--                           rule for the requester kind before an any-kind
--                           rule, then the smallest max_days that covers the
--                           request, then rules without max_days.
--                           No rule → request_types.decision_level (z_031).
--   requests.decides_at_level / decides_at_role
--                           resolved once when the request is raised, so
--                           later rule edits do not change requests in flight.
--   request_types.requires_dates
--                           from/to dates required (Leave, Duty Leave, …).
--
-- Defaults (seeded once per type; admin edits are kept — a type whose rules
-- were seeded is never re-seeded, even if its rules are later deleted):
--   Leave (student)                 ≤ 2 days → class teacher; longer → HOD
--   Attendance Condonation, Re-test,
--   Subject Change, Transfer
--   (inter-section / department)    → dean
--   Transfer Certificate            → principal
--   NOC                             → HOD
--   Fee Waiver, Scholarship         → principal
--   everything else                 → first level (decision_level 1)
--
-- Idempotent: IF NOT EXISTS / DO blocks; seed rows guarded by
-- decision_rules_seeded_at.
-- =============================================================================

-- ── New request types ───────────────────────────────────────────────────────
INSERT INTO request_types (type_name, applies_to, description, category)
VALUES
  ('Attendance Condonation', 'student', 'Condonation of attendance shortage', 'academic'),
  ('Re-test',                'student', 'Re-test / make-up internal assessment', 'academic'),
  ('Subject Change',         'student', 'Change of elective or subject registration', 'academic'),
  ('Transfer Certificate',   'student', 'Transfer Certificate (TC) on leaving the college', 'administrative')
ON CONFLICT (type_name) DO NOTHING;

-- ── request_types: dates required, seeding marker ───────────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                  WHERE table_name = 'request_types' AND column_name = 'requires_dates') THEN
    ALTER TABLE request_types ADD COLUMN requires_dates BOOLEAN NOT NULL DEFAULT FALSE;
    -- First run only: later admin changes are kept.
    UPDATE request_types SET requires_dates = TRUE WHERE type_name IN ('Leave', 'Duty Leave');
  END IF;
END $$;

ALTER TABLE request_types ADD COLUMN IF NOT EXISTS decision_rules_seeded_at TIMESTAMPTZ;

-- ── Decision rules ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS request_decision_rules (
    rule_id          BIGSERIAL    PRIMARY KEY,
    request_type_id  BIGINT       NOT NULL REFERENCES request_types(request_type_id) ON DELETE CASCADE,
    requester_kind   VARCHAR(20),                 -- NULL = any requester
    max_days         SMALLINT,                    -- rule applies when the request spans ≤ max_days; NULL = any
    decision_role    VARCHAR(30)  NOT NULL,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    notes            TEXT,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_decision_rule_kind') THEN
    ALTER TABLE request_decision_rules ADD CONSTRAINT chk_decision_rule_kind
      CHECK (requester_kind IS NULL OR requester_kind IN ('student', 'parent', 'faculty', 'staff'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_decision_rule_max_days') THEN
    ALTER TABLE request_decision_rules ADD CONSTRAINT chk_decision_rule_max_days
      CHECK (max_days IS NULL OR max_days BETWEEN 1 AND 365);
  END IF;
  -- Same approver roles as request_routes; the MD is never an approver.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_decision_rule_role') THEN
    ALTER TABLE request_decision_rules ADD CONSTRAINT chk_decision_rule_role
      CHECK (decision_role IN ('class_teacher', 'faculty', 'hod', 'dean', 'principal'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_request_decision_rules_updated_at') THEN
    CREATE TRIGGER trg_request_decision_rules_updated_at BEFORE UPDATE ON request_decision_rules
      FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
  END IF;
END $$;

-- One active rule per (type, kind, length band).
CREATE UNIQUE INDEX IF NOT EXISTS uq_request_decision_rules_active
  ON request_decision_rules (request_type_id, COALESCE(requester_kind, '*'), COALESCE(max_days, 0))
  WHERE is_active;

-- ── requests: the resolved decision point ───────────────────────────────────
ALTER TABLE requests ADD COLUMN IF NOT EXISTS decides_at_level SMALLINT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS decides_at_role  VARCHAR(30);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_requests_decides_at_level') THEN
    ALTER TABLE requests ADD CONSTRAINT chk_requests_decides_at_level
      CHECK (decides_at_level IS NULL OR decides_at_level BETWEEN 1 AND 5);
  END IF;
END $$;

-- ── Default rules (once per type) ───────────────────────────────────────────
WITH defaults (type_name, requester_kind, max_days, decision_role, notes) AS (
  VALUES
    ('Leave',                  'student', 2::smallint, 'class_teacher', 'Short leave: class teacher decides'),
    ('Leave',                  'student', NULL,        'hod',           'Longer leave: HOD decides'),
    ('Attendance Condonation', NULL,      NULL,        'dean',          NULL),
    ('Re-test',                NULL,      NULL,        'dean',          NULL),
    ('Subject Change',         NULL,      NULL,        'dean',          NULL),
    ('Transfer',               NULL,      NULL,        'dean',          'Inter-section / department transfer'),
    ('Transfer Certificate',   NULL,      NULL,        'principal',     NULL),
    ('NOC',                    NULL,      NULL,        'hod',           NULL),
    ('Fee Waiver',             NULL,      NULL,        'principal',     NULL),
    ('Scholarship',            NULL,      NULL,        'principal',     NULL)
),
fresh AS (
  SELECT t.request_type_id, d.*
    FROM defaults d
    JOIN request_types t ON t.type_name = d.type_name
   WHERE t.decision_rules_seeded_at IS NULL
),
ins AS (
  INSERT INTO request_decision_rules (request_type_id, requester_kind, max_days, decision_role, notes)
  SELECT request_type_id, requester_kind, max_days, decision_role, notes FROM fresh
  ON CONFLICT DO NOTHING
  RETURNING request_type_id
)
UPDATE request_types t SET decision_rules_seeded_at = NOW()
 WHERE t.request_type_id IN (SELECT request_type_id FROM fresh);

COMMENT ON TABLE request_decision_rules IS
  'Whose approval is final, per request type / requester kind / length in days (z_032). Most specific rule wins; no rule → request_types.decision_level.';
COMMENT ON COLUMN requests.decides_at_level IS
  'Level whose approval decides this request, resolved when it was raised (z_032). NULL on older rows → request_types.decision_level.';
