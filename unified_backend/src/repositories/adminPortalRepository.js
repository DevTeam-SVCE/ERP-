/**
 * Admin portal queries (Phase 3 step 13; docs/api/admin.md).
 * Never selects password hashes, tokens or payment details.
 */

const { query } = require('../config/db');

const COLLEGE_ROLES = ['md', 'principal', 'dean'];
const COORDINATOR_ROLES = ['exam_coordinator', 'placement_coordinator', 'timetable_coordinator', 'cultural_coordinator'];

// ── accounts ─────────────────────────────────────────────────────────────────

const ACCOUNT_KIND = `CASE WHEN u.faculty_id IS NOT NULL THEN 'faculty' WHEN u.student_id IS NOT NULL THEN 'student'
                          WHEN u.staff_id IS NOT NULL THEN 'staff' WHEN p.parent_id IS NOT NULL THEN 'parent' ELSE 'officer' END`;
const ACCOUNT_SELECT = `
  SELECT u.user_id, u.username, u.email, u.status, u.must_change_password, u.temp_password_expires_at, u.last_login,
         u.created_at, ${ACCOUNT_KIND} AS kind,
         COALESCE(f.name, s.name, st.name, p.name) AS person_name,
         u.faculty_id, u.student_id, u.staff_id, p.parent_id,
         (SELECT COALESCE(array_agg(DISTINCT r.role_name ORDER BY r.role_name), '{}') FROM user_roles ur
            JOIN roles r ON r.role_id = ur.role_id WHERE ur.user_id = u.user_id AND ur.is_active) AS roles
    FROM users u
    LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
    LEFT JOIN students s ON s.library_id = u.student_id
    LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
    LEFT JOIN parents p ON p.user_id = u.user_id`;

