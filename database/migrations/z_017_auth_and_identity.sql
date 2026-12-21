-- =============================================================================
-- z_017_auth_and_identity.sql                                   (Phase 1B — F3, D1)
-- =============================================================================
-- PURPOSE
--   1. Shared helpers used by every later z_0xx migration:
--        schema_backfills       one-time data backfill markers (bootstrap re-runs
--                               every migration on every start)
--        fn_actor_user_id()     the acting user, from SET LOCAL erp.actor_user_id
--        fn_with_flag()/flags   transaction-local switches used by guard triggers
--   2. users ↔ person links: users.staff_id (lab technicians and other
--      non-teaching staff), UNIQUE faculty_id / student_id / staff_id, a CHECK that
--      one login belongs to at most one person, UNIQUE parents.user_id.
--   3. D1 — faculty logins move into users. Every faculty member gets a users
--      row with the SAME bcrypt hash (no password changes). faculty.password_hash
--      is then NULLed and deprecated: the app never reads it. A write-through
--      trigger moves any hash still written to faculty.password_hash by legacy
--      code into users and NULLs it again, and faculty username/email/status
--      changes are mirrored to the linked users row.
--   4. Login hardening columns: must_change_password, temp_password_expires_at,
--      password_changed_at, login_attempts (lockout), refresh-token rotation.
--   5. parents.password_hash is NULLed and kept NULL (parents log in via users).
--
-- ERROR CODES raised by Phase 1B triggers (mapped to HTTP by utils/dbErrors.js):
--   EL423 locked record · EWF01 illegal workflow step · EFN01 immutable financial
--   record · EPR03 not permitted · ELIM1 limit exceeded · EVAL1 invalid value
--
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. Shared helpers ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schema_backfills (
  name        VARCHAR(100) PRIMARY KEY,
  applied_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  details     JSONB
);
COMMENT ON TABLE schema_backfills IS
  'One row per one-time data backfill already applied. The bootstrap re-runs every '
  'migration on every start; a backfill checks this table so it runs only once.';

-- Acting user for triggers (history rows, notifications). The backend sets it with
-- SELECT set_config('erp.actor_user_id', <user_id>, true) inside its transaction.
CREATE OR REPLACE FUNCTION fn_actor_user_id() RETURNS BIGINT
LANGUAGE plpgsql STABLE AS $$
DECLARE v TEXT := current_setting('erp.actor_user_id', true);
BEGIN
  IF v IS NULL OR v = '' THEN RETURN NULL; END IF;
  RETURN v::BIGINT;
EXCEPTION WHEN invalid_text_representation THEN
  RETURN NULL;
END;
$$;

-- Transaction-local boolean switches (erp.<name>) used to let trusted DB functions
-- through guard triggers. fn_flag_set returns the previous value so callers can
-- restore it (nesting-safe).
CREATE OR REPLACE FUNCTION fn_flag_on(p_name TEXT) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(current_setting('erp.' || p_name, true), '') = 'on'
$$;

CREATE OR REPLACE FUNCTION fn_flag_set(p_name TEXT, p_on BOOLEAN) RETURNS TEXT
LANGUAGE plpgsql AS $$
DECLARE v_prev TEXT := COALESCE(current_setting('erp.' || p_name, true), '');
BEGIN
  PERFORM set_config('erp.' || p_name, CASE WHEN p_on THEN 'on' ELSE 'off' END, true);
  RETURN v_prev;
END;
$$;

CREATE OR REPLACE FUNCTION fn_flag_restore(p_name TEXT, p_prev TEXT) RETURNS VOID
LANGUAGE sql AS $$
  SELECT set_config('erp.' || p_name, COALESCE(p_prev, ''), true)
$$;

-- ─── 2. users ↔ person links ─────────────────────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_id BIGINT
  REFERENCES non_teaching_staff(staff_id) ON DELETE RESTRICT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password     BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS temp_password_expires_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at      TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_users_faculty_id ON users (faculty_id) WHERE faculty_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_student_id ON users (student_id) WHERE student_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_users_staff_id   ON users (staff_id)   WHERE staff_id   IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_parents_user_id  ON parents (user_id)  WHERE user_id    IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_users_one_person' AND conrelid = 'users'::regclass) THEN
    ALTER TABLE users ADD CONSTRAINT chk_users_one_person
      CHECK (num_nonnulls(faculty_id, student_id, staff_id) <= 1);
  END IF;
END;
$$;

