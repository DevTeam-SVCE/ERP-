/**
 * Auth service (BACKEND_PLAN §2).
 *
 *  - One credential check for every portal: the password must match AND the
 *    user must actively hold a role that opens the portal (portalGate). Any
 *    failure is the same 401 INVALID_CREDENTIALS and counts towards lockout.
 *  - Sessions live in refresh_tokens (one family per login). Access tokens
 *    carry { sub, sid, portal }; every request re-loads roles from the DB.
 *  - The legacy endpoints (/auth/admin/login, /auth/faculty/login,
 *    /auth/login without `portal`, /hod/auth/login) keep their response
 *    shapes and token lifetime but go through the same check and get a
 *    session, so logout and revocation work for them too.
 *
 * Never logged or returned: passwords, hashes, tokens other than the
 * caller's own new ones.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { ApiError } = require('../utils/response');
const { logger } = require('../utils/logger');
const authRepo = require('../repositories/authRepository');
const facultyRepo = require('../repositories/faculty.repository');
const { PORTALS, portalAllowed, portalsFor, activeRoles } = require('./portalGate');

const INVALID_CREDENTIALS = 'Invalid credentials.';
const BCRYPT_COST = 12;

// Compared against when no account matched, so response time does not reveal
// whether an identifier exists.
let dummyHash = null;
const getDummyHash = () => {
  if (!dummyHash) dummyHash = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), 10);
  return dummyHash;
};

const invalidCredentials = () => new ApiError(401, INVALID_CREDENTIALS, null, 'INVALID_CREDENTIALS');
const sessionInvalid = () => new ApiError(401, 'Session is no longer valid. Please login again.', null, 'SESSION_INVALID');

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const newRawToken = () => crypto.randomBytes(48).toString('base64url');
const lockKey = (identifier) => `login:${String(identifier || '').trim().toLowerCase()}`;
const refreshTtlSeconds = () => config.auth.refreshTtlDays * 24 * 60 * 60;

// ─── Presentation helpers ───────────────────────────────────────────────────

function displayName(p) {
  return p.faculty?.name || p.student?.name || p.staff?.name || p.parent?.name || p.username;
}

const publicRole = (r) => ({
  role: r.role,
  departmentId: r.departmentId,
  departmentCode: r.departmentCode,
  sectionId: r.sectionId,
  academicYear: r.academicYear,
});

function describeUser(principal, portal) {
  return {
    userId: principal.userId,
    name: displayName(principal),
    portal,
    mustChangePassword: principal.mustChangePassword,
    roles: activeRoles(principal, portal).map(publicRole),
    portals: portalsFor(principal),
  };
}

/**
 * The req.user shape existing controllers read (id, departmentCode, isHOD,
 * roles, role, isAdmin), computed from the database — never from claims.
 */
function buildLegacyUser(principal, portal) {
  const roles = activeRoles(principal, portal);
  const names = new Set(roles.map((r) => r.role));
  const base = {
    userId: principal.userId,
    portal,
    username: principal.username,
    email: principal.email,
    isAdmin: false,
    isHOD: false,
  };

  if (portal === 'admin') {
    return {
      ...base, id: principal.userId, role: names.has('super_admin') ? 'super_admin' : 'admin', isAdmin: true,
    };
  }

  if (principal.faculty && ['faculty', 'hod', 'dean', 'principal', 'md'].includes(portal)) {
    const isHOD = names.has('hod');
    const coordinator = [...new Set(roles.filter((r) => r.role.endsWith('_coordinator'))
      .map((r) => r.role.toUpperCase()))];
    const legacyRoles = ['FACULTY', ...coordinator];
    if (isHOD) legacyRoles.push('HOD');
    return {
      ...base,
      id: principal.faculty.employeeId,
      facultyId: principal.faculty.facultyId,
      departmentCode: principal.faculty.departmentCode,
      roles: legacyRoles,
      isHOD,
    };
  }

  return { ...base, id: principal.userId, roles: [...names] };
}

function signAccess(principal, portal, sid, expiresIn, extraClaims = {}) {
  return jwt.sign(
    { ...extraClaims, sub: String(principal.userId), sid, portal },
    config.jwt.secret,
    { expiresIn },
  );
}