async function accounts({ kind, status, search, role, page, pageSize }) {
  const { rows } = await query(
    `SELECT a.*, COUNT(*) OVER () AS total FROM (${ACCOUNT_SELECT}) a
      WHERE ($1::text IS NULL OR a.kind = $1) AND ($2::text IS NULL OR a.status = $2)
        AND ($3::text IS NULL OR a.username ILIKE '%' || $3 || '%' OR a.email ILIKE '%' || $3 || '%'
             OR a.person_name ILIKE '%' || $3 || '%' OR a.student_id ILIKE '%' || $3 || '%')
        AND ($4::text IS NULL OR $4 = ANY(a.roles))
      ORDER BY a.username LIMIT $5 OFFSET $6`,
    [kind || null, status || null, search || null, role || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function account(db, userId, { lock = false } = {}) {
  const { rows } = await db.query(`${ACCOUNT_SELECT} WHERE u.user_id = $1 ${lock ? 'FOR UPDATE OF u' : ''}`, [userId]);
  return rows[0] || null;
}

async function person(db, kind, id) {
  const sql = {
    faculty: `SELECT faculty_id AS id, name, email, username, (SELECT user_id FROM users WHERE faculty_id = $1) AS user_id
                FROM faculty WHERE faculty_id = $1`,
    student: `SELECT library_id AS id, name, email, usn, (SELECT user_id FROM users WHERE student_id = $1) AS user_id
                FROM students WHERE library_id = $1`,
    staff: `SELECT staff_id AS id, name, email, employee_id, (SELECT user_id FROM users WHERE staff_id = $1) AS user_id
              FROM non_teaching_staff WHERE staff_id = $1`,
    parent: 'SELECT parent_id AS id, name, email, phone, user_id FROM parents WHERE parent_id = $1',
  }[kind];
  const { rows } = await db.query(sql, [id]);
  return rows[0] || null;
}

async function usernameOrEmailTaken(db, username, email, exceptUserId = null) {
  const { rows } = await db.query(
    `SELECT username = $1 AS username, lower(email) = lower($2) AS email FROM users
      WHERE (username = $1::text OR lower(email) = lower($2::text)) AND ($3::bigint IS NULL OR user_id <> $3)`,
    [username || null, email || null, exceptUserId],
  );
  return { username: rows.some((r) => r.username === true), email: rows.some((r) => r.email === true) };
}

async function insertUser(db, { username, email, hash, faculty = null, student = null, staff = null, expiresHours }) {
  const { rows } = await db.query(
    `INSERT INTO users (username, email, password_hash, faculty_id, student_id, staff_id, status,
                        must_change_password, temp_password_expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'active', TRUE, NOW() + make_interval(hours => $7::int))
     RETURNING user_id`,
    [username, email, hash, faculty, student, staff, expiresHours],
  );
  return Number(rows[0].user_id);
}

async function ensureFacultyUser(db, facultyId) {
  const { rows } = await db.query('SELECT fn_faculty_ensure_user($1, NULL) AS user_id', [facultyId]);
  return Number(rows[0].user_id);
}

async function linkParentUser(db, parentId, userId) {
  await db.query('UPDATE parents SET user_id = $2, updated_at = NOW() WHERE parent_id = $1', [parentId, userId]);
}

async function setTempPassword(db, userId, hash, expiresHours) {
  await db.query(
    `UPDATE users SET password_hash = $2, must_change_password = TRUE,
                      temp_password_expires_at = NOW() + make_interval(hours => $3::int), updated_at = NOW()
      WHERE user_id = $1`,
    [userId, hash, expiresHours],
  );
}

async function setAccountStatus(db, userId, status) {
  await db.query('UPDATE users SET status = $2, updated_at = NOW() WHERE user_id = $1', [userId, status]);
}

async function updateAccount(db, userId, { username, email }) {
  await db.query(
    `UPDATE users SET username = COALESCE($2, username), email = COALESCE($3, email), updated_at = NOW() WHERE user_id = $1`,
    [userId, username || null, email || null],
  );
}

async function revokeSessions(db, userId, reason) {
  await db.query(
    `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW(), revoked_reason = $2
      WHERE user_id = $1 AND revoked = FALSE`,
    [userId, reason],
  );
}

// ── roles ────────────────────────────────────────────────────────────────────

async function roleAssignments({ role, departmentId }) {
  const { rows } = await query(
    `SELECT ur.user_role_id, r.role_name, ur.user_id, u.username, COALESCE(f.name, st.name, p.name, s.name) AS person_name,
            ur.scope_department_id, d.department_code, ur.scope_section_id, ur.scope_academic_year, ur.assigned_at
       FROM user_roles ur
       JOIN roles r ON r.role_id = ur.role_id
       JOIN users u ON u.user_id = ur.user_id
       LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
       LEFT JOIN students s ON s.library_id = u.student_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN parents p ON p.user_id = u.user_id
       LEFT JOIN departments d ON d.department_id = ur.scope_department_id
      WHERE ur.is_active AND ($1::text IS NULL OR r.role_name = $1)
        AND ($2::bigint IS NULL OR ur.scope_department_id = $2)
        AND r.role_name NOT IN ('student', 'parent')
      ORDER BY r.role_name, d.department_code NULLS FIRST, u.username
      LIMIT 2000`,
    [role || null, departmentId || null],
  );
  return rows;
}

async function activeHolders(db, roleName, departmentId = null) {
  const { rows } = await db.query(
    `SELECT ur.user_id, ur.scope_department_id FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
      WHERE r.role_name = $1 AND ur.is_active AND ($2::bigint IS NULL OR ur.scope_department_id = $2)
      FOR UPDATE OF ur`,
    [roleName, departmentId],
  );
  return rows.map((r) => ({ userId: Number(r.user_id), departmentId: r.scope_department_id == null ? null : Number(r.scope_department_id) }));
}

async function setRole(db, userId, roleName, departmentId, active, notes = null) {
  await db.query('SELECT fn_set_user_role($1, $2, $3, NULL, NULL, $4, $5)', [userId, roleName, departmentId, active, notes]);
}

async function userHasRole(db, userId, roleName, departmentId = null) {
  const { rows } = await db.query(
    `SELECT 1 FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id
      WHERE ur.user_id = $1 AND r.role_name = $2 AND ur.is_active
        AND COALESCE(ur.scope_department_id, 0) = COALESCE($3::bigint, 0)`,
    [userId, roleName, departmentId],
  );
  return rows.length > 0;
}

async function departmentRow(db, departmentId) {
  const { rows } = await db.query('SELECT department_id, department_code, department_name FROM departments WHERE department_id = $1', [departmentId]);
  return rows[0] || null;
}

async function facultyWithUser(db, facultyId) {
  const { rows } = await db.query(
    `SELECT f.faculty_id, f.name, f.department_id, f.status, u.user_id, u.status AS user_status
       FROM faculty f LEFT JOIN users u ON u.faculty_id = f.faculty_id WHERE f.faculty_id = $1`,
    [facultyId],
  );
  return rows[0] || null;
}

async function setCoordinator(db, facultyId, roleName, departmentId, active) {
  if (active) {
    await db.query(
      `INSERT INTO coordinator_assignments (faculty_id, role_id, department_id, assigned_date)
       SELECT $1, role_id, $3, CURRENT_DATE FROM roles WHERE role_name = $2
       ON CONFLICT (faculty_id, role_id, department_id) DO NOTHING`,
      [facultyId, roleName, departmentId],
    );
  } else {
    await db.query(
      `DELETE FROM coordinator_assignments ca USING roles r
        WHERE r.role_id = ca.role_id AND ca.faculty_id = $1 AND r.role_name = $2 AND ca.department_id = $3`,
      [facultyId, roleName, departmentId],
    );
  }
  await db.query(
    'SELECT fn_sync_coordinator_role($1, (SELECT role_id FROM roles WHERE role_name = $2), $3)',
    [facultyId, roleName, departmentId],
  );
}

async function activeSuperAdmins(db) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS n FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id JOIN users u ON u.user_id = ur.user_id
      WHERE r.role_name = 'super_admin' AND ur.is_active AND u.status = 'active'`,
  );
  return rows[0].n;
}

// ── parents ──────────────────────────────────────────────────────────────────

async function parents({ search, page, pageSize }) {
  const { rows } = await query(
    `SELECT p.parent_id, p.name, p.email, p.phone, p.status, p.user_id,
            COALESCE((SELECT json_agg(json_build_object('studentId', sp.student_id, 'name', s.name, 'usn', s.usn,
                                                        'relationship', sp.relationship, 'isPrimary', sp.is_primary)
                                      ORDER BY sp.student_id)
                        FROM student_parents sp JOIN students s ON s.library_id = sp.student_id
                       WHERE sp.parent_id = p.parent_id), '[]') AS children,
            COUNT(*) OVER () AS total
       FROM parents p
      WHERE $1::text IS NULL OR p.name ILIKE '%' || $1 || '%' OR p.phone ILIKE '%' || $1 || '%' OR p.email ILIKE '%' || $1 || '%'
         OR EXISTS (SELECT 1 FROM student_parents sp WHERE sp.parent_id = p.parent_id AND sp.student_id = $1)
      ORDER BY p.name, p.parent_id LIMIT $2 OFFSET $3`,
    [search || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function parentByPhone(db, phoneDigits) {
  const { rows } = await db.query(
    "SELECT parent_id FROM parents WHERE right(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g'), 10) = $1", [phoneDigits],
  );
  return rows[0] ? Number(rows[0].parent_id) : null;
}

/** Existing parents by the last 10 digits of their phone (lowest id wins, as parentByPhone). */
async function parentsByPhones(db, phones) {
  if (!phones.length) return new Map();
  const { rows } = await db.query(
    `SELECT DISTINCT ON (k) k, parent_id, name FROM (
       SELECT right(regexp_replace(COALESCE(phone, ''), '\\D', '', 'g'), 10) AS k, parent_id, name FROM parents) p
      WHERE k = ANY($1::text[]) ORDER BY k, parent_id`,
    [phones],
  );
  return new Map(rows.map((r) => [r.k, { parentId: Number(r.parent_id), name: r.name }]));
}

async function insertParent(db, { name, email, phone }) {
  const { rows } = await db.query(
    "INSERT INTO parents (name, email, phone, status) VALUES ($1, $2, $3, 'active') RETURNING parent_id",
    [name, email || null, phone || null],
  );
  return Number(rows[0].parent_id);
}

async function updateParent(db, parentId, { name, email, phone, status }) {
  const { rows } = await db.query(
    `UPDATE parents SET name = COALESCE($2, name), email = CASE WHEN $3::boolean THEN $4 ELSE email END,
                        phone = COALESCE($5, phone), status = COALESCE($6, status), updated_at = NOW()
      WHERE parent_id = $1 RETURNING parent_id, user_id, status`,
    [parentId, name || null, email !== undefined, email || null, phone || null, status || null],
  );
  return rows[0] || null;
}

async function setChildren(db, parentId, children) {
  const ids = children.map((c) => c.studentId);
  const { rows: removed } = await db.query(
    'DELETE FROM student_parents WHERE parent_id = $1 AND NOT (student_id = ANY($2::text[])) RETURNING student_id', [parentId, ids],
  );
  for (const c of children) {
    // eslint-disable-next-line no-await-in-loop
    await db.query(
      `INSERT INTO student_parents (student_id, parent_id, relationship, is_primary) VALUES ($1, $2, COALESCE($3, 'Guardian'), $4)
       ON CONFLICT (student_id, parent_id) DO UPDATE SET relationship = EXCLUDED.relationship, is_primary = EXCLUDED.is_primary`,
      [c.studentId, parentId, c.relationship || null, !!c.isPrimary],
    );
  }
  return removed.map((r) => r.student_id);
}

async function existingStudents(db, ids) {
  const { rows } = await db.query('SELECT library_id FROM students WHERE library_id = ANY($1::text[])', [ids]);
  return new Set(rows.map((r) => r.library_id));
}

// ── labs ─────────────────────────────────────────────────────────────────────

async function labs() {
  const { rows } = await query(
    `SELECT l.lab_id, l.lab_name, l.lab_code, l.department_id, d.department_code, l.capacity, l.location, l.is_active,
            l.faculty_incharge_id, f.name AS incharge,
            COALESCE((SELECT json_agg(json_build_object('staffId', st.staff_id, 'name', st.name) ORDER BY st.name)
                        FROM lab_staff_assignments a JOIN non_teaching_staff st ON st.staff_id = a.staff_id
                       WHERE a.lab_id = l.lab_id AND a.is_active), '[]') AS technicians
       FROM laboratories l
       LEFT JOIN departments d ON d.department_id = l.department_id
       LEFT JOIN faculty f ON f.faculty_id = l.faculty_incharge_id
      ORDER BY d.department_code, l.lab_code NULLS LAST, l.lab_name`,
  );
  return rows;
}

async function insertLab(db, b) {
  const { rows } = await db.query(
    `INSERT INTO laboratories (lab_name, lab_code, department_id, capacity, location, faculty_incharge_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING lab_id`,
    [b.labName, b.labCode || null, b.departmentId, b.capacity ?? null, b.location || null, b.facultyInchargeId ?? null],
  );
  return Number(rows[0].lab_id);
}

async function updateLab(db, labId, b) {
  const sets = [];
  const params = [labId];
  const map = { labName: 'lab_name', labCode: 'lab_code', departmentId: 'department_id', capacity: 'capacity',
    location: 'location', facultyInchargeId: 'faculty_incharge_id', isActive: 'is_active' };
  for (const [k, col] of Object.entries(map)) {
    if (b[k] !== undefined) { params.push(b[k]); sets.push(`${col} = $${params.length}`); }
  }
  if (!sets.length) return null;
  const { rows } = await db.query(`UPDATE laboratories SET ${sets.join(', ')}, updated_at = NOW() WHERE lab_id = $1 RETURNING lab_id`, params);
  return rows[0] || null;
}

async function lab(db, labId) {
  const { rows } = await db.query('SELECT lab_id, department_id, faculty_incharge_id FROM laboratories WHERE lab_id = $1 FOR UPDATE', [labId]);
  return rows[0] || null;
}

async function setLabStaff(db, labId, staffIds, userId) {
  const { rows: ended } = await db.query(
    `UPDATE lab_staff_assignments SET is_active = FALSE, end_date = CURRENT_DATE, updated_at = NOW()
      WHERE lab_id = $1 AND is_active AND NOT (staff_id = ANY($2::bigint[])) RETURNING staff_id`,
    [labId, staffIds],
  );
  const { rows: added } = await db.query(
    `INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active, start_date, assigned_by_user_id)
     SELECT $1, s, TRUE, CURRENT_DATE, $3 FROM unnest($2::bigint[]) s
      WHERE NOT EXISTS (SELECT 1 FROM lab_staff_assignments a WHERE a.lab_id = $1 AND a.staff_id = s AND a.is_active)
     RETURNING staff_id`,
    [labId, staffIds, userId],
  );
  return { added: added.map((r) => Number(r.staff_id)), removed: ended.map((r) => Number(r.staff_id)) };
}

async function staffExisting(db, ids) {
  const { rows } = await db.query('SELECT staff_id FROM non_teaching_staff WHERE staff_id = ANY($1::bigint[])', [ids]);
  return new Set(rows.map((r) => Number(r.staff_id)));
}

// ── academic settings ────────────────────────────────────────────────────────

const SETTINGS_COLUMNS = {
  currentSemesterType: 'current_semester_type', minAttendancePercent: 'min_attendance_percent',
  attendanceWarningPercent: 'attendance_warning_percent', condonationPercent: 'condonation_percent',
  iaTestsCounted: 'ia_tests_counted', iaTestMaxMarks: 'ia_test_max_marks', iaFeedOutOf: 'ia_feed_out_of',
  iaScaledMax: 'ia_scaled_max', assignmentFeedOutOf: 'assignment_feed_out_of', assignmentScaledMax: 'assignment_scaled_max',
  assignmentCombineMethod: 'assignment_combine_method', cieMax: 'cie_max', minCie: 'min_cie',
  componentDecimals: 'component_decimals', cieDecimals: 'cie_decimals', feeClearanceRequired: 'fee_clearance_required',
  maxCrsPerSection: 'max_crs_per_section', showProvisionalMarks: 'show_provisional_marks',
  showGradedAssignmentMarks: 'show_graded_assignment_marks',
};

async function settingsList() {
  const { rows } = await query('SELECT * FROM academic_settings ORDER BY academic_year DESC');
  return rows;
}

async function settings(db, year, { lock = false } = {}) {
  const { rows } = await db.query(`SELECT * FROM academic_settings WHERE academic_year = $1 ${lock ? 'FOR UPDATE' : ''}`, [year]);
  return rows[0] || null;
}

/** Insert (copying the latest year's values for anything not given) or update. */
async function upsertSettings(db, year, changes, exists) {
  const cols = Object.keys(changes).map((k) => SETTINGS_COLUMNS[k]);
  const vals = Object.values(changes);
  if (exists) {
    const sets = cols.map((c, i) => `${c} = $${i + 2}`);
    await db.query(`UPDATE academic_settings SET ${sets.join(', ')}, updated_at = NOW() WHERE academic_year = $1`, [year, ...vals]);
    return;
  }
  const all = Object.values(SETTINGS_COLUMNS);
  const select = all.map((c) => {
    const i = cols.indexOf(c);
    return i >= 0 ? `$${i + 2}` : `prev.${c}`;
  });
  const { rowCount } = await db.query(
    `INSERT INTO academic_settings (academic_year, ${all.join(', ')})
     SELECT $1, ${select.join(', ')} FROM (SELECT * FROM academic_settings ORDER BY academic_year DESC LIMIT 1) prev`,
    [year, ...vals],
  );
  if (!rowCount) {
    await db.query(
      `INSERT INTO academic_settings (academic_year${cols.length ? `, ${cols.join(', ')}` : ''})
       VALUES ($1${vals.map((_, i) => `, $${i + 2}`).join('')})`,
      [year, ...vals],
    );
  }
}

// ── master data ──────────────────────────────────────────────────────────────

const MASTER = {
  departments: {
    table: 'departments', id: 'department_id', order: 'department_code',
    columns: { name: 'department_name', code: 'department_code', isActive: 'is_active' },
    select: 'department_id AS id, department_name AS name, department_code AS code, is_active, hod_faculty_id',
  },
  programs: {
    table: 'programs', id: 'program_id', order: 'program_code',
    columns: { name: 'program_name', code: 'program_code', departmentId: 'department_id', isActive: 'is_active', totalSemesters: 'total_semesters' },
    select: `program_id AS id, program_name AS name, program_code AS code, department_id, is_active, total_semesters,
             COALESCE((SELECT array_agg(pd.department_id ORDER BY pd.department_id) FROM program_departments pd
                        WHERE pd.program_id = programs.program_id), '{}') AS offered_by_department_ids`,
  },
  sections: {
    table: 'sections', id: 'section_id', order: 'department_id, semester_id, section_name',
    columns: { name: 'section_name', semesterId: 'semester_id', departmentId: 'department_id' },
    select: 'section_id AS id, section_name AS name, semester_id, (SELECT semester_number FROM semesters s WHERE s.semester_id = sections.semester_id) AS semester, department_id',
  },
  subjects: {
    table: 'subjects', id: 'subject_id', order: 'subject_code',
    columns: { name: 'subject_name', code: 'subject_code', credits: 'credits', programId: 'program_id', semesterId: 'semester_id', departmentId: 'department_id' },
    select: 'subject_id AS id, subject_name AS name, subject_code AS code, credits, program_id, semester_id, department_id',
  },
};

async function masterList(kind, { departmentId }) {
  const m = MASTER[kind];
  const deptFilter = kind === 'departments' ? '' : 'WHERE ($1::bigint IS NULL OR department_id = $1)';
  const { rows } = await query(`SELECT ${m.select} FROM ${m.table} ${deptFilter} ORDER BY ${m.order}`,
    kind === 'departments' ? [] : [departmentId || null]);
  return rows;
}

async function masterGet(db, kind, id) {
  const m = MASTER[kind];
  const { rows } = await db.query(`SELECT ${m.select} FROM ${m.table} WHERE ${m.id} = $1`, [id]);
  return rows[0] || null;
}

async function masterInsert(db, kind, values) {
  const m = MASTER[kind];
  const keys = Object.keys(values).filter((k) => m.columns[k]);
  const { rows } = await db.query(
    `INSERT INTO ${m.table} (${keys.map((k) => m.columns[k]).join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})
     RETURNING ${m.id} AS id`,
    keys.map((k) => values[k]),
  );
  return Number(rows[0].id);
}

async function masterUpdate(db, kind, id, values) {
  const m = MASTER[kind];
  const keys = Object.keys(values).filter((k) => m.columns[k] && values[k] !== undefined);
  if (!keys.length) return false;
  const { rowCount } = await db.query(
    `UPDATE ${m.table} SET ${keys.map((k, i) => `${m.columns[k]} = $${i + 2}`).join(', ')}, updated_at = NOW() WHERE ${m.id} = $1`,
    [id, ...keys.map((k) => values[k])],
  );
  return rowCount > 0;
}

// ── which departments offer a program (z_040) ──

async function programForUpdate(db, programId) {
  const { rows } = await db.query('SELECT program_id, program_code FROM programs WHERE program_id = $1 FOR UPDATE', [programId]);
  return rows[0] || null;
}

async function programDepartmentIds(db, programId) {
  const { rows } = await db.query('SELECT department_id FROM program_departments WHERE program_id = $1 ORDER BY 1', [programId]);
  return rows.map((r) => Number(r.department_id));
}

async function existingDepartmentIds(db, ids) {
  const { rows } = await db.query('SELECT department_id FROM departments WHERE department_id = ANY($1::bigint[])', [ids]);
  return rows.map((r) => Number(r.department_id));
}

/** Students of the program whose department is not in departmentIds, counted by department. */
async function programStudentsOutside(db, programId, departmentIds) {
  const { rows } = await db.query(
    `SELECT d.department_id, d.department_code, COUNT(*)::int AS students
       FROM students s JOIN departments d ON d.department_id = s.department_id
      WHERE s.program_id = $1 AND NOT (s.department_id = ANY($2::bigint[]))
      GROUP BY d.department_id, d.department_code ORDER BY d.department_code`,
    [programId, departmentIds],
  );
  return rows.map((r) => ({ departmentId: Number(r.department_id), departmentCode: r.department_code, students: r.students }));
}

async function replaceProgramDepartments(db, programId, departmentIds) {
  await db.query('DELETE FROM program_departments WHERE program_id = $1 AND NOT (department_id = ANY($2::bigint[]))', [programId, departmentIds]);
  await db.query(
    `INSERT INTO program_departments (program_id, department_id)
     SELECT $1, unnest($2::bigint[]) ON CONFLICT DO NOTHING`,
    [programId, departmentIds],
  );
}

// ── lookups for imports ──────────────────────────────────────────────────────

async function lookups(db) {
  const [d, p, sem, sec, sub, pd] = await Promise.all([
    db.query('SELECT department_id, upper(department_code) AS code FROM departments'),
    db.query('SELECT program_id, upper(program_code) AS code FROM programs'),
    db.query('SELECT semester_id, semester_number FROM semesters'),
    db.query('SELECT section_id, department_id, semester_id, upper(section_name) AS name FROM sections'),
    db.query('SELECT subject_id, upper(subject_code) AS code, semester_id FROM subjects'),
    db.query('SELECT program_id, department_id FROM program_departments'),
  ]);
  const programDepts = new Map();   // program_id → Set(department_id); a program with no pairs is not checked
  for (const r of pd.rows) {
    const k = Number(r.program_id);
    if (!programDepts.has(k)) programDepts.set(k, new Set());
    programDepts.get(k).add(Number(r.department_id));
  }
  return {
    dept: new Map(d.rows.map((r) => [r.code, Number(r.department_id)])),
    program: new Map(p.rows.map((r) => [r.code, Number(r.program_id)])),
    semester: new Map(sem.rows.map((r) => [Number(r.semester_number), Number(r.semester_id)])),
    section: new Map(sec.rows.map((r) => [`${r.department_id}|${r.semester_id}|${r.name}`, Number(r.section_id)])),
    subject: new Map(sub.rows.map((r) => [r.code, { id: Number(r.subject_id), semesterId: Number(r.semester_id) }])),
    programOfferedIn: (programId, departmentId) => !programDepts.has(programId) || programDepts.get(programId).has(departmentId),
  };
}

async function existing(db, table, column, values) {
  if (!values.length) return new Set();
  const { rows } = await db.query(`SELECT lower(${column}::text) AS v FROM ${table} WHERE lower(${column}::text) = ANY($1::text[])`,
    [values.map((v) => String(v).toLowerCase())]);
  return new Set(rows.map((r) => r.v));
}

async function insertStudent(db, r) {
  await db.query(
    `INSERT INTO students (library_id, usn, name, gender, email, phone, program_id, department_id, semester_id, section_id,
                           academic_year, admission_year, admission_quota)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
    [r.libraryId, r.usn, r.name, r.gender, r.email, r.phone, r.programId, r.departmentId, r.semesterId, r.sectionId,
      r.academicYear, r.admissionYear, r.admissionQuota],
  );
}

async function insertFaculty(db, r) {
  await db.query(
    `INSERT INTO faculty (employee_id, name, email, phone, designation, department_id, username, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'ACTIVE')`,
    [r.employeeId, r.name, r.email, r.phone, r.designation, r.departmentId, r.username],
  );
}

async function upsertExamResult(db, r, userId, batchId) {
  await db.query(
    `INSERT INTO exam_results (student_id, subject_id, semester_id, academic_year, exam_type, attempt_number,
                               marks_obtained, max_marks, grade, result_status, published_at, entered_by, import_batch_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, CASE WHEN $11 THEN NOW() END, $12, $13)
     ON CONFLICT (student_id, subject_id, academic_year, exam_type, attempt_number) DO UPDATE
        SET marks_obtained = EXCLUDED.marks_obtained, max_marks = EXCLUDED.max_marks, grade = EXCLUDED.grade,
            result_status = EXCLUDED.result_status,
            published_at = COALESCE(exam_results.published_at, EXCLUDED.published_at),
            entered_by = EXCLUDED.entered_by, import_batch_id = EXCLUDED.import_batch_id, updated_at = NOW()`,
    [r.libraryId, r.subjectId, r.semesterId, r.academicYear, r.examType, r.attempt, r.marksObtained, r.maxMarks,
      r.grade, r.resultStatus, r.publish, userId, batchId],
  );
}

// ── audit, intake, dashboard ─────────────────────────────────────────────────

async function auditLogs({ userId, module, action, from, to, recordId, page, pageSize }) {
  const { rows } = await query(
    `SELECT a.audit_id, a.created_at, a.user_id, u.username, a.action, a.module, a.record_id, a.old_value, a.new_value,
            COUNT(*) OVER () AS total
       FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id
      WHERE ($1::bigint IS NULL OR a.user_id = $1) AND ($2::text IS NULL OR a.module = $2)
        AND ($3::text IS NULL OR a.action = $3) AND ($4::date IS NULL OR a.created_at >= $4::date)
        AND ($5::date IS NULL OR a.created_at < $5::date + 1) AND ($6::text IS NULL OR a.record_id = $6)
      ORDER BY a.created_at DESC, a.audit_id DESC LIMIT $7 OFFSET $8`,
    [userId || null, module || null, action || null, from || null, to || null, recordId || null, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

async function intake(year) {
  const { rows } = await query(
    `SELECT ai.intake_id, ai.academic_year, ai.program_id, p.program_code, ai.department_id, d.department_code, ai.quota,
            ai.sanctioned_seats, v.filled_seats, v.fill_percent
       FROM admission_intake ai
       JOIN programs p ON p.program_id = ai.program_id
       LEFT JOIN departments d ON d.department_id = ai.department_id
       LEFT JOIN v_md_admission_intake v ON v.academic_year = ai.academic_year AND v.program_name = p.program_name
             AND v.department_code IS NOT DISTINCT FROM d.department_code AND v.quota = ai.quota
      WHERE $1::text IS NULL OR ai.academic_year = $1
      ORDER BY ai.academic_year DESC, p.program_code, d.department_code NULLS FIRST, ai.quota`,
    [year || null],
  );
  return rows;
}

async function upsertIntake(db, { academicYear, programId, departmentId, quota, sanctionedSeats }) {
  const { rows: old } = await db.query(
    `SELECT intake_id, sanctioned_seats FROM admission_intake
      WHERE academic_year = $1 AND program_id = $2 AND COALESCE(department_id, 0) = COALESCE($3::bigint, 0) AND quota = $4 FOR UPDATE`,
    [academicYear, programId, departmentId ?? null, quota],
  );
  if (old[0]) {
    await db.query('UPDATE admission_intake SET sanctioned_seats = $2, updated_at = NOW() WHERE intake_id = $1', [old[0].intake_id, sanctionedSeats]);
    return { intakeId: Number(old[0].intake_id), previous: old[0].sanctioned_seats, created: false };
  }
  const { rows } = await db.query(
    `INSERT INTO admission_intake (academic_year, program_id, department_id, quota, sanctioned_seats)
     VALUES ($1, $2, $3, $4, $5) RETURNING intake_id`,
    [academicYear, programId, departmentId ?? null, quota, sanctionedSeats],
  );
  return { intakeId: Number(rows[0].intake_id), previous: null, created: true };
}

async function dashboardCounts() {
  const { rows } = await query(
    `SELECT (SELECT COUNT(*)::int FROM users WHERE status = 'active') AS active,
            (SELECT COUNT(*)::int FROM users WHERE status <> 'active') AS inactive,
            (SELECT COUNT(*)::int FROM users WHERE must_change_password AND status = 'active') AS must_change,
            (SELECT COUNT(*)::int FROM login_attempts WHERE locked_until > NOW()) AS locked_now,
            (SELECT COUNT(*)::int FROM faculty f WHERE upper(f.status) = 'ACTIVE'
                AND NOT EXISTS (SELECT 1 FROM users u WHERE u.faculty_id = f.faculty_id)) AS faculty_without,
            (SELECT COUNT(*)::int FROM students s WHERE s.status IN ('Enrolled', 'On Leave')
                AND NOT EXISTS (SELECT 1 FROM users u WHERE u.student_id = s.library_id)) AS students_without,
            (SELECT COUNT(*)::int FROM parents p WHERE p.user_id IS NULL) AS parents_without,
            (SELECT COUNT(*)::int FROM non_teaching_staff st WHERE upper(COALESCE(st.status, 'ACTIVE')) = 'ACTIVE'
                AND EXISTS (SELECT 1 FROM lab_staff_assignments a WHERE a.staff_id = st.staff_id AND a.is_active)
                AND NOT EXISTS (SELECT 1 FROM users u WHERE u.staff_id = st.staff_id)) AS staff_without`,
  );
  return rows[0];
}

async function collegeRoleHolders() {
  const { rows } = await query(
    `SELECT r.role_name, string_agg(COALESCE(f.name, u.username), ', ' ORDER BY u.username) AS holders
       FROM user_roles ur JOIN roles r ON r.role_id = ur.role_id JOIN users u ON u.user_id = ur.user_id
       LEFT JOIN faculty f ON f.faculty_id = u.faculty_id
      WHERE ur.is_active AND r.role_name = ANY($1::text[]) GROUP BY r.role_name`,
    [COLLEGE_ROLES],
  );
  return rows;
}

async function hodsMissing() {
  const { rows } = await query(
    `SELECT d.department_code FROM departments d
      WHERE COALESCE(d.is_active, TRUE) AND fn_wf_hod_user(d.department_id) IS NULL ORDER BY d.department_code`,
  );
  return rows.map((r) => r.department_code);
}

async function sectionsWithoutClassTeacher(year) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM sections sec
      WHERE EXISTS (SELECT 1 FROM classes c WHERE c.section_id = sec.section_id AND c.academic_year = $1)
        AND fn_wf_class_teacher_user(sec.section_id, $1) IS NULL`,
    [year],
  );
  return rows[0].n;
}

async function recentAudit(actions, limit) {
  const { rows } = await query(
    `SELECT a.created_at, u.username, a.action, a.module, a.record_id, a.new_value
       FROM audit_logs a LEFT JOIN users u ON u.user_id = a.user_id
      WHERE $1::text[] IS NULL OR a.action = ANY($1::text[])
      ORDER BY a.created_at DESC, a.audit_id DESC LIMIT $2`,
    [actions, limit],
  );
  return rows;
}

// ── lab issues nobody can act on ─────────────────────────────────────────────

/** Open issues with no one to act: nobody assigned (no in-charge / HOD / principal when raised),
 *  or assigned to an in-charge / escalated to an account that is no longer active. */
const UNASSIGNED_ISSUES = `
  WITH x AS (
    SELECT i.*, CASE
             WHEN i.assigned_to_faculty_id IS NULL AND i.escalated_to_user_id IS NULL THEN 'nobody_assigned'
             WHEN i.status = 'escalated' AND NOT EXISTS (SELECT 1 FROM users u WHERE u.user_id = i.escalated_to_user_id AND u.status = 'active')
               THEN 'escalated_to_inactive_account'
             WHEN i.status <> 'escalated' AND i.assigned_to_faculty_id IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM users u WHERE u.faculty_id = i.assigned_to_faculty_id AND u.status = 'active')
               THEN 'incharge_without_active_login'
           END AS problem
      FROM lab_issue_reports i WHERE i.status NOT IN ('resolved', 'closed'))
  SELECT x.issue_id, x.title, x.severity, x.status, x.problem, x.created_at, x.lab_id, l.lab_name, l.lab_code,
         d.department_code, (l.faculty_incharge_id IS NOT NULL) AS has_incharge,
         (fn_wf_hod_user(l.department_id) IS NOT NULL) AS has_hod, (fn_principal_user() IS NOT NULL) AS has_principal
    FROM x JOIN laboratories l ON l.lab_id = x.lab_id LEFT JOIN departments d ON d.department_id = l.department_id
   WHERE x.problem IS NOT NULL`;

async function unassignedLabIssues() {
  const { rows } = await query(`${UNASSIGNED_ISSUES} ORDER BY x.created_at, x.issue_id`);
  return rows;
}

async function unassignedLabIssueCount() {
  const { rows } = await query(`SELECT COUNT(*)::int AS n FROM (${UNASSIGNED_ISSUES}) z`);
  return rows[0].n;
}

/** Who would take the issue now: the in-charge (with an active login), else the HOD, else the principal. */
async function labIssueForRouting(db, issueId) {
  const { rows } = await db.query(
    `SELECT i.issue_id, i.status, i.title, i.lab_id, l.lab_name, l.lab_code, l.faculty_incharge_id,
            (SELECT u.user_id FROM users u WHERE u.faculty_id = l.faculty_incharge_id AND u.status = 'active') AS incharge_user_id,
            fn_wf_hod_user(l.department_id) AS hod_user_id, fn_principal_user() AS principal_user_id
       FROM lab_issue_reports i JOIN laboratories l ON l.lab_id = i.lab_id
      WHERE i.issue_id = $1 FOR UPDATE OF i`,
    [issueId],
  );
  return rows[0] || null;
}

async function routeLabIssue(db, issueId, { facultyId = null, escalateTo = null, reason = null }) {
  await db.query(
    `UPDATE lab_issue_reports
        SET assigned_to_faculty_id = COALESCE($2, assigned_to_faculty_id),
            status = CASE WHEN $3::bigint IS NULL THEN 'open' ELSE 'escalated' END,
            escalated_to_user_id = $3, escalation_reason = $4,
            escalated_at = CASE WHEN $3::bigint IS NULL THEN NULL ELSE NOW() END, updated_at = NOW()
      WHERE issue_id = $1`,
    [issueId, facultyId, escalateTo, reason],
  );
}

// ── request configuration ────────────────────────────────────────────────────

async function requestTypes() {
  const { rows } = await query(
    `SELECT t.request_type_id, t.type_name, t.applies_to, t.category, t.description, t.is_active, t.decision_level,
            t.requires_dates, t.allows_section_requests,
            COALESCE((SELECT json_agg(json_build_object('ruleId', d.rule_id, 'requesterKind', d.requester_kind, 'maxDays', d.max_days,
                                                        'decisionRole', d.decision_role, 'notes', d.notes) ORDER BY d.rule_id)
                        FROM request_decision_rules d WHERE d.request_type_id = t.request_type_id AND d.is_active), '[]') AS decision_rules,
            COALESCE((SELECT json_agg(json_build_object('typeRouteId', r.type_route_id, 'requesterKind', r.requester_kind, 'level', r.level,
                                                        'approverRole', r.approver_role, 'scopeRule', r.scope_rule,
                                                        'escalateAfterDays', r.escalate_after_days, 'isActive', r.is_active)
                                      ORDER BY r.requester_kind, r.level)
                        FROM request_type_routes r WHERE r.request_type_id = t.request_type_id), '[]') AS type_routes
       FROM request_types t ORDER BY t.category, t.type_name`,
  );
  return rows;
}

async function requestRoutes() {
  const { rows } = await query(
    `SELECT route_id, requester_kind, category, level, approver_role, scope_rule, escalate_after_days, is_active
       FROM request_routes ORDER BY requester_kind, category, level`,
  );
  return rows;
}

/** Approver roles of the chain a request of this type / kind would follow (type routes first, else category routes). */
async function chainRoles(db, typeId, kind) {
  const { rows } = await db.query(
    `WITH t AS (SELECT category FROM request_types WHERE request_type_id = $1),
          tr AS (SELECT requester_kind, approver_role FROM request_type_routes
                  WHERE request_type_id = $1 AND is_active AND ($2::text IS NULL OR requester_kind = $2)),
          cr AS (SELECT r.requester_kind, r.approver_role FROM request_routes r, t
                  WHERE r.category = t.category AND r.is_active AND ($2::text IS NULL OR r.requester_kind = $2)
                    AND NOT EXISTS (SELECT 1 FROM request_type_routes x WHERE x.request_type_id = $1 AND x.is_active
                                       AND x.requester_kind = r.requester_kind))
     SELECT requester_kind, array_agg(DISTINCT approver_role) AS roles FROM (SELECT * FROM tr UNION ALL SELECT * FROM cr) z
      GROUP BY requester_kind`,
    [typeId, kind || null],
  );
  return rows;
}

async function requestType(db, typeId) {
  const { rows } = await db.query('SELECT * FROM request_types WHERE request_type_id = $1 FOR UPDATE', [typeId]);
  return rows[0] || null;
}

async function updateRequestType(db, typeId, b) {
  await db.query(
    `UPDATE request_types SET is_active = COALESCE($2, is_active), decision_level = COALESCE($3, decision_level),
            requires_dates = COALESCE($4, requires_dates), allows_section_requests = COALESCE($5, allows_section_requests),
            description = COALESCE($6, description)
      WHERE request_type_id = $1`,
    [typeId, b.isActive ?? null, b.decisionLevel ?? null, b.requiresDates ?? null, b.allowsSectionRequests ?? null, b.description ?? null],
  );
}

async function insertDecisionRule(db, b) {
  const { rows } = await db.query(
    `INSERT INTO request_decision_rules (request_type_id, requester_kind, max_days, decision_role, notes)
     VALUES ($1, $2, $3, $4, $5) RETURNING rule_id`,
    [b.requestTypeId, b.requesterKind || null, b.maxDays ?? null, b.decisionRole, b.notes || null],
  );
  return Number(rows[0].rule_id);
}

async function decisionRule(db, ruleId) {
  const { rows } = await db.query('SELECT * FROM request_decision_rules WHERE rule_id = $1 FOR UPDATE', [ruleId]);
  return rows[0] || null;
}

async function deactivateDecisionRule(db, ruleId) {
  await db.query('UPDATE request_decision_rules SET is_active = FALSE WHERE rule_id = $1', [ruleId]);
}

async function updateRoute(db, table, idCol, id, b) {
  const { rows } = await db.query(
    `UPDATE ${table} SET approver_role = COALESCE($2, approver_role), scope_rule = COALESCE($3, scope_rule),
            escalate_after_days = COALESCE($4, escalate_after_days), is_active = COALESCE($5, is_active)
      WHERE ${idCol} = $1 RETURNING *`,
    [id, b.approverRole ?? null, b.scopeRule ?? null, b.escalateAfterDays ?? null, b.isActive ?? null],
  );
  return rows[0] || null;
}

async function routeRow(db, table, idCol, id) {
  const { rows } = await db.query(`SELECT * FROM ${table} WHERE ${idCol} = $1 FOR UPDATE`, [id]);
  return rows[0] || null;
}

module.exports = {
  COLLEGE_ROLES, COORDINATOR_ROLES, SETTINGS_COLUMNS, MASTER,
  programForUpdate, programDepartmentIds, existingDepartmentIds, programStudentsOutside, replaceProgramDepartments,
  accounts, account, person, usernameOrEmailTaken, insertUser, ensureFacultyUser, linkParentUser, setTempPassword, setAccountStatus,
  updateAccount, revokeSessions,
  roleAssignments, activeHolders, setRole, userHasRole, departmentRow, facultyWithUser, setCoordinator, activeSuperAdmins,
  parents, parentByPhone, parentsByPhones, insertParent, updateParent, setChildren, existingStudents,
  labs, insertLab, updateLab, lab, setLabStaff, staffExisting,
  settingsList, settings, upsertSettings,
  masterList, masterGet, masterInsert, masterUpdate,
  lookups, existing, insertStudent, insertFaculty, upsertExamResult,
  auditLogs, intake, upsertIntake, dashboardCounts, collegeRoleHolders, hodsMissing, sectionsWithoutClassTeacher, recentAudit,
  unassignedLabIssues, unassignedLabIssueCount, labIssueForRouting, routeLabIssue,
  requestTypes, requestRoutes, chainRoles, requestType, updateRequestType, insertDecisionRule, decisionRule,
  deactivateDecisionRule, updateRoute, routeRow,
};
