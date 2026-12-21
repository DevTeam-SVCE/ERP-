/**
 * Unified Auth Validators
 * Merged from Admin-erp (admin login) and education_erp (faculty login)
 */

const { body } = require('express-validator');

// ── Admin login (Admin-erp) ───────────────────────────────────────────────────
const loginRules = [
  body('username').trim().notEmpty().withMessage('Username is required'),
  body('password').notEmpty().withMessage('Password is required'),
];

// ── Faculty/HOD login (education_erp) ────────────────────────────────────────
// departmentCode is optional — HOD portal sends it, Faculty portal omits it.
const facultyLoginRules = [
  body('departmentCode')
    .optional({ checkFalsy: true })
    .trim()
    .isLength({ max: 20 }).withMessage('Invalid department code'),
  body('username')
    .trim().notEmpty().withMessage('Username is required')
    .isLength({ min: 3, max: 50 }).withMessage('Username must be 3-50 characters'),
  body('password')
    .notEmpty().withMessage('Password is required')
    .isLength({ min: 6, max: 100 }).withMessage('Password must be 6-100 characters'),
];

// ── HOD student-list login (slAuth) ──────────────────────────────────────────
const slLoginRules = [
  body('email').isEmail().withMessage('Valid email required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

// POST /auth/login with `portal` (BACKEND_PLAN §2.2).
const PORTAL_VALUES = ['admin', 'md', 'principal', 'dean', 'hod', 'faculty', 'lab', 'student', 'parent'];

const portalLoginRules = [
  body('portal').isIn(PORTAL_VALUES).withMessage(`portal must be one of: ${PORTAL_VALUES.join(', ')}`),
  body('identifier').isString().trim().isLength({ min: 1, max: 150 }).withMessage('Identifier is required'),
  body('password').isString().isLength({ min: 1, max: 200 }).withMessage('Password is required'),
  body('client').optional().isIn(['web', 'app']).withMessage('client must be web or app'),
];

const switchPortalRules = [
  body('portal').isIn(PORTAL_VALUES).withMessage(`portal must be one of: ${PORTAL_VALUES.join(', ')}`),
  body('client').optional().isIn(['web', 'app']).withMessage('client must be web or app'),
];

const changePasswordRules = [
  body('currentPassword').isString().isLength({ min: 1, max: 200 }).withMessage('Current password is required'),
  body('newPassword').isString().isLength({ min: 1, max: 200 }).withMessage('New password is required'),
];

module.exports = {
  loginRules, facultyLoginRules, slLoginRules, portalLoginRules, switchPortalRules, changePasswordRules,
};
