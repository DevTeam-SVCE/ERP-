-- =============================================================================
-- z_021_attendance_periods.sql                                          (Phase 1B — D4)
-- =============================================================================
-- PURPOSE
--   SVCE takes attendance PER PERIOD.
--     • attendance.period SMALLINT 1..8 (same range as timetable.period).
--     • Uniqueness: (student_id, class_id, attendance_date, period).
--     • A multi-period lab = one row per period.
--     • Attendance % per student per subject = periods attended / periods conducted.
--
--   Existing rows (one per student × class × day) get a period without losing data:
--     1. the class's timetable slot on that weekday (lowest period if it has
--        several that day), else
--     2. period 1.
--   Rows that already have a period are never touched, so this is re-run safe.
--
-- SAFE TO RERUN  yes
-- =============================================================================

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS period     SMALLINT;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE attendance a
   SET period = t.first_period
  FROM (SELECT class_id, day_of_week, MIN(period)::SMALLINT AS first_period
          FROM timetable GROUP BY class_id, day_of_week) t
 WHERE a.period IS NULL
   AND t.class_id = a.class_id
   AND t.day_of_week = to_char(a.attendance_date, 'FMDay');

UPDATE attendance SET period = 1 WHERE period IS NULL;

ALTER TABLE attendance ALTER COLUMN period SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                 WHERE conname = 'chk_attendance_period' AND conrelid = 'attendance'::regclass) THEN
    ALTER TABLE attendance ADD CONSTRAINT chk_attendance_period CHECK (period BETWEEN 1 AND 8);
  END IF;
END;
$$;

-- Old key (one row per day) → new key (one row per period).
ALTER TABLE attendance DROP CONSTRAINT IF EXISTS attendance_student_id_class_id_attendance_date_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_student_class_date_period
  ON attendance (student_id, class_id, attendance_date, period);

CREATE INDEX IF NOT EXISTS idx_attendance_class_date_period ON attendance (class_id, attendance_date, period);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date      ON attendance (student_id, attendance_date);

DROP TRIGGER IF EXISTS trg_attendance_updated_at ON attendance;
CREATE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON attendance
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

COMMENT ON COLUMN attendance.period IS
  'Period of the day (1..8, as timetable.period). One row per student × class × date × period. '
  'Rows from before Phase 1B were mapped to the timetable slot of that weekday, else period 1.';

-- Per student per class: periods attended / periods conducted (live, not finalised).
-- "Conducted" = distinct (date, period) sessions recorded for the class, so a
-- student with no row for a session counts as absent for it.
CREATE OR REPLACE VIEW v_attendance_period_summary AS
WITH sessions AS (
  SELECT class_id, COUNT(DISTINCT (attendance_date, period)) AS periods_conducted
    FROM attendance GROUP BY class_id
), per_student AS (
  SELECT class_id, student_id,
         COUNT(*) FILTER (WHERE status = 'Present') AS periods_attended,
         COUNT(*)                                     AS periods_recorded
    FROM attendance GROUP BY class_id, student_id
)
SELECT ps.class_id, ps.student_id,
       se.periods_conducted, ps.periods_attended, ps.periods_recorded,
       ROUND(ps.periods_attended * 100.0 / NULLIF(se.periods_conducted, 0), 2) AS attendance_percent
  FROM per_student ps JOIN sessions se ON se.class_id = ps.class_id;

COMMENT ON VIEW v_attendance_period_summary IS
  'Live attendance per student per class = periods attended / periods conducted. '
  'The exam feed uses only the frozen, HOD-approved attendance_final_summary.';
