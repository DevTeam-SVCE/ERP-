-- =============================================================================
-- z_018_roles_single_source.sql                              (Phase 1B — F1, F2, D2)
-- =============================================================================
-- PURPOSE
--   user_roles (with scope) is the single source of truth for permissions.
--
--   1. New roles: lab_technician, class_teacher.
--   2. roles.exclusivity + user_roles.exclusive_key (trigger-maintained) + a UNIQUE
--      index on it:
--        college       md, principal, dean  → one active holder college-wide
--        department    hod                  → one active holder per department
--        section_year  class_teacher        → one per section per academic year
--      Race-safe: the database's unique index decides, not a SELECT-then-INSERT.
--   3. One row per user × role × scope (NULL scopes compare equal). Re-granting
--      re-activates that row. History is kept in user_role_history (one row per
--      grant / revoke / re-activation) — NOT as extra user_roles rows, because
--      z_015 deletes duplicate NULL-scope rows on every start.
--   4. Assignment records stay where they are and drive user_roles:
--        cr_assignments            → cr            (section, year)
--        class_teacher_assignments → class_teacher (section, year)
--        mentor_assignments        → mentor        (department)
--        coordinator_assignments   → <coordinator> (department)
--   5. Legacy role columns are CACHES, written only by triggers (one-way):
--        faculty.is_hod, faculty.coordinator_roles   ← user_roles
--        departments.hod_faculty_id                  ← user_roles (hod)
--        students.is_cr                              ← cr_assignments
--        classes.class_teacher_id                    ← class_teacher_assignments
--      A guard trigger rejects any direct write to them (ERRCODE EPR03).
--   6. One-time backfill from the legacy columns into user_roles.
--
-- DEPENDS ON  z_017 (fn_flag_*, schema_backfills, faculty users rows)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. Roles ────────────────────────────────────────────────────────────────
-- The base roles normally come from unified_seed_empty.sql, which the bootstrap
-- runs AFTER the migrations; on a fresh database they must exist before the
-- backfill and request_routes reference them. Same rows, same descriptions.
INSERT INTO roles (role_name, description) VALUES
  ('super_admin',           'Full system access — college registrar'),
  ('admin',                 'Admin ERP access — student registry management'),
  ('hod',                   'Head of Department — HOD portal full access'),
  ('faculty',               'Faculty member — Faculty ERP access'),
  ('timetable_coordinator', 'Manages department timetable'),
  ('exam_coordinator',      'Manages examinations and marks'),
  ('cultural_coordinator',  'Manages cultural events and activities'),
  ('placement_coordinator', 'Manages placement activities')
ON CONFLICT (role_name) DO NOTHING;

INSERT INTO roles (role_name, description) VALUES
  ('lab_technician', 'Lab technician — reports to the faculty in-charge of the assigned lab'),
  ('class_teacher',  'Class teacher of a section for an academic year')
ON CONFLICT (role_name) DO NOTHING;

ALTER TABLE roles ADD COLUMN IF NOT EXISTS exclusivity VARCHAR(20);
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_roles_exclusivity' AND conrelid = 'roles'::regclass) THEN
    ALTER TABLE roles ADD CONSTRAINT chk_roles_exclusivity
      CHECK (exclusivity IS NULL OR exclusivity IN ('college','department','section_year'));
  END IF;
END;
$$;
UPDATE roles SET exclusivity = 'college'      WHERE role_name IN ('md','principal','dean') AND exclusivity IS DISTINCT FROM 'college';
UPDATE roles SET exclusivity = 'department'   WHERE role_name = 'hod'                       AND exclusivity IS DISTINCT FROM 'department';
UPDATE roles SET exclusivity = 'section_year' WHERE role_name = 'class_teacher'             AND exclusivity IS DISTINCT FROM 'section_year';
COMMENT ON COLUMN roles.exclusivity IS
  'college = one active holder in the college; department = one per department; '
  'section_year = one per section per academic year; NULL = any number.';

-- ─── 2. Exclusive key ────────────────────────────────────────────────────────
ALTER TABLE user_roles ADD COLUMN IF NOT EXISTS exclusive_key VARCHAR(160);

CREATE OR REPLACE FUNCTION fn_user_role_exclusive_key(
  p_role_id BIGINT, p_dept BIGINT, p_section BIGINT, p_year TEXT, p_active BOOLEAN)
RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
DECLARE r roles%ROWTYPE;
BEGIN
  IF NOT p_active THEN RETURN NULL; END IF;
  SELECT * INTO r FROM roles WHERE role_id = p_role_id;
  IF r.exclusivity IS NULL THEN RETURN NULL; END IF;
  IF r.exclusivity = 'college' THEN
    RETURN r.role_name;
  ELSIF r.exclusivity = 'department' THEN
    IF p_dept IS NULL THEN
      RAISE EXCEPTION 'role % must be scoped to a department', r.role_name USING ERRCODE = 'EVAL1';
    END IF;
    RETURN r.role_name || ':' || p_dept;
  ELSE
    IF p_section IS NULL OR p_year IS NULL THEN
      RAISE EXCEPTION 'role % must be scoped to a section and academic year', r.role_name
        USING ERRCODE = 'EVAL1';
    END IF;
    RETURN r.role_name || ':' || p_section || ':' || p_year;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION fn_user_roles_before_write() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  NEW.exclusive_key := fn_user_role_exclusive_key(
    NEW.role_id, NEW.scope_department_id, NEW.scope_section_id, NEW.scope_academic_year, NEW.is_active);
  IF NEW.is_active THEN
    NEW.deactivated_at := NULL;
  ELSIF TG_OP = 'INSERT' OR OLD.is_active THEN
    NEW.deactivated_at := COALESCE(NEW.deactivated_at, NOW());
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_user_roles_before_write ON user_roles;
CREATE TRIGGER trg_user_roles_before_write
  BEFORE INSERT OR UPDATE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION fn_user_roles_before_write();

