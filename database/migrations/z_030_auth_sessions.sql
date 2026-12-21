-- ════════════════════════════════════════════════════════════════════════════
-- z_030_auth_sessions.sql — Phase 3 step 1: login lookups, parent role,
-- session lookups.
--
--   1. Parent logins get the `parent` role from the parents.user_id link
--      (the same way z_018 derives faculty / student / lab_technician from
--      users.faculty_id / student_id / staff_id). Unlinking or deactivating
--      the parent revokes it.
--   2. Indexes for the login identifiers: e-mail (case-insensitive) and the
--      last 10 digits of a parent's phone number.
--   3. Index for the per-request session check (family_id, active).
--
-- Idempotent: runs on every bootstrap.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. parent role from parents.user_id ────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_parents_role_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.user_id IS NOT NULL
     AND (TG_OP = 'DELETE' OR OLD.user_id IS DISTINCT FROM NEW.user_id) THEN
    PERFORM fn_set_user_role(OLD.user_id, 'parent', NULL, NULL, NULL, FALSE);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.user_id IS NOT NULL THEN
    PERFORM fn_set_user_role(NEW.user_id, 'parent', NULL, NULL, NULL,
                             COALESCE(NEW.status, 'active') = 'active');
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_parents_role_sync ON parents;
CREATE TRIGGER trg_parents_role_sync
  AFTER INSERT OR UPDATE OF user_id, status OR DELETE ON parents
  FOR EACH ROW EXECUTE FUNCTION fn_parents_role_sync();

-- Every boot: a linked, active parent with no parent grant at all gets one.
-- A grant that exists (even revoked) is left alone.
SELECT fn_set_user_role(p.user_id, 'parent', NULL, NULL, NULL, TRUE)
  FROM parents p
 WHERE p.user_id IS NOT NULL
   AND COALESCE(p.status, 'active') = 'active'
   AND NOT EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
                    WHERE ur.user_id = p.user_id AND r.role_name = 'parent');

-- ─── 2. login identifier lookups ────────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
CREATE INDEX IF NOT EXISTS idx_parents_email_lower ON parents (lower(email));
CREATE INDEX IF NOT EXISTS idx_parents_phone_last10
  ON parents (right(regexp_replace(phone, '\D', '', 'g'), 10));
CREATE INDEX IF NOT EXISTS idx_students_usn_upper ON students (upper(usn));

-- ─── 3. per-request session check ───────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family_active
  ON refresh_tokens (family_id) WHERE revoked = FALSE;