const secondsLeft = (token) => {
  const { exp, iat } = jwt.decode(token);
  return exp - iat;
};

// ─── Credential check (all portals) ─────────────────────────────────────────

/**
 * @param {object}   o
 * @param {string}   o.portal
 * @param {string}   o.identifier
 * @param {string}   o.password
 * @param {Function} [o.extraCheck]  (principal) => boolean, e.g. HOD department
 * @returns principal
 */
async function verifyCredentials({ portal, identifier, password, ip, extraCheck }) {
  if (!PORTALS.includes(portal)) {
    throw new ApiError(400, 'Unknown portal.', [{ field: 'portal' }], 'VALIDATION_FAILED');
  }
  const key = lockKey(identifier);

  if (await authRepo.getLock(key)) {
    await authRepo.audit(null, 'LOGIN_LOCKED', { portal, identifier, ip });
    throw new ApiError(429, 'Too many failed login attempts. Try again later.', null, 'ACCOUNT_LOCKED');
  }

  const candidates = await authRepo.findLoginCandidates(portal, identifier);
  let matched = null;
  for (const c of candidates) {
    // eslint-disable-next-line no-await-in-loop
    if (c.passwordHash && await bcrypt.compare(String(password), c.passwordHash)) {
      matched = c;
      break;
    }
  }
  if (!candidates.length) await bcrypt.compare(String(password), getDummyHash());

  const principal = matched ? await authRepo.loadPrincipal(matched.userId) : null;
  const allowed = !!principal && portalAllowed(principal, portal) && (!extraCheck || extraCheck(principal));

  if (!allowed) {
    await authRepo.registerFailure(key, ip, config.auth.maxFailedLogins, config.auth.lockMinutes);
    await authRepo.audit(matched ? matched.userId : null, 'LOGIN_FAILED', {
      portal, identifier, ip, reason: matched ? 'portal_not_allowed' : 'bad_credentials',
    });
    throw invalidCredentials();
  }

  if (principal.tempPasswordExpired) {
    // Right password, but a temporary one past its time (admin reset / new account).
    await authRepo.audit(principal.userId, 'LOGIN_FAILED', { portal, identifier, ip, reason: 'temporary_password_expired' });
    throw new ApiError(401, 'Your temporary password has expired. Ask the admin office for a new one.', null, 'TEMP_PASSWORD_EXPIRED');
  }
  await authRepo.clearFailures(key);
  return principal;
}

async function openSession(principal, portal, { ip, userAgent }) {
  const familyId = crypto.randomUUID();
  const refreshToken = newRawToken();
  await authRepo.createSessionToken({
    userId: principal.userId, familyId, tokenHash: sha256(refreshToken), portal,
    ttlSeconds: refreshTtlSeconds(), ip, userAgent,
  });
  const accessToken = signAccess(principal, portal, familyId, config.auth.accessTtl);
  return {
    accessToken, expiresIn: secondsLeft(accessToken), refreshToken, familyId,
  };
}

/** Session for a legacy endpoint: one token, JWT_EXPIRES_IN, revocable. */
async function openLegacySession(principal, portal, { ip, userAgent }) {
  const sid = crypto.randomUUID();
  const token = signAccess(principal, portal, sid, config.jwt.expiresIn, {
    lg: 1, ...buildLegacyUser(principal, portal),
  });
  await authRepo.createSessionToken({
    userId: principal.userId,
    familyId: sid,
    tokenHash: sha256(newRawToken()), // never handed out: a legacy session cannot be refreshed
    portal,
    ttlSeconds: secondsLeft(token),
    ip,
    userAgent,
  });
  return token;
}

async function afterLogin(principal, portal, ip) {
  await authRepo.touchLastLogin(principal.userId);
  await authRepo.audit(principal.userId, 'LOGIN_SUCCESS', { portal, ip });
  logger.info(`Login: user ${principal.userId} (${portal})`);
}

// ─── Portal login, refresh, logout, password ────────────────────────────────

async function portalLogin({ portal, identifier, password, ip, userAgent }) {
  const principal = await verifyCredentials({ portal, identifier, password, ip });
  const session = await openSession(principal, portal, { ip, userAgent });
  await afterLogin(principal, portal, ip);
  return {
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
    refreshToken: session.refreshToken,
    user: describeUser(principal, portal),
  };
}

