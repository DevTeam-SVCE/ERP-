/**
 * CR portal reads (Phase 3 step 4; docs/api/cr.md). Section-level facts only:
 * no other student's marks, attendance or contact details.
 */

const { query } = require('../config/db');

async function sectionInfo(sectionId, libraryId) {
  const { rows } = await query(
    `SELECT d.department_code, sem.semester_number, sec.section_name, sec.department_id,
            (SELECT COUNT(*)::int FROM students st
              WHERE st.section_id = sec.section_id AND st.status IN ('Enrolled', 'On Leave')) AS student_count,
            (SELECT f.name FROM user_roles ur
               JOIN roles r ON r.role_id = ur.role_id AND r.role_name = 'hod'
               JOIN users u ON u.user_id = ur.user_id
               JOIN faculty f ON f.faculty_id = u.faculty_id
              WHERE ur.is_active AND ur.scope_department_id = sec.department_id
              LIMIT 1) AS hod,
            (SELECT array_agg(st.name ORDER BY st.name) FROM cr_assignments ca
               JOIN students st ON st.library_id = ca.student_id
              WHERE ca.section_id = sec.section_id AND ca.is_active AND ca.student_id <> $2) AS co_crs
       FROM sections sec
       JOIN departments d ON d.department_id = sec.department_id
       JOIN semesters sem ON sem.semester_id = sec.semester_id
      WHERE sec.section_id = $1`,
    [sectionId, libraryId],
  );
  return rows[0] || null;
}

/** Section-wide announcements only (not department / college). */
async function sectionAnnouncements(sectionId, { page, pageSize }) {
  const { rows } = await query(
    `SELECT a.announcement_id, a.title, a.body, a.priority, a.created_at, a.expires_at,
            COALESCE(f.name, 'College office') AS author, COUNT(*) OVER () AS total
       FROM announcements a
       LEFT JOIN faculty f ON f.faculty_id = a.author_faculty_id
      WHERE a.is_active AND (a.expires_at IS NULL OR a.expires_at > NOW()) AND a.section_id = $1
      ORDER BY a.created_at DESC, a.announcement_id DESC
      LIMIT $2 OFFSET $3`,
    [sectionId, pageSize, (page - 1) * pageSize],
  );
  return rows;
}

module.exports = { sectionInfo, sectionAnnouncements };
