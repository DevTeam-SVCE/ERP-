/**
 * Scope queries for access decisions (BACKEND_PLAN §2.5).
 * A section belongs to the department in sections.department_id.
 */

const { query } = require('../config/db');

/** Sections a staff member may see: HOD departments, own classes, class-teacher sections. */
async function staffSectionIds({ hodDepartmentIds, facultyId, classTeacherSectionIds }) {
  const { rows } = await query(
    `SELECT section_id FROM sections WHERE department_id = ANY($1::bigint[])
     UNION
     SELECT section_id FROM classes WHERE faculty_id = $2::bigint
     UNION
     SELECT unnest($3::bigint[])`,
    [hodDepartmentIds, facultyId, classTeacherSectionIds],
  );
  return rows.map((r) => Number(r.section_id)).filter(Number.isFinite);
}

/** Can this staff member see this student? (department HOD, teaches the section, class teacher, mentor) */
async function staffCanSeeStudent(libraryId, { hodDepartmentIds, facultyId, classTeacherSectionIds }) {
  const { rows } = await query(
    `SELECT EXISTS (
       SELECT 1
         FROM students s
         JOIN sections sec ON sec.section_id = s.section_id
        WHERE s.library_id = $1
          AND (sec.department_id = ANY($2::bigint[])
               OR s.section_id = ANY($4::bigint[])
               OR EXISTS (SELECT 1 FROM classes c
                           WHERE c.section_id = s.section_id AND c.faculty_id = $3::bigint)
               OR EXISTS (SELECT 1 FROM mentor_assignments m
                           WHERE m.student_id = s.library_id AND m.faculty_id = $3::bigint AND m.is_active))
     ) AS ok`,
    [libraryId, hodDepartmentIds, facultyId, classTeacherSectionIds],
  );
  return rows[0].ok === true;
}

module.exports = { staffSectionIds, staffCanSeeStudent };
