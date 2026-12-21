-- =============================================================================
-- z_003_mentor_system.sql
-- =============================================================================
-- PURPOSE
--   1. mentor_assignments — links faculty mentors to student mentees with
--      full history (academic year, start/end, is_active).
--   2. mentor_activities — mentor-recorded observations about a mentee that
--      do NOT fit into the shared activities table (which is student-driven
--      and academic/extracurricular in nature). These are advisory notes with
--      optional follow-up dates.
--   3. mentor_meetings — lightweight mentor-student meeting log. The existing
--      meetings table is institution/department-focused with a full approval
--      workflow and requires users.user_id. Mentor-student 1:1 meetings are
--      informal and keyed to faculty.faculty_id + students.library_id — a
--      different identity scope — so a separate lightweight table is correct.
--   4. student_risk_records — explicit, reviewable risk flags. Performance
--      itself is NOT stored here; it is derived from attendance + ia_marks +
--      exam_results. Only the actionable flag and its resolution live here.
--
-- DESIGN DECISIONS
--   • mentor_assignments uses faculty.faculty_id (the numeric PK) not
--     employee_id, consistent with every other FK referencing faculty in
--     the base schema.
--   • A student can have different mentors in different academic years but
--     only one active mentor per year (partial unique index).
--   • mentor_meetings deliberately omits the meeting-approval workflow; it is
--     a log, not a scheduled calendar event. Use the main meetings table for
--     those.
--   • student_risk_records.identified_by references faculty.faculty_id
--     because risk is typically flagged by a mentor or class teacher who
--     authenticates through the faculty table.
--
-- DEPENDENCIES  faculty, students  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. mentor_assignments ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mentor_assignments (
  mentor_assignment_id BIGSERIAL   PRIMARY KEY,
  faculty_id           BIGINT      NOT NULL REFERENCES faculty(faculty_id)      ON DELETE RESTRICT,
  student_id           VARCHAR(50) NOT NULL REFERENCES students(library_id)     ON DELETE CASCADE,
  academic_year        VARCHAR(20) NOT NULL,
  start_date           DATE        NOT NULL DEFAULT CURRENT_DATE,
  end_date             DATE,
  is_active            BOOLEAN     NOT NULL DEFAULT TRUE,
  assigned_by          BIGINT      REFERENCES faculty(faculty_id)               ON DELETE SET NULL,
  notes                TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_mentor_dates CHECK (end_date IS NULL OR end_date >= start_date)
);

-- One active mentor per student per academic year
CREATE UNIQUE INDEX IF NOT EXISTS uq_mentor_active_student_year
  ON mentor_assignments (student_id, academic_year)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_mentor_faculty   ON mentor_assignments (faculty_id);
CREATE INDEX IF NOT EXISTS idx_mentor_student   ON mentor_assignments (student_id);
CREATE INDEX IF NOT EXISTS idx_mentor_year      ON mentor_assignments (academic_year);
CREATE INDEX IF NOT EXISTS idx_mentor_active    ON mentor_assignments (is_active);

DROP TRIGGER IF EXISTS trg_mentor_assignments_updated_at ON mentor_assignments;
CREATE TRIGGER trg_mentor_assignments_updated_at
  BEFORE UPDATE ON mentor_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. mentor_activities ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mentor_activities (
  mentor_activity_id  BIGSERIAL    PRIMARY KEY,
  faculty_id          BIGINT       NOT NULL REFERENCES faculty(faculty_id)  ON DELETE RESTRICT,
  student_id          VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  activity_type       VARCHAR(80)  NOT NULL
                      CHECK (activity_type IN (
                        'Counselling','Academic Review','Attendance Warning',
                        'Behavioral Note','Career Guidance','Placement Prep',
                        'Parent Communication','Follow-up','General Observation'
                      )),
  description         TEXT         NOT NULL,
  recorded_date       DATE         NOT NULL DEFAULT CURRENT_DATE,
  requires_followup   BOOLEAN      NOT NULL DEFAULT FALSE,
  followup_date       DATE,
  followup_done       BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_followup_date
    CHECK (followup_date IS NULL OR followup_date >= recorded_date)
);

