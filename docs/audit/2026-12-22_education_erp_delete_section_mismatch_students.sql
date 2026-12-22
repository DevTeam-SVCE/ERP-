\set ON_ERROR_STOP on
-- Approved by the project owner 2026-12-22. Database: education_erp only.
BEGIN;
SELECT library_id FROM students WHERE library_id IN ('24cs100', '24cs123') ORDER BY 1 FOR UPDATE;
DO $$
DECLARE r record; n int; total int := 0;
        lib text[] := ARRAY['24cs100', '24cs123']; ids text[] := ARRAY['24cs100', '24cs123', '1ve24cs133', '1ve24cs122'];
BEGIN
  IF (SELECT COUNT(*) FROM students WHERE library_id = ANY(lib)) <> 2 THEN RAISE EXCEPTION 'expected exactly 2 students'; END IF;
  -- The one expected link: z_038's academic-year undo rows, exactly these.
  IF (SELECT array_agg(fix_id ORDER BY fix_id) FROM student_academic_year_fixes WHERE library_id = ANY(lib)) IS DISTINCT FROM ARRAY[1, 2]::bigint[] THEN
    RAISE EXCEPTION 'student_academic_year_fixes rows differ from the expected fix ids 1, 2';
  END IF;
  FOR r IN SELECT c.conrelid::regclass AS tbl, a.attname AS col
             FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.contype = 'f' AND c.confrelid = 'students'::regclass LOOP
    CONTINUE WHEN r.tbl = 'student_academic_year_fixes'::regclass;
    EXECUTE format('SELECT COUNT(*) FROM %s WHERE %I::text = ANY($1)', r.tbl, r.col) INTO n USING ids;
    IF n > 0 THEN RAISE EXCEPTION 'linked rows in %.%: %', r.tbl, r.col, n; END IF; total := total + 1;
  END LOOP;
  FOR r IN SELECT c.table_name, c.column_name FROM information_schema.columns c
             JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema AND t.table_type = 'BASE TABLE'
            WHERE c.table_schema = 'public' AND c.table_name NOT IN ('students', 'student_academic_year_fixes')
              AND c.column_name IN ('student_id','library_id','usn','student_library_id','record_id') LOOP
    EXECUTE format('SELECT COUNT(*) FROM %I WHERE %I::text = ANY($1)', r.table_name, r.column_name) INTO n USING ids;
    IF n > 0 THEN RAISE EXCEPTION 'referenced in %.%: %', r.table_name, r.column_name, n; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM users WHERE student_id = ANY(lib)) THEN RAISE EXCEPTION 'login exists'; END IF;
  RAISE NOTICE 'recheck OK: % other FK tables and all non-FK columns clean; fix rows as expected', total;
END $$;
INSERT INTO audit_logs (user_id, action, module, record_id, old_value, new_value)
SELECT NULL, 'STUDENT_DELETED', 'data_cleanup', s.library_id,
       to_jsonb(s) || jsonb_build_object('_academic_year_fixes',
         (SELECT jsonb_agg(to_jsonb(f) ORDER BY f.fix_id) FROM student_academic_year_fixes f WHERE f.library_id = s.library_id)),
       jsonb_build_object('reason', 'Test entry whose section belonged to another department, no other linked records; deletion approved by the project owner 2026-12-22',
                          'database', 'education_erp', 'backup', 'education_erp_before_student_delete_20261222_194315.dump')
  FROM students s WHERE s.library_id IN ('24cs100', '24cs123');
DO $$
DECLARE n int;
BEGIN
  DELETE FROM student_academic_year_fixes WHERE library_id IN ('24cs100', '24cs123');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'deleted % fix rows, expected 2', n; END IF;
  DELETE FROM students WHERE library_id IN ('24cs100', '24cs123');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'deleted % students, expected 2', n; END IF;
  RAISE NOTICE 'deleted % students and their fix rows', n;
END $$;
SELECT audit_id, record_id FROM audit_logs WHERE action = 'STUDENT_DELETED' AND new_value->>'database' = 'education_erp' AND record_id IN ('24cs100', '24cs123') ORDER BY audit_id;
COMMIT;
