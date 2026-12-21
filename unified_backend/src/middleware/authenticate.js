/**
 * Authentication middleware (BACKEND_PLAN §2.3).
 *
 * The token only identifies the user, the session and the portal. Every
 * request re-loads the account status, the session and the ACTIVE roles from
 * the database, so a deactivated account, a revoked role or a logged-out
 * session stops working on the next request — role claims inside a token are
 * never trusted.
 *
 * Sets:
 *   req.principal — { userId, portal, sid, roles[], faculty, student, staff, parent, ... }
 *   req.user      — the legacy shape existing controllers read (id,
 *                   departmentCode, isHOD, roles, role, isAdmin), computed
 *                   from req.principal.
 */

const { verifyToken } = require('../utils/jwt');
const { ApiError } = require('../utils/response');
const authRepo = require('../repositories/authRepository');
const { portalAllowed } = require('../services/portalGate');
const { buildLegacyUser, sessionInvalid } = require('../services/authService');

// The only routes open while a password change is pending.
const PASSWORD_CHANGE_ALLOWED = new Set([
  '/api/auth/me',
  '/api/auth/change-password',
  '/api/auth/logout',
]);

function extractToken(req) {
  const header = req.headers.authorization;
  if (header) {
    const [scheme, value] = header.split(' ');
    if (scheme === 'Bearer' && value) return value;
  }
  return req.cookies?.token || null;
}

/**
 * Resolve req.principal / req.user once per request. Throws ApiError.
 */
async function resolvePrincipal(req) {
  if (req.principal) return req.principal;

  const token = extractToken(req);
  if (!token) throw new ApiError(401, 'Authentication token missing', null, 'UNAUTHENTICATED');

  let claims;
  try {
    claims = verifyToken(token);
  } catch (err) {
    if (err.message === 'Token has expired') {
      throw new ApiError(401, 'Token expired. Please login again.', null, 'TOKEN_EXPIRED');
    }
    throw new ApiError(401, 'Invalid token', null, 'SESSION_INVALID');
  }

  let userId;
  let portal;
  let sid = null;
  if (claims.sub) {
    userId = Number(claims.sub);
    portal = claims.portal;
    sid = claims.sid || null;
    if (!sid || !Number.isFinite(userId)) throw sessionInvalid();
  } else {
    // Token issued before sessions existed: identity only, roles from the DB.
    const legacy = await authRepo.resolveLegacyClaims(claims);
    if (!legacy) throw sessionInvalid();
    ({ userId, portal } = legacy);
  }

  const principal = await authRepo.loadPrincipal(userId, sid);
  if (!principal
      || principal.status !== 'active'
      || (sid && principal.sessionActive !== true)
      || !portalAllowed(principal, portal)) {
    throw sessionInvalid();
  }

  const path = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/+$/, '');
  if (principal.mustChangePassword && !PASSWORD_CHANGE_ALLOWED.has(path)) {
    throw new ApiError(403, 'You must change your password before continuing.', null, 'PASSWORD_CHANGE_REQUIRED');
  }

  req.principal = {
    ...principal, portal, sid, legacySession: claims.lg === 1 || !claims.sub,
  };
  req.user = buildLegacyUser(principal, portal);
  return req.principal;
}

const authenticate = (req, res, next) => {
  resolvePrincipal(req).then(() => next(), next);
};

/** Legacy: HOD privileges, from the database-derived req.user. */
const requireHOD = (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required', null, 'UNAUTHENTICATED'));
  if (req.user.isHOD !== true) {
    return next(new ApiError(403, 'Access denied. HOD privileges required.', null, 'FORBIDDEN'));
  }
  return next();
};

/** Legacy: requireRole('SPORTS', ...) against the database-derived req.user.roles. */
const requireRole = (...roleSlugs) => (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required', null, 'UNAUTHENTICATED'));
  const userRoles = req.user.roles || [];
  if (!roleSlugs.some((slug) => userRoles.includes(slug))) {
    return next(new ApiError(403, `Access denied. Required role(s): ${roleSlugs.join(', ')}`, null, 'FORBIDDEN'));
  }
  return next();
};

/** Legacy: admin privileges — only an admin-portal session of an active admin. */
const requireAdmin = (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required', null, 'UNAUTHENTICATED'));
  if (req.user.isAdmin !== true) {
    return next(new ApiError(403, 'Access denied. Admin privileges required.', null, 'FORBIDDEN'));
  }
  return next();
};

/** Legacy: same department as req.targetDepartmentCode (when set). */
const requireSameDepartment = (req, res, next) => {
  if (!req.user) return next(new ApiError(401, 'Authentication required', null, 'UNAUTHENTICATED'));
  if (req.targetDepartmentCode && req.user.departmentCode !== req.targetDepartmentCode) {
    return next(new ApiError(403, 'Access denied. Cross-department operation not allowed.', null, 'FORBIDDEN'));
  }
  return next();
};

/** Sets req.user when a valid session is presented; never fails. */
const optionalAuth = (req, res, next) => {
  resolvePrincipal(req).then(() => next(), () => next());
};

module.exports = {
  authenticate,
  resolvePrincipal,
  requireHOD,
  requireRole,
  requireAdmin,
  requireSameDepartment,
  optionalAuth,
};
