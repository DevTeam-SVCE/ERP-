#!/usr/bin/env node
/**
 * Demo data for local development — built through the backend's own API, so
 * every row passes the same validation, triggers and role rules as the UI.
 *
 *   1. start the backend (npm run dev), then
 *   2. node scripts/seed-demo.js            (API at http://localhost:$PORT)
 *
 * Safe to re-run: existing rows are found and reused (409s are skipped).
 * At the end every demo login gets a known password and no forced change:
 *   admin / Admin@123 (unchanged), faculty and HOD Faculty@123,
 *   principal / dean / md.office  Officer@123, lab technician Lab@12345,
 *   students (and CRs) Student@123, parent Parent@123.
 * Never run this against a real database.
 */
'use strict';
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const API = process.env.SEED_API || `http://localhost:${process.env.PORT || 5000}/api`;
const YEAR = '2025-26';
const SEM_TYPE = 'EVEN';          // the existing demo classes and subjects are semester 4
const SEM = 4;                    // demo students and classes live in semester 4
const pool = new Pool({
  host: process.env.PG_HOST, port: process.env.PG_PORT, database: process.env.PG_DATABASE,
  user: process.env.PG_USER, password: process.env.PG_PASSWORD,
});
const q = (sql, params) => pool.query(sql, params).then((r) => r.rows);

let failures = 0;
async function call(token, method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { /* empty */ }
  return { status: res.status, ok: res.ok && json?.success !== false, data: json?.data, json };
}
/** call() that logs a failure (409 = already there, not a failure). */
async function must(token, method, path, body, what) {
  const r = await call(token, method, path, body);
  if (!r.ok && r.status !== 409) {
    failures++;
    const details = r.json?.error?.details ? ' ' + JSON.stringify(r.json.error.details).slice(0, 300) : '';
    console.warn(`  ! ${what || method + ' ' + path}: ${r.status} ${r.json?.message || ''}${details}`);
  }
  return r;
}
async function login(identifier, password, portal) {
  const r = await call(null, 'POST', '/auth/login', { identifier, password, portal, client: 'app' });
  if (!r.ok) throw new Error(`login ${identifier} (${portal}) failed: ${r.status} ${r.json?.message}`);
  return r.data.accessToken;
}

