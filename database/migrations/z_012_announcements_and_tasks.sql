-- =============================================================================
-- z_012_announcements_and_tasks.sql
-- =============================================================================
-- PURPOSE
--   1. announcements — class-specific and institution-wide announcements that
--      are distinct from the existing notifications table (which is a push
--      notification per user), and from audit_logs (system events) and
--      activities (academic/extracurricular records).
--   2. administrative_tasks — assigned work items for the Principal/Dean/HOD
--      workspace with due dates, ownership and completion tracking.
--
-- DESIGN DECISION: Why not reuse notifications?
--   notifications is a per-user push model (one row per recipient).
--   An announcement is a broadcast that many recipients read; storing
--   one notification row per potential reader does not scale and
--   conflates announcements with transactional alerts. These are separate
--   concerns. The backend can create notification rows from an announcement
--   if real-time push delivery is needed.
--
-- TABLES
--   announcements      — posted messages scoped to class, department, or institution
--   administrative_tasks — workspace task items for senior portal users
--
-- DEPENDENCIES  users, faculty, sections, departments  (unified_schema.sql + z_001)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. announcements ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS announcements (
  announcement_id  BIGSERIAL    PRIMARY KEY,
  title            VARCHAR(255) NOT NULL,
  body             TEXT         NOT NULL,
  -- Scope: at most one of section_id / department_id may be set.
  -- Both NULL = institution-wide.
  section_id       BIGINT       REFERENCES sections(section_id)         ON DELETE SET NULL,
  department_id    BIGINT       REFERENCES departments(department_id)   ON DELETE SET NULL,
  -- Author is a faculty or admin user
  author_faculty_id BIGINT      REFERENCES faculty(faculty_id)          ON DELETE SET NULL,
  author_user_id   BIGINT       REFERENCES users(user_id)               ON DELETE SET NULL,
  priority         VARCHAR(10)  NOT NULL DEFAULT 'normal'
                   CHECK (priority IN ('low','normal','high','urgent')),
  is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
  expires_at       TIMESTAMPTZ,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Exactly one author identity
  CONSTRAINT chk_announcement_author CHECK (
    (author_faculty_id IS NOT NULL AND author_user_id IS NULL) OR
    (author_faculty_id IS NULL     AND author_user_id IS NOT NULL)
  ),
  -- At most one scope (section OR department — not both)
  CONSTRAINT chk_announcement_scope CHECK (
    section_id IS NULL OR department_id IS NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_ann_section    ON announcements (section_id)    WHERE section_id    IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ann_department ON announcements (department_id) WHERE department_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_ann_active     ON announcements (is_active, created_at DESC);

DROP TRIGGER IF EXISTS trg_ann_updated_at ON announcements;
CREATE TRIGGER trg_ann_updated_at
  BEFORE UPDATE ON announcements
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. administrative_tasks ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS administrative_tasks (
  task_id         BIGSERIAL    PRIMARY KEY,
  title           VARCHAR(255) NOT NULL,
  description     TEXT,
  assigned_to_faculty_id BIGINT REFERENCES faculty(faculty_id) ON DELETE SET NULL,
  assigned_to_user_id    BIGINT REFERENCES users(user_id)      ON DELETE SET NULL,
  created_by_faculty_id  BIGINT REFERENCES faculty(faculty_id) ON DELETE SET NULL,
  created_by_user_id     BIGINT REFERENCES users(user_id)      ON DELETE SET NULL,
  department_id   BIGINT       REFERENCES departments(department_id) ON DELETE SET NULL,
  priority        VARCHAR(10)  NOT NULL DEFAULT 'medium'
                  CHECK (priority IN ('low','medium','high','critical')),
  status          VARCHAR(20)  NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','in_progress','completed','cancelled','deferred')),
  due_date        DATE,
  completed_at    TIMESTAMPTZ,
  notes           TEXT,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_task_assignee_fac  ON administrative_tasks (assigned_to_faculty_id);
CREATE INDEX IF NOT EXISTS idx_task_assignee_usr  ON administrative_tasks (assigned_to_user_id);
CREATE INDEX IF NOT EXISTS idx_task_status        ON administrative_tasks (status);
CREATE INDEX IF NOT EXISTS idx_task_due           ON administrative_tasks (due_date);

DROP TRIGGER IF EXISTS trg_task_updated_at ON administrative_tasks;
CREATE TRIGGER trg_task_updated_at
  BEFORE UPDATE ON administrative_tasks
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE announcements IS
  'Broadcast messages scoped to section, department, or institution. '
  'Different from notifications (per-user push). Backend can generate '
  'notifications from announcements if real-time delivery is needed.';
COMMENT ON TABLE administrative_tasks IS
  'Workspace task items for Principal, Dean, HOD. Assignee is a faculty or '
  'admin user. Status lifecycle is managed by the backend.';
