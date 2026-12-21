-- =============================================================================
-- z_025_labs.sql                                                      (Phase 1B — F5)
-- =============================================================================
-- PURPOSE
--   College rule: a lab technician reports to the FACULTY IN-CHARGE of the lab,
--   not to the HOD. The in-charge can escalate an issue to the HOD of the lab's
--   department.
--
--   laboratories.faculty_incharge_id   the in-charge
--   lab_staff_assignments              which technician (non_teaching_staff) works in which lab
--   lab_equipment                      equipment register
--   lab_issue_reports                  issues; routed to the in-charge at the time of
--                                      reporting (or straight to the HOD when there is
--                                      none); escalation needs a reason
--   lab_maintenance_logs               maintenance history per equipment
--   lab_consumables / lab_consumable_requests   stock and requests
--   The lab_bookings overlap trigger (z_006) is unchanged.
--
-- SAFE TO RERUN  yes
-- =============================================================================

ALTER TABLE laboratories ADD COLUMN IF NOT EXISTS faculty_incharge_id BIGINT
  REFERENCES faculty(faculty_id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_lab_incharge ON laboratories (faculty_incharge_id);
COMMENT ON COLUMN laboratories.faculty_incharge_id IS
  'Faculty in-charge. Lab technicians of this lab report to this person; issues are routed here.';

CREATE TABLE IF NOT EXISTS lab_staff_assignments (
  assignment_id       BIGSERIAL   PRIMARY KEY,
  lab_id              BIGINT      NOT NULL REFERENCES laboratories(lab_id)        ON DELETE RESTRICT,
  staff_id            BIGINT      NOT NULL REFERENCES non_teaching_staff(staff_id) ON DELETE RESTRICT,
  is_active           BOOLEAN     NOT NULL DEFAULT TRUE,
  start_date          DATE        NOT NULL DEFAULT CURRENT_DATE,
  end_date            DATE,
  assigned_by_user_id BIGINT      REFERENCES users(user_id) ON DELETE RESTRICT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_lab_staff_dates CHECK (end_date IS NULL OR end_date >= start_date)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_lab_staff_active ON lab_staff_assignments (lab_id, staff_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_lab_staff_staff ON lab_staff_assignments (staff_id) WHERE is_active;

CREATE TABLE IF NOT EXISTS lab_equipment (
  equipment_id   BIGSERIAL     PRIMARY KEY,
  lab_id         BIGINT        NOT NULL REFERENCES laboratories(lab_id) ON DELETE RESTRICT,
  asset_tag      VARCHAR(60)   UNIQUE,
  name           VARCHAR(150)  NOT NULL,
  category       VARCHAR(80),
  make_model     VARCHAR(150),
  serial_number  VARCHAR(100),
  quantity       INTEGER       NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  purchase_date  DATE,
  cost           NUMERIC(12,2) CHECK (cost >= 0),
  status         VARCHAR(20)   NOT NULL DEFAULT 'working'
                 CHECK (status IN ('working','under_repair','out_of_order','condemned')),
  notes          TEXT,
  created_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_lab_equipment_lab_status ON lab_equipment (lab_id, status);

CREATE TABLE IF NOT EXISTS lab_issue_reports (
  issue_id               BIGSERIAL    PRIMARY KEY,
  lab_id                 BIGINT       NOT NULL REFERENCES laboratories(lab_id)       ON DELETE RESTRICT,
  equipment_id           BIGINT       REFERENCES lab_equipment(equipment_id)         ON DELETE RESTRICT,
  reported_by_user_id    BIGINT       NOT NULL REFERENCES users(user_id)             ON DELETE RESTRICT,
  title                  VARCHAR(200) NOT NULL,
  description            TEXT         NOT NULL,
  severity               VARCHAR(10)  NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  status                 VARCHAR(20)  NOT NULL DEFAULT 'open'
                         CHECK (status IN ('open','acknowledged','in_progress','escalated','resolved','closed')),
  assigned_to_faculty_id BIGINT       REFERENCES faculty(faculty_id) ON DELETE RESTRICT,
  escalated_to_user_id   BIGINT       REFERENCES users(user_id)      ON DELETE RESTRICT,
  escalated_at           TIMESTAMPTZ,
  escalation_reason      TEXT,
  resolved_at            TIMESTAMPTZ,
  resolution_notes       TEXT,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_lab_issue_escalation CHECK (
    status <> 'escalated' OR (escalated_to_user_id IS NOT NULL AND COALESCE(length(btrim(escalation_reason)), 0) >= 5)),
  CONSTRAINT chk_lab_issue_resolved CHECK (status NOT IN ('resolved','closed') OR resolved_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_lab_issues_lab_status ON lab_issue_reports (lab_id, status);
CREATE INDEX IF NOT EXISTS idx_lab_issues_assignee   ON lab_issue_reports (assigned_to_faculty_id, status);
CREATE INDEX IF NOT EXISTS idx_lab_issues_escalated  ON lab_issue_reports (escalated_to_user_id) WHERE status = 'escalated';

-- Routing: new issue → current in-charge; no in-charge → straight to the HOD.
CREATE OR REPLACE FUNCTION fn_route_lab_issue() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_lab laboratories%ROWTYPE;
BEGIN
  SELECT * INTO v_lab FROM laboratories WHERE lab_id = NEW.lab_id;
  IF NEW.equipment_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM lab_equipment WHERE equipment_id = NEW.equipment_id AND lab_id = NEW.lab_id) THEN
    RAISE EXCEPTION 'equipment % is not in lab %', NEW.equipment_id, NEW.lab_id USING ERRCODE = 'EVAL1';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.assigned_to_faculty_id := v_lab.faculty_incharge_id;
    IF v_lab.faculty_incharge_id IS NULL THEN
      NEW.status := 'escalated';
      NEW.escalated_to_user_id := fn_wf_hod_user(v_lab.department_id);
      NEW.escalated_at := NOW();
      NEW.escalation_reason := COALESCE(NEW.escalation_reason, 'Lab has no faculty in-charge');
    END IF;
  ELSIF NEW.status = 'escalated' AND OLD.status <> 'escalated' THEN
    NEW.escalated_to_user_id := COALESCE(NEW.escalated_to_user_id, fn_wf_hod_user(v_lab.department_id));
    NEW.escalated_at := NOW();
  END IF;
  IF NEW.status IN ('resolved','closed') AND NEW.resolved_at IS NULL THEN NEW.resolved_at := NOW(); END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_route_lab_issue ON lab_issue_reports;
CREATE TRIGGER trg_route_lab_issue BEFORE INSERT OR UPDATE ON lab_issue_reports
  FOR EACH ROW EXECUTE FUNCTION fn_route_lab_issue();

CREATE TABLE IF NOT EXISTS lab_maintenance_logs (
  log_id               BIGSERIAL     PRIMARY KEY,
  equipment_id         BIGINT        NOT NULL REFERENCES lab_equipment(equipment_id) ON DELETE RESTRICT,
  issue_id             BIGINT        REFERENCES lab_issue_reports(issue_id)          ON DELETE RESTRICT,
  maintenance_type     VARCHAR(20)   NOT NULL CHECK (maintenance_type IN ('preventive','corrective','calibration','inspection')),
  performed_on         DATE          NOT NULL DEFAULT CURRENT_DATE,
  performed_by_user_id BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  vendor               VARCHAR(150),
  cost                 NUMERIC(12,2) CHECK (cost >= 0),
  notes                TEXT,
  next_due_on          DATE,
  created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_maintenance_next CHECK (next_due_on IS NULL OR next_due_on >= performed_on)
);
CREATE INDEX IF NOT EXISTS idx_lab_maintenance_equipment ON lab_maintenance_logs (equipment_id, performed_on DESC);

CREATE TABLE IF NOT EXISTS lab_consumables (
  consumable_id     BIGSERIAL     PRIMARY KEY,
  lab_id            BIGINT        NOT NULL REFERENCES laboratories(lab_id) ON DELETE RESTRICT,
  name              VARCHAR(150)  NOT NULL,
  unit              VARCHAR(30)   NOT NULL DEFAULT 'nos',
  quantity_in_stock NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (quantity_in_stock >= 0),
  reorder_level     NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_lab_consumable UNIQUE (lab_id, name)
);

CREATE TABLE IF NOT EXISTS lab_consumable_requests (
  request_id           BIGSERIAL     PRIMARY KEY,
  lab_id               BIGINT        NOT NULL REFERENCES laboratories(lab_id)        ON DELETE RESTRICT,
  consumable_id        BIGINT        REFERENCES lab_consumables(consumable_id)       ON DELETE RESTRICT,
  item_name            VARCHAR(150)  NOT NULL,
  quantity             NUMERIC(12,2) NOT NULL CHECK (quantity > 0),
  justification        TEXT,
  requested_by_user_id BIGINT        NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  status               VARCHAR(20)   NOT NULL DEFAULT 'pending'
                       CHECK (status IN ('pending','approved','rejected','fulfilled','cancelled')),
  decided_by_user_id   BIGINT        REFERENCES users(user_id) ON DELETE RESTRICT,
  decided_at           TIMESTAMPTZ,
  remarks              TEXT,
  created_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_consumable_decision CHECK (status IN ('pending','cancelled') OR decided_by_user_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_lab_consumable_req_lab_status ON lab_consumable_requests (lab_id, status);

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['lab_staff_assignments','lab_equipment','lab_issue_reports',
                           'lab_consumables','lab_consumable_requests'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at()', t, t);
  END LOOP;
END;
$$;

-- Labs a login may work with: technicians → assigned labs; faculty → labs in their charge.
CREATE OR REPLACE VIEW v_user_labs AS
SELECT u.user_id, lsa.lab_id, 'lab_technician'::TEXT AS relation
  FROM users u JOIN lab_staff_assignments lsa ON lsa.staff_id = u.staff_id AND lsa.is_active
UNION
SELECT u.user_id, l.lab_id, 'faculty_incharge'
  FROM users u JOIN laboratories l ON l.faculty_incharge_id = u.faculty_id;
COMMENT ON VIEW v_user_labs IS 'Labs a login may act on, and in which capacity. Used by lab route guards.';
