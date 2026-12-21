/**
 * Legacy HOD login by e-mail (POST /api/hod/auth/login). Goes through the
 * same credential and portal check as every login: the user must actively
 * hold the `hod` role (BACKEND_PLAN §1, A4/A5).
 */

const authService = require('./authService');

const SlAuthService = {
  async login(email, password, client = {}) {
    return authService.hodEmailLogin({ email, password, ...client });
  },
};

module.exports = SlAuthService;