UPDATE user_roles
   SET exclusive_key = fn_user_role_exclusive_key(role_id, scope_department_id, scope_section_id,
                                                  scope_academic_year, is_active)
 WHERE exclusive_key IS DISTINCT FROM fn_user_role_exclusive_key(role_id, scope_department_id,
                                                  scope_section_id, scope_academic_year, is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_exclusive
  ON user_roles (exclusive_key) WHERE exclusive_key IS NOT NULL;
COMMENT ON INDEX uq_user_roles_exclusive IS
  'One active Dean / Principal / MD college-wide, one HOD per department, one class '
  'teacher per section per year.';

-- One row per user × role × scope; NULL scopes compare equal.
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_scope
  ON user_roles (user_id, role_id, COALESCE(scope_department_id, 0),
                 COALESCE(scope_section_id, 0), COALESCE(scope_academic_year, ''));
CREATE INDEX IF NOT EXISTS idx_user_roles_user_active ON user_roles (user_id) WHERE is_active;

-- ─── 3. History ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_role_history (
  history_id          BIGSERIAL    PRIMARY KEY,
  user_role_id        BIGINT,                    -- no FK: history outlives the row
  user_id             BIGINT       NOT NULL,
  role_name           VARCHAR(100) NOT NULL,
  scope_department_id BIGINT,
  scope_section_id    BIGINT,
  scope_academic_year VARCHAR(20),
  action              VARCHAR(20)  NOT NULL
                      CHECK (action IN ('granted','revoked','reactivated','rescoped','deleted')),
  actor_user_id       BIGINT,
  notes               TEXT,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_user_role_history_user ON user_role_history (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_role_history_role ON user_role_history (role_name, created_at DESC);

CREATE OR REPLACE FUNCTION fn_user_roles_history() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_row user_roles%ROWTYPE; v_action TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := OLD; v_action := 'deleted';
  ELSIF TG_OP = 'INSERT' THEN
    v_row := NEW; v_action := CASE WHEN NEW.is_active THEN 'granted' ELSE 'revoked' END;
  ELSE
    v_row := NEW;
    IF NEW.is_active AND NOT OLD.is_active THEN v_action := 'reactivated';
    ELSIF OLD.is_active AND NOT NEW.is_active THEN v_action := 'revoked';
    ELSIF (NEW.scope_department_id, NEW.scope_section_id, NEW.scope_academic_year)
          IS DISTINCT FROM (OLD.scope_department_id, OLD.scope_section_id, OLD.scope_academic_year)
      THEN v_action := 'rescoped';
    ELSE RETURN NULL;
    END IF;
  END IF;
  INSERT INTO user_role_history (user_role_id, user_id, role_name, scope_department_id,
                                 scope_section_id, scope_academic_year, action, actor_user_id, notes)
  VALUES (v_row.user_role_id, v_row.user_id,
          (SELECT role_name FROM roles WHERE role_id = v_row.role_id),
          v_row.scope_department_id, v_row.scope_section_id, v_row.scope_academic_year,
          v_action, COALESCE(fn_actor_user_id(), v_row.assigned_by), v_row.notes);
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_user_roles_history ON user_roles;
CREATE TRIGGER trg_user_roles_history
  AFTER INSERT OR UPDATE OR DELETE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION fn_user_roles_history();

-- ─── 4. Grant / revoke helper (used by sync triggers and by the backend) ─────
CREATE OR REPLACE FUNCTION fn_set_user_role(
  p_user_id BIGINT, p_role_name TEXT, p_dept BIGINT, p_section BIGINT, p_year TEXT,
  p_active BOOLEAN, p_notes TEXT DEFAULT NULL)
RETURNS BIGINT LANGUAGE plpgsql AS $$
DECLARE v_role BIGINT; v_id BIGINT;
BEGIN
  IF p_user_id IS NULL THEN RETURN NULL; END IF;
  SELECT role_id INTO v_role FROM roles WHERE role_name = p_role_name;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'unknown role %', p_role_name USING ERRCODE = 'EVAL1';
  END IF;

  SELECT user_role_id INTO v_id FROM user_roles
   WHERE user_id = p_user_id AND role_id = v_role
     AND COALESCE(scope_department_id, 0) = COALESCE(p_dept, 0)
     AND COALESCE(scope_section_id, 0)    = COALESCE(p_section, 0)
     AND COALESCE(scope_academic_year,'') = COALESCE(p_year, '');

  IF v_id IS NULL THEN
    IF NOT p_active THEN RETURN NULL; END IF;
    INSERT INTO user_roles (user_id, role_id, scope_department_id, scope_section_id,
                            scope_academic_year, is_active, assigned_by, notes)
    VALUES (p_user_id, v_role, p_dept, p_section, p_year, TRUE, fn_actor_user_id(), p_notes)
    RETURNING user_role_id INTO v_id;
  ELSE
    UPDATE user_roles
       SET is_active = p_active,
           assigned_by = CASE WHEN p_active AND NOT is_active THEN fn_actor_user_id() ELSE assigned_by END,
           assigned_at = CASE WHEN p_active AND NOT is_active THEN NOW() ELSE assigned_at END,
           notes = COALESCE(p_notes, notes)
     WHERE user_role_id = v_id AND is_active IS DISTINCT FROM p_active;
  END IF;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION fn_user_for_faculty(p_faculty_id BIGINT) RETURNS BIGINT
LANGUAGE sql STABLE AS $$ SELECT user_id FROM users WHERE faculty_id = p_faculty_id $$;

CREATE OR REPLACE FUNCTION fn_user_for_student(p_library_id TEXT) RETURNS BIGINT
LANGUAGE sql STABLE AS $$ SELECT user_id FROM users WHERE student_id = p_library_id $$;

-- ─── 5. Sync assignment records → user_roles ─────────────────────────────────
CREATE OR REPLACE FUNCTION fn_sync_cr_roles(p_student TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_user BIGINT := fn_user_for_student(p_student); r RECORD;
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  -- desired: one active cr role per active assignment
  FOR r IN SELECT DISTINCT ca.section_id, ca.academic_year, s.department_id
             FROM cr_assignments ca JOIN sections s ON s.section_id = ca.section_id
            WHERE ca.student_id = p_student AND ca.is_active LOOP
    PERFORM fn_set_user_role(v_user, 'cr', r.department_id, r.section_id, r.academic_year, TRUE);
  END LOOP;
  -- revoke cr roles with no active assignment behind them
  FOR r IN SELECT ur.scope_department_id, ur.scope_section_id, ur.scope_academic_year
             FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
            WHERE ur.user_id = v_user AND ro.role_name = 'cr' AND ur.is_active
              AND NOT EXISTS (SELECT 1 FROM cr_assignments ca
                               WHERE ca.student_id = p_student AND ca.is_active
                                 AND ca.section_id = ur.scope_section_id
                                 AND ca.academic_year = ur.scope_academic_year) LOOP
    PERFORM fn_set_user_role(v_user, 'cr', r.scope_department_id, r.scope_section_id,
                             r.scope_academic_year, FALSE);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION fn_sync_class_teacher_roles(p_faculty BIGINT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_user BIGINT := fn_user_for_faculty(p_faculty); r RECORD;
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  -- revoke first so a hand-over inside one transaction never trips the unique key
  FOR r IN SELECT ur.scope_department_id, ur.scope_section_id, ur.scope_academic_year
             FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
            WHERE ur.user_id = v_user AND ro.role_name = 'class_teacher' AND ur.is_active
              AND NOT EXISTS (SELECT 1 FROM class_teacher_assignments cta
                               WHERE cta.faculty_id = p_faculty AND cta.is_active
                                 AND cta.section_id = ur.scope_section_id
                                 AND cta.academic_year = ur.scope_academic_year) LOOP
    PERFORM fn_set_user_role(v_user, 'class_teacher', r.scope_department_id, r.scope_section_id,
                             r.scope_academic_year, FALSE);
  END LOOP;
  FOR r IN SELECT DISTINCT cta.section_id, cta.academic_year, s.department_id
             FROM class_teacher_assignments cta JOIN sections s ON s.section_id = cta.section_id
            WHERE cta.faculty_id = p_faculty AND cta.is_active LOOP
    PERFORM fn_set_user_role(v_user, 'class_teacher', r.department_id, r.section_id, r.academic_year, TRUE);
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION fn_sync_mentor_role(p_faculty BIGINT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE
  v_user BIGINT := fn_user_for_faculty(p_faculty);
  v_dept BIGINT := (SELECT department_id FROM faculty WHERE faculty_id = p_faculty);
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  PERFORM fn_set_user_role(v_user, 'mentor', v_dept, NULL, NULL,
    EXISTS (SELECT 1 FROM mentor_assignments WHERE faculty_id = p_faculty AND is_active));
END;
$$;

CREATE OR REPLACE FUNCTION fn_sync_coordinator_role(p_faculty BIGINT, p_role BIGINT, p_dept BIGINT)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE v_user BIGINT := fn_user_for_faculty(p_faculty);
BEGIN
  IF v_user IS NULL THEN RETURN; END IF;
  PERFORM fn_set_user_role(v_user, (SELECT role_name FROM roles WHERE role_id = p_role), p_dept, NULL, NULL,
    EXISTS (SELECT 1 FROM coordinator_assignments
             WHERE faculty_id = p_faculty AND role_id = p_role AND department_id = p_dept));
END;
$$;

-- ─── 6. Caches (one-way) ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_refresh_faculty_role_cache(p_faculty BIGINT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE
  v_user  BIGINT := fn_user_for_faculty(p_faculty);
  v_hod   BOOLEAN;
  v_coord TEXT;
  v_prev  TEXT;
BEGIN
  SELECT COALESCE(bool_or(ro.role_name = 'hod'), FALSE),
         string_agg(DISTINCT upper(ro.role_name), ',' ORDER BY upper(ro.role_name))
           FILTER (WHERE ro.role_name LIKE '%coordinator')
    INTO v_hod, v_coord
    FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id
   WHERE ur.user_id = v_user AND ur.is_active;
  v_prev := fn_flag_set('role_cache_sync', TRUE);
  UPDATE faculty SET is_hod = COALESCE(v_hod, FALSE), coordinator_roles = v_coord
   WHERE faculty_id = p_faculty
     AND (is_hod IS DISTINCT FROM COALESCE(v_hod, FALSE) OR coordinator_roles IS DISTINCT FROM v_coord);
  PERFORM fn_flag_restore('role_cache_sync', v_prev);
END;
$$;

CREATE OR REPLACE FUNCTION fn_refresh_department_hod_cache(p_dept BIGINT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_fac BIGINT; v_prev TEXT;
BEGIN
  IF p_dept IS NULL THEN RETURN; END IF;
  SELECT u.faculty_id INTO v_fac
    FROM user_roles ur JOIN roles ro ON ro.role_id = ur.role_id JOIN users u ON u.user_id = ur.user_id
   WHERE ro.role_name = 'hod' AND ur.is_active AND ur.scope_department_id = p_dept;
  v_prev := fn_flag_set('role_cache_sync', TRUE);
  UPDATE departments SET hod_faculty_id = v_fac
   WHERE department_id = p_dept AND hod_faculty_id IS DISTINCT FROM v_fac;
  PERFORM fn_flag_restore('role_cache_sync', v_prev);
END;
$$;

CREATE OR REPLACE FUNCTION fn_refresh_student_cr_cache(p_student TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_cr BOOLEAN; v_prev TEXT;
BEGIN
  v_cr := EXISTS (SELECT 1 FROM cr_assignments WHERE student_id = p_student AND is_active);
  v_prev := fn_flag_set('role_cache_sync', TRUE);
  UPDATE students SET is_cr = v_cr WHERE library_id = p_student AND is_cr IS DISTINCT FROM v_cr;
  PERFORM fn_flag_restore('role_cache_sync', v_prev);
END;
$$;

CREATE OR REPLACE FUNCTION fn_refresh_class_teacher_cache(p_section BIGINT, p_year TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE v_fac BIGINT; v_prev TEXT;
BEGIN
  SELECT faculty_id INTO v_fac FROM class_teacher_assignments
   WHERE section_id = p_section AND academic_year = p_year AND is_active;
  v_prev := fn_flag_set('role_cache_sync', TRUE);
  UPDATE classes SET class_teacher_id = v_fac
   WHERE section_id = p_section AND academic_year = p_year AND class_teacher_id IS DISTINCT FROM v_fac;
  PERFORM fn_flag_restore('role_cache_sync', v_prev);
END;
$$;

CREATE OR REPLACE FUNCTION fn_refresh_all_role_caches() RETURNS VOID
LANGUAGE plpgsql AS $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT faculty_id FROM faculty LOOP PERFORM fn_refresh_faculty_role_cache(r.faculty_id); END LOOP;
  FOR r IN SELECT department_id FROM departments LOOP PERFORM fn_refresh_department_hod_cache(r.department_id); END LOOP;
  FOR r IN SELECT library_id FROM students WHERE is_cr
           UNION SELECT student_id FROM cr_assignments LOOP
    PERFORM fn_refresh_student_cr_cache(r.library_id);
  END LOOP;
  FOR r IN SELECT DISTINCT section_id, academic_year FROM classes LOOP
    PERFORM fn_refresh_class_teacher_cache(r.section_id, r.academic_year);
  END LOOP;
END;
$$;

-- ─── 7. Triggers: sources → user_roles → caches ──────────────────────────────
CREATE OR REPLACE FUNCTION fn_user_roles_after_write() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_fac BIGINT; v_role TEXT;
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    SELECT faculty_id INTO v_fac FROM users WHERE user_id = OLD.user_id;
    IF v_fac IS NOT NULL THEN PERFORM fn_refresh_faculty_role_cache(v_fac); END IF;
    SELECT role_name INTO v_role FROM roles WHERE role_id = OLD.role_id;
    IF v_role = 'hod' THEN PERFORM fn_refresh_department_hod_cache(OLD.scope_department_id); END IF;
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT faculty_id INTO v_fac FROM users WHERE user_id = NEW.user_id;
    IF v_fac IS NOT NULL THEN PERFORM fn_refresh_faculty_role_cache(v_fac); END IF;
    SELECT role_name INTO v_role FROM roles WHERE role_id = NEW.role_id;
    IF v_role = 'hod' THEN PERFORM fn_refresh_department_hod_cache(NEW.scope_department_id); END IF;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_user_roles_after_write ON user_roles;
CREATE TRIGGER trg_user_roles_after_write
  AFTER INSERT OR UPDATE OR DELETE ON user_roles
  FOR EACH ROW EXECUTE FUNCTION fn_user_roles_after_write();

CREATE OR REPLACE FUNCTION fn_cr_assignments_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    PERFORM fn_sync_cr_roles(OLD.student_id);
    PERFORM fn_refresh_student_cr_cache(OLD.student_id);
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    PERFORM fn_sync_cr_roles(NEW.student_id);
    PERFORM fn_refresh_student_cr_cache(NEW.student_id);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_cr_assignments_sync ON cr_assignments;
CREATE TRIGGER trg_cr_assignments_sync
  AFTER INSERT OR UPDATE OR DELETE ON cr_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_cr_assignments_sync();

CREATE OR REPLACE FUNCTION fn_class_teacher_assignments_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    PERFORM fn_sync_class_teacher_roles(OLD.faculty_id);
    PERFORM fn_refresh_class_teacher_cache(OLD.section_id, OLD.academic_year);
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    PERFORM fn_sync_class_teacher_roles(NEW.faculty_id);
    PERFORM fn_refresh_class_teacher_cache(NEW.section_id, NEW.academic_year);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_class_teacher_assignments_sync ON class_teacher_assignments;
CREATE TRIGGER trg_class_teacher_assignments_sync
  AFTER INSERT OR UPDATE OR DELETE ON class_teacher_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_class_teacher_assignments_sync();

CREATE OR REPLACE FUNCTION fn_mentor_assignments_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN PERFORM fn_sync_mentor_role(OLD.faculty_id); END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN PERFORM fn_sync_mentor_role(NEW.faculty_id); END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_mentor_assignments_sync ON mentor_assignments;
CREATE TRIGGER trg_mentor_assignments_sync
  AFTER INSERT OR UPDATE OR DELETE ON mentor_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_mentor_assignments_sync();

CREATE OR REPLACE FUNCTION fn_coordinator_assignments_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP IN ('UPDATE','DELETE') THEN
    PERFORM fn_sync_coordinator_role(OLD.faculty_id, OLD.role_id, OLD.department_id);
  END IF;
  IF TG_OP IN ('INSERT','UPDATE') THEN
    PERFORM fn_sync_coordinator_role(NEW.faculty_id, NEW.role_id, NEW.department_id);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_coordinator_assignments_sync ON coordinator_assignments;
CREATE TRIGGER trg_coordinator_assignments_sync
  AFTER INSERT OR UPDATE OR DELETE ON coordinator_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_coordinator_assignments_sync();

-- A login linked to a person later picks up that person's assignment roles.
CREATE OR REPLACE FUNCTION fn_users_person_link_sync() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE r RECORD;
BEGIN
  IF NEW.faculty_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.faculty_id IS DISTINCT FROM OLD.faculty_id) THEN
    PERFORM fn_set_user_role(NEW.user_id, 'faculty',
      (SELECT department_id FROM faculty WHERE faculty_id = NEW.faculty_id), NULL, NULL, TRUE);
    PERFORM fn_sync_class_teacher_roles(NEW.faculty_id);
    PERFORM fn_sync_mentor_role(NEW.faculty_id);
    FOR r IN SELECT role_id, department_id FROM coordinator_assignments WHERE faculty_id = NEW.faculty_id LOOP
      PERFORM fn_sync_coordinator_role(NEW.faculty_id, r.role_id, r.department_id);
    END LOOP;
    PERFORM fn_refresh_faculty_role_cache(NEW.faculty_id);
  END IF;
  IF NEW.student_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.student_id IS DISTINCT FROM OLD.student_id) THEN
    PERFORM fn_set_user_role(NEW.user_id, 'student',
      (SELECT department_id FROM students WHERE library_id = NEW.student_id), NULL, NULL, TRUE);
    PERFORM fn_sync_cr_roles(NEW.student_id);
  END IF;
  IF NEW.staff_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.staff_id IS DISTINCT FROM OLD.staff_id) THEN
    PERFORM fn_set_user_role(NEW.user_id, 'lab_technician', NULL, NULL, NULL, TRUE);
  END IF;
  -- Legacy users.role_id (admin accounts): mirror admin / super_admin into user_roles
  -- when it is set. Other legacy role_id values are covered by the person links above.
  IF NEW.role_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.role_id IS DISTINCT FROM OLD.role_id)
     AND (SELECT role_name FROM roles WHERE role_id = NEW.role_id) IN ('admin','super_admin') THEN
    PERFORM fn_set_user_role(NEW.user_id, (SELECT role_name FROM roles WHERE role_id = NEW.role_id),
                             NULL, NULL, NULL, TRUE);
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS trg_users_person_link_sync ON users;
CREATE TRIGGER trg_users_person_link_sync
  AFTER INSERT OR UPDATE OF faculty_id, student_id, staff_id, role_id ON users
  FOR EACH ROW EXECUTE FUNCTION fn_users_person_link_sync();

-- Every boot: an admin / super_admin account whose legacy users.role_id was never
-- mirrored gets its user_roles row. A row that exists (even revoked) is left alone,
-- so a revocation is never undone here.
SELECT fn_set_user_role(u.user_id, r.role_name, NULL, NULL, NULL, TRUE)
  FROM users u JOIN roles r ON r.role_id = u.role_id
 WHERE r.role_name IN ('admin','super_admin')
   AND NOT EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = u.user_id AND ur.role_id = u.role_id);

-- ─── 8. One-time backfill legacy → user_roles ────────────────────────────────
DO $$
DECLARE
  r RECORD; v_user BIGINT; v_role TEXT; v_notes JSONB := '[]'::JSONB; v_fac BIGINT;
BEGIN
  IF EXISTS (SELECT 1 FROM schema_backfills WHERE name = 'z_018_roles_backfill') THEN
    RETURN;
  END IF;

  -- Snapshot the legacy columns FIRST: every grant below refreshes the caches,
  -- which would otherwise overwrite the very values being read.
  CREATE TEMP TABLE _legacy_faculty ON COMMIT DROP AS
    SELECT faculty_id, employee_id, department_id, is_hod, designation, coordinator_roles FROM faculty;
  CREATE TEMP TABLE _legacy_departments ON COMMIT DROP AS
    SELECT department_id, hod_faculty_id FROM departments;
  CREATE TEMP TABLE _legacy_classes ON COMMIT DROP AS
    SELECT section_id, academic_year, class_teacher_id FROM classes WHERE class_teacher_id IS NOT NULL;
  CREATE TEMP TABLE _legacy_students ON COMMIT DROP AS
    SELECT library_id, section_id, academic_year FROM students WHERE is_cr;

  -- a) every faculty login holds 'faculty' scoped to its department
  FOR r IN SELECT u.user_id, f.department_id FROM users u JOIN faculty f ON f.faculty_id = u.faculty_id LOOP
    PERFORM fn_set_user_role(r.user_id, 'faculty', r.department_id, NULL, NULL, TRUE, 'backfill');
  END LOOP;

  -- b) HOD: departments.hod_faculty_id first, then faculty.is_hod / designation
  FOR r IN
    SELECT d.department_id,
           COALESCE(d.hod_faculty_id,
             (SELECT f.faculty_id FROM _legacy_faculty f
               WHERE f.department_id = d.department_id
                 AND (f.is_hod OR f.designation ILIKE '%HOD%')
               ORDER BY f.is_hod DESC, f.faculty_id LIMIT 1)) AS faculty_id
      FROM _legacy_departments d
  LOOP
    CONTINUE WHEN r.faculty_id IS NULL;
    v_user := fn_user_for_faculty(r.faculty_id);
    IF v_user IS NULL THEN
      v_notes := v_notes || jsonb_build_object('hod_without_login', r.faculty_id);
      CONTINUE;
    END IF;
    PERFORM fn_set_user_role(v_user, 'hod', r.department_id, NULL, NULL, TRUE, 'backfill');
  END LOOP;
  FOR r IN SELECT f.faculty_id, f.employee_id, f.department_id FROM _legacy_faculty f
            WHERE (f.is_hod OR f.designation ILIKE '%HOD%')
              AND NOT EXISTS (SELECT 1 FROM _legacy_departments d WHERE d.hod_faculty_id = f.faculty_id)
              AND f.faculty_id IS DISTINCT FROM (SELECT u.faculty_id FROM user_roles ur
                    JOIN roles ro ON ro.role_id = ur.role_id JOIN users u ON u.user_id = ur.user_id
                   WHERE ro.role_name = 'hod' AND ur.is_active AND ur.scope_department_id = f.department_id) LOOP
    RAISE NOTICE 'HOD backfill: % is flagged HOD but department % already has an HOD; not granted',
      r.employee_id, r.department_id;
    v_notes := v_notes || jsonb_build_object('hod_conflict', r.employee_id);
  END LOOP;

  -- c) faculty.coordinator_roles CSV
  FOR r IN SELECT f.faculty_id, f.department_id, lower(trim(x)) AS role_name
             FROM _legacy_faculty f, unnest(string_to_array(f.coordinator_roles, ',')) AS x
            WHERE trim(x) <> '' LOOP
    v_user := fn_user_for_faculty(r.faculty_id);
    IF v_user IS NULL OR NOT EXISTS (SELECT 1 FROM roles WHERE role_name = r.role_name) THEN
      v_notes := v_notes || jsonb_build_object('coordinator_skipped', r.faculty_id, 'role', r.role_name);
      CONTINUE;
    END IF;
    PERFORM fn_set_user_role(v_user, r.role_name, r.department_id, NULL, NULL, TRUE, 'backfill');
  END LOOP;

  -- d) coordinator_assignments, mentor_assignments
  FOR r IN SELECT faculty_id, role_id, department_id FROM coordinator_assignments LOOP
    PERFORM fn_sync_coordinator_role(r.faculty_id, r.role_id, r.department_id);
  END LOOP;
  FOR r IN SELECT DISTINCT faculty_id FROM mentor_assignments LOOP
    PERFORM fn_sync_mentor_role(r.faculty_id);
  END LOOP;

  -- e) classes.class_teacher_id → class_teacher_assignments (most common per section/year)
  FOR r IN SELECT DISTINCT ON (c.section_id, c.academic_year)
                  c.section_id, c.academic_year, c.class_teacher_id
             FROM _legacy_classes c
            WHERE NOT EXISTS (SELECT 1 FROM class_teacher_assignments cta
                               WHERE cta.section_id = c.section_id
                                 AND cta.academic_year = c.academic_year AND cta.is_active)
            GROUP BY c.section_id, c.academic_year, c.class_teacher_id
            ORDER BY c.section_id, c.academic_year, COUNT(*) DESC, c.class_teacher_id LOOP
    INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year, notes)
    VALUES (r.class_teacher_id, r.section_id, r.academic_year, 'backfilled from classes.class_teacher_id');
  END LOOP;
  FOR r IN SELECT DISTINCT faculty_id FROM class_teacher_assignments LOOP
    PERFORM fn_sync_class_teacher_roles(r.faculty_id);
  END LOOP;

  -- f) students.is_cr without an assignment → assignment for the current section/year
  FOR r IN SELECT s.library_id, s.section_id, s.academic_year FROM _legacy_students s
            WHERE NOT EXISTS (SELECT 1 FROM cr_assignments ca WHERE ca.student_id = s.library_id AND ca.is_active) LOOP
    INSERT INTO cr_assignments (student_id, section_id, academic_year, notes)
    VALUES (r.library_id, r.section_id, r.academic_year, 'backfilled from students.is_cr');
  END LOOP;
  FOR r IN SELECT DISTINCT student_id FROM cr_assignments LOOP
    PERFORM fn_sync_cr_roles(r.student_id);
  END LOOP;

  INSERT INTO schema_backfills (name, details) VALUES ('z_018_roles_backfill', v_notes);
