-- =============================================================================
-- z_020_cr_limit.sql                                                (Phase 1B — F4, D3)
-- =============================================================================
-- PURPOSE
--   Up to academic_settings.max_crs_per_section (SVCE: 2) active CRs per section
--   per academic year.
--
--   z_002 used to create the UNIQUE index uq_cr_active_section (one CR). With
--   approval (D3) z_002 now creates a plain index idx_cr_active_section instead
--   (one-line edit, recorded in CHANGELOG_BACKEND.md). Databases that already
--   have the unique index lose it here.
--
--   The limit is a trigger that first locks the section row, so two concurrent
--   appointments cannot both see "1 active" and both succeed. The existing
--   section-membership check (trg_validate_cr_assignment, z_002) is kept.
--
-- SAFE TO RERUN  yes
-- =============================================================================

DROP INDEX IF EXISTS uq_cr_active_section;

CREATE OR REPLACE FUNCTION fn_limit_active_crs() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE v_max SMALLINT; v_count INTEGER;
BEGIN
  IF NOT NEW.is_active THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND OLD.is_active AND OLD.section_id = NEW.section_id
     AND OLD.academic_year = NEW.academic_year THEN
    RETURN NEW;                                   -- unchanged active row
  END IF;

  PERFORM 1 FROM sections WHERE section_id = NEW.section_id FOR UPDATE;  -- serialise per section
  v_max := (fn_academic_settings(NEW.academic_year)).max_crs_per_section;

  SELECT COUNT(*) INTO v_count FROM cr_assignments
   WHERE section_id = NEW.section_id AND academic_year = NEW.academic_year AND is_active
     AND cr_id IS DISTINCT FROM NEW.cr_id;
  IF v_count >= v_max THEN
    RAISE EXCEPTION 'section % already has % active CRs for % (maximum %)',
      NEW.section_id, v_count, NEW.academic_year, v_max USING ERRCODE = 'ELIM1';
  END IF;

  IF EXISTS (SELECT 1 FROM cr_assignments
              WHERE student_id = NEW.student_id AND section_id = NEW.section_id
                AND academic_year = NEW.academic_year AND is_active
                AND cr_id IS DISTINCT FROM NEW.cr_id) THEN
    RAISE EXCEPTION 'student % is already an active CR of section %', NEW.student_id, NEW.section_id
      USING ERRCODE = 'ELIM1';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_limit_active_crs ON cr_assignments;
CREATE TRIGGER trg_limit_active_crs
  BEFORE INSERT OR UPDATE OF is_active, section_id, academic_year, student_id ON cr_assignments
  FOR EACH ROW EXECUTE FUNCTION fn_limit_active_crs();

COMMENT ON TABLE cr_assignments IS
  'Class Representative assignments. Up to academic_settings.max_crs_per_section active CRs '
  'per section per year (trg_limit_active_crs). The student must be enrolled in the section '
  '(trg_validate_cr_assignment). Drives user_roles(cr) and the students.is_cr cache.';
