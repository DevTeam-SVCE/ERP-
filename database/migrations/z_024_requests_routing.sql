-- =============================================================================
-- z_024_requests_routing.sql                                         (Phase 1B — F10)
-- =============================================================================
-- PURPOSE
--   1. Requester FKs (student / faculty) → ON DELETE RESTRICT. SET NULL could only
--      ever fail against chk_request_requester with a confusing message.
--      Same fix for announcements' author FKs.
--   2. requests.requester_user_id: any login can raise a request — parents, lab
--      technicians, staff. The student / faculty columns stay for compatibility.
--      requests.on_behalf_of_section_id: a CR raising a request for the class
--      (the trigger checks the requester is an active CR of that section).
--   3. Data-driven routing: request_types.category (academic / fees /
--      administrative) + request_routes (requester kind × category × level →
--      approver role and scope rule). Seeded chain:
--        student / CR / parent : class teacher → HOD → Dean (academic)
--                                                    or Principal (fees, administrative)
--        faculty               : HOD → Dean / Principal
--        staff (lab technician): lab in-charge → HOD → Dean / Principal
--      The MD never handles requests (CHECK).
--   4. requests carries its current level / role / scope and escalate_after, so
--      the escalation job (Phase 3) only reads data.
--
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── helper: switch one FK column to a delete rule, whatever its name ───────
CREATE OR REPLACE FUNCTION fn_set_fk_delete_rule(p_table REGCLASS, p_column TEXT, p_rule TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE c RECORD; v_code CHAR := CASE upper(p_rule) WHEN 'RESTRICT' THEN 'r' WHEN 'CASCADE' THEN 'c'
                                                    WHEN 'SET NULL' THEN 'n' ELSE 'a' END;
BEGIN
  FOR c IN SELECT con.conname, con.confdeltype, pg_get_constraintdef(con.oid) AS def
             FROM pg_constraint con
             JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = con.conkey[1]
            WHERE con.conrelid = p_table AND con.contype = 'f'
              AND array_length(con.conkey, 1) = 1 AND a.attname = p_column LOOP
    IF c.confdeltype <> v_code THEN
      EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', p_table, c.conname);
      EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', p_table, c.conname,
                     regexp_replace(c.def, 'ON DELETE (SET NULL|CASCADE|RESTRICT|NO ACTION|SET DEFAULT)', '')
                     || ' ON DELETE ' || p_rule);
    END IF;
  END LOOP;
END;
$$;

-- ─── 1. RESTRICT instead of SET NULL ─────────────────────────────────────────
SELECT fn_set_fk_delete_rule('requests',      'requester_student_id', 'RESTRICT');
SELECT fn_set_fk_delete_rule('requests',      'requester_faculty_id', 'RESTRICT');
SELECT fn_set_fk_delete_rule('announcements', 'author_faculty_id',    'RESTRICT');
SELECT fn_set_fk_delete_rule('announcements', 'author_user_id',       'RESTRICT');

-- ─── 2. Request types ────────────────────────────────────────────────────────
ALTER TABLE request_types ADD COLUMN IF NOT EXISTS category VARCHAR(20);
UPDATE request_types SET category = CASE
         WHEN type_name IN ('Leave','Transfer','Duty Leave')     THEN 'academic'
         WHEN type_name IN ('Fee Waiver','Scholarship')          THEN 'fees'
         ELSE 'administrative' END
 WHERE category IS NULL;
ALTER TABLE request_types ALTER COLUMN category SET DEFAULT 'administrative';
ALTER TABLE request_types ALTER COLUMN category SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_request_types_category' AND conrelid = 'request_types'::regclass) THEN
    ALTER TABLE request_types ADD CONSTRAINT chk_request_types_category
      CHECK (category IN ('academic','fees','administrative'));
  END IF;
  -- applies_to gains staff / parent / any
  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conname = 'request_types_applies_to_check' AND conrelid = 'request_types'::regclass
                AND pg_get_constraintdef(oid) NOT LIKE '%parent%') THEN
    ALTER TABLE request_types DROP CONSTRAINT request_types_applies_to_check;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'request_types_applies_to_check' AND conrelid = 'request_types'::regclass) THEN
    ALTER TABLE request_types ADD CONSTRAINT request_types_applies_to_check
      CHECK (applies_to IN ('student','faculty','both','staff','parent','any'));
  END IF;
