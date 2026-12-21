/**
 * Small academic fixture for DB tests: one department + section, a subject
 * teacher, a class teacher, one class and three enrolled students. Built with
 * plain SQL inside the caller's rolled-back transaction (see _db.withRollback).
 */

async function makeSection(sql, { tag = 'JT', year = '2026-27' } = {}) {
  const one = async (text, params) => (await sql(text, params)).rows[0];

  await sql(
    `INSERT INTO academic_settings (academic_year, current_semester_type) VALUES ($1, 'ODD')
     ON CONFLICT (academic_year) DO NOTHING`, [year],
  );
  const dept = await one(
    `INSERT INTO departments (department_name, department_code) VALUES ($1, $2) RETURNING department_id`,
    [`Test Dept ${tag}`, `T${tag}`],
  );
  const programId = (await one('SELECT MIN(program_id) AS id FROM programs')).id;
  const semesterId = (await one('SELECT semester_id AS id FROM semesters WHERE semester_number = 3')).id;
  const section = await one(
    `INSERT INTO sections (section_name, semester_id, department_id) VALUES ($1, $2, $3) RETURNING section_id`,
    [`${tag}A`, semesterId, dept.department_id],
  );

  const mkFaculty = async (code) => one(
    `INSERT INTO faculty (employee_id, name, email, designation, department_id, username, password_hash)
     VALUES ($1, $1, $2, 'Assistant Professor', $3, $4, '!x')
     RETURNING faculty_id, employee_id`,
    [`${tag}-${code}`, `${tag.toLowerCase()}.${code.toLowerCase()}@test.invalid`, dept.department_id,
      `${tag.toLowerCase()}_${code.toLowerCase()}`],
  );
  const teacher = await mkFaculty('T1');
  const classTeacher = await mkFaculty('CT');
  const userOf = async (facultyId) => (await one('SELECT user_id FROM users WHERE faculty_id = $1', [facultyId])).user_id;
  teacher.user_id = await userOf(teacher.faculty_id);
  classTeacher.user_id = await userOf(classTeacher.faculty_id);

  await sql(
    `INSERT INTO class_teacher_assignments (faculty_id, section_id, academic_year) VALUES ($1, $2, $3)`,
    [classTeacher.faculty_id, section.section_id, year],
  );
  const subject = await one(
    `INSERT INTO subjects (subject_code, subject_name, program_id, semester_id, department_id)
     VALUES ($1, $1, $2, $3, $4) RETURNING subject_id`,
    [`T${tag}301`, programId, semesterId, dept.department_id],
  );
  const cls = await one(
    `INSERT INTO classes (semester_id, section_id, subject_id, faculty_id, academic_year)
     VALUES ($1, $2, $3, $4, $5) RETURNING class_id`,
    [semesterId, section.section_id, subject.subject_id, teacher.faculty_id, year],
  );
  const students = [];
  for (let i = 1; i <= 3; i += 1) {
    const s = await one(
      `INSERT INTO students (library_id, usn, name, gender, program_id, department_id, semester_id, section_id, academic_year)
       VALUES ($1, $2, $1, 'Male', $3, $4, $5, $6, $7) RETURNING library_id`,
      [`${tag}-S${i}`, `${tag}USN${i}`, programId, dept.department_id, semesterId, section.section_id, year],
    );
    students.push(s.library_id);
  }

  return {
    year,
    departmentId: dept.department_id,
    sectionId: section.section_id,
    classId: cls.class_id,
    teacher,
    classTeacher,
    students,
  };
}

module.exports = { makeSection };
