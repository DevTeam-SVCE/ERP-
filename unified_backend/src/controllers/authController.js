/**
 * Auth controller — HTTP only; rules live in services/authService.js.
 *
 * New portal API (docs/api/auth.md):
 *   POST /auth/login {portal, identifier, password, client?}   POST /auth/refresh
 *   POST /auth/logout   GET /auth/me   POST /auth/change-password   POST /auth/switch-portal
 * Legacy (unchanged shapes): POST /auth/admin/login, POST /auth/faculty/login,
 *   POST /auth/login {username, password, departmentCode?}
 */

const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const { successResponse } = require('../utils/response');
const config = require('../config');
const authService = require('../services/authService');

const REFRESH_COOKIE = 'refresh_token';
const isProd = () => process.env.NODE_ENV === 'production';

const clientInfo = (req) => ({ ip: req.ip, userAgent: req.get('User-Agent') });

function setLegacyCookie(res, token) {
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProd(),
    sameSite: 'strict',
    maxAge: 8 * 60 * 60 * 1000,
  });
}

/**
 * Web clients get the refresh token as an httpOnly cookie scoped to
 * /api/auth; app clients get it in the body (BACKEND_PLAN Q5).
 */
function deliverSession(req, res, result, statusCode = 200) {
  const client = req.body?.client === 'app' ? 'app' : 'web';
  const data = {
    accessToken: result.accessToken,
    expiresIn: result.expiresIn,
    user: result.user,
  };
  if (client === 'app') {
    data.refreshToken = result.refreshToken;
  } else {
    res.cookie(REFRESH_COOKIE, result.refreshToken, {
      httpOnly: true,
      secure: isProd(),
      sameSite: 'strict',
      path: '/api/auth',
      maxAge: config.auth.refreshTtlDays * 24 * 60 * 60 * 1000,
    });
  }
  return success(res, data, null, statusCode);
}

// ─── New portal API ─────────────────────────────────────────────────────────

const portalLogin = asyncHandler(async (req, res) => {
  const { portal, identifier, password } = req.body;
  const result = await authService.portalLogin({ portal, identifier, password, ...clientInfo(req) });
  return deliverSession(req, res, result);
});

const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.body?.refreshToken || req.cookies?.[REFRESH_COOKIE];
  try {
    const result = await authService.refresh({ refreshToken, ...clientInfo(req) });
    return deliverSession(req, res, result);
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
    throw err;
  }
});

const switchPortal = asyncHandler(async (req, res) => {
  const result = await authService.switchPortal(req.principal, req.body.portal, clientInfo(req));
  return deliverSession(req, res, result);
});

const changePassword = asyncHandler(async (req, res) => {
  await authService.changePassword(req.principal, req.body);
  return success(res, { changed: true });
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.principal);
  res.clearCookie('token');
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  return successResponse(res, null, 'Logged out successfully');
});

const getMe = asyncHandler(async (req, res) => {
  if (req.principal.legacySession) {
    return successResponse(res, await authService.legacyMe(req.principal), 'Profile fetched');
  }
  return success(res, authService.me(req.principal));
});

// ─── Legacy endpoints ───────────────────────────────────────────────────────

const adminLogin = asyncHandler(async (req, res) => {
  const { username, password } = req.body;
  const result = await authService.adminLogin({ username, password, ...clientInfo(req) });
  setLegacyCookie(res, result.token);
  return success(res, result);
});

const facultyLogin = asyncHandler(async (req, res) => {
  const { departmentCode, username, password } = req.body;
  const result = await authService.facultyLogin({ departmentCode, username, password, ...clientInfo(req) });
  setLegacyCookie(res, result.token);
  return successResponse(res, result, 'Login successful');
});

/** Legacy universal login: departmentCode → HOD portal, otherwise admin. */
const login = asyncHandler(async (req, res) => {
  const { departmentCode, username, password } = req.body;
  if (departmentCode) {
    const result = await authService.facultyLogin({ departmentCode, username, password, ...clientInfo(req) });
    setLegacyCookie(res, result.token);
    return successResponse(res, result, 'Login successful');
  }
  const result = await authService.adminLogin({ username, password, ...clientInfo(req) });
  setLegacyCookie(res, result.token);
  return success(res, result);
});

module.exports = {
  portalLogin,
  refresh,
  switchPortal,
  changePassword,
  logout,
  getMe,
  login,
  adminLogin,
  facultyLogin,
};
