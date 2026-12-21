const bcrypt = require('bcryptjs');
const { query } = require('../config/db');

/**
 * Find user by username.
 * Aliases unified schema columns to the shape expected by authService.
 */
async function findByUsername(username) {
  const result = await query(
    `SELECT
       u.user_id AS id,
       u.username,
       u.password_hash AS "passwordHash",
       u.username AS "fullName",
       r.role_name AS role,
       (u.status = 'active') AS "isActive"
     FROM users u
     LEFT JOIN roles r ON r.role_id = u.role_id
     WHERE u.username = $1`,
    [username],
  );
  return result.rows[0] || null;
}

/**
 * Admin login lookup. Only a login that holds an ACTIVE admin / super_admin
 * grant in user_roles qualifies — every faculty member also has a users row
 * (z_017), so a plain username match must never be enough for an admin token.
 * Returns the hash for bcrypt.compare only; callers must not pass it on.
 */
async function findAdminForLogin(username) {
  const result = await query(
    `SELECT
       u.user_id AS id,
       u.username,
       u.password_hash AS "passwordHash",
       u.username AS "fullName",
       (u.status = 'active') AS "isActive",
       ar.role_name AS role
     FROM users u
     JOIN LATERAL (
       SELECT r.role_name
         FROM user_roles ur
         JOIN roles r ON r.role_id = ur.role_id
        WHERE ur.user_id = u.user_id AND ur.is_active
          AND r.role_name IN ('super_admin', 'admin')
        ORDER BY (r.role_name = 'super_admin') DESC
        LIMIT 1
     ) ar ON TRUE
     WHERE u.username = $1`,
    [username],
  );
  return result.rows[0] || null;
}

async function touchLastLogin(userId) {
  await query('UPDATE users SET last_login = NOW() WHERE user_id = $1', [userId]);
}

/**
 * Find user by user_id.
 */
async function findById(id) {
  const result = await query(
    `SELECT
       u.user_id AS id,
       u.username,
       u.username AS "fullName",
       r.role_name AS role,
       (u.status = 'active') AS "isActive"
     FROM users u
     LEFT JOIN roles r ON r.role_id = u.role_id
     WHERE u.user_id = $1`,
    [id],
  );
  return result.rows[0] || null;
}

/**
 * Admin Users screen — only users with an admin/super_admin role. `users`
 * is not exclusively admin accounts: faculty/HOD also get a row there
 * (created on demand, e.g. the first time they're linked as a meeting
 * participant or creator) so their employee record can be tied to a
 * user_id — those must never be listed here as admins.
 */
async function findAllAdmins() {
  const result = await query(
    `SELECT
       u.user_id    AS id,
       u.username,
       u.email,
       u.status,
       u.last_login AS "lastLogin",
       u.created_at AS "createdAt",
       r.role_name  AS "roleName"
     FROM users u
     LEFT JOIN roles r ON r.role_id = u.role_id
     WHERE r.role_name IN ('admin', 'super_admin')
     ORDER BY u.created_at DESC`,
  );
  return result.rows;
}

async function findRoleIdByName(roleName) {
  const result = await query('SELECT role_id FROM roles WHERE role_name = $1', [roleName]);
  return result.rows[0]?.role_id || null;
}

async function createAdmin({
  username, email, password, roleName = 'admin',
}) {
  const roleId = await findRoleIdByName(roleName);
  const passwordHash = await bcrypt.hash(password, 12);

  const result = await query(
    `INSERT INTO users (username, email, password_hash, role_id, status)
     VALUES ($1, $2, $3, $4, 'active')
     RETURNING user_id AS id, username, email, status, created_at AS "createdAt"`,
    [username, email, passwordHash, roleId],
  );
  return result.rows[0];
}

async function setStatus(id, status) {
  const result = await query(
    `UPDATE users SET status = $1, updated_at = NOW()
     WHERE user_id = $2
     RETURNING user_id AS id, username, email, status`,
    [status, id],
  );
  return result.rows[0] || null;
}

module.exports = {
  findByUsername, findAdminForLogin, touchLastLogin, findById, findAllAdmins, createAdmin, setStatus,
};
