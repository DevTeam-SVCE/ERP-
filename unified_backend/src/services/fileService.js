/**
 * Protected file downloads (A10).
 *
 * Only staff photos are served statically (random names, images only). Every
 * other upload is read through GET /api/files/<kind>/<id>, which checks the
 * caller's access against the record that owns the file. A caller who may not
 * see a file gets 404 — the same as a file that does not exist.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const { ApiError } = require('../utils/response');
const { activeRoles, ADMIN_ROLES } = require('./portalGate');
const fileRepo = require('../repositories/fileRepository');

const UPLOAD_ROOT = path.resolve(process.cwd(), config.uploadDir);

/** Upload folders. `public` ones are served statically by app.js. */
const FOLDERS = {
  photos: { public: true },
  documents: { public: false },          // faculty documents
  'meeting-documents': { public: false },
  transfers: { public: false },          // transfer supporting documents
  exports: { public: false },
};

const INLINE_TYPES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const EXT_TYPES = {
  '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp', '.txt': 'text/plain',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/** A random, unguessable stored name that keeps only a safe extension. */
function randomName(prefix, originalName) {
  const ext = path.extname(String(originalName || '')).toLowerCase();
  const safeExt = /^\.[a-z0-9]{1,5}$/.test(ext) ? ext : '';
  return `${prefix}_${crypto.randomUUID()}${safeExt}`;
}

function folderPath(folder) {
  const dir = path.join(UPLOAD_ROOT, folder);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Stored paths come in three historical shapes: '/uploads/documents/x.pdf',
 * 'meeting-documents/x.pdf' and '/uploads/x.pdf'. Resolve inside the upload
 * root only; anything that escapes it is treated as missing.
 */
function resolveStored(stored) {
  if (!stored || /^[a-z]+:\/\//i.test(stored)) return null;
  const rel = String(stored).replace(/^\/+/, '').replace(/^uploads\//, '');
  const full = path.resolve(UPLOAD_ROOT, rel);
  if (!full.startsWith(UPLOAD_ROOT + path.sep)) return null;
  return fs.existsSync(full) && fs.statSync(full).isFile() ? full : null;
}

const notFound = () => new ApiError(404, 'File not found');
const roleNames = (principal) => activeRoles(principal, principal.portal).map((r) => r.role);
const isAdmin = (principal) => roleNames(principal).some((r) => ADMIN_ROLES.includes(r));
const isHodOf = (principal, departmentId) => departmentId != null && activeRoles(principal, principal.portal)
  .some((r) => r.role === 'hod' && r.departmentId === Number(departmentId));

const ACCESS = {
  /** Creator, invited participant, admin, or staff of the meeting's department (as the document list). */
  'meeting-documents': async (principal, id) => {
    const row = await fileRepo.meetingDocument(id, principal.userId);
    if (!row) return null;
    const sameDept = row.department_id != null && principal.faculty
      && principal.faculty.departmentId === Number(row.department_id);
    return (row.is_creator || row.is_participant || isAdmin(principal) || sameDept) ? row : null;
  },
  /** The owner, the HOD of the owner's department, or an admin. */
  'faculty-documents': async (principal, id) => {
    const row = await fileRepo.facultyDocument(id);
    if (!row) return null;
    const owner = principal.faculty && principal.faculty.employeeId === row.employee_id;
    return (owner || isHodOf(principal, row.department_id) || isAdmin(principal)) ? row : null;
  },
  /** Admin only (the transfer module is admin-only). */
  transfers: async (principal, id) => (isAdmin(principal) ? fileRepo.transferDocument(id) : null),
};

async function open(principal, kind, id) {
  const check = ACCESS[kind];
  if (!check) throw notFound();
  const row = await check(principal, id);
  const full = row && resolveStored(row.file_path);
  if (!full) throw notFound();
  const ext = path.extname(full).toLowerCase();
  const type = row.mime_type && (INLINE_TYPES.has(row.mime_type) || Object.values(EXT_TYPES).includes(row.mime_type))
    ? row.mime_type : (EXT_TYPES[ext] || 'application/octet-stream');
  const name = row.original_filename || path.basename(full);
  return { fullPath: full, type, name, inline: INLINE_TYPES.has(type) };
}

/** Link returned in API responses next to the stored path. */
const downloadUrl = (kind, id) => (id == null ? null : `/api/files/${kind}/${id}`);

module.exports = {
  UPLOAD_ROOT, FOLDERS, randomName, folderPath, resolveStored, open, downloadUrl,
};
