/**
 * One account per portal, with a known password, built inside the caller's
 * rolled-back transaction. Works on a fresh and on the restored database.
 *
 *   const a = await makeAccounts(sql);
 *   a.teacher / a.classTeacher / a.hod / a.admin / a.dean / a.principal / a.md
 *   a.student / a.studentNoUsn / a.parent / a.lab        → { userId, login, ... }
 *   a.section (JT), a.otherSection (JU)                   → makeSection() results
 */

const bcrypt = require('bcryptjs');
const { makeSection } = require('./fixtures');

const PASSWORD = 'Passw0rd-test';
const HASH = bcrypt.hashSync(PASSWORD, 4);

async function makeAccounts(sql) {
  const one = async (text, params) => (await sql(text, params)).rows[0];
  const setPassword = (userId) => sql(
    'UPDATE users SET password_hash = $2, must_change_password = FALSE WHERE user_id = $1', [userId, HASH],
  );
  const grant = (userId, role, dept = null, section = null, year = null) => sql(
    'SELECT fn_set_user_role($1, $2, $3, $4, $5, TRUE)', [userId, role, dept, section, year],
  );

  const section = await makeSection(sql, { tag: 'JT' });
  const otherSection = await makeSection(sql, { tag: 'JU' });

  // Faculty: subject teacher and class teacher of JT (from makeSection), HOD of JT's department.
  const teacher = { userId: section.teacher.user_id, login: 'jt_t1', facultyId: section.teacher.faculty_id };
  const classTeacher = { userId: section.classTeacher.user_id, login: 'jt_ct', facultyId: section.classTeacher.faculty_id };
  const hodRow = await one(
    `INSERT INTO faculty (employee_id, name, email, designation, department_id, username)
     VALUES ('JT-HOD', 'JT HOD', 'jt.hod@test.invalid', 'Professor', $1, 'jt_hod') RETURNING faculty_id`,
    [section.departmentId],
  );
  const hodUser = await one('SELECT fn_faculty_ensure_user($1, NULL) AS user_id', [hodRow.faculty_id]);
  const hod = { userId: Number(hodUser.user_id), login: 'jt_hod', email: 'jt.hod@test.invalid', facultyId: hodRow.faculty_id };
  await grant(hod.userId, 'hod', section.departmentId);
  for (const u of [teacher, classTeacher, hod]) await setPassword(u.userId);

  // College officers and admin (pure accounts). Exclusive roles: clear any holder first.
  await sql(`UPDATE user_roles SET is_active = FALSE
              WHERE is_active AND role_id IN (SELECT role_id FROM roles WHERE role_name IN ('dean','principal','md'))`);
  const pureAccount = async (username, role) => {
    const u = await one(
      `INSERT INTO users (username, email, password_hash, status) VALUES ($1, $2, $3, 'active') RETURNING user_id`,
      [username, `${username}@test.invalid`, HASH],
    );
    await grant(u.user_id, role);
    return { userId: Number(u.user_id), login: username };
  };
  const admin = await pureAccount('jt_admin', 'admin');
  const dean = await pureAccount('jt_dean', 'dean');
  const principal = await pureAccount('jt_principal', 'principal');
  const md = await pureAccount('jt_md', 'md');

  // Students: one with a USN, one new admission without a USN yet.
  const studentId = section.students[0];
  const st = await one(
    `INSERT INTO users (username, email, password_hash, student_id, status)
     VALUES ('jt_student', 'jt.student@test.invalid', $1, $2, 'active') RETURNING user_id`,
    [HASH, studentId],
  );
  const student = { userId: Number(st.user_id), login: 'JTUSN1', libraryId: studentId };

  await sql(`UPDATE students SET usn = NULL WHERE library_id = $1`, [section.students[1]]);
  const st2 = await one(
    `INSERT INTO users (username, email, password_hash, student_id, status)
     VALUES ('jt_student2', 'jt.student2@test.invalid', $1, $2, 'active') RETURNING user_id`,
    [HASH, section.students[1]],
  );
  const studentNoUsn = { userId: Number(st2.user_id), login: section.students[1], libraryId: section.students[1] };

  // Parent of student 1, logs in by phone or e-mail.
  const pu = await one(
    `INSERT INTO users (username, email, password_hash, status)
     VALUES ('jt_parent', 'jt.parent@test.invalid', $1, 'active') RETURNING user_id`,
    [HASH],
  );
  const pr = await one(
    `INSERT INTO parents (name, email, phone, user_id, status)
     VALUES ('JT Parent', 'jt.parent@test.invalid', '+91 90000 11122', $1, 'active') RETURNING parent_id`,
    [pu.user_id],
  );
  await sql('INSERT INTO student_parents (student_id, parent_id, relationship) VALUES ($1, $2, $3)',
    [studentId, pr.parent_id, 'Father']);
  const parent = {
    userId: Number(pu.user_id), login: '9000011122', email: 'jt.parent@test.invalid', parentId: pr.parent_id,
  };

  // Lab technician assigned to a JT lab whose in-charge is the subject teacher.
  const staff = await one(
    `INSERT INTO non_teaching_staff (employee_id, name, email, designation, status)
     VALUES ('JT-NT1', 'JT Tech', 'jt.tech@test.invalid', 'Lab Technician', 'ACTIVE') RETURNING staff_id`,
  );
  const lu = await one(
    `INSERT INTO users (username, email, password_hash, staff_id, status)
     VALUES ('jt_lab', 'jt.lab@test.invalid', $1, $2, 'active') RETURNING user_id`,
    [HASH, staff.staff_id],
  );
  const labRow = await one(
    `INSERT INTO laboratories (lab_name, lab_code, department_id, faculty_incharge_id)
     VALUES ('JT Lab', 'JTL1', $1, $2) RETURNING lab_id`,
    [section.departmentId, teacher.facultyId],
  );
  await sql('INSERT INTO lab_staff_assignments (lab_id, staff_id, is_active) VALUES ($1, $2, TRUE)',
    [labRow.lab_id, staff.staff_id]);
  const lab = { userId: Number(lu.user_id), login: 'jt_lab', staffId: staff.staff_id, labId: labRow.lab_id };

  return {
    PASSWORD,
    section,
    otherSection,
    teacher,
    classTeacher,
    hod,
    admin,
    dean,
    principal,
    md,
    student,
    studentNoUsn,
    parent,
    lab,
  };
}

module.exports = { makeAccounts, PASSWORD };
