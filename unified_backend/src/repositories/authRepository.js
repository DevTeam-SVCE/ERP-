/**
 * Auth repository — logins, principals, sessions, lockout.
 *
 * Password hashes leave this module only inside findLoginCandidates() results,
 * for bcrypt.compare in the auth service. Nothing here logs them.
 */

const { query, pool } = require('../config/db');

// ─── Login lookup ───────────────────────────────────────────────────────────

/**
 * Login candidates for an identifier on a portal. Several rows are possible
 * (e.g. two parents sharing a phone number); the service checks the password
 * against each. Students: USN, or library_id when the USN is not assigned yet.
 * Parents: phone (last 10 digits) or e-mail. Everyone else: username or e-mail.
 */
async function findLoginCandidates(portal, identifier) {
  const id = String(identifier || '').trim();
  if (!id) return [];

  if (portal === 'student') {
    const { rows } = await query(
      `SELECT u.user_id AS "userId", u.password_hash AS "passwordHash"
         FROM users u
         JOIN students s ON s.library_id = u.student_id
        WHERE (NULLIF(btrim(s.usn), '') IS NOT NULL AND upper(s.usn) = upper($1))
           OR (NULLIF(btrim(s.usn), '') IS NULL AND s.library_id = $1)
        LIMIT 5`,
      [id],
    );
    return rows;
  }

  if (portal === 'parent') {
    const digits = id.replace(/\D/g, '');
    const { rows } = await query(
      `SELECT u.user_id AS "userId", u.password_hash AS "passwordHash"
         FROM parents p
         JOIN users u ON u.user_id = p.user_id
        WHERE ($2::text <> '' AND right(regexp_replace(p.phone, '\\D', '', 'g'), 10) = $2)
           OR lower(p.email) = lower($1)
           OR lower(u.email) = lower($1)
        LIMIT 5`,
      [id, digits.length >= 10 ? digits.slice(-10) : ''],
    );
    return rows;
  }

  const { rows } = await query(
    `SELECT u.user_id AS "userId", u.password_hash AS "passwordHash"
       FROM users u
      WHERE u.username = $1 OR lower(u.email) = lower($1)
      LIMIT 5`,
    [id],
  );
  return rows;
}