END;
$$;

INSERT INTO request_types (type_name, applies_to, description, category) VALUES
  ('Class Request',        'student', 'Raised by a CR on behalf of the class',         'academic'),
  ('Lab Requirement',      'staff',   'Lab technician requirement for the lab',        'administrative'),
  ('Parent Concern',       'parent',  'Concern raised by a parent about their child',  'academic')
ON CONFLICT (type_name) DO NOTHING;

-- ─── 3. Routes ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS request_routes (
  route_id            BIGSERIAL   PRIMARY KEY,
  requester_kind      VARCHAR(20) NOT NULL CHECK (requester_kind IN ('student','parent','faculty','staff')),
  category            VARCHAR(20) NOT NULL CHECK (category IN ('academic','fees','administrative')),
  level               SMALLINT    NOT NULL CHECK (level >= 1),
  approver_role       VARCHAR(100) NOT NULL REFERENCES roles(role_name) ON UPDATE CASCADE ON DELETE RESTRICT,
  scope_rule          VARCHAR(30) NOT NULL
                      CHECK (scope_rule IN ('section_class_teacher','lab_incharge','department','college')),
  escalate_after_days SMALLINT    NOT NULL DEFAULT 3 CHECK (escalate_after_days BETWEEN 1 AND 60),
  is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_request_route UNIQUE (requester_kind, category, level),
  CONSTRAINT chk_request_route_not_md CHECK (approver_role <> 'md')
);
DROP TRIGGER IF EXISTS trg_request_routes_updated_at ON request_routes;
CREATE TRIGGER trg_request_routes_updated_at BEFORE UPDATE ON request_routes
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

INSERT INTO request_routes (requester_kind, category, level, approver_role, scope_rule)
SELECT k.kind, c.category, l.level, l.role, l.scope
  FROM (VALUES ('student'),('parent')) k(kind)
 CROSS JOIN (VALUES ('academic'),('fees'),('administrative')) c(category)
 CROSS JOIN LATERAL (VALUES
        (1, 'class_teacher', 'section_class_teacher'),
        (2, 'hod',           'department'),
        (3, CASE WHEN c.category = 'academic' THEN 'dean' ELSE 'principal' END, 'college')) l(level, role, scope)
UNION ALL
SELECT 'faculty', c.category, l.level, l.role, l.scope
  FROM (VALUES ('academic'),('fees'),('administrative')) c(category)
 CROSS JOIN LATERAL (VALUES
        (1, 'hod', 'department'),
        (2, CASE WHEN c.category = 'academic' THEN 'dean' ELSE 'principal' END, 'college')) l(level, role, scope)
UNION ALL
SELECT 'staff', c.category, l.level, l.role, l.scope
  FROM (VALUES ('academic'),('fees'),('administrative')) c(category)
 CROSS JOIN LATERAL (VALUES
        (1, 'faculty', 'lab_incharge'),
        (2, 'hod',     'department'),
        (3, CASE WHEN c.category = 'academic' THEN 'dean' ELSE 'principal' END, 'college')) l(level, role, scope)
ON CONFLICT (requester_kind, category, level) DO NOTHING;

COMMENT ON TABLE request_routes IS
  'Approval chain: requester kind × category × level → approver role + scope rule. '
  'section_class_teacher = class teacher of the requester''s section; lab_incharge = faculty '
  'in-charge of the requester''s lab; department = the requester''s department; college = '
  'college-wide holder (dean / principal). MD is never an approver.';

-- ─── 4. Requests ─────────────────────────────────────────────────────────────
ALTER TABLE requests ADD COLUMN IF NOT EXISTS requester_user_id BIGINT
  REFERENCES users(user_id) ON DELETE RESTRICT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS requester_kind VARCHAR(20)
  CHECK (requester_kind IN ('student','parent','faculty','staff'));