-- A users row that is a parent's login must not also be a faculty/student/staff login.
CREATE OR REPLACE FUNCTION fn_guard_parent_user_link() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'parents' THEN
    IF NEW.user_id IS NOT NULL AND EXISTS (
         SELECT 1 FROM users u WHERE u.user_id = NEW.user_id
           AND num_nonnulls(u.faculty_id, u.student_id, u.staff_id) > 0) THEN
      RAISE EXCEPTION 'users row % already belongs to a faculty/student/staff member', NEW.user_id
        USING ERRCODE = 'EVAL1';
    END IF;
  ELSE -- users
    IF num_nonnulls(NEW.faculty_id, NEW.student_id, NEW.staff_id) > 0
       AND EXISTS (SELECT 1 FROM parents p WHERE p.user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'users row % is a parent login and cannot be linked to another person', NEW.user_id
        USING ERRCODE = 'EVAL1';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_parent_user_link ON parents;
CREATE TRIGGER trg_guard_parent_user_link
  BEFORE INSERT OR UPDATE OF user_id ON parents
  FOR EACH ROW EXECUTE FUNCTION fn_guard_parent_user_link();

DROP TRIGGER IF EXISTS trg_guard_parent_user_link ON users;
CREATE TRIGGER trg_guard_parent_user_link
  BEFORE INSERT OR UPDATE OF faculty_id, student_id, staff_id ON users
  FOR EACH ROW EXECUTE FUNCTION fn_guard_parent_user_link();

-- ─── 3. D1: faculty logins live in users ─────────────────────────────────────
ALTER TABLE faculty ALTER COLUMN password_hash DROP NOT NULL;

CREATE OR REPLACE FUNCTION fn_faculty_user_status(p_status TEXT) RETURNS TEXT
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN p_status = 'INACTIVE' THEN 'inactive' ELSE 'active' END
$$;

-- Ensures faculty p_faculty_id has a linked users row. When p_hash is given it
-- becomes that users row's password (the faculty password is the live one).
CREATE OR REPLACE FUNCTION fn_faculty_ensure_user(p_faculty_id BIGINT, p_hash TEXT)
RETURNS BIGINT LANGUAGE plpgsql AS $$
DECLARE
  f        faculty%ROWTYPE;
  v_user   BIGINT;
  v_role   BIGINT := (SELECT role_id FROM roles WHERE role_name = 'faculty');
BEGIN
  SELECT * INTO f FROM faculty WHERE faculty_id = p_faculty_id;
  IF NOT FOUND THEN RETURN NULL; END IF;

  SELECT user_id INTO v_user FROM users WHERE faculty_id = p_faculty_id;

  IF v_user IS NULL THEN
    -- Adopt an unlinked users row with the same username AND email (an account
    -- created for this person earlier); never adopt anyone else's account.
    SELECT user_id INTO v_user FROM users
     WHERE username = f.username AND lower(email) = lower(f.email)
       AND faculty_id IS NULL AND student_id IS NULL AND staff_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM parents p WHERE p.user_id = users.user_id)
       AND role_id IS DISTINCT FROM (SELECT role_id FROM roles WHERE role_name = 'admin')
       AND role_id IS DISTINCT FROM (SELECT role_id FROM roles WHERE role_name = 'super_admin');
    IF v_user IS NOT NULL THEN
      UPDATE users SET faculty_id = p_faculty_id WHERE user_id = v_user;
    END IF;
  END IF;

  IF v_user IS NULL THEN
    IF EXISTS (SELECT 1 FROM users WHERE username = f.username OR lower(email) = lower(f.email)) THEN
      RAISE WARNING 'faculty % (%): username or email already used by another login; no users row created',
        f.employee_id, f.username;
      RETURN NULL;
    END IF;
    INSERT INTO users (username, email, password_hash, role_id, faculty_id, status,
                       must_change_password)
    VALUES (f.username, f.email,
            COALESCE(p_hash, '!no-password-set'),   -- '!' never matches a bcrypt hash
            v_role, p_faculty_id, fn_faculty_user_status(f.status),
            p_hash IS NULL)
    RETURNING user_id INTO v_user;
  ELSIF p_hash IS NOT NULL THEN
    UPDATE users SET password_hash = p_hash, password_changed_at = NOW()
     WHERE user_id = v_user AND password_hash IS DISTINCT FROM p_hash;
  END IF;

  RETURN v_user;
END;
$$;

