#!/usr/bin/env node
/**
 * Regenerates database/ER_DIAGRAM_SCHEMA.md from the live catalog of a
 * database the backend has bootstrapped. Nothing is recalled from memory:
 * every table, column, FK, unique index and view comes from pg_catalog /
 * information_schema.
 *
 *   node database/tools/generate_er_schema.js <database> [output.md]
 *
 * Connection: PGHOST / PGPORT / PGUSER / PGPASSWORD (defaults localhost /
 * 5432 / postgres). Requires the backend's node_modules (pg).
 */

const fs = require('node:fs');
const path = require('node:path');
const { Client } = require(path.resolve(__dirname, '..', '..', 'unified_backend', 'node_modules', 'pg'));

const DB = process.argv[2];
const OUT = process.argv[3] || path.resolve(__dirname, '..', 'ER_DIAGRAM_SCHEMA.md');
if (!DB) {
  console.error('usage: node database/tools/generate_er_schema.js <database> [output.md]');
  process.exit(2);
}

// Functional areas for section D (every base table must be listed).
const AREAS = [
  ['Identity, logins and roles', ['users', 'roles', 'user_roles', 'user_role_history', 'refresh_tokens',
    'login_attempts', 'settings', 'notifications', 'audit_logs', 'schema_backfills']],
  ['Organisation', ['departments', 'programs', 'semesters', 'sections', 'academic_settings']],
  ['People', ['faculty', 'faculty_documents', 'non_teaching_staff', 'staff_departments', 'students',
    'parents', 'student_parents', 'student_transfers']],
  ['Role assignments (drive user_roles)', ['cr_assignments', 'class_teacher_assignments', 'mentor_assignments',
    'coordinator_assignments']],
  ['Teaching', ['subjects', 'faculty_subjects', 'classes', 'timetable']],
  ['Attendance and IA (per period, approval workflow)', ['attendance', 'ia_marks', 'assignments',
    'assignment_submissions', 'ia_submission_status', 'section_workflows', 'class_workflows',
    'academic_workflow_history', 'attendance_final_summary']],
  ['Mentoring', ['mentor_meetings', 'mentor_activities', 'student_risk_records']],
  ['Student activities', ['activities', 'achievements']],
  ['Laboratories', ['laboratories', 'lab_bookings', 'lab_staff_assignments', 'lab_equipment',
    'lab_issue_reports', 'lab_maintenance_logs', 'lab_consumables', 'lab_consumable_requests']],
  ['Fees ledger', ['fee_heads', 'fee_structures', 'student_fee_demands', 'fee_payments',
    'fee_payment_allocations', 'fee_receipts', 'fee_refunds', 'fee_adjustments', 'payment_gateway_events']],
  ['Exam results (written by the exam module only)', ['exam_results']],
  ['Placements', ['placement_drives', 'placements']],
  ['Admissions', ['admission_applications', 'admission_intake']],
  ['Requests and approvals', ['request_types', 'request_routes', 'requests', 'request_approvals']],
  ['Announcements and tasks', ['announcements', 'administrative_tasks']],
  ['Meetings', ['meetings', 'meeting_participants', 'meeting_approvals', 'meeting_notifications',
    'meeting_documents', 'meeting_minutes', 'meeting_action_items']],
  ['Personal schedules', ['schedules']],
];

// Columns kept for compatibility only (Phase 1B decisions D1, D2, D6).
const DEPRECATED = [
  ['faculty', 'password_hash', 'D1 — never read; logins use users.password_hash. A write is moved into users and the column is cleared by trg_faculty_credentials_to_users.'],
  ['parents', 'password_hash', 'Always NULL (trg_parents_no_password). A parent logs in through users (parents.user_id).'],
  ['faculty', 'is_hod', 'D2 — read-only cache of user_roles(hod). Written only by triggers; a direct write fails with EPR03.'],
  ['faculty', 'coordinator_roles', 'D2 — read-only cache of active *_coordinator user_roles (comma-joined, upper case).'],
  ['students', 'is_cr', 'D2 — read-only cache of active cr_assignments → user_roles(cr).'],
  ['classes', 'class_teacher_id', 'D2 — read-only cache of class_teacher_assignments → user_roles(class_teacher).'],
  ['departments', 'hod_faculty_id', 'D2 — read-only cache of user_roles(hod, department).'],
  ['ia_marks', 'average', 'D6 — legacy generated column; not used for CIE. CIE comes from v_cie_marks / academic_settings.'],
  ['ia_marks', 'ia3', 'D6 — not used (ia_tests_counted = 2). Never required, never divided by 3.'],
  ['users', 'role_id', 'Legacy single role. user_roles is authoritative; admin / super_admin values are mirrored into user_roles.'],
];