ALTER TABLE requests ADD COLUMN IF NOT EXISTS on_behalf_of_section_id BIGINT
  REFERENCES sections(section_id) ON DELETE RESTRICT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS about_student_id VARCHAR(50)
  REFERENCES students(library_id) ON DELETE RESTRICT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_level SMALLINT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_approver_role VARCHAR(100);
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_scope_department_id BIGINT
  REFERENCES departments(department_id) ON DELETE RESTRICT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_scope_section_id BIGINT
  REFERENCES sections(section_id) ON DELETE RESTRICT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS current_lab_id BIGINT;
ALTER TABLE requests ADD COLUMN IF NOT EXISTS escalate_after TIMESTAMPTZ;

UPDATE requests SET requester_kind = CASE WHEN requester_student_id IS NOT NULL THEN 'student' ELSE 'faculty' END
 WHERE requester_kind IS NULL;
UPDATE requests r SET requester_user_id = u.user_id
  FROM users u
 WHERE r.requester_user_id IS NULL
   AND (u.student_id = r.requester_student_id OR u.faculty_id = r.requester_faculty_id);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint
              WHERE conname = 'chk_request_requester' AND conrelid = 'requests'::regclass
                AND pg_get_constraintdef(oid) NOT LIKE '%num_nonnulls%') THEN
    ALTER TABLE requests DROP CONSTRAINT chk_request_requester;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_request_requester' AND conrelid = 'requests'::regclass) THEN
    ALTER TABLE requests ADD CONSTRAINT chk_request_requester CHECK (
          num_nonnulls(requester_student_id, requester_faculty_id, requester_user_id) >= 1
      AND NOT (requester_student_id IS NOT NULL AND requester_faculty_id IS NOT NULL));
  END IF;
END;
$$;

-- A request on behalf of a section must come from an active CR (or class teacher) of it.
CREATE OR REPLACE FUNCTION fn_validate_request_on_behalf() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.on_behalf_of_section_id IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
              WHERE ur.is_active AND r.role_name IN ('cr','class_teacher')
                AND ur.scope_section_id = NEW.on_behalf_of_section_id
                AND ur.user_id = COALESCE(NEW.requester_user_id,
                                          fn_user_for_student(NEW.requester_student_id),
                                          fn_user_for_faculty(NEW.requester_faculty_id))) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'only an active CR or the class teacher of section % can raise a request for it',
    NEW.on_behalf_of_section_id USING ERRCODE = 'EPR03';
END;
$$;
DROP TRIGGER IF EXISTS trg_validate_request_on_behalf ON requests;
CREATE TRIGGER trg_validate_request_on_behalf
  BEFORE INSERT OR UPDATE OF on_behalf_of_section_id, requester_user_id ON requests
  FOR EACH ROW EXECUTE FUNCTION fn_validate_request_on_behalf();

CREATE INDEX IF NOT EXISTS idx_requests_status_created ON requests (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_requester_user ON requests (requester_user_id);
CREATE INDEX IF NOT EXISTS idx_requests_current        ON requests (current_approver_role, current_scope_department_id, status);
CREATE INDEX IF NOT EXISTS idx_requests_escalate       ON requests (escalate_after)
  WHERE status IN ('submitted','under_review');

-- ─── 5. Approvals ────────────────────────────────────────────────────────────
ALTER TABLE request_approvals ADD COLUMN IF NOT EXISTS approver_role VARCHAR(100);
ALTER TABLE request_approvals ADD COLUMN IF NOT EXISTS due_at TIMESTAMPTZ;
ALTER TABLE request_approvals ADD COLUMN IF NOT EXISTS escalated BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX IF NOT EXISTS idx_req_approval_user_status ON request_approvals (approver_user_id, status);

COMMENT ON COLUMN requests.requester_user_id IS
  'The login that raised the request (any role). requester_student_id / requester_faculty_id are kept for compatibility.';
COMMENT ON COLUMN requests.on_behalf_of_section_id IS 'Set when a CR raises the request for the whole class.';
COMMENT ON COLUMN requests.about_student_id IS 'For a parent''s request: the linked child it concerns.';
