-- =============================================================================
-- z_011_requests_and_approvals.sql
-- =============================================================================
-- PURPOSE
--   General-purpose request and multi-level approval system.
--   Covers student requests (leave, bonafide, NOC, fee waiver) and faculty
--   requests (leave, resource) through a single flexible structure.
--
-- TABLES
--   request_types      — master list of request categories
--   requests           — individual request submissions
--   request_approvals  — per-level approval decisions
--
-- DESIGN DECISIONS
--   • request_types is a master table so new request categories can be added
--     by inserting a row rather than altering the CHECK constraint.
--   • The requester is EITHER a student (requester_student_id) OR a faculty
--     member (requester_faculty_id). A CHECK constraint enforces exactly one
--     is set. The requester cannot be a parent or external user directly —
--     parents submit on behalf of a student through the student's record.
--   • approver_faculty_id on request_approvals covers HOD/Dean/Principal
--     approvers. approver_user_id covers admin-role approvers. Exactly one
--     must be set when a decision is recorded.
--   • approval_order allows multi-level chains (level 1 = faculty/mentor,
--     level 2 = HOD, level 3 = Principal etc.). The backend orchestrates
--     which level gets notified — the DB does not auto-advance levels.
--   • The backend must check that each approval level is decided before
--     advancing to the next. The DB enforces only the data shape.
--   • No hardcoded hierarchy — the chain is determined by request_type +
--     backend configuration, not database foreign keys.
--
-- DEPENDENCIES  students, faculty, users  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. request_types ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS request_types (
  request_type_id BIGSERIAL   PRIMARY KEY,
  type_name       VARCHAR(100) NOT NULL UNIQUE,
  applies_to      VARCHAR(20)  NOT NULL
                  CHECK (applies_to IN ('student','faculty','both')),
  description     TEXT,
  is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- Seed standard request types (safe to re-run)
INSERT INTO request_types (type_name, applies_to, description) VALUES
  ('Leave',              'both',    'Leave of absence request'),
  ('Bonafide',           'student', 'Bonafide certificate request'),
  ('NOC',                'both',    'No Objection Certificate'),
  ('Fee Waiver',         'student', 'Fee reduction or waiver request'),
  ('Transfer',           'student', 'Inter-section or inter-department transfer'),
  ('Scholarship',        'student', 'Scholarship application'),
  ('Resource Request',   'faculty', 'Lab equipment or resource request'),
  ('Duty Leave',         'faculty', 'Official duty leave for events/conferences'),
  ('Other',              'both',    'General administrative request')
ON CONFLICT (type_name) DO NOTHING;

-- ─── 2. requests ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS requests (
  request_id             BIGSERIAL    PRIMARY KEY,
  request_type_id        BIGINT       NOT NULL REFERENCES request_types(request_type_id) ON DELETE RESTRICT,
  -- Exactly one of these must be set
  requester_student_id   VARCHAR(50)  REFERENCES students(library_id) ON DELETE SET NULL,
  requester_faculty_id   BIGINT       REFERENCES faculty(faculty_id)  ON DELETE SET NULL,
  subject                VARCHAR(255) NOT NULL,
  description            TEXT,
  supporting_document_url VARCHAR(500),
  from_date              DATE,
  to_date                DATE,
  status                 VARCHAR(30)  NOT NULL DEFAULT 'submitted'
                         CHECK (status IN (
                           'submitted','under_review','approved',
                           'rejected','withdrawn','cancelled'
                         )),
  final_decision_at      TIMESTAMPTZ,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Exactly one requester type
  CONSTRAINT chk_request_requester CHECK (
    (requester_student_id IS NOT NULL AND requester_faculty_id IS NULL) OR
    (requester_student_id IS NULL     AND requester_faculty_id IS NOT NULL)
  ),
  CONSTRAINT chk_request_dates
    CHECK (to_date IS NULL OR from_date IS NULL OR to_date >= from_date)
);

CREATE INDEX IF NOT EXISTS idx_request_student  ON requests (requester_student_id);
CREATE INDEX IF NOT EXISTS idx_request_faculty  ON requests (requester_faculty_id);
CREATE INDEX IF NOT EXISTS idx_request_status   ON requests (status);
CREATE INDEX IF NOT EXISTS idx_request_type     ON requests (request_type_id);

DROP TRIGGER IF EXISTS trg_request_updated_at ON requests;
CREATE TRIGGER trg_request_updated_at
  BEFORE UPDATE ON requests
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 3. request_approvals ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS request_approvals (
  approval_id          BIGSERIAL   PRIMARY KEY,
  request_id           BIGINT      NOT NULL REFERENCES requests(request_id) ON DELETE CASCADE,
  approval_level       SMALLINT    NOT NULL CHECK (approval_level >= 1),
  -- Approver is either a faculty member or an admin user (not both)
  approver_faculty_id  BIGINT      REFERENCES faculty(faculty_id) ON DELETE SET NULL,
  approver_user_id     BIGINT      REFERENCES users(user_id)      ON DELETE SET NULL,
  status               VARCHAR(20) NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','approved','rejected','delegated')),
  remarks              TEXT,
  decided_at           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- One approval record per request per level
  UNIQUE (request_id, approval_level),
  -- Exactly one approver identity
  CONSTRAINT chk_approver_identity CHECK (
    (approver_faculty_id IS NOT NULL AND approver_user_id IS NULL) OR
    (approver_faculty_id IS NULL     AND approver_user_id IS NOT NULL) OR
    -- Pending row may have neither set yet (assigned lazily by backend)
    (approver_faculty_id IS NULL     AND approver_user_id IS NULL AND status = 'pending')
  )
);

CREATE INDEX IF NOT EXISTS idx_req_approval_request ON request_approvals (request_id);
CREATE INDEX IF NOT EXISTS idx_req_approval_faculty  ON request_approvals (approver_faculty_id);
CREATE INDEX IF NOT EXISTS idx_req_approval_status   ON request_approvals (status);

DROP TRIGGER IF EXISTS trg_req_approval_updated_at ON request_approvals;
CREATE TRIGGER trg_req_approval_updated_at
  BEFORE UPDATE ON request_approvals
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE request_types IS
  'Master list of request categories. Add new types here without schema changes.';
COMMENT ON TABLE requests IS
  'General-purpose request submissions. Requester is a student OR faculty.';
COMMENT ON TABLE request_approvals IS
  'Multi-level approval chain per request. Backend orchestrates level advancement.';