const VIEW_NOTES = {
  'public.v_student_attendance_summary': 'Per student per class attendance counts and percentage',
  'public.v_ia_marks_summary': 'Per student per class IA marks with submission workflow status',
  'public.v_department_headcount': 'Per department faculty and student counts by status',
  'public.v_placement_summary': 'Per department per year placement statistics',
  'public.v_department_performance_summary': 'Per department per year attendance and IA averages',
  'public.v_fee_collection_summary': 'Per program per year billed vs collected fees',
  'public.v_admission_summary': 'Per program per year application funnel counts',
  'public.v_mentor_student_summary': 'Per mentor active mentee, risk and meeting counts',
  'public.v_hod_department_summary': 'Composite per-department HOD dashboard summary',
  'public.v_attendance_period_summary': 'Per student per class: periods conducted / attended / % (live, per period)',
  'public.v_cie_marks': 'Per student per class CIE from academic_settings (IA /50 → /25, assignments /50 → /25)',
  'public.ia_workflow_history': 'academic_workflow_history rows of kind IA',
  'public.attendance_workflow_history': 'academic_workflow_history rows of kind ATTENDANCE',
  'public.v_student_fee_dues': 'Per demand balance, clearance group and is_overdue (computed at query time)',
  'public.v_user_labs': 'Labs a login may act on (technician assignment or faculty in-charge)',
  'public.v_md_admission_intake': 'MD: sanctioned vs filled seats per program / branch / quota (totals only)',
  'public.v_md_dashboard_summary': 'MD: per-year totals for admissions, fees, results, placements (no personal data)',
  'exam_feed.v_rules': 'Eligibility rules per academic year',
  'exam_feed.v_students': 'Student identity for the exam module (library_id = admission_no, usn)',
  'exam_feed.v_final_ia_marks': 'HOD-approved IA / CIE only',
  'exam_feed.v_attendance_summary': 'Finalised (HOD-approved) attendance only',
  'exam_feed.v_fee_clearance': 'Balances by clearance group per student and year',
  'exam_feed.v_exam_eligibility': 'Eligible / Condonation / Not Eligible / Marks pending with reasons',
};

const md = (s) => String(s).replace(/\|/g, '\\|');