async function findPasswordHash(userId) {
  const { rows } = await query('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
  return rows[0]?.password_hash || null;
}

async function setPassword(userId, passwordHash) {
  await query(
    `UPDATE users
        SET password_hash = $2, must_change_password = FALSE,
            temp_password_expires_at = NULL, password_changed_at = NOW(), updated_at = NOW()
      WHERE user_id = $1`,
    [userId, passwordHash],
  );
}

async function touchLastLogin(userId) {
  await query('UPDATE users SET last_login = NOW() WHERE user_id = $1', [userId]);
}

// ─── Principal ──────────────────────────────────────────────────────────────

/**
 * Everything an access decision needs, in one query: account status, the
 * linked person, active roles with their scope, and (when sid is given)
 * whether the session is still open.
 */
async function loadPrincipal(userId, sid = null) {
  const { rows } = await query(
    `SELECT u.user_id, u.username, u.email, u.status, u.must_change_password,
            (u.must_change_password AND u.temp_password_expires_at IS NOT NULL
             AND u.temp_password_expires_at < NOW()) AS temp_password_expired,
            u.faculty_id, u.student_id, u.staff_id,
            f.employee_id, f.name AS faculty_name, f.status AS faculty_status,
            f.department_id AS faculty_department_id, fd.department_code AS faculty_department_code,
            s.name AS student_name, s.usn, s.status AS student_status,
            s.section_id AS student_section_id, sec.department_id AS student_department_id,
            st.name AS staff_name, st.status AS staff_status,
            p.parent_id, p.name AS parent_name, p.status AS parent_status,
            (SELECT count(*) FROM student_parents sp WHERE sp.parent_id = p.parent_id)::int AS child_count,
            (SELECT count(*) FROM lab_staff_assignments la
              WHERE la.staff_id = u.staff_id AND la.is_active
                AND (la.end_date IS NULL OR la.end_date >= CURRENT_DATE))::int AS lab_count,
            COALESCE((
              SELECT json_agg(json_build_object(
                       'role', r.role_name,
                       'departmentId', ur.scope_department_id,
                       'departmentCode', d.department_code,
                       'sectionId', ur.scope_section_id,
                       'academicYear', ur.scope_academic_year)
                     ORDER BY r.role_name)
                FROM user_roles ur
                JOIN roles r ON r.role_id = ur.role_id
                LEFT JOIN departments d ON d.department_id = ur.scope_department_id
               WHERE ur.user_id = u.user_id AND ur.is_active), '[]'::json) AS roles,
            CASE WHEN $2::uuid IS NULL THEN NULL ELSE EXISTS (
              SELECT 1 FROM refresh_tokens rt
               WHERE rt.family_id = $2::uuid AND rt.user_id = u.user_id
                 AND rt.revoked = FALSE AND rt.expires_at > NOW()) END AS session_active
       FROM users u
       LEFT JOIN faculty f             ON f.faculty_id = u.faculty_id
       LEFT JOIN departments fd        ON fd.department_id = f.department_id
       LEFT JOIN students s            ON s.library_id = u.student_id
       LEFT JOIN sections sec          ON sec.section_id = s.section_id
       LEFT JOIN non_teaching_staff st ON st.staff_id = u.staff_id
       LEFT JOIN parents p             ON p.user_id = u.user_id
      WHERE u.user_id = $1`,
    [userId, sid],
  );
  const r = rows[0];
  if (!r) return null;

  return {
    userId: Number(r.user_id),
    username: r.username,
    email: r.email,
    status: r.status,
    mustChangePassword: r.must_change_password === true,
    tempPasswordExpired: r.temp_password_expired === true,
    sessionActive: r.session_active,
    roles: (r.roles || []).map((x) => ({
      role: x.role,
      departmentId: x.departmentId == null ? null : Number(x.departmentId),
      departmentCode: x.departmentCode || null,
      sectionId: x.sectionId == null ? null : Number(x.sectionId),
      academicYear: x.academicYear || null,
    })),
    faculty: r.faculty_id == null ? null : {
      facultyId: Number(r.faculty_id),
      employeeId: r.employee_id,
      name: r.faculty_name,
      status: r.faculty_status,
      departmentId: r.faculty_department_id == null ? null : Number(r.faculty_department_id),
      departmentCode: r.faculty_department_code,
    },
    student: r.student_id == null ? null : {
      libraryId: r.student_id,
      usn: r.usn,
      name: r.student_name,
      status: r.student_status,
      sectionId: r.student_section_id == null ? null : Number(r.student_section_id),
      departmentId: r.student_department_id == null ? null : Number(r.student_department_id),
    },
    staff: r.staff_id == null ? null : {
      staffId: Number(r.staff_id),
      name: r.staff_name,
      status: r.staff_status,
      activeLabCount: r.lab_count,
    },
    parent: r.parent_id == null ? null : {
      parentId: Number(r.parent_id),
      name: r.parent_name,
      status: r.parent_status,
      childCount: r.child_count,
    },
  };
}

/**
 * Map a token issued before sessions existed (no `sub` claim) to its users
 * row. Only the identity is taken from the claims; roles always come from the
 * database. Returns { userId, portal } or null.
 */
async function resolveLegacyClaims(claims) {
  if (claims.isAdmin === true || claims.role === 'admin' || claims.role === 'super_admin') {
    const { rows } = await query('SELECT user_id FROM users WHERE user_id::text = $1::text', [String(claims.id)]);
    return rows[0] ? { userId: Number(rows[0].user_id), portal: 'admin' } : null;
  }
  if (claims.departmentCode !== undefined || Array.isArray(claims.roles)) {
    const { rows } = await query(
      `SELECT u.user_id FROM faculty f JOIN users u ON u.faculty_id = f.faculty_id
        WHERE f.employee_id = $1`,
      [String(claims.id)],
    );
    return rows[0] ? { userId: Number(rows[0].user_id), portal: 'faculty' } : null;
  }
  if (claims.email) {
    const { rows } = await query(
      'SELECT u.user_id FROM users u WHERE u.faculty_id::text = $1::text',
      [String(claims.id)],
    );
    return rows[0] ? { userId: Number(rows[0].user_id), portal: 'hod' } : null;
  }
  return null;
}

// ─── Lockout (login_attempts) ───────────────────────────────────────────────

async function getLock(key) {
  const { rows } = await query(
    'SELECT locked_until FROM login_attempts WHERE attempt_key = $1 AND locked_until > NOW()',
    [key],
  );
  return rows[0]?.locked_until || null;
}

/**
 * Count a failure. Failures older than the lock window start a new count;
 * reaching maxFailed locks the key for lockMinutes. Returns the lock time or null.
 */
async function registerFailure(key, ip, maxFailed, lockMinutes) {
  const { rows } = await query(
    `INSERT INTO login_attempts (attempt_key, failed_count, first_failed_at, last_failed_at, last_ip, updated_at)
     VALUES ($1, 1, NOW(), NOW(), $2, NOW())
     ON CONFLICT (attempt_key) DO UPDATE SET
       failed_count = CASE
         WHEN login_attempts.first_failed_at < NOW() - make_interval(mins => $3) THEN 1
         ELSE login_attempts.failed_count + 1 END,
       first_failed_at = CASE
         WHEN login_attempts.first_failed_at < NOW() - make_interval(mins => $3) THEN NOW()
         ELSE login_attempts.first_failed_at END,
       last_failed_at = NOW(), last_ip = $2, updated_at = NOW()
     RETURNING failed_count`,
    [key, ip || null, lockMinutes],
  );
  if (rows[0].failed_count >= maxFailed) {
    const lock = await query(
      `UPDATE login_attempts SET locked_until = NOW() + make_interval(mins => $2), updated_at = NOW()
        WHERE attempt_key = $1 RETURNING locked_until`,
      [key, lockMinutes],
    );
    return lock.rows[0].locked_until;
  }
  return null;
}

async function clearFailures(key) {
  await query('DELETE FROM login_attempts WHERE attempt_key = $1', [key]);
}

// ─── Sessions (refresh_tokens) ──────────────────────────────────────────────

async function createSessionToken({ userId, familyId, tokenHash, portal, ttlSeconds, ip, userAgent }) {
  const { rows } = await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, family_id, portal, ip, user_agent)
     VALUES ($1, $2, NOW() + make_interval(secs => $3), $4::uuid, $5, $6, $7)
     RETURNING token_id, expires_at`,
    [userId, tokenHash, ttlSeconds, familyId, portal, ip || null, userAgent ? String(userAgent).slice(0, 255) : null],
  );
  return rows[0];
}

/**
 * Rotate a refresh token inside one transaction. Returns
 *   { outcome: 'rotated', userId, portal, familyId }
 *   { outcome: 'reused', userId, familyId }       — a rotated token came back: family revoked
 *   { outcome: 'invalid' }                        — unknown, revoked or expired
 * `issue(row)` is called inside the transaction with the old row and must
 * return { tokenHash, ttlSeconds } for the replacement, or null to refuse
 * (the family is then revoked with reason 'access_lost').
 */
async function rotateRefreshToken(tokenHash, issue, { ip, userAgent } = {}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `SELECT token_id, user_id, family_id, portal, revoked, revoked_reason, expires_at > NOW() AS live
         FROM refresh_tokens WHERE token_hash = $1 FOR UPDATE`,
      [tokenHash],
    );
    const row = rows[0];
    if (!row) { await client.query('ROLLBACK'); return { outcome: 'invalid' }; }

    if (row.revoked) {
      if (row.revoked_reason === 'rotated') {
        await client.query(
          `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW(), revoked_reason = 'reuse_detected'
            WHERE family_id = $1 AND revoked = FALSE`,
          [row.family_id],
        );
        await client.query('COMMIT');
        return { outcome: 'reused', userId: Number(row.user_id), familyId: row.family_id };
      }
      await client.query('ROLLBACK');
      return { outcome: 'invalid' };
    }
    if (!row.live) { await client.query('ROLLBACK'); return { outcome: 'invalid' }; }

    const next = await issue({ userId: Number(row.user_id), portal: row.portal, familyId: row.family_id });
    if (!next) {
      await client.query(
        `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW(), revoked_reason = 'access_lost'
          WHERE family_id = $1 AND revoked = FALSE`,
        [row.family_id],
      );
      await client.query('COMMIT');
      return { outcome: 'invalid', userId: Number(row.user_id) };
    }

    const ins = await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, family_id, portal, ip, user_agent)
       VALUES ($1, $2, NOW() + make_interval(secs => $3), $4, $5, $6, $7)
       RETURNING token_id`,
      [row.user_id, next.tokenHash, next.ttlSeconds, row.family_id, row.portal,
        ip || null, userAgent ? String(userAgent).slice(0, 255) : null],
    );
    await client.query(
      `UPDATE refresh_tokens
          SET revoked = TRUE, revoked_at = NOW(), revoked_reason = 'rotated',
              replaced_by_token_id = $2, last_used_at = NOW()
        WHERE token_id = $1`,
      [row.token_id, ins.rows[0].token_id],
    );
    await client.query('COMMIT');
    return { outcome: 'rotated', userId: Number(row.user_id), portal: row.portal, familyId: row.family_id };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function revokeFamily(familyId, reason) {
  await query(
    `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW(), revoked_reason = $2
      WHERE family_id = $1::uuid AND revoked = FALSE`,
    [familyId, reason],
  );
}

async function revokeUserSessions(userId, reason, exceptFamilyId = null) {
  await query(
    `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW(), revoked_reason = $2
      WHERE user_id = $1 AND revoked = FALSE
        AND ($3::uuid IS NULL OR family_id <> $3::uuid)`,
    [userId, reason, exceptFamilyId],
  );
}

// ─── Audit ──────────────────────────────────────────────────────────────────

/** Auth events. `details` must never contain a password, hash or token. */
async function audit(userId, action, details) {
  await query(
    `INSERT INTO audit_logs (user_id, action, module, record_id, new_value)
     VALUES ($1, $2, 'auth', $3, $4::jsonb)`,
    [userId || null, action, userId ? String(userId) : null, JSON.stringify(details || {})],
  );
}

module.exports = {
  findLoginCandidates,
  findPasswordHash,
  setPassword,
  touchLastLogin,
  loadPrincipal,
  resolveLegacyClaims,
  getLock,
  registerFailure,
  clearFailures,
  createSessionToken,
  rotateRefreshToken,
  revokeFamily,
  revokeUserSessions,
  audit,
};