const FIRST = ['Aarav', 'Diya', 'Kiran', 'Meera', 'Rohan', 'Sneha', 'Varun', 'Ananya', 'Nikhil', 'Pooja', 'Tejas', 'Kavya'];
const LAST = ['Rao', 'Iyer', 'Gowda', 'Shetty', 'Nair', 'Reddy', 'Hegde', 'Kulkarni', 'Menon', 'Bhat'];
const SUBJECTS = {   // two semester-4 subjects for each department that has none yet
  'CSE-AI': [['AI401', 'Machine Learning'], ['AI402', 'Probability for AI']],
  'CSE-DS': [['DS401', 'Data Mining'], ['DS402', 'Big Data Systems']],
  'CSE-CY': [['CY401', 'Network Security'], ['CY402', 'Cryptography']],
  ISE: [['IS401', 'Software Engineering'], ['IS402', 'Information Systems']],
  ECE: [['EC401', 'Analog Circuits'], ['EC402', 'Signals and Systems']],
  CIVIL: [['CV401', 'Structural Analysis'], ['CV402', 'Surveying']],
  MECHANICAL: [['ME401', 'Thermodynamics'], ['ME402', 'Fluid Mechanics']],
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

async function main() {
  console.log(`API ${API}`);
  const admin = await login('admin', 'Admin@123', 'admin');

  // ── 1. academic settings: one consistent current term ─────────────────────
  console.log('1. academic settings');
  await must(admin, 'PUT', `/admin/academic-settings/${YEAR}`, { currentSemesterType: SEM_TYPE });

  const depts = await q('SELECT department_id AS id, department_code AS code, department_name AS name FROM departments WHERE is_active ORDER BY 1');
  const semesters = Object.fromEntries((await q('SELECT semester_id, semester_number FROM semesters'))
    .map((s) => [s.semester_number, Number(s.semester_id)]));
  const program = (await q("SELECT program_id FROM programs WHERE program_code = 'BE' OR program_name ILIKE 'Bachelor%' ORDER BY 1 LIMIT 1"))[0];
  const programId = Number(program.program_id);
  // B.E. is offered by every engineering department (out of the box only its owner, CSE)
  await must(admin, 'PUT', `/admin/programs/${programId}/departments`, { departmentIds: depts.map((d) => Number(d.id)) }, 'B.E. departments');

  // ── 2. sections A and B for every semester of every department ─────────────
  console.log('2. sections');
  for (const d of depts) {
    const have = new Set((await q('SELECT semester_id, section_name FROM sections WHERE department_id = $1', [d.id]))
      .map((s) => `${s.semester_id}:${s.section_name}`));
    for (let n = 1; n <= 8; n++) {
      for (const name of ['A', 'B']) {
        if (!have.has(`${semesters[n]}:${name}`)) {
          await must(admin, 'POST', '/admin/master/sections', { name, departmentId: Number(d.id), semesterId: semesters[n] }, `section ${d.code} ${n}${name}`);
        }
      }
    }
  }
  const sectionId = async (deptId, sem, name) => Number((await q(
    'SELECT section_id FROM sections WHERE department_id = $1 AND semester_id = $2 AND section_name = $3',
    [deptId, semesters[sem], name]))[0].section_id);

  // ── 3. existing demo students into the current academic year ───────────────
  console.log('3. existing students → current academic year');
  for (const s of await q('SELECT library_id FROM students WHERE academic_year <> $1', [YEAR])) {
    await must(admin, 'PUT', `/students/${encodeURIComponent(s.library_id)}`, { academicYear: YEAR }, `student ${s.library_id} year`);
  }

  // ── 4. faculty (2 per department) and one HOD per department ───────────────
  console.log('4. faculty and HODs');
  const facultyByDept = {};
  for (const [i, d] of depts.entries()) {
    const slug = d.code.toLowerCase().replace(/[^a-z]/g, '');
    const people = [
      { u: `${slug}.hod`, name: `Dr. ${FIRST[i]} ${LAST[i]}`, designation: 'Professor' },
      { u: `${slug}.faculty`, name: `Prof. ${FIRST[i + 4]} ${LAST[(i + 3) % LAST.length]}`, designation: 'Assistant Professor' },
    ];
    for (const [k, p] of people.entries()) {
      await must(admin, 'POST', '/admin/faculty', {
        employeeId: `${slug.toUpperCase()}-F${k + 1}`, name: p.name, email: `${p.u}@svce.edu`,
        phone: `98450${String(i * 10 + k).padStart(5, '0')}`, designation: p.designation,
        qualification: 'Ph.D.', experienceYears: 10 - k * 5, departmentId: Number(d.id),
        username: p.u, password: 'Faculty@123', status: 'ACTIVE',
      }, `faculty ${p.u}`);
    }
    const rows = await q('SELECT faculty_id, username FROM faculty WHERE department_id = $1 ORDER BY faculty_id', [d.id]);
    facultyByDept[d.id] = rows.map((r) => ({ id: Number(r.faculty_id), username: r.username }));
    const hod = rows.find((r) => r.username === `${slug}.hod`);
    await must(admin, 'PUT', `/admin/roles/hod/${d.id}`, { facultyId: Number(hod.faculty_id) }, `HOD of ${d.code}`);
  }

  // ── 5. college officers: principal, dean, md ───────────────────────────────
  console.log('5. principal, dean, md');
  for (const [role, username] of [['principal', 'principal'], ['dean', 'dean'], ['md', 'md.office']]) {
    await must(admin, 'POST', '/admin/accounts', { kind: 'officer', username, email: `${role}@svce.edu` }, `${role} account`);
    const u = (await q('SELECT user_id FROM users WHERE username = $1', [username]))[0];
    await must(admin, 'PUT', `/admin/roles/college/${role}`, { userId: Number(u.user_id) }, `${role} role`);
  }

  // ── 6. students: 6 per department in semester 4 section A (+ logins) ───────
  console.log('6. students and student logins');
  for (const [i, d] of depts.entries()) {
    const sec = await sectionId(d.id, SEM, 'A');
    // CSE-AI → CSEAI (a 3-letter prefix would clash with CSE); others: first 3 letters
    const code = d.code.includes('-') ? d.code.replace(/[^A-Z]/g, '') : d.code.slice(0, 3);
    for (let k = 1; k <= 6; k++) {
      const id = `1SV24${code}${String(k).padStart(3, '0')}`;
      const first = FIRST[(i + k) % FIRST.length];
      const last = LAST[(i * 2 + k) % LAST.length];
      await must(admin, 'POST', '/students', {
        libraryId: id, usn: id, name: `${first} ${last}`, email: `${id.toLowerCase()}@student.svce.edu`,
        phone: `90080${String(i * 10 + k).padStart(5, '0')}`, gender: k % 2 ? 'Male' : 'Female',
        academicYear: YEAR, programId, departmentId: Number(d.id), semester: SEM, sectionId: sec,
      }, `student ${id}`);
    }
  }
  for (const s of await q('SELECT s.library_id FROM students s LEFT JOIN users u ON u.student_id = s.library_id WHERE u.user_id IS NULL')) {
    await must(admin, 'POST', '/admin/accounts', { kind: 'student', studentId: s.library_id }, `login for ${s.library_id}`);
  }

  // ── 7. HOD work: subjects, classes, timetable, class teacher, CRs ──────────
  console.log('7. subjects, classes, timetable, class teachers, CRs');
  for (const d of depts) {
    const slug = d.code.toLowerCase().replace(/[^a-z]/g, '');
    const hod = await login(`${slug}.hod`, 'Faculty@123', 'hod');
    for (const [code, name] of SUBJECTS[d.code] || []) {
      await must(hod, 'POST', '/hod/academic/subjects', { subjectCode: code, subjectName: name, programId, semesterNumber: SEM, credits: 4 }, `subject ${code}`);
    }
    const sec = await sectionId(d.id, SEM, 'A');
    const subjects = await q('SELECT subject_id FROM subjects WHERE department_id = $1 AND semester_id = $2 ORDER BY subject_id', [d.id, semesters[SEM]]);
    const fac = facultyByDept[d.id];
    for (const [k, s] of subjects.entries()) {
      await must(hod, 'POST', '/hod/academic/classes', {
        semesterNumber: SEM, sectionId: sec, subjectId: Number(s.subject_id), facultyId: fac[k % fac.length].id, academicYear: YEAR,
      }, `class ${d.code} subject ${s.subject_id}`);
    }
    const classes = await q('SELECT class_id FROM classes WHERE section_id = $1 AND academic_year = $2 ORDER BY class_id', [sec, YEAR]);
    const taken = new Set((await q(
      'SELECT t.day_of_week, t.period FROM timetable t JOIN classes c ON c.class_id = t.class_id WHERE c.section_id = $1', [sec]))
      .map((t) => `${t.day_of_week}:${t.period}`));
    for (const [k, c] of classes.entries()) {
      for (const [j, day] of DAYS.entries()) {
        if ((j + k) % 2) continue;                       // each class on about half the days
        const period = k + 1;
        if (taken.has(`${day}:${period}`)) continue;
        await must(hod, 'POST', '/hod/academic/timetable', { classId: Number(c.class_id), dayOfWeek: day, period, roomNumber: `${d.code}-${100 + SEM}` }, `timetable ${d.code} ${day} P${period}`);
      }
    }
    // the department's second faculty member is class teacher of 4A; its first two students are CRs
    await must(hod, 'PUT', `/hod-portal/sections/${sec}/class-teacher?year=${YEAR}`, { facultyId: fac[fac.length - 1].id }, `class teacher ${d.code} 4A`);
    const crs = (await q('SELECT library_id FROM students WHERE section_id = $1 ORDER BY library_id LIMIT 2', [sec])).map((s) => s.library_id);
    if (crs.length) await must(hod, 'PUT', `/hod-portal/sections/${sec}/crs?year=${YEAR}`, { studentIds: crs }, `CRs ${d.code} 4A`);
  }

  // ── 8. a lab with a lab technician ─────────────────────────────────────────
  console.log('8. lab and lab technician');
  await must(admin, 'POST', '/admin/non-teaching-staff', {
    employeeId: 'LAB-T1', name: 'Suresh Lab', email: 'labtech@svce.edu', phone: '9844000001', gender: 'Male',
    designation: 'Lab Technician', qualification: 'Diploma', status: 'ACTIVE',
  }, 'lab technician staff');
  const staff = (await q("SELECT staff_id FROM non_teaching_staff WHERE employee_id = 'LAB-T1'"))[0];
  const cse = depts.find((d) => d.code === 'CSE');
  let lab = (await q("SELECT lab_id FROM laboratories WHERE lab_code = 'CSE-L1'"))[0];
  if (!lab) {
    await must(admin, 'POST', '/admin/labs', { labName: 'Programming Lab 1', labCode: 'CSE-L1', departmentId: Number(cse.id), capacity: 60, location: 'Block A, 2nd floor', facultyInchargeId: facultyByDept[cse.id][0].id }, 'lab');
    lab = (await q("SELECT lab_id FROM laboratories WHERE lab_code = 'CSE-L1'"))[0];
  }
  if (lab && staff) {
    await must(admin, 'PUT', `/admin/labs/${lab.lab_id}/staff`, { staffIds: [Number(staff.staff_id)] }, 'lab staff');
    if (!(await q('SELECT 1 FROM users WHERE staff_id = $1', [staff.staff_id])).length) {
      await must(admin, 'POST', '/admin/accounts', { kind: 'staff', staffId: Number(staff.staff_id), username: 'labtech' }, 'lab technician login');
    }
    const u = (await q('SELECT user_id FROM users WHERE staff_id = $1', [staff.staff_id]))[0];
    if (u) await must(admin, 'POST', '/admin/roles/grants', { userId: Number(u.user_id), role: 'lab_technician' }, 'lab_technician role');
  }

  // ── 9. a parent linked to the first CSE student ────────────────────────────
  console.log('9. parent');
  const child = (await q("SELECT library_id FROM students WHERE department_id = $1 ORDER BY library_id LIMIT 1", [cse.id]))[0];
  let parent = (await q("SELECT parent_id FROM parents WHERE email = 'parent@svce.edu'"))[0];
  if (!parent) {
    await must(admin, 'POST', '/admin/parents', { name: 'Ramesh Kumar', email: 'parent@svce.edu', phone: '9844000002', children: [{ studentId: child.library_id, relationship: 'Father' }] }, 'parent');
    parent = (await q("SELECT parent_id FROM parents WHERE email = 'parent@svce.edu'"))[0];
  }
  if (parent && !(await q('SELECT 1 FROM users u JOIN parents p ON p.user_id = u.user_id WHERE p.parent_id = $1', [parent.parent_id]).catch(() => [])).length) {
    await must(admin, 'POST', '/admin/accounts', { kind: 'parent', parentId: Number(parent.parent_id), username: 'parent' }, 'parent login');
  }

  // ── 10. known passwords, no forced change ──────────────────────────────────
  console.log('10. demo passwords');
  const set = async (where, params, pw) => {
    const hash = await bcrypt.hash(pw, 10);
    await q(`UPDATE users SET password_hash = $1, must_change_password = false, temp_password_expires_at = NULL,
             password_changed_at = NOW() WHERE ${where}`, [hash, ...params]);
  };
  await set('faculty_id IS NOT NULL', [], 'Faculty@123');
  await set('student_id IS NOT NULL', [], 'Student@123');
  await set("username = ANY($2)", [['principal', 'dean', 'md.office']], 'Officer@123');
  await set("username = 'labtech'", [], 'Lab@12345');
  await set("username = 'parent'", [], 'Parent@123');
  await q('DELETE FROM login_attempts');

  console.log(failures ? `\nDone with ${failures} failure(s) — see the warnings above.` : '\nDone, no failures.');
}

main().catch((e) => { console.error(e); failures++; }).finally(async () => { await pool.end(); process.exit(failures ? 1 : 0); });