END;
$$;

-- Caches are rebuilt on every start (cheap; only rows that differ are written).
SELECT fn_refresh_all_role_caches();

-- ─── 9. Guards: the app never writes cache columns ──────────────────────────
CREATE OR REPLACE FUNCTION fn_guard_role_caches() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_bad TEXT;
BEGIN
  IF fn_flag_on('role_cache_sync') THEN RETURN NEW; END IF;

  IF TG_TABLE_NAME = 'faculty' THEN
    IF TG_OP = 'INSERT' THEN
      IF NEW.is_hod OR NEW.coordinator_roles IS NOT NULL THEN v_bad := 'faculty.is_hod / coordinator_roles'; END IF;
    ELSIF NEW.is_hod IS DISTINCT FROM OLD.is_hod OR NEW.coordinator_roles IS DISTINCT FROM OLD.coordinator_roles THEN
      v_bad := 'faculty.is_hod / coordinator_roles';
    END IF;
  ELSIF TG_TABLE_NAME = 'departments' THEN
    IF (TG_OP = 'INSERT' AND NEW.hod_faculty_id IS NOT NULL)
       OR (TG_OP = 'UPDATE' AND NEW.hod_faculty_id IS DISTINCT FROM OLD.hod_faculty_id) THEN
      v_bad := 'departments.hod_faculty_id';
    END IF;
  ELSIF TG_TABLE_NAME = 'students' THEN
    IF (TG_OP = 'INSERT' AND NEW.is_cr) OR (TG_OP = 'UPDATE' AND NEW.is_cr IS DISTINCT FROM OLD.is_cr) THEN
      v_bad := 'students.is_cr';
    END IF;
  ELSIF TG_TABLE_NAME = 'classes' THEN
    IF TG_OP = 'INSERT' THEN
      -- filled from class_teacher_assignments, whatever the caller sent
      NEW.class_teacher_id := (SELECT faculty_id FROM class_teacher_assignments
                                WHERE section_id = NEW.section_id
                                  AND academic_year = NEW.academic_year AND is_active);
    ELSIF NEW.class_teacher_id IS DISTINCT FROM OLD.class_teacher_id THEN
      v_bad := 'classes.class_teacher_id';
    END IF;
  END IF;

  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION '% is a read-only cache; change user_roles / cr_assignments / class_teacher_assignments instead', v_bad
      USING ERRCODE = 'EPR03';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_role_caches ON faculty;
