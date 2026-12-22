\set ON_ERROR_STOP on
BEGIN;
SELECT library_id FROM students WHERE library_id IN ('555555555555','56676') ORDER BY 1 FOR UPDATE;
DO $$
DECLARE r record; n int; total int := 0; ids text[] := ARRAY['555555555555','56676','555555555','5467986'];
BEGIN
  IF (SELECT COUNT(*) FROM students WHERE library_id IN ('555555555555','56676')) <> 2 THEN RAISE EXCEPTION 'expected exactly 2 students'; END IF;
  FOR r IN SELECT c.conrelid::regclass AS tbl, a.attname AS col
             FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
            WHERE c.contype = 'f' AND c.confrelid = 'students'::regclass LOOP
    EXECUTE format('SELECT COUNT(*) FROM %s WHERE %I::text = ANY($1)', r.tbl, r.col) INTO n USING ids;
    IF n > 0 THEN RAISE EXCEPTION 'linked rows in %.%: %', r.tbl, r.col, n; END IF; total := total + 1;
  END LOOP;
  FOR r IN SELECT c.table_name, c.column_name FROM information_schema.columns c
             JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema AND t.table_type = 'BASE TABLE'
            WHERE c.table_schema = 'public' AND c.table_name <> 'students'
              AND c.column_name IN ('student_id','library_id','usn','student_library_id','record_id') LOOP
    EXECUTE format('SELECT COUNT(*) FROM %I WHERE %I::text = ANY($1)', r.table_name, r.column_name) INTO n USING ids;
    IF n > 0 THEN RAISE EXCEPTION 'referenced in %.%: %', r.table_name, r.column_name, n; END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM users WHERE student_id IN ('555555555555','56676')) THEN RAISE EXCEPTION 'login exists'; END IF;
  RAISE NOTICE 'recheck OK: % FK tables and all non-FK columns clean', total;
END $$;
INSERT INTO audit_logs (user_id, action, module, record_id, old_value, new_value)
SELECT NULL, 'STUDENT_DELETED', 'data_cleanup', s.library_id, to_jsonb(s),
       jsonb_build_object('reason', 'Test entry with no linked records and an unreadable academic_year; deletion approved by the project owner 2026-12-22',
                          'database', 'erp_p1_backup', 'backup', 'erp_p1_backup_before_student_delete_20261222_130028.dump')
  FROM students s WHERE s.library_id IN ('555555555555','56676');
DO $$
DECLARE n int;
BEGIN
  DELETE FROM students WHERE library_id IN ('555555555555','56676');
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n <> 2 THEN RAISE EXCEPTION 'deleted % rows, expected 2', n; END IF;
  RAISE NOTICE 'deleted % rows', n;
END $$;
COMMIT;