async function main() {
  const c = new Client({
    database: DB,
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || 'postgres',
    password: process.env.PGPASSWORD,
  });
  await c.connect();
  const q = async (text, params) => (await c.query(text, params)).rows;

  const tables = (await q(`SELECT table_name FROM information_schema.tables
                            WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`)).map((r) => r.table_name);
  const cols = await q(`
    SELECT c.table_name, c.column_name, c.ordinal_position, c.is_nullable, c.column_default, c.is_generated,
           c.generation_expression, format_type(a.atttypid, a.atttypmod) AS type,
           EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = a.attrelid AND i.indisprimary AND a.attnum = ANY (i.indkey)) AS pk
      FROM information_schema.columns c
      JOIN pg_attribute a ON a.attrelid = ('public.' || quote_ident(c.table_name))::regclass AND a.attname = c.column_name
     WHERE c.table_schema = 'public' AND c.table_name = ANY ($1)
     ORDER BY c.table_name, c.ordinal_position`, [tables]);
  const fks = await q(`
    SELECT cl.relname AS src, con.conname,
           (SELECT string_agg(a.attname, ', ' ORDER BY k.ord) FROM unnest(con.conkey) WITH ORDINALITY k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum) AS src_cols,
           rcl.relname AS dst,
           (SELECT string_agg(a.attname, ', ' ORDER BY k.ord) FROM unnest(con.confkey) WITH ORDINALITY k(attnum, ord)
              JOIN pg_attribute a ON a.attrelid = con.confrelid AND a.attnum = k.attnum) AS dst_cols,
           CASE con.confdeltype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE'
                                WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS on_delete,
           CASE con.confupdtype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE'
                                WHEN 'n' THEN 'SET NULL' WHEN 'd' THEN 'SET DEFAULT' END AS on_update
      FROM pg_constraint con
      JOIN pg_class cl  ON cl.oid = con.conrelid
      JOIN pg_class rcl ON rcl.oid = con.confrelid
      JOIN pg_namespace n ON n.oid = cl.relnamespace
     WHERE con.contype = 'f' AND n.nspname = 'public'
     ORDER BY cl.relname, con.conname`);
  const uniques = await q(`
    SELECT t.relname AS tbl, i.relname AS idx, pg_get_indexdef(i.oid) AS def
      FROM pg_index x
      JOIN pg_class i ON i.oid = x.indexrelid
      JOIN pg_class t ON t.oid = x.indrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public' AND x.indisunique AND NOT x.indisprimary AND t.relkind = 'r'
     ORDER BY t.relname, i.relname`);
  const views = await q(`SELECT table_schema || '.' || table_name AS v FROM information_schema.views
                          WHERE table_schema IN ('public', 'exam_feed') ORDER BY table_schema DESC, table_name`);
  const roles = await q('SELECT role_name, exclusivity FROM roles ORDER BY role_id');
  await c.end();

  const known = new Set(AREAS.flatMap(([, t]) => t));
  const unmapped = tables.filter((t) => !known.has(t));
  if (unmapped.length) throw new Error(`add these tables to AREAS: ${unmapped.join(', ')}`);

  const L = [];
  const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
  L.push('# SVCE Unified ERP — ER Diagram Schema Extraction', '');
  L.push('This file contains the complete, catalog-verified schema of the bootstrapped database. It is the single source of truth for generating the Entity Relationship diagram (e.g., Mermaid erDiagram).', '');
  L.push(`Generated by \`database/tools/generate_er_schema.js\` from database \`${DB}\` on ${now} UTC  |  Tables: ${tables.length}  |  Views: ${views.length} (${views.filter((v) => v.v.startsWith('public.')).length} public + ${views.filter((v) => v.v.startsWith('exam_feed.')).length} exam_feed)  |  Foreign keys: ${fks.length}  |  Unique indexes (non-PK): ${uniques.length}  |  Roles: ${roles.length}`, '');

  L.push('## A. Complete Table Inventory (all columns, exact types, nullability, defaults, PK)', '');
  const depKey = new Map(DEPRECATED.map(([t, col, why]) => [`${t}.${col}`, why]));
  for (const t of tables) {
    L.push(`### \`${t}\``, '', '| Column | Type | Null | Default | PK |', '|---|---|---|---|---|');
    for (const col of cols.filter((x) => x.table_name === t)) {
      let def = col.column_default || '';
      if (/^nextval\(/.test(def)) def = 'autoincrement (sequence)';
      if (col.is_generated === 'ALWAYS') def = `GENERATED: ${col.generation_expression}`;
      const dep = depKey.has(`${t}.${col.column_name}`) ? ' **(deprecated — see H)**' : '';
      L.push(`| \`${col.column_name}\`${dep} | ${md(col.type)} | ${col.is_nullable === 'YES' ? 'YES' : 'NO'} | ${md(def)} | ${col.pk ? 'PK' : ''} |`);
    }
    L.push('');
  }

  L.push('## B. All Foreign Key Relationships', '', '| Source table | Source column(s) | → Target table | Target column(s) | ON DELETE | ON UPDATE | Constraint |', '|---|---|---|---|---|---|---|');
  for (const f of fks) {
    L.push(`| \`${f.src}\` | ${f.src_cols} | \`${f.dst}\` | ${f.dst_cols} | ${f.on_delete} | ${f.on_update} | \`${f.conname}\` |`);
  }
  L.push('');

  L.push('## C. Unique Constraints and Unique Indexes (excluding primary keys)', '', '| Table | Index | Definition |', '|---|---|---|');
  for (const u of uniques) L.push(`| \`${u.tbl}\` | \`${u.idx}\` | \`${md(u.def)}\` |`);
  L.push('');

  L.push('## D. Relationship Mapping by Functional Area', 'Each entry reads: source table.column → target table (column).', '');
  for (const [area, ts] of AREAS) {
    L.push(`### ${area}`);
    const rows = fks.filter((f) => ts.includes(f.src));
    if (!rows.length) L.push('- (no foreign keys declared in this area)');
    for (const f of rows) L.push(`- \`${f.src}\`.${f.src_cols} → \`${f.dst}\` (${f.dst_cols}) — ON DELETE ${f.on_delete}`);
    L.push('');
  }

  const linked = new Set(fks.flatMap((f) => [f.src, f.dst]));
  L.push('## E. Tables Without Declared Foreign Keys', '');
  for (const t of tables.filter((x) => !linked.has(x))) L.push(`- \`${t}\``);
  L.push('', '`schedules.user_id` is a plain VARCHAR (employee_id or admin username) with no foreign key — a documented limitation.', '');

  L.push('## F. Views (read-only, not entities in the ER diagram)', '');
  for (const { v } of views) L.push(`- \`${v}\` — ${VIEW_NOTES[v] || ''}`);
  L.push('', 'Views enforce no access control; the backend scopes rows per role. The `exam_feed` schema is the read-only interface for the exam module (role `exam_reader` when the server allows creating it).', '');

  L.push('## G. Roles', '', '| Role | Exclusivity |', '|---|---|');
  for (const r of roles) L.push(`| \`${r.role_name}\` | ${r.exclusivity || 'none'} |`);
  L.push('', '`college` = one active holder; `department` = one per department; `section_year` = one per section and academic year.', '');

  L.push('## H. Deprecated Columns (kept for compatibility)', '', '| Column | Status |', '|---|---|');
  for (const [t, col, why] of DEPRECATED) L.push(`| \`${t}.${col}\` | ${why} |`);
  L.push('');

  L.push('## I. Extraction Method', 'Generated from `information_schema.tables/columns/views`, `pg_attribute`, `pg_constraint`, `pg_index` and `pg_get_indexdef`. Nothing is recalled from memory or earlier drafts. Re-run the generator after any migration.', '');

  fs.writeFileSync(OUT, L.join('\n'), 'utf8');
  console.log(`wrote ${OUT}: ${tables.length} tables, ${views.length} views, ${fks.length} FKs, ${uniques.length} unique indexes`);
}

main().catch((err) => { console.error(err.message); process.exit(1); });
