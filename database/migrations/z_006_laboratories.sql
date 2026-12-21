-- =============================================================================
-- z_006_laboratories.sql
-- =============================================================================
-- PURPOSE
--   Laboratory master and booking tables.
--   No equivalent structure exists in the current schema.
--
-- TABLES
--   laboratories   — lab inventory per department
--   lab_bookings   — time-slot reservations with overlap prevention
--
-- DESIGN DECISIONS
--   • Overlap prevention uses a BEFORE INSERT/UPDATE trigger instead of an
--     EXCLUSION constraint because the btree_gist extension is not guaranteed
--     to be installed in the target PostgreSQL instance. The trigger is
--     equivalent in correctness and avoids an extension dependency.
--   • Only 'confirmed' and 'pending' bookings are checked for overlap;
--     'cancelled' and 'completed' rows are ignored.
--   • lab_bookings.class_id is nullable — a faculty member can book a lab
--     for ad-hoc use without a formal class record.
--   • booking_date + start_time + end_time is the overlap domain.
--   • approved_by references faculty.faculty_id because lab booking approval
--     typically goes to the HOD or lab in-charge, both of whom are in faculty.
--
-- DEPENDENCIES  departments, faculty, classes  (unified_schema.sql)
-- SAFE TO RERUN  yes
-- =============================================================================

-- ─── 1. laboratories ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS laboratories (
  lab_id        BIGSERIAL    PRIMARY KEY,
  lab_name      VARCHAR(150) NOT NULL,
  lab_code      VARCHAR(30)  UNIQUE,
  department_id BIGINT       NOT NULL REFERENCES departments(department_id) ON DELETE RESTRICT,
  capacity      INTEGER      CHECK (capacity > 0),
  location      VARCHAR(150),
  equipment_notes TEXT,
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lab_department ON laboratories (department_id);
CREATE INDEX IF NOT EXISTS idx_lab_active     ON laboratories (is_active);

DROP TRIGGER IF EXISTS trg_lab_updated_at ON laboratories;
CREATE TRIGGER trg_lab_updated_at
  BEFORE UPDATE ON laboratories
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 2. lab_bookings ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS lab_bookings (
  booking_id    BIGSERIAL   PRIMARY KEY,
  lab_id        BIGINT      NOT NULL REFERENCES laboratories(lab_id)   ON DELETE RESTRICT,
  booking_date  DATE        NOT NULL,
  start_time    TIME        NOT NULL,
  end_time      TIME        NOT NULL,
  faculty_id    BIGINT      NOT NULL REFERENCES faculty(faculty_id)    ON DELETE RESTRICT,
  class_id      BIGINT      REFERENCES classes(class_id)               ON DELETE SET NULL,
  purpose       TEXT,
  status        VARCHAR(20) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending','confirmed','cancelled','completed')),
  approved_by   BIGINT      REFERENCES faculty(faculty_id)             ON DELETE SET NULL,
  approved_at   TIMESTAMPTZ,
  remarks       TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_booking_times CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS idx_lab_booking_lab    ON lab_bookings (lab_id);
CREATE INDEX IF NOT EXISTS idx_lab_booking_date   ON lab_bookings (booking_date);
CREATE INDEX IF NOT EXISTS idx_lab_booking_faculty ON lab_bookings (faculty_id);
CREATE INDEX IF NOT EXISTS idx_lab_booking_status ON lab_bookings (status);

DROP TRIGGER IF EXISTS trg_lab_booking_updated_at ON lab_bookings;
CREATE TRIGGER trg_lab_booking_updated_at
  BEFORE UPDATE ON lab_bookings
  FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();

-- ─── 3. Overlap prevention trigger ───────────────────────────────────────────
-- Prevents two active bookings for the same lab that overlap in time on the
-- same date. 'cancelled' and 'completed' rows do not block new bookings.
CREATE OR REPLACE FUNCTION fn_prevent_lab_booking_overlap()
RETURNS TRIGGER AS $$
DECLARE
  v_conflict_id BIGINT;
BEGIN
  -- Only active/pending bookings cause conflicts
  IF NEW.status IN ('cancelled','completed') THEN
    RETURN NEW;
  END IF;

  SELECT booking_id INTO v_conflict_id
  FROM   lab_bookings
  WHERE  lab_id       = NEW.lab_id
    AND  booking_date = NEW.booking_date
    AND  status       IN ('pending','confirmed')
    AND  booking_id  <> COALESCE(NEW.booking_id, -1)
    -- Overlap condition: not (new ends before existing starts OR new starts after existing ends)
    AND  NOT (NEW.end_time <= start_time OR NEW.start_time >= end_time)
  LIMIT 1;

  IF v_conflict_id IS NOT NULL THEN
    RAISE EXCEPTION
      'Lab booking conflict: lab % on % overlaps with existing booking %',
      NEW.lab_id, NEW.booking_date, v_conflict_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_lab_booking_overlap ON lab_bookings;
CREATE TRIGGER trg_lab_booking_overlap
  BEFORE INSERT OR UPDATE OF lab_id, booking_date, start_time, end_time, status
  ON lab_bookings
  FOR EACH ROW EXECUTE FUNCTION fn_prevent_lab_booking_overlap();

COMMENT ON TABLE laboratories IS
  'Laboratory inventory per department. is_active = FALSE for decommissioned labs.';
COMMENT ON TABLE lab_bookings IS
  'Lab time-slot reservations. Trigger fn_prevent_lab_booking_overlap prevents '
  'overlapping active bookings for the same lab on the same date.';