CREATE INDEX IF NOT EXISTS idx_mentor_act_faculty   ON mentor_activities (faculty_id);
CREATE INDEX IF NOT EXISTS idx_mentor_act_student   ON mentor_activities (student_id);
CREATE INDEX IF NOT EXISTS idx_mentor_act_type      ON mentor_activities (activity_type);
CREATE INDEX IF NOT EXISTS idx_mentor_act_date      ON mentor_activities (recorded_date);

DROP TRIGGER IF EXISTS trg_mentor_activities_updated_at ON mentor_activities;
CREATE TRIGGER trg_mentor_activities_updated_at
  BEFORE UPDATE ON mentor_activities
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 3. mentor_meetings ───────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS mentor_meetings (
  mentor_meeting_id  BIGSERIAL    PRIMARY KEY,
  faculty_id         BIGINT       NOT NULL REFERENCES faculty(faculty_id)  ON DELETE RESTRICT,
  student_id         VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  meeting_date       DATE         NOT NULL,
  meeting_time       TIME,
  duration_minutes   INTEGER      CHECK (duration_minutes > 0),
  mode               VARCHAR(20)  NOT NULL DEFAULT 'In-Person'
                     CHECK (mode IN ('In-Person','Online','Phone')),
  status             VARCHAR(20)  NOT NULL DEFAULT 'completed'
                     CHECK (status IN ('scheduled','completed','missed','cancelled')),
  discussion_summary TEXT,
  action_points      TEXT,
  next_meeting_date  DATE,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_next_meeting
    CHECK (next_meeting_date IS NULL OR next_meeting_date > meeting_date)
);

CREATE INDEX IF NOT EXISTS idx_mentor_mtg_faculty  ON mentor_meetings (faculty_id);
CREATE INDEX IF NOT EXISTS idx_mentor_mtg_student  ON mentor_meetings (student_id);
CREATE INDEX IF NOT EXISTS idx_mentor_mtg_date     ON mentor_meetings (meeting_date);

DROP TRIGGER IF EXISTS trg_mentor_meetings_updated_at ON mentor_meetings;
CREATE TRIGGER trg_mentor_meetings_updated_at
  BEFORE UPDATE ON mentor_meetings
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 4. student_risk_records ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS student_risk_records (
  risk_id          BIGSERIAL    PRIMARY KEY,
  student_id       VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  risk_category    VARCHAR(80)  NOT NULL
                   CHECK (risk_category IN (
                     'Academic','Attendance','Behavioral','Financial',
                     'Health','Disciplinary','Placement','Other'
                   )),
  risk_level       VARCHAR(20)  NOT NULL DEFAULT 'Medium'
                   CHECK (risk_level IN ('Low','Medium','High','Critical')),
  reason           TEXT         NOT NULL,
  identified_by    BIGINT       REFERENCES faculty(faculty_id) ON DELETE SET NULL,
  identified_date  DATE         NOT NULL DEFAULT CURRENT_DATE,
  review_status    VARCHAR(20)  NOT NULL DEFAULT 'open'
                   CHECK (review_status IN ('open','under_review','resolved','closed')),
  resolution_notes TEXT,
  resolved_date    DATE,
  created_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_resolved_date
    CHECK (resolved_date IS NULL OR resolved_date >= identified_date)
);

CREATE INDEX IF NOT EXISTS idx_risk_student    ON student_risk_records (student_id);
CREATE INDEX IF NOT EXISTS idx_risk_level      ON student_risk_records (risk_level);
CREATE INDEX IF NOT EXISTS idx_risk_status     ON student_risk_records (review_status);
CREATE INDEX IF NOT EXISTS idx_risk_identified ON student_risk_records (identified_by);

DROP TRIGGER IF EXISTS trg_risk_updated_at ON student_risk_records;
CREATE TRIGGER trg_risk_updated_at
  BEFORE UPDATE ON student_risk_records
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON TABLE mentor_assignments IS
  'Links faculty mentors to student mentees per academic year. '
  'Partial unique index: one active mentor per student per year.';
COMMENT ON TABLE mentor_activities IS
  'Mentor-recorded advisory observations distinct from the shared '
  'activities table which covers student-driven academic/extracurricular events.';
COMMENT ON TABLE mentor_meetings IS
  'Lightweight 1:1 mentor-student meeting log. Not an approval-workflow '
  'meeting — use the shared meetings table for formal scheduled meetings.';
COMMENT ON TABLE student_risk_records IS
  'Actionable risk flags for students. Performance data itself lives in '
  'attendance, ia_marks and exam_results.';
