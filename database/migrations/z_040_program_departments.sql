-- z_040 — Which departments offer which program, and each program's length.
--
-- Until now programs.department_id was the only link, and all four programs
-- were seeded under CSE as placeholders (see z_013 note 4), although BE and
-- MTECH are offered by several departments.
--
--   • program_departments (program_id, department_id): the departments that
--     offer a program. Created EMPTY here: the pairs are filled separately,
--     once the project owner has approved them.
--   • programs.total_semesters: BE 8, MTECH 4, MCA 4, MBA 4 (owner-approved
--     2026-12-22). Set only where still empty, so later admin edits stay.
--   • A student's program must be offered in the student's department,
--     checked on INSERT and when program_id / department_id changes. A program
--     with no rows in program_departments yet is not checked (the rule starts
--     for a program once its pairs exist), so nothing changes before the fill.
--   • A pair still used by students cannot be removed.
--
-- programs.department_id stays (owning department) and is no longer used to
-- decide where a program is offered once the program has pairs.
-- Error: SQLSTATE EPRG1 → 400 PROGRAM_NOT_IN_DEPARTMENT (src/utils/dbErrors.js).
-- Idempotent.

CREATE TABLE IF NOT EXISTS program_departments (
  program_id    BIGINT      NOT NULL REFERENCES programs(program_id)       ON DELETE RESTRICT,
  department_id BIGINT      NOT NULL REFERENCES departments(department_id) ON DELETE RESTRICT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (program_id, department_id)
);
CREATE INDEX IF NOT EXISTS idx_program_departments_department ON program_departments (department_id);

ALTER TABLE programs ADD COLUMN IF NOT EXISTS total_semesters SMALLINT;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'chk_programs_total_semesters' AND conrelid = 'programs'::regclass) THEN
    ALTER TABLE programs ADD CONSTRAINT chk_programs_total_semesters
      CHECK (total_semesters IS NULL OR total_semesters BETWEEN 1 AND 12);
  END IF;
END $$;

UPDATE programs p SET total_semesters = v.n, updated_at = NOW()
  FROM (VALUES ('BE', 8), ('MTECH', 4), ('MCA', 4), ('MBA', 4)) AS v(code, n)
 WHERE upper(p.program_code) = v.code AND p.total_semesters IS NULL;

-- TRUE when the program may be taken in the department.
CREATE OR REPLACE FUNCTION fn_program_offered_in(p_program BIGINT, p_department BIGINT) RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT NOT EXISTS (SELECT 1 FROM program_departments WHERE program_id = p_program)
      OR EXISTS (SELECT 1 FROM program_departments WHERE program_id = p_program AND department_id = p_department);
$$;

CREATE OR REPLACE FUNCTION fn_students_program_department() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_program TEXT;
  v_dept    TEXT;
BEGIN
  IF NEW.program_id IS NULL OR NEW.department_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.program_id IS NOT DISTINCT FROM OLD.program_id
     AND NEW.department_id IS NOT DISTINCT FROM OLD.department_id THEN
    RETURN NEW;
  END IF;
  IF NOT fn_program_offered_in(NEW.program_id, NEW.department_id) THEN
    SELECT program_code INTO v_program FROM programs WHERE program_id = NEW.program_id;
    SELECT department_code INTO v_dept FROM departments WHERE department_id = NEW.department_id;
    RAISE EXCEPTION 'Program % is not offered by department %.',
      COALESCE(v_program, NEW.program_id::text), COALESCE(v_dept, NEW.department_id::text)
      USING ERRCODE = 'EPRG1';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgname = 'trg_students_program_department' AND tgrelid = 'students'::regclass) THEN
    CREATE TRIGGER trg_students_program_department
      BEFORE INSERT OR UPDATE OF program_id, department_id ON students
      FOR EACH ROW EXECUTE FUNCTION fn_students_program_department();
  END IF;
END $$;

-- A pair that students use cannot be removed or changed.
CREATE OR REPLACE FUNCTION fn_program_departments_in_use() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
DECLARE
  v_n INT;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.program_id = OLD.program_id AND NEW.department_id = OLD.department_id THEN
    RETURN NEW;
  END IF;
  SELECT COUNT(*) INTO v_n FROM students WHERE program_id = OLD.program_id AND department_id = OLD.department_id;
  IF v_n > 0 THEN
    RAISE EXCEPTION 'Program % in department % has % student(s): the pair cannot be removed.',
      OLD.program_id, OLD.department_id, v_n USING ERRCODE = 'EPRG1';
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgname = 'trg_program_departments_in_use' AND tgrelid = 'program_departments'::regclass) THEN
    CREATE TRIGGER trg_program_departments_in_use
      BEFORE UPDATE OR DELETE ON program_departments
      FOR EACH ROW EXECUTE FUNCTION fn_program_departments_in_use();
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                  WHERE tgname = 'trg_set_updated_at' AND tgrelid = 'program_departments'::regclass) THEN
    CREATE TRIGGER trg_set_updated_at
      BEFORE UPDATE ON program_departments
      FOR EACH ROW EXECUTE FUNCTION fn_set_updated_at();
  END IF;
END $$;
