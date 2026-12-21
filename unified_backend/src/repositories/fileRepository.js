/**
 * File access lookups (A10). Each returns the stored file plus the facts the
 * service needs to decide whether the caller may download it.
 */

const { query } = require('../config/db');

/** Meeting document + whether the user created / was invited to the meeting, and its department. */
async function meetingDocument(documentId, userId) {
  const { rows } = await query(
    `SELECT md.file_path, md.original_filename, md.mime_type,
            m.department_id,
            (m.requester_user_id = $2) AS is_creator,
            EXISTS (SELECT 1 FROM meeting_participants mp
                     WHERE mp.meeting_id = m.meeting_id AND mp.participant_user_id = $2) AS is_participant
       FROM meeting_documents md
       JOIN meetings m ON m.meeting_id = md.meeting_id
      WHERE md.document_id = $1 AND m.status <> 'deleted' AND m.deleted_at IS NULL`,
    [documentId, userId],
  );
  return rows[0] || null;
}

/** Faculty document + its owner's department. */
async function facultyDocument(documentId) {
  const { rows } = await query(
    `SELECT fd.file_path, fd.document_name AS original_filename, fd.file_type AS mime_type,
            fd.employee_id, f.department_id
       FROM faculty_documents fd
       LEFT JOIN faculty f ON f.employee_id = fd.employee_id
      WHERE fd.document_id = $1`,
    [documentId],
  );
  return rows[0] || null;
}

async function transferDocument(transferId) {
  const { rows } = await query(
    `SELECT document_url AS file_path, NULL::text AS original_filename, NULL::text AS mime_type
       FROM student_transfers WHERE transfer_id = $1 AND document_url IS NOT NULL`,
    [transferId],
  );
  return rows[0] || null;
}

module.exports = { meetingDocument, facultyDocument, transferDocument };
