-- z_037 — Lab issues: principal fallback (fix for z_025 routing).
--
-- z_025 sends a new issue for a lab with no faculty in-charge straight to the
-- HOD of the lab's department. When that department has no active HOD the
-- trigger set escalated_to_user_id = NULL with status 'escalated', which
-- chk_lab_issue_escalation rejects: the issue could not be reported at all.
--
-- Now: no in-charge → the HOD; no HOD either → the principal (active
-- principal role on an active account, lowest user id if several). With no
-- principal account at all the issue is kept 'open' and unassigned (still
-- visible to the lab and to admins) instead of being refused.
-- Manual escalation by the in-charge (status → 'escalated') is unchanged.
--
-- Idempotent: CREATE OR REPLACE only; the trigger from z_025 keeps calling
-- fn_route_lab_issue().

CREATE OR REPLACE FUNCTION fn_principal_user() RETURNS BIGINT
LANGUAGE sql STABLE AS $$
  SELECT ur.user_id
    FROM user_roles ur
    JOIN roles r ON r.role_id = ur.role_id
    JOIN users u ON u.user_id = ur.user_id
   WHERE r.role_name = 'principal' AND ur.is_active AND lower(COALESCE(u.status, 'active')) = 'active'
   ORDER BY ur.user_id
   LIMIT 1
$$;

CREATE OR REPLACE FUNCTION fn_route_lab_issue() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_lab laboratories%ROWTYPE;
  v_to  BIGINT;
BEGIN
  SELECT * INTO v_lab FROM laboratories WHERE lab_id = NEW.lab_id;
  IF NEW.equipment_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM lab_equipment WHERE equipment_id = NEW.equipment_id AND lab_id = NEW.lab_id) THEN
    RAISE EXCEPTION 'equipment % is not in lab %', NEW.equipment_id, NEW.lab_id USING ERRCODE = 'EVAL1';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.assigned_to_faculty_id := v_lab.faculty_incharge_id;
    IF v_lab.faculty_incharge_id IS NULL THEN
      v_to := fn_wf_hod_user(v_lab.department_id);
      IF v_to IS NOT NULL THEN
        NEW.escalation_reason := COALESCE(NEW.escalation_reason, 'Lab has no faculty in-charge');
      ELSE
        v_to := fn_principal_user();
        NEW.escalation_reason := COALESCE(NEW.escalation_reason, 'Lab has no faculty in-charge and its department has no HOD');
      END IF;
      IF v_to IS NOT NULL THEN
        NEW.status := 'escalated';
        NEW.escalated_to_user_id := v_to;
        NEW.escalated_at := NOW();
      ELSE
        NEW.status := 'open';
        NEW.escalation_reason := NULL;
      END IF;
    END IF;
  ELSIF NEW.status = 'escalated' AND OLD.status <> 'escalated' THEN
    NEW.escalated_to_user_id := COALESCE(NEW.escalated_to_user_id, fn_wf_hod_user(v_lab.department_id));
    NEW.escalated_at := NOW();
  END IF;
  IF NEW.status IN ('resolved','closed') AND NEW.resolved_at IS NULL THEN NEW.resolved_at := NOW(); END IF;
  RETURN NEW;
END;
$$;