async function refresh({ refreshToken, ip, userAgent }) {
  if (!refreshToken || typeof refreshToken !== 'string') throw sessionInvalid();

  let principal = null;
  let nextRaw = null;
  const result = await authRepo.rotateRefreshToken(sha256(refreshToken), async ({ userId, portal }) => {
    const p = await authRepo.loadPrincipal(userId);
    if (!portalAllowed(p, portal)) return null;
    principal = p;
    nextRaw = newRawToken();
    return { tokenHash: sha256(nextRaw), ttlSeconds: refreshTtlSeconds() };
  }, { ip, userAgent });

  if (result.outcome === 'reused') {
    await authRepo.audit(result.userId, 'REFRESH_TOKEN_REUSED', { ip, familyId: result.familyId });
    logger.warn(`Refresh token reuse detected for user ${result.userId}; session family revoked`);
    throw sessionInvalid();
  }
  if (result.outcome !== 'rotated') throw sessionInvalid();

  const accessToken = signAccess(principal, result.portal, result.familyId, config.auth.accessTtl);
  return {
    accessToken,
    expiresIn: secondsLeft(accessToken),
    refreshToken: nextRaw,
    user: describeUser(principal, result.portal),
  };
}

async function logout(principal) {
  if (principal?.sid) await authRepo.revokeFamily(principal.sid, 'logout');
  if (principal) await authRepo.audit(principal.userId, 'LOGOUT', { portal: principal.portal });
}

async function switchPortal(principal, portal, { ip, userAgent }) {
  if (!PORTALS.includes(portal) || !portalAllowed(principal, portal)) {
    throw new ApiError(403, 'You cannot open that portal.', null, 'FORBIDDEN');
  }
  const session = await openSession(principal, portal, { ip, userAgent });
  await authRepo.audit(principal.userId, 'PORTAL_SWITCH', { from: principal.portal, to: portal, ip });
  return {
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
    refreshToken: session.refreshToken,
    user: describeUser(principal, portal),
  };
}

/** Policy: 8–100 characters, at least one letter and one digit, not the username. */
function passwordPolicyErrors(password, username) {
  const errors = [];
  const pw = String(password || '');
  if (pw.length < 8 || pw.length > 100) errors.push('must be 8-100 characters');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) errors.push('must contain a letter and a digit');
  if (username && pw.toLowerCase() === String(username).toLowerCase()) errors.push('must not be the username');
  return errors;
}

async function changePassword(principal, { currentPassword, newPassword }) {
  const hash = await authRepo.findPasswordHash(principal.userId);
  if (!hash || !await bcrypt.compare(String(currentPassword || ''), hash)) {
    throw new ApiError(400, 'Current password is incorrect.',
      [{ field: 'currentPassword', message: 'Current password is incorrect.' }], 'VALIDATION_FAILED');
  }
  const errors = passwordPolicyErrors(newPassword, principal.username);
  if (await bcrypt.compare(String(newPassword || ''), hash)) errors.push('must differ from the current password');
  if (errors.length) {
    throw new ApiError(400, `New password ${errors.join('; ')}.`,
      errors.map((message) => ({ field: 'newPassword', message })), 'VALIDATION_FAILED');
  }

  await authRepo.setPassword(principal.userId, await bcrypt.hash(String(newPassword), BCRYPT_COST));
  await authRepo.revokeUserSessions(principal.userId, 'password_changed', principal.sid || null);
  await authRepo.audit(principal.userId, 'PASSWORD_CHANGED', { portal: principal.portal });
}

function me(principal) {
  const user = describeUser(principal, principal.portal);
  return {
    ...user,
    username: principal.username,
    email: principal.email,
    faculty: principal.faculty && {
      facultyId: principal.faculty.facultyId,
      employeeId: principal.faculty.employeeId,
      departmentCode: principal.faculty.departmentCode,
    },
    student: principal.student && {
      libraryId: principal.student.libraryId,
      usn: principal.student.usn,
      sectionId: principal.student.sectionId,
    },
    parent: principal.parent && { parentId: principal.parent.parentId, children: principal.parent.childCount },
    staff: principal.staff && { staffId: principal.staff.staffId, labs: principal.staff.activeLabCount },
  };
}

