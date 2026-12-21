-- =============================================================================
-- z_022_academic_workflow.sql                                   (Phase 1B — F7, F8)
-- =============================================================================
-- PURPOSE
--   One approval flow, used for both IA marks (kind 'IA') and semester-end
--   attendance finalisation (kind 'ATTENDANCE'):
--
--   1. The subject teacher submits their class (subject × section) to the CLASS
--      TEACHER of that section.                  draft → submitted_to_class_teacher
--      IA: every enrolled student must have all counted IA tests entered.
--   2. The class teacher reviews every subject of the section and may return a
--      subject to its teacher with remarks.     → returned_to_faculty
--   3. When EVERY subject of the section is submitted, the class teacher forwards
--      the section to the HOD of the SECTION's department (never the subject
--      teacher's own department).               → submitted_to_hod
--   4. The HOD approves (→ approved; marks/attendance locked) or returns it to the
--      class teacher with remarks (→ returned_to_class_teacher). Only the HOD can
--      reopen an approved section, with a reason of at least 10 characters
--      (→ reopened; editable again, then the flow repeats).
--   5. Only approved IA and finalised attendance reach exam_feed (z_029).
--
--   Every step writes exactly one academic_workflow_history row and notifies the
--   next person (notifications). Steps are performed ONLY through the
--   fn_wf_* functions below; direct writes to the workflow tables are rejected,
--   so nobody can unlock marks by editing a status.
--
--   LOCKS (trigger-enforced on every path — old /ia-marks and /attendance routes,
--   new routes, direct SQL):
--     a class is locked while its workflow is submitted_to_class_teacher,
--     returned_to_class_teacher, submitted_to_hod or approved.
--     IA lock:          ia_marks INSERT/UPDATE/DELETE, assignments, and awarded
--                       assignment marks of that class.
--     ATTENDANCE lock:  attendance INSERT/UPDATE/DELETE of that class.
--   Editable states: no workflow yet, draft, returned_to_faculty, reopened.
--
--   Approval of ATTENDANCE freezes attendance_final_summary (periods attended /
--   periods conducted per student per class).
--
-- DEPENDS ON  z_017 (flags, actor), z_018 (user_roles, class_teacher), z_019, z_021
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. Tables ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS section_workflows (
  section_workflow_id   BIGSERIAL    PRIMARY KEY,
  kind                  VARCHAR(20)  NOT NULL CHECK (kind IN ('IA','ATTENDANCE')),
  section_id            BIGINT       NOT NULL REFERENCES sections(section_id)       ON DELETE RESTRICT,
  academic_year         VARCHAR(20)  NOT NULL,
  department_id         BIGINT       NOT NULL REFERENCES departments(department_id) ON DELETE RESTRICT,
  status                VARCHAR(40)  NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open','submitted_to_hod','returned_to_class_teacher',
                                          'approved','reopened')),
  class_teacher_user_id BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  hod_user_id           BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  submitted_to_hod_at   TIMESTAMPTZ,
  decided_by_user_id    BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  decided_at            TIMESTAMPTZ,
  reopen_reason         TEXT,
  last_remarks          TEXT,
  created_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_section_workflow UNIQUE (kind, section_id, academic_year),
  CONSTRAINT chk_section_wf_approved CHECK (status <> 'approved' OR (decided_at IS NOT NULL AND decided_by_user_id IS NOT NULL)),
  CONSTRAINT chk_section_wf_reopen  CHECK (status <> 'reopened' OR COALESCE(length(btrim(reopen_reason)), 0) >= 10)
);
CREATE INDEX IF NOT EXISTS idx_section_wf_dept_status ON section_workflows (department_id, kind, status);
CREATE INDEX IF NOT EXISTS idx_section_wf_hod         ON section_workflows (hod_user_id) WHERE status = 'submitted_to_hod';

CREATE TABLE IF NOT EXISTS class_workflows (
  class_workflow_id      BIGSERIAL    PRIMARY KEY,
  kind                   VARCHAR(20)  NOT NULL CHECK (kind IN ('IA','ATTENDANCE')),
  class_id               BIGINT       NOT NULL REFERENCES classes(class_id)                       ON DELETE RESTRICT,
  section_workflow_id    BIGINT       NOT NULL REFERENCES section_workflows(section_workflow_id)  ON DELETE RESTRICT,
  status                 VARCHAR(40)  NOT NULL DEFAULT 'draft'
                         CHECK (status IN ('draft','submitted_to_class_teacher','returned_to_faculty',
                                           'submitted_to_hod','returned_to_class_teacher',
                                           'approved','reopened')),
  submitted_by_user_id   BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  submitted_at           TIMESTAMPTZ,
  last_action_by_user_id BIGINT       REFERENCES users(user_id) ON DELETE RESTRICT,
  last_remarks           TEXT,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_class_workflow UNIQUE (kind, class_id)
);
CREATE INDEX IF NOT EXISTS idx_class_wf_section ON class_workflows (section_workflow_id);
CREATE INDEX IF NOT EXISTS idx_class_wf_status  ON class_workflows (kind, status);