-- Write-through shim: legacy code that still writes faculty.password_hash (create
-- faculty, change password) keeps working; the hash moves into users at once.
CREATE OR REPLACE FUNCTION fn_faculty_credentials_to_users() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_user BIGINT;
BEGIN
  IF TG_OP = 'INSERT' OR NEW.password_hash IS NOT NULL THEN
    v_user := fn_faculty_ensure_user(NEW.faculty_id, NEW.password_hash);
    IF NEW.password_hash IS NOT NULL AND v_user IS NOT NULL THEN
      UPDATE faculty SET password_hash = NULL WHERE faculty_id = NEW.faculty_id;
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND (NEW.username IS DISTINCT FROM OLD.username
                        OR NEW.email    IS DISTINCT FROM OLD.email
                        OR NEW.status   IS DISTINCT FROM OLD.status) THEN
    UPDATE users
       SET username = NEW.username,
           email    = NEW.email,
           status   = CASE WHEN status = 'suspended' THEN status
                           ELSE fn_faculty_user_status(NEW.status) END
     WHERE faculty_id = NEW.faculty_id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_faculty_credentials_to_users ON faculty;
CREATE TRIGGER trg_faculty_credentials_to_users
  AFTER INSERT OR UPDATE OF password_hash, username, email, status ON faculty
  FOR EACH ROW EXECUTE FUNCTION fn_faculty_credentials_to_users();

-- Backfill (re-run safe: only faculty whose hash is still in faculty.password_hash,
-- or who have no users row, are touched).
DO $$
DECLARE r RECORD; v_user BIGINT; n_moved INT := 0; n_missing INT := 0;
BEGIN
  FOR r IN SELECT f.faculty_id, f.password_hash FROM faculty f
           WHERE f.password_hash IS NOT NULL
              OR NOT EXISTS (SELECT 1 FROM users u WHERE u.faculty_id = f.faculty_id)
           ORDER BY f.faculty_id LOOP
    v_user := fn_faculty_ensure_user(r.faculty_id, r.password_hash);
    IF v_user IS NULL THEN
      n_missing := n_missing + 1;
    ELSIF r.password_hash IS NOT NULL THEN
      UPDATE faculty SET password_hash = NULL WHERE faculty_id = r.faculty_id;
      n_moved := n_moved + 1;
    END IF;
  END LOOP;
  IF n_moved > 0 OR n_missing > 0 THEN
    INSERT INTO schema_backfills (name, details)
    VALUES ('z_017_faculty_credentials_' || to_char(NOW(), 'YYYYMMDDHH24MISSMS'),
            jsonb_build_object('moved', n_moved, 'not_linked', n_missing));
  END IF;
END;
$$;

COMMENT ON COLUMN faculty.password_hash IS
  'DEPRECATED (Phase 1B, D1). Always NULL at rest: credentials live in users.password_hash '
  '(users.faculty_id links them). Never read this column.';
COMMENT ON COLUMN faculty.username IS
  'Mirrored to users.username by trg_faculty_credentials_to_users. Login reads users.';

-- ─── 4. Login hardening ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key      VARCHAR(255) PRIMARY KEY,           -- '<portal>:<lower(identifier)>'
  failed_count     INTEGER      NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  first_failed_at  TIMESTAMPTZ,
  last_failed_at   TIMESTAMPTZ,
  locked_until     TIMESTAMPTZ,
  last_ip          VARCHAR(64),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_locked ON login_attempts (locked_until)
  WHERE locked_until IS NOT NULL;
COMMENT ON TABLE login_attempts IS
  'Failed-login counter and lockout per portal + identifier. Never stores passwords.';

ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS family_id            UUID;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS replaced_by_token_id BIGINT
  REFERENCES refresh_tokens(token_id) ON DELETE SET NULL;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS revoked_at     TIMESTAMPTZ;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS revoked_reason VARCHAR(50);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS last_used_at   TIMESTAMPTZ;
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS portal         VARCHAR(30);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS ip             VARCHAR(64);
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS user_agent     VARCHAR(255);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family      ON refresh_tokens (family_id);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_active ON refresh_tokens (user_id) WHERE revoked = FALSE;
COMMENT ON COLUMN refresh_tokens.token_hash IS 'SHA-256 of the token. The raw token is never stored.';

-- ─── 5. parents.password_hash retired ────────────────────────────────────────
UPDATE parents SET password_hash = NULL WHERE password_hash IS NOT NULL;

CREATE OR REPLACE FUNCTION fn_parents_no_password() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW.password_hash := NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_parents_no_password ON parents;
CREATE TRIGGER trg_parents_no_password
  BEFORE INSERT OR UPDATE OF password_hash ON parents
  FOR EACH ROW EXECUTE FUNCTION fn_parents_no_password();

COMMENT ON COLUMN parents.password_hash IS
  'DEPRECATED (Phase 1B). Always NULL (trigger-enforced). Parents log in through users '
  '(parents.user_id).';
COMMENT ON TABLE parents IS
  'Parent / guardian identity. Login is a users row linked by parents.user_id.';