// ─── Legacy endpoints (unchanged response shapes) ───────────────────────────

/** POST /auth/admin/login, POST /auth/login without departmentCode / portal. */
async function adminLogin({ username, password, ip, userAgent }) {
  const principal = await verifyCredentials({ portal: 'admin', identifier: username, password, ip });
  const token = await openLegacySession(principal, 'admin', { ip, userAgent });
  await afterLogin(principal, 'admin', ip);
  const legacy = buildLegacyUser(principal, 'admin');
  return {
    token,
    user: {
      id: principal.userId, username: principal.username, fullName: principal.username, role: legacy.role,
    },
  };
}

/**
 * POST /auth/faculty/login. With departmentCode this is the HOD portal: the
 * user must actively hold `hod` for that department.
 */
async function facultyLogin({ departmentCode, username, password, ip, userAgent }) {
  const portal = departmentCode ? 'hod' : 'faculty';
  const code = departmentCode ? String(departmentCode).trim().toUpperCase() : null;
  const principal = await verifyCredentials({
    portal,
    identifier: username,
    password,
    ip,
    extraCheck: code
      ? (p) => p.roles.some((r) => r.role === 'hod' && String(r.departmentCode || '').toUpperCase() === code)
      : null,
  });

  const token = await openLegacySession(principal, portal, { ip, userAgent });
  await afterLogin(principal, portal, ip);

  const isHOD = principal.roles.some((r) => r.role === 'hod');
  const faculty = await facultyRepo.findById(principal.faculty.facultyId);
  return { token, faculty: _sanitizeFaculty({ ...faculty, isHod: isHOD }), isHOD };
}

/** POST /hod/auth/login (by e-mail) — the HOD portal. */
async function hodEmailLogin({ email, password, ip, userAgent }) {
  const principal = await verifyCredentials({ portal: 'hod', identifier: email, password, ip });
  const token = await openLegacySession(principal, 'hod', { ip, userAgent });
  await afterLogin(principal, 'hod', ip);
  return {
    token,
    user: {
      id: principal.faculty.facultyId, name: principal.faculty.name, email: principal.email, role: 'hod',
    },
  };
}

/** Universal legacy login — departmentCode present → HOD portal, else admin. */
async function login({ departmentCode, username, password, ip, userAgent }) {
  if (departmentCode) return facultyLogin({ departmentCode, username, password, ip, userAgent });
  return adminLogin({ username, password, ip, userAgent });
}

/** GET /auth/me for a legacy session: the shapes the current frontends read. */
async function legacyMe(principal) {
  if (principal.portal === 'admin') {
    const legacy = buildLegacyUser(principal, 'admin');
    return {
      id: principal.userId, username: principal.username, fullName: principal.username, role: legacy.role, isActive: true,
    };
  }
  if (principal.faculty) {
    const isHOD = principal.roles.some((r) => r.role === 'hod');
    const faculty = await facultyRepo.findById(principal.faculty.facultyId);
    return _sanitizeFaculty({ ...faculty, isHod: isHOD });
  }
  return me(principal);
}

/** Strip sensitive fields from a faculty row. */
function _sanitizeFaculty(faculty) {
  const {
    passwordHash, password_hash, login_user_id, login_status, login_must_change_password, ...safe
  } = faculty;

  const roles = faculty.coordinatorRoles
    ? faculty.coordinatorRoles.split(',').map((r) => ({ role: { name: r.trim(), slug: r.trim() } }))
    : [];

  const isHOD = faculty.isHod === true;
  if (isHOD) {
    roles.push({ role: { name: 'Faculty', slug: 'FACULTY' } });
    roles.push({ role: { name: 'HOD', slug: 'HOD' } });
  }

  return { ...safe, isHod: isHOD, roles, isHOD };
}

module.exports = {
  // portal API
  portalLogin,
  refresh,
  logout,
  switchPortal,
  changePassword,
  me,
  passwordPolicyErrors,
  // legacy endpoints
  login,
  adminLogin,
  facultyLogin,
  hodEmailLogin,
  legacyMe,
  // shared with the authenticate middleware
  buildLegacyUser,
  sessionInvalid,
};
