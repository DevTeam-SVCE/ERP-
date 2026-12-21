/**
 * Auth routes (docs/api/auth.md). Mounted with access.public(); the session
 * routes authenticate themselves.
 */

const express = require('express');
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/authenticate');
const { validate } = require('../middleware/validate');
const {
  loginRules, facultyLoginRules, portalLoginRules, switchPortalRules, changePasswordRules,
} = require('../validators/authValidator');

const router = express.Router();

const portalLogin = [validate(portalLoginRules), authController.portalLogin];
const legacyLogin = [validate(loginRules), authController.login];

// POST /api/auth/login — with `portal`: portal login (access + refresh token);
// without: legacy universal login (admin, or HOD when departmentCode is sent).
router.post('/login', (req, res, next) => {
  const chain = req.body && req.body.portal !== undefined ? portalLogin : legacyLogin;
  let i = 0;
  const step = (err) => {
    if (err) return next(err);
    const handler = chain[i++];
    return handler ? handler(req, res, step) : next();
  };
  step();
});

router.post('/refresh', authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);
router.post('/change-password', authenticate, validate(changePasswordRules), authController.changePassword);
router.post('/switch-portal', authenticate, validate(switchPortalRules), authController.switchPortal);

// Legacy portal-specific logins (unchanged response shapes).
router.post('/admin/login', validate(loginRules), authController.adminLogin);
router.post('/faculty/login', validate(facultyLoginRules), authController.facultyLogin);

module.exports = router;
