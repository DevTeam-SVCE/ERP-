-- =============================================================================
-- z_034_branch_change_and_assignment_marks.sql — approved follow-ups to step 3
-- =============================================================================
-- 1. Transfer split into two request types, both configurable:
--      Section Change  (same department)       → HOD decides (rule)
--      Branch Change   (department / branch)   → class teacher → HOD → dean
--                                                recommend, principal decides
--    A chain can now be specific to a request type: request_type_routes
--    (same columns as request_routes, keyed by type × requester kind × level).
--    When a type has active rows for a requester kind, they replace the
--    (kind × category) chain. request_routes itself is unchanged (z_024
--    upserts into it by (kind, category, level) on every boot).
--    "Transfer" is deactivated once (when the new types are first created);
--    requests already raised with it keep working. Transfer Certificate
--    (principal) is unchanged.
--
-- 2. academic_settings.show_graded_assignment_marks (default TRUE): a student
--    sees each graded assignment's marks and remarks as soon as it is graded.
--    The scaled assignment component, CIE and eligibility stay hidden until
--    HOD approval (Q4). FALSE hides individual marks until approval too.
--
-- SAFE TO RERUN  yes
-- =============================================================================

-- ── Type-specific chains ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS request_type_routes (
    type_route_id        BIGSERIAL    PRIMARY KEY,
    request_type_id      BIGINT       NOT NULL REFERENCES request_types(request_type_id) ON DELETE CASCADE,
    requester_kind       VARCHAR(20)  NOT NULL
                         CHECK (requester_kind IN ('student', 'parent', 'faculty', 'staff')),
    level                SMALLINT     NOT NULL CHECK (level BETWEEN 1 AND 5),
    approver_role        VARCHAR(100) NOT NULL REFERENCES roles(role_name) ON UPDATE CASCADE ON DELETE RESTRICT,
    scope_rule           VARCHAR(30)  NOT NULL
                         CHECK (scope_rule IN ('section_class_teacher', 'lab_incharge', 'department', 'college')),
    escalate_after_days  SMALLINT     NOT NULL DEFAULT 3 CHECK (escalate_after_days BETWEEN 1 AND 60),
    is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_request_type_route UNIQUE (request_type_id, requester_kind, level),
    CONSTRAINT chk_request_type_route_not_md CHECK (approver_role <> 'md')
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_request_type_routes_updated_at') THEN
    CREATE TRIGGER trg_request_type_routes_updated_at BEFORE UPDATE ON request_type_routes
      FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
  END IF;
END $$;

COMMENT ON TABLE request_type_routes IS
  'Approval chain for one request type and requester kind; replaces the (kind × category) chain of request_routes for that type (z_034).';

-- ── Section Change / Branch Change ──────────────────────────────────────────
DO $$
DECLARE v_branch BIGINT;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM request_types WHERE type_name = 'Branch Change') THEN
    INSERT INTO request_types (type_name, applies_to, description, category)
    VALUES ('Section Change', 'student', 'Change of section within the same department', 'academic')
    ON CONFLICT (type_name) DO NOTHING;
    INSERT INTO request_types (type_name, applies_to, description, category)
    VALUES ('Branch Change', 'student', 'Change of department / branch', 'academic')
    RETURNING request_type_id INTO v_branch;
    -- First run only: replaced by the two types above (admin can re-enable).
    UPDATE request_types SET is_active = FALSE WHERE type_name = 'Transfer';

    INSERT INTO request_type_routes (request_type_id, requester_kind, level, approver_role, scope_rule)
    VALUES (v_branch, 'student', 1, 'class_teacher', 'section_class_teacher'),
           (v_branch, 'student', 2, 'hod',           'department'),
           (v_branch, 'student', 3, 'dean',          'college'),
           (v_branch, 'student', 4, 'principal',     'college')
    ON CONFLICT (request_type_id, requester_kind, level) DO NOTHING;
  END IF;
END $$;

WITH defaults (type_name, decision_role, notes) AS (
  VALUES ('Section Change', 'hod',       'Same department: HOD decides'),
         ('Branch Change',  'principal', 'Dean recommends, principal decides')
),
fresh AS (
  SELECT t.request_type_id, d.decision_role, d.notes
    FROM defaults d JOIN request_types t ON t.type_name = d.type_name
   WHERE t.decision_rules_seeded_at IS NULL
),
ins AS (
  INSERT INTO request_decision_rules (request_type_id, decision_role, notes)
  SELECT request_type_id, decision_role, notes FROM fresh
  ON CONFLICT DO NOTHING
  RETURNING request_type_id
)
UPDATE request_types t SET decision_rules_seeded_at = NOW()
 WHERE t.request_type_id IN (SELECT request_type_id FROM fresh);

-- ── Assignment marks visibility ─────────────────────────────────────────────
ALTER TABLE academic_settings
  ADD COLUMN IF NOT EXISTS show_graded_assignment_marks BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN academic_settings.show_graded_assignment_marks IS
  'TRUE (default): students / parents see each graded assignment''s marks and remarks at once. '
  'The scaled assignment component, CIE and eligibility still wait for HOD approval (Q4).';
