-- z_039 — A student's section must belong to the student's department.
--
-- Checked when a student row is inserted, and on UPDATE only when section_id
-- or department_id actually changes, so unrelated updates to older rows
-- (which may still be mismatched) keep working. Existing rows are NOT checked
-- or changed here: see the read-only report of 2026-12-22.
-- Also: a section cannot move to another department while students are in it.
--
-- Error: SQLSTATE ESEC1 → 400 SECTION_DEPARTMENT_MISMATCH (src/utils/dbErrors.js).
-- The backend checks first (studentRepository, transferService) with field
-- details; this trigger covers every other path.
-- Idempotent: CREATE OR REPLACE functions; triggers created only if missing.

CREATE OR REPLACE FUNCTION fn_students_section_department() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_section_dept BIGINT;
  v_section      TEXT;
  v_student_dept TEXT;
BEGIN
  IF NEW.section_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.section_id IS NOT DISTINCT FROM OLD.section_id
     AND NEW.department_id IS NOT DISTINCT FROM OLD.department_id THEN
    RETURN NEW;
  END IF;

  SELECT s.department_id, format('%s "%s" (%s)', s.section_id, s.section_name, d.department_code)
    INTO v_section_dept, v_section
    FROM sections s LEFT JOIN departments d ON d.department_id = s.department_id
   WHERE s.section_id = NEW.section_id;
  IF NOT FOUND THEN
    RETURN NEW;   -- the foreign key reports a missing section
  END IF;

  IF v_section_dept IS DISTINCT FROM NEW.department_id THEN
    SELECT department_code INTO v_student_dept FROM departments WHERE department_id = NEW.department_id;
    RAISE EXCEPTION 'Section % is not a section of the student''s department (%).',
      v_section, COALESCE(v_student_dept, NEW.department_id::text)
      USING ERRCODE = 'ESEC1';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgname = 'trg_students_section_department' AND tgrelid = 'students'::regclass) THEN
    CREATE TRIGGER trg_students_section_department
      BEFORE INSERT OR UPDATE OF section_id, department_id ON students
      FOR EACH ROW EXECUTE FUNCTION fn_students_section_department();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION fn_sections_keep_department() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_n INT;
BEGIN
  IF NEW.department_id IS DISTINCT FROM OLD.department_id THEN
    SELECT COUNT(*) INTO v_n FROM students WHERE section_id = OLD.section_id;
    IF v_n > 0 THEN
      RAISE EXCEPTION 'Section % has % student(s): it cannot move to another department.', OLD.section_id, v_n
        USING ERRCODE = 'ESEC1';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgname = 'trg_sections_keep_department' AND tgrelid = 'sections'::regclass) THEN
    CREATE TRIGGER trg_sections_keep_department
      BEFORE UPDATE OF department_id ON sections
      FOR EACH ROW EXECUTE FUNCTION fn_sections_keep_department();
  END IF;
END $$;
