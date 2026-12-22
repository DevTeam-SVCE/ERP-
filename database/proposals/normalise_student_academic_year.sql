-- =============================================================================
-- PROPOSAL — NOT APPLIED. Not in database/migrations, so the bootstrap never
-- runs it. On approval it is copied to database/migrations/z_0NN_… unchanged.
-- =============================================================================
-- normalise_student_academic_year.sql
--
-- PURPOSE
--   students.academic_year holds free text from the admin student form
--   ("from" and "to" boxes joined by "-"): "2024-2025", "26-27", "26", "555".
--   The standard everywhere else (classes, fee_structures, academic_settings,
--   workflows) is "YYYY-YY", e.g. "2026-27".
--
--   1. Every value changed is first copied to student_academic_year_fixes
--      (library_id, old value, new value, when) so it can be undone:
--        UPDATE students s SET academic_year = f.old_value
--          FROM student_academic_year_fixes f WHERE f.library_id = s.library_id;
--   2. Only values with exactly one reading are changed (same rules as
--      `npm run check:academic-year`):
--        "2024-2025", "2024/2025", "2024/25" → "2024-25"
--        "26-27", "26/27"                    → "2026-27"
--      Anything else ("26", "555", "2026-28", empty) is left alone and
--      listed with a NOTICE for a person to decide.
--   3. A CHECK (academic_year ~ '^20\d{2}-\d{2}$') is added NOT VALID, so it
--      guards new writes without failing on the rows still to be fixed by
--      hand; VALIDATE CONSTRAINT once they are.
--
--   BEFORE APPLYING: the admin student form must send "YYYY-YY" (or the
--   backend normalises academicYear on write), otherwise the CHECK rejects
--   "2024-2025" from the form.
--
-- SAFE TO RERUN  yes (rerun finds nothing to change)
-- =============================================================================

CREATE TABLE IF NOT EXISTS student_academic_year_fixes (
  fix_id      BIGSERIAL    PRIMARY KEY,
  library_id  VARCHAR(50)  NOT NULL REFERENCES students(library_id) ON DELETE CASCADE,
  old_value   VARCHAR(20),
  new_value   VARCHAR(20)  NOT NULL,
  fixed_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

DO $$
DECLARE r RECORD; v_fixed INT := 0;
BEGIN
  FOR r IN
    SELECT library_id, academic_year AS old_value, n AS new_value
      FROM (
        SELECT library_id, academic_year,
               -- nested CASE: casts run only on strings the pattern has checked
               CASE
                 WHEN v ~ '^20\d{2}[-/]20\d{2}$' THEN
                   CASE WHEN right(v, 4)::int = left(v, 4)::int + 1 THEN left(v, 4) || '-' || right(v, 2) END
                 WHEN v ~ '^20\d{2}/\d{2}$' THEN
                   CASE WHEN right(v, 2)::int = (left(v, 4)::int + 1) % 100 THEN left(v, 4) || '-' || right(v, 2) END
                 WHEN v ~ '^\d{2}[-/]\d{2}$' THEN
                   CASE WHEN right(v, 2)::int = (left(v, 2)::int + 1) % 100 THEN '20' || left(v, 2) || '-' || right(v, 2) END
               END AS n
          FROM (SELECT library_id, academic_year, btrim(academic_year) AS v FROM students) s
      ) x
     WHERE n IS NOT NULL AND n IS DISTINCT FROM academic_year
  LOOP
    INSERT INTO student_academic_year_fixes (library_id, old_value, new_value)
    VALUES (r.library_id, r.old_value, r.new_value);
    UPDATE students SET academic_year = r.new_value WHERE library_id = r.library_id;
    v_fixed := v_fixed + 1;
  END LOOP;
  RAISE NOTICE 'academic_year: % student(s) normalised', v_fixed;

  FOR r IN
    SELECT library_id, academic_year FROM students
     WHERE CASE WHEN academic_year ~ '^20\d{2}-\d{2}$'
                THEN right(academic_year, 2)::int <> (left(academic_year, 4)::int + 1) % 100
                ELSE TRUE END
  LOOP
    RAISE NOTICE 'academic_year: decide by hand — student % has %', r.library_id, COALESCE(r.academic_year, '<null>');
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_students_academic_year_format') THEN
    ALTER TABLE students ADD CONSTRAINT chk_students_academic_year_format
      CHECK (academic_year ~ '^20\d{2}-\d{2}$') NOT VALID;
  END IF;
END;
$$;