CREATE TRIGGER trg_guard_role_caches BEFORE INSERT OR UPDATE OF is_hod, coordinator_roles ON faculty
  FOR EACH ROW EXECUTE FUNCTION fn_guard_role_caches();
DROP TRIGGER IF EXISTS trg_guard_role_caches ON departments;
CREATE TRIGGER trg_guard_role_caches BEFORE INSERT OR UPDATE OF hod_faculty_id ON departments
  FOR EACH ROW EXECUTE FUNCTION fn_guard_role_caches();
DROP TRIGGER IF EXISTS trg_guard_role_caches ON students;
CREATE TRIGGER trg_guard_role_caches BEFORE INSERT OR UPDATE OF is_cr ON students
  FOR EACH ROW EXECUTE FUNCTION fn_guard_role_caches();
DROP TRIGGER IF EXISTS trg_guard_role_caches ON classes;
CREATE TRIGGER trg_guard_role_caches BEFORE INSERT OR UPDATE OF class_teacher_id ON classes
  FOR EACH ROW EXECUTE FUNCTION fn_guard_role_caches();

COMMENT ON COLUMN faculty.is_hod IS
  'DEPRECATED cache of user_roles(hod). Trigger-maintained; direct writes are rejected.';
COMMENT ON COLUMN faculty.coordinator_roles IS
  'DEPRECATED cache: comma-separated UPPER role names of active *_coordinator user_roles. '
  'Trigger-maintained; direct writes are rejected.';
COMMENT ON COLUMN departments.hod_faculty_id IS
  'DEPRECATED cache of the active user_roles(hod, department). Trigger-maintained.';
COMMENT ON COLUMN students.is_cr IS
  'DEPRECATED cache: TRUE while the student has an active cr_assignments row. Trigger-maintained.';
COMMENT ON COLUMN classes.class_teacher_id IS
  'DEPRECATED cache of the active class_teacher_assignments row for the section and year. '
  'Trigger-maintained.';
COMMENT ON TABLE user_roles IS
  'Single source of truth for roles and their scope (Phase 1B). One row per user × role × '
  'scope; is_active toggles it; user_role_history keeps every change.';
