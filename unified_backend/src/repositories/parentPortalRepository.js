/**
 * Parent portal reads (Phase 3 step 5; docs/api/parent.md).
 * A child is visible only while linked in student_parents AND enrolled or on
 * leave (the same statuses that may use the student portal).
 */

const { query } = require('../config/db');

const VISIBLE_STATUSES = ['Enrolled', 'On Leave'];

async function parentInfo(parentId) {
  const { rows } = await query('SELECT name, phone FROM parents WHERE parent_id = $1', [parentId]);
  return rows[0] || null;
}

async function children(parentId) {
  const { rows } = await query(
    `SELECT st.library_id, sp.relationship, sp.is_primary
       FROM student_parents sp JOIN students st ON st.library_id = sp.student_id
      WHERE sp.parent_id = $1 AND st.status = ANY($2::text[])
      ORDER BY sp.is_primary DESC, st.name`,
    [parentId, VISIBLE_STATUSES],
  );
  return rows;
}

async function isVisibleChild(parentId, libraryId) {
  const { rows } = await query(
    `SELECT 1 FROM student_parents sp JOIN students st ON st.library_id = sp.student_id
      WHERE sp.parent_id = $1 AND sp.student_id = $2 AND st.status = ANY($3::text[])`,
    [parentId, libraryId, VISIBLE_STATUSES],
  );
  return rows.length > 0;
}

/** Open requests by the child or about the child (e.g. the parent's own concerns). */
async function childOpenRequests(libraryId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM requests
      WHERE (requester_student_id = $1 OR about_student_id = $1) AND status IN ('submitted', 'under_review')`,
    [libraryId],
  );
  return rows[0].n;
}

async function recentAnnouncementCount(sectionId, departmentId, days = 7) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS n FROM announcements a
      WHERE a.is_active AND (a.expires_at IS NULL OR a.expires_at > NOW())
        AND a.created_at > NOW() - make_interval(days => $3)
        AND (a.section_id = $1 OR a.department_id = $2 OR (a.section_id IS NULL AND a.department_id IS NULL))`,
    [sectionId, departmentId, days],
  );
  return rows[0].n;
}

module.exports = {
  VISIBLE_STATUSES, parentInfo, children, isVisibleChild, childOpenRequests, recentAnnouncementCount,
};