CREATE TABLE IF NOT EXISTS academic_workflow_history (
  history_id          BIGSERIAL   PRIMARY KEY,
  kind                VARCHAR(20) NOT NULL CHECK (kind IN ('IA','ATTENDANCE')),
  section_workflow_id BIGINT      NOT NULL REFERENCES section_workflows(section_workflow_id) ON DELETE RESTRICT,
  class_workflow_id   BIGINT      REFERENCES class_workflows(class_workflow_id)              ON DELETE RESTRICT,
  action              VARCHAR(40) NOT NULL
                      CHECK (action IN ('submit','return_to_faculty','forward_to_hod','approve',
                                        'return_to_class_teacher','reopen')),
  from_status         VARCHAR(40) NOT NULL,
  to_status           VARCHAR(40) NOT NULL,
  actor_user_id       BIGINT      NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  remarks             TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_wf_history_section ON academic_workflow_history (section_workflow_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wf_history_class   ON academic_workflow_history (class_workflow_id, created_at);
CREATE INDEX IF NOT EXISTS idx_wf_history_actor   ON academic_workflow_history (actor_user_id);

CREATE OR REPLACE VIEW ia_workflow_history AS
  SELECT * FROM academic_workflow_history WHERE kind = 'IA';
CREATE OR REPLACE VIEW attendance_workflow_history AS
  SELECT * FROM academic_workflow_history WHERE kind = 'ATTENDANCE';

CREATE TABLE IF NOT EXISTS attendance_final_summary (
  summary_id          BIGSERIAL    PRIMARY KEY,
  section_workflow_id BIGINT       NOT NULL REFERENCES section_workflows(section_workflow_id) ON DELETE RESTRICT,
  class_id            BIGINT       NOT NULL REFERENCES classes(class_id)                      ON DELETE RESTRICT,
  student_id          VARCHAR(50)  NOT NULL REFERENCES students(library_id)                   ON DELETE RESTRICT,
  periods_conducted   INTEGER      NOT NULL CHECK (periods_conducted >= 0),
  periods_attended    INTEGER      NOT NULL CHECK (periods_attended >= 0),
  attendance_percent  NUMERIC(5,2),
  is_current          BOOLEAN      NOT NULL DEFAULT TRUE,
  finalised_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  superseded_at       TIMESTAMPTZ,
  CONSTRAINT chk_att_final_counts CHECK (periods_attended <= periods_conducted)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_att_final_current
  ON attendance_final_summary (class_id, student_id) WHERE is_current;
CREATE INDEX IF NOT EXISTS idx_att_final_student ON attendance_final_summary (student_id) WHERE is_current;

COMMENT ON TABLE section_workflows IS
  'IA / attendance approval per section per academic year: class teacher → HOD of the '
  'section''s department. Written only by fn_wf_* functions.';
COMMENT ON TABLE class_workflows IS
  'IA / attendance submission per class (subject × section): subject teacher → class teacher. '
  'Written only by fn_wf_* functions. Drives the ia_marks / attendance lock triggers.';
COMMENT ON TABLE academic_workflow_history IS
  'One row per workflow step (actor, remarks). Append-only.';
COMMENT ON TABLE attendance_final_summary IS
  'Frozen per-student attendance at HOD approval. is_current = FALSE once reopened.';
COMMENT ON TABLE ia_submission_status IS
  'DEPRECATED (Phase 1B): superseded by class_workflows / section_workflows (kind IA). Not read.';

-- ─── 2. Guards: only the workflow functions write these tables ──────────────
CREATE OR REPLACE FUNCTION fn_guard_workflow_tables() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'academic_workflow_history' AND TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'academic_workflow_history is append-only' USING ERRCODE = 'EPR03';
  END IF;
  IF NOT fn_flag_on('workflow_fn') THEN
    RAISE EXCEPTION '% can only be changed through the workflow functions (fn_wf_*)', TG_TABLE_NAME
      USING ERRCODE = 'EPR03';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['section_workflows','class_workflows','academic_workflow_history','attendance_final_summary'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_guard_workflow_tables ON %I', t);
    EXECUTE format('CREATE TRIGGER trg_guard_workflow_tables BEFORE INSERT OR UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_guard_workflow_tables()', t);
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS trg_section_wf_updated_at ON section_workflows;
CREATE TRIGGER trg_section_wf_updated_at BEFORE UPDATE ON section_workflows
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
DROP TRIGGER IF EXISTS trg_class_wf_updated_at ON class_workflows;
CREATE TRIGGER trg_class_wf_updated_at BEFORE UPDATE ON class_workflows
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 3. Helpers ──────────────────────────────────────────────────────────────
-- Login of the active class teacher of a section for a year.
CREATE OR REPLACE FUNCTION fn_wf_class_teacher_user(p_section BIGINT, p_year TEXT) RETURNS BIGINT
LANGUAGE sql STABLE AS $$
  SELECT u.user_id FROM class_teacher_assignments cta JOIN users u ON u.faculty_id = cta.faculty_id
   WHERE cta.section_id = p_section AND cta.academic_year = p_year AND cta.is_active
$$;

-- Login of the active HOD of a department.
CREATE OR REPLACE FUNCTION fn_wf_hod_user(p_department BIGINT) RETURNS BIGINT
LANGUAGE sql STABLE AS $$
  SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
   WHERE r.role_name = 'hod' AND ur.is_active AND ur.scope_department_id = p_department
$$;

CREATE OR REPLACE FUNCTION fn_wf_notify(p_user BIGINT, p_title TEXT, p_message TEXT) RETURNS VOID
LANGUAGE sql AS $$
  INSERT INTO notifications (user_id, title, message)
  SELECT p_user, p_title, p_message WHERE p_user IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION fn_wf_label(p_kind TEXT, p_section BIGINT, p_year TEXT) RETURNS TEXT
LANGUAGE sql STABLE AS $$
  SELECT CASE p_kind WHEN 'IA' THEN 'IA marks' ELSE 'Attendance' END || ' — ' ||
         d.department_code || ' sem ' || sem.semester_number || ' ' || s.section_name || ' (' || p_year || ')'
    FROM sections s JOIN departments d ON d.department_id = s.department_id
    JOIN semesters sem ON sem.semester_id = s.semester_id
   WHERE s.section_id = p_section
$$;

CREATE OR REPLACE FUNCTION fn_wf_check_kind(p_kind TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('IA','ATTENDANCE') THEN
    RAISE EXCEPTION 'workflow kind must be IA or ATTENDANCE' USING ERRCODE = 'EVAL1';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION fn_wf_require_remarks(p_remarks TEXT, p_min INT, p_what TEXT) RETURNS VOID
LANGUAGE plpgsql AS $$
BEGIN
  IF p_remarks IS NULL OR length(btrim(p_remarks)) < p_min THEN
    RAISE EXCEPTION '% requires % of at least % characters', p_what,
      CASE WHEN p_what = 'reopen' THEN 'a reason' ELSE 'remarks' END, p_min USING ERRCODE = 'EVAL1';
  END IF;
END;
$$;

-- Section workflow for (kind, section, year), created 'open' if missing; row-locked.
CREATE OR REPLACE FUNCTION fn_wf_section_row(p_kind TEXT, p_section BIGINT, p_year TEXT, p_create BOOLEAN)
RETURNS section_workflows LANGUAGE plpgsql AS $$
DECLARE sw section_workflows;
BEGIN
  SELECT * INTO sw FROM section_workflows
   WHERE kind = p_kind AND section_id = p_section AND academic_year = p_year FOR UPDATE;
  IF NOT FOUND THEN
    IF NOT p_create THEN
      RAISE EXCEPTION 'no % workflow for section % (%)', p_kind, p_section, p_year USING ERRCODE = 'EWF01';
    END IF;
    INSERT INTO section_workflows (kind, section_id, academic_year, department_id)
    SELECT p_kind, p_section, p_year, s.department_id FROM sections s WHERE s.section_id = p_section
    ON CONFLICT (kind, section_id, academic_year) DO NOTHING;
    SELECT * INTO sw FROM section_workflows
     WHERE kind = p_kind AND section_id = p_section AND academic_year = p_year FOR UPDATE;
  END IF;
  RETURN sw;
END;
$$;

CREATE OR REPLACE FUNCTION fn_wf_history(p_kind TEXT, p_sw BIGINT, p_cw BIGINT, p_action TEXT,
                                         p_from TEXT, p_to TEXT, p_actor BIGINT, p_remarks TEXT)
RETURNS VOID LANGUAGE sql AS $$
  INSERT INTO academic_workflow_history (kind, section_workflow_id, class_workflow_id, action,
                                         from_status, to_status, actor_user_id, remarks)
  VALUES (p_kind, p_sw, p_cw, p_action, p_from, p_to, p_actor, NULLIF(btrim(p_remarks), ''))
$$;

-- ─── 4. Steps ────────────────────────────────────────────────────────────────
-- Step 1: subject teacher → class teacher
CREATE OR REPLACE FUNCTION fn_wf_submit_class(p_kind TEXT, p_class_id BIGINT, p_actor BIGINT,
                                              p_remarks TEXT DEFAULT NULL)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
  c classes%ROWTYPE; sw section_workflows; cw class_workflows; s academic_settings;
  v_ct BIGINT; v_missing INT; v_prev TEXT;
BEGIN
  PERFORM fn_wf_check_kind(p_kind);
  SELECT * INTO c FROM classes WHERE class_id = p_class_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'class % not found', p_class_id USING ERRCODE = 'EVAL1'; END IF;
  IF fn_user_for_faculty(c.faculty_id) IS DISTINCT FROM p_actor THEN
    RAISE EXCEPTION 'only the subject teacher of class % can submit it', p_class_id USING ERRCODE = 'EPR03';
  END IF;

  v_prev := fn_flag_set('workflow_fn', TRUE);
  sw := fn_wf_section_row(p_kind, c.section_id, c.academic_year, TRUE);
  IF sw.status NOT IN ('open','returned_to_class_teacher','reopened') THEN
    RAISE EXCEPTION 'section is % — subjects cannot be submitted now', sw.status USING ERRCODE = 'EWF01';
  END IF;

  INSERT INTO class_workflows (kind, class_id, section_workflow_id)
  VALUES (p_kind, p_class_id, sw.section_workflow_id)
  ON CONFLICT (kind, class_id) DO NOTHING;
  SELECT * INTO cw FROM class_workflows WHERE kind = p_kind AND class_id = p_class_id FOR UPDATE;
  IF cw.status NOT IN ('draft','returned_to_faculty','reopened') THEN
    RAISE EXCEPTION 'class % is % — it cannot be submitted again', p_class_id, cw.status USING ERRCODE = 'EWF01';
  END IF;

  IF p_kind = 'IA' THEN
    s := fn_academic_settings(c.academic_year);
    SELECT COUNT(*) INTO v_missing
      FROM students st
      LEFT JOIN ia_marks im ON im.student_id = st.library_id AND im.class_id = p_class_id
     WHERE st.section_id = c.section_id AND st.status = 'Enrolled'
       AND (im.ia_id IS NULL
            OR (s.ia_tests_counted >= 1 AND im.ia1 IS NULL)
            OR (s.ia_tests_counted >= 2 AND im.ia2 IS NULL)
            OR (s.ia_tests_counted >= 3 AND im.ia3 IS NULL));
    IF v_missing > 0 THEN
      RAISE EXCEPTION '% student(s) have IA marks missing (enter 0 for an absent student)', v_missing
        USING ERRCODE = 'EWF01';
    END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM attendance WHERE class_id = p_class_id) THEN
      RAISE EXCEPTION 'no attendance recorded for class %', p_class_id USING ERRCODE = 'EWF01';
    END IF;
  END IF;

  v_ct := fn_wf_class_teacher_user(c.section_id, c.academic_year);
  IF v_ct IS NULL THEN
    RAISE EXCEPTION 'section % has no class teacher for %', c.section_id, c.academic_year USING ERRCODE = 'EWF01';
  END IF;

  UPDATE class_workflows
     SET status = 'submitted_to_class_teacher', submitted_by_user_id = p_actor, submitted_at = NOW(),
         last_action_by_user_id = p_actor, last_remarks = p_remarks
   WHERE class_workflow_id = cw.class_workflow_id;
  PERFORM fn_wf_history(p_kind, sw.section_workflow_id, cw.class_workflow_id, 'submit',
                        cw.status, 'submitted_to_class_teacher', p_actor, p_remarks);
  PERFORM fn_wf_notify(v_ct, fn_wf_label(p_kind, c.section_id, c.academic_year) || ': subject submitted',
    (SELECT subject_code || ' ' || subject_name FROM subjects WHERE subject_id = c.subject_id)
      || ' was submitted for your review.');
  PERFORM fn_flag_restore('workflow_fn', v_prev);
  RETURN 'submitted_to_class_teacher';
END;
$$;

-- Step 2: class teacher returns one subject to its teacher
CREATE OR REPLACE FUNCTION fn_wf_return_class(p_kind TEXT, p_class_id BIGINT, p_actor BIGINT, p_remarks TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE c classes%ROWTYPE; sw section_workflows; cw class_workflows; v_prev TEXT;
BEGIN
  PERFORM fn_wf_check_kind(p_kind);
  PERFORM fn_wf_require_remarks(p_remarks, 1, 'returning a subject');
  SELECT * INTO c FROM classes WHERE class_id = p_class_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'class % not found', p_class_id USING ERRCODE = 'EVAL1'; END IF;
  IF fn_wf_class_teacher_user(c.section_id, c.academic_year) IS DISTINCT FROM p_actor THEN
    RAISE EXCEPTION 'only the class teacher of the section can return a subject' USING ERRCODE = 'EPR03';
  END IF;

  v_prev := fn_flag_set('workflow_fn', TRUE);
  sw := fn_wf_section_row(p_kind, c.section_id, c.academic_year, FALSE);
  IF sw.status NOT IN ('open','returned_to_class_teacher','reopened') THEN
    RAISE EXCEPTION 'section is % — the class teacher cannot return subjects now', sw.status USING ERRCODE = 'EWF01';
  END IF;
  SELECT * INTO cw FROM class_workflows WHERE kind = p_kind AND class_id = p_class_id FOR UPDATE;
  IF NOT FOUND OR cw.status NOT IN ('submitted_to_class_teacher','returned_to_class_teacher') THEN
    RAISE EXCEPTION 'class % is not waiting for the class teacher', p_class_id USING ERRCODE = 'EWF01';
  END IF;

  UPDATE class_workflows SET status = 'returned_to_faculty', last_action_by_user_id = p_actor, last_remarks = p_remarks
   WHERE class_workflow_id = cw.class_workflow_id;
  PERFORM fn_wf_history(p_kind, sw.section_workflow_id, cw.class_workflow_id, 'return_to_faculty',
                        cw.status, 'returned_to_faculty', p_actor, p_remarks);
  PERFORM fn_wf_notify(fn_user_for_faculty(c.faculty_id),
    fn_wf_label(p_kind, c.section_id, c.academic_year) || ': returned by the class teacher', p_remarks);
  PERFORM fn_flag_restore('workflow_fn', v_prev);
  RETURN 'returned_to_faculty';
END;
$$;

-- Step 3: class teacher forwards the whole section to the HOD of the section's department
CREATE OR REPLACE FUNCTION fn_wf_forward_section(p_kind TEXT, p_section BIGINT, p_year TEXT, p_actor BIGINT,
                                                 p_remarks TEXT DEFAULT NULL)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE sw section_workflows; v_hod BIGINT; v_pending TEXT; v_prev TEXT;
BEGIN
  PERFORM fn_wf_check_kind(p_kind);
  IF fn_wf_class_teacher_user(p_section, p_year) IS DISTINCT FROM p_actor THEN
    RAISE EXCEPTION 'only the class teacher of the section can forward it' USING ERRCODE = 'EPR03';
  END IF;

  v_prev := fn_flag_set('workflow_fn', TRUE);
  sw := fn_wf_section_row(p_kind, p_section, p_year, FALSE);
  IF sw.status NOT IN ('open','returned_to_class_teacher','reopened') THEN
    RAISE EXCEPTION 'section is % — it cannot be forwarded', sw.status USING ERRCODE = 'EWF01';
  END IF;

  SELECT string_agg(sub.subject_code, ', ' ORDER BY sub.subject_code) INTO v_pending
    FROM classes c JOIN subjects sub ON sub.subject_id = c.subject_id
    LEFT JOIN class_workflows cw ON cw.class_id = c.class_id AND cw.kind = p_kind
   WHERE c.section_id = p_section AND c.academic_year = p_year
     AND (cw.status IS NULL OR cw.status NOT IN ('submitted_to_class_teacher','returned_to_class_teacher'));
  IF v_pending IS NOT NULL THEN
    RAISE EXCEPTION 'not every subject is submitted yet: %', v_pending USING ERRCODE = 'EWF01';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM classes WHERE section_id = p_section AND academic_year = p_year) THEN
    RAISE EXCEPTION 'section % has no classes in %', p_section, p_year USING ERRCODE = 'EWF01';
  END IF;

  v_hod := fn_wf_hod_user(sw.department_id);
  IF v_hod IS NULL THEN
    RAISE EXCEPTION 'department % has no active HOD', sw.department_id USING ERRCODE = 'EWF01';
  END IF;

  UPDATE section_workflows
     SET status = 'submitted_to_hod', class_teacher_user_id = p_actor, hod_user_id = v_hod,
         submitted_to_hod_at = NOW(), last_remarks = p_remarks
   WHERE section_workflow_id = sw.section_workflow_id;
  UPDATE class_workflows SET status = 'submitted_to_hod', last_action_by_user_id = p_actor
   WHERE section_workflow_id = sw.section_workflow_id;
  PERFORM fn_wf_history(p_kind, sw.section_workflow_id, NULL, 'forward_to_hod',
                        sw.status, 'submitted_to_hod', p_actor, p_remarks);
  PERFORM fn_wf_notify(v_hod, fn_wf_label(p_kind, p_section, p_year) || ': awaiting your approval',
    'The class teacher forwarded the section for approval.');
  PERFORM fn_flag_restore('workflow_fn', v_prev);
  RETURN 'submitted_to_hod';
END;
$$;

-- Step 4: HOD approves or returns to the class teacher
CREATE OR REPLACE FUNCTION fn_wf_hod_decide(p_kind TEXT, p_section BIGINT, p_year TEXT, p_actor BIGINT,
                                            p_decision TEXT, p_remarks TEXT DEFAULT NULL)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE sw section_workflows; v_to TEXT; v_prev TEXT; r RECORD;
BEGIN
  PERFORM fn_wf_check_kind(p_kind);
  IF p_decision NOT IN ('approve','return') THEN
    RAISE EXCEPTION 'decision must be approve or return' USING ERRCODE = 'EVAL1';
  END IF;

  v_prev := fn_flag_set('workflow_fn', TRUE);
  sw := fn_wf_section_row(p_kind, p_section, p_year, FALSE);
  IF fn_wf_hod_user(sw.department_id) IS DISTINCT FROM p_actor THEN
    RAISE EXCEPTION 'only the HOD of the section''s department can decide' USING ERRCODE = 'EPR03';
  END IF;
  IF sw.status <> 'submitted_to_hod' THEN
    RAISE EXCEPTION 'section is %, not waiting for the HOD', sw.status USING ERRCODE = 'EWF01';
  END IF;

  IF p_decision = 'approve' THEN
    v_to := 'approved';
    UPDATE section_workflows SET status = 'approved', decided_by_user_id = p_actor, decided_at = NOW(),
           last_remarks = p_remarks, reopen_reason = NULL
     WHERE section_workflow_id = sw.section_workflow_id;
    UPDATE class_workflows SET status = 'approved', last_action_by_user_id = p_actor
     WHERE section_workflow_id = sw.section_workflow_id;

    IF p_kind = 'ATTENDANCE' THEN
      INSERT INTO attendance_final_summary (section_workflow_id, class_id, student_id,
                                            periods_conducted, periods_attended, attendance_percent)
      SELECT sw.section_workflow_id, c.class_id, st.library_id,
             se.n, COALESCE(pr.n, 0),
             ROUND(COALESCE(pr.n, 0) * 100.0 / NULLIF(se.n, 0), 2)
        FROM classes c
        JOIN students st ON st.section_id = c.section_id AND st.status = 'Enrolled'
        CROSS JOIN LATERAL (SELECT COUNT(DISTINCT (a.attendance_date, a.period))::INT AS n
                              FROM attendance a WHERE a.class_id = c.class_id) se
        LEFT JOIN LATERAL (SELECT COUNT(*)::INT AS n FROM attendance a
                            WHERE a.class_id = c.class_id AND a.student_id = st.library_id
                              AND a.status = 'Present') pr ON TRUE
       WHERE c.section_id = p_section AND c.academic_year = p_year;
    END IF;

    FOR r IN SELECT DISTINCT fn_user_for_faculty(c.faculty_id) AS u FROM classes c
              WHERE c.section_id = p_section AND c.academic_year = p_year
             UNION SELECT sw.class_teacher_user_id LOOP
      PERFORM fn_wf_notify(r.u, fn_wf_label(p_kind, p_section, p_year) || ': approved by the HOD',
                           COALESCE(p_remarks, 'Approved and locked.'));
    END LOOP;
  ELSE
    PERFORM fn_wf_require_remarks(p_remarks, 1, 'returning to the class teacher');
    v_to := 'returned_to_class_teacher';
    UPDATE section_workflows SET status = v_to, decided_by_user_id = p_actor, decided_at = NOW(),
           last_remarks = p_remarks
     WHERE section_workflow_id = sw.section_workflow_id;
    UPDATE class_workflows SET status = v_to, last_action_by_user_id = p_actor
     WHERE section_workflow_id = sw.section_workflow_id;
    PERFORM fn_wf_notify(sw.class_teacher_user_id,
      fn_wf_label(p_kind, p_section, p_year) || ': returned by the HOD', p_remarks);
  END IF;

  PERFORM fn_wf_history(p_kind, sw.section_workflow_id, NULL,
                        CASE WHEN p_decision = 'approve' THEN 'approve' ELSE 'return_to_class_teacher' END,
                        sw.status, v_to, p_actor, p_remarks);
  PERFORM fn_flag_restore('workflow_fn', v_prev);
  RETURN v_to;
END;
$$;

-- HOD-only reopen of an approved section (reason ≥ 10 characters)
CREATE OR REPLACE FUNCTION fn_wf_reopen(p_kind TEXT, p_section BIGINT, p_year TEXT, p_actor BIGINT, p_reason TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE sw section_workflows; v_prev TEXT; r RECORD;
BEGIN
  PERFORM fn_wf_check_kind(p_kind);
  PERFORM fn_wf_require_remarks(p_reason, 10, 'reopen');

  v_prev := fn_flag_set('workflow_fn', TRUE);
  sw := fn_wf_section_row(p_kind, p_section, p_year, FALSE);
  IF fn_wf_hod_user(sw.department_id) IS DISTINCT FROM p_actor THEN
    RAISE EXCEPTION 'only the HOD of the section''s department can reopen' USING ERRCODE = 'EPR03';
  END IF;
  IF sw.status <> 'approved' THEN
    RAISE EXCEPTION 'only an approved section can be reopened (it is %)', sw.status USING ERRCODE = 'EWF01';
  END IF;

  UPDATE section_workflows SET status = 'reopened', reopen_reason = btrim(p_reason), last_remarks = p_reason
   WHERE section_workflow_id = sw.section_workflow_id;
  UPDATE class_workflows SET status = 'reopened', last_action_by_user_id = p_actor
   WHERE section_workflow_id = sw.section_workflow_id;
  IF p_kind = 'ATTENDANCE' THEN
    UPDATE attendance_final_summary SET is_current = FALSE, superseded_at = NOW()
     WHERE section_workflow_id = sw.section_workflow_id AND is_current;
  END IF;
  PERFORM fn_wf_history(p_kind, sw.section_workflow_id, NULL, 'reopen', 'approved', 'reopened', p_actor, p_reason);

  FOR r IN SELECT DISTINCT fn_user_for_faculty(c.faculty_id) AS u FROM classes c
            WHERE c.section_id = p_section AND c.academic_year = p_year
           UNION SELECT sw.class_teacher_user_id LOOP
    PERFORM fn_wf_notify(r.u, fn_wf_label(p_kind, p_section, p_year) || ': reopened by the HOD', p_reason);
  END LOOP;
  PERFORM fn_flag_restore('workflow_fn', v_prev);
  RETURN 'reopened';
END;
$$;

-- ─── 5. Locks ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION fn_wf_class_locked(p_kind TEXT, p_class_id BIGINT) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM class_workflows
                  WHERE kind = p_kind AND class_id = p_class_id
                    AND status IN ('submitted_to_class_teacher','returned_to_class_teacher',
                                   'submitted_to_hod','approved'))
$$;

CREATE OR REPLACE FUNCTION fn_lock_class_rows() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_kind TEXT := TG_ARGV[0];
  v_old  BIGINT;
  v_new  BIGINT;
BEGIN
  IF TG_TABLE_NAME = 'assignment_submissions' THEN
    -- only awarded marks are locked; a student may still upload work
    IF TG_OP = 'UPDATE' AND NEW.marks IS NOT DISTINCT FROM OLD.marks
       AND NEW.assignment_id = OLD.assignment_id AND NEW.student_id = OLD.student_id THEN
      RETURN NEW;
    END IF;
    IF TG_OP = 'INSERT' AND NEW.marks IS NULL THEN RETURN NEW; END IF;
    IF TG_OP = 'DELETE' AND OLD.marks IS NULL THEN RETURN OLD; END IF;
    IF TG_OP <> 'INSERT' THEN v_old := (SELECT class_id FROM assignments WHERE assignment_id = OLD.assignment_id); END IF;
    IF TG_OP <> 'DELETE' THEN v_new := (SELECT class_id FROM assignments WHERE assignment_id = NEW.assignment_id); END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN v_old := OLD.class_id; END IF;
    IF TG_OP <> 'DELETE' THEN v_new := NEW.class_id; END IF;
  END IF;

  IF (v_old IS NOT NULL AND fn_wf_class_locked(v_kind, v_old))
     OR (v_new IS NOT NULL AND fn_wf_class_locked(v_kind, v_new)) THEN
    RAISE EXCEPTION '% of class % are locked (submitted for approval or approved); ask the HOD to reopen',
      CASE v_kind WHEN 'IA' THEN 'IA / assignment marks' ELSE 'Attendance records' END,
      COALESCE(v_new, v_old) USING ERRCODE = 'EL423';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lock_ia_marks ON ia_marks;
CREATE TRIGGER trg_lock_ia_marks BEFORE INSERT OR UPDATE OR DELETE ON ia_marks
  FOR EACH ROW EXECUTE FUNCTION fn_lock_class_rows('IA');
DROP TRIGGER IF EXISTS trg_lock_assignments ON assignments;
CREATE TRIGGER trg_lock_assignments BEFORE INSERT OR UPDATE OR DELETE ON assignments
  FOR EACH ROW EXECUTE FUNCTION fn_lock_class_rows('IA');
DROP TRIGGER IF EXISTS trg_lock_assignment_marks ON assignment_submissions;
CREATE TRIGGER trg_lock_assignment_marks BEFORE INSERT OR UPDATE OR DELETE ON assignment_submissions
  FOR EACH ROW EXECUTE FUNCTION fn_lock_class_rows('IA');
DROP TRIGGER IF EXISTS trg_lock_attendance ON attendance;
CREATE TRIGGER trg_lock_attendance BEFORE INSERT OR UPDATE OR DELETE ON attendance
  FOR EACH ROW EXECUTE FUNCTION fn_lock_class_rows('ATTENDANCE');

-- ─── 6. CIE (computed from academic_settings; never from ia_marks.average) ──
CREATE OR REPLACE VIEW v_cie_marks AS
SELECT im.student_id,
       im.class_id,
       c.academic_year,
       c.section_id,
       c.subject_id,
       im.ia1, im.ia2, im.ia3,
       s.ia_tests_counted,
       s.ia_test_max_marks,
       t.tests_total,
       s.ia_feed_out_of,
       ROUND(t.tests_total / (s.ia_tests_counted * s.ia_test_max_marks) * s.ia_feed_out_of,
             s.component_decimals::INT)                                       AS ia_marks,
       asg.assignments_counted,
       s.assignment_feed_out_of,
       asg.assignment_marks,
       s.ia_scaled_max,
       s.assignment_scaled_max,
       sc.ia_scaled,
       sc.assignment_scaled,
       s.cie_max,
       CASE WHEN sc.ia_scaled IS NULL AND sc.assignment_scaled IS NULL THEN NULL
            ELSE ROUND(COALESCE(sc.ia_scaled, 0) + COALESCE(sc.assignment_scaled, 0), s.cie_decimals::INT)
       END                                                                    AS cie
  FROM ia_marks im
  JOIN classes c ON c.class_id = im.class_id
 CROSS JOIN LATERAL fn_academic_settings(c.academic_year) s
 CROSS JOIN LATERAL (
   SELECT (CASE s.ia_tests_counted
             WHEN 1 THEN im.ia1
             WHEN 2 THEN im.ia1 + im.ia2
             ELSE        im.ia1 + im.ia2 + im.ia3
           END)::NUMERIC AS tests_total
 ) t
  LEFT JOIN LATERAL (
   SELECT COUNT(*) AS assignments_counted,
          CASE WHEN COUNT(*) = 0 THEN NULL
               WHEN s.assignment_combine_method = 'sum' THEN
                 ROUND(SUM(COALESCE(sub.marks, 0))::NUMERIC / SUM(a.marks) * s.assignment_feed_out_of,
                       s.component_decimals::INT)
               ELSE
                 ROUND(AVG(COALESCE(sub.marks, 0)::NUMERIC / a.marks) * s.assignment_feed_out_of,
                       s.component_decimals::INT)
          END AS assignment_marks
     FROM assignments a
     LEFT JOIN assignment_submissions sub
            ON sub.assignment_id = a.assignment_id AND sub.student_id = im.student_id
    WHERE a.class_id = im.class_id AND a.status = 'Graded' AND a.marks > 0
 ) asg ON TRUE
 CROSS JOIN LATERAL (
   SELECT ROUND(ROUND(t.tests_total / (s.ia_tests_counted * s.ia_test_max_marks) * s.ia_feed_out_of,
                      s.component_decimals::INT)
                * s.ia_scaled_max / s.ia_feed_out_of, s.cie_decimals::INT)          AS ia_scaled,
          ROUND(asg.assignment_marks * s.assignment_scaled_max / s.assignment_feed_out_of,
                s.cie_decimals::INT)                                               AS assignment_scaled
 ) sc;

COMMENT ON VIEW v_cie_marks IS
  'CIE per student per class from academic_settings (SVCE: IA1+IA2 → ia_marks /50 → ia_scaled /25; '
  'graded assignments → assignment_marks /50 → assignment_scaled /25; cie /50). Matches the exam '
  'module''s evaluate(). Live values — exam_feed exposes only HOD-approved classes.';
