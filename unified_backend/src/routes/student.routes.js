/**
 * Unified Student Routes
 * Merged from Admin-erp, faculty_student, and education_erp
 */

const express = require('express');
const { param } = require('express-validator');
const studentController = require('../controllers/studentController');
const { requireAdmin } = require('../middleware/authenticate');
const { access } = require('../middleware/access');
const { studentInParam } = require('../services/scopeService');
const { validate, validateId } = require('../middleware/validate');
const {
  createStudentRules, updateStudentRules, idParamRule, listStudentsRules,
} = require('../validators/studentValidator');

const router = express.Router();

// Mounted under access({ roles: STAFF }). Per-route rules (BACKEND_PLAN §1, A6):
//   registry (list / get / write)      → admin
//   search, semester/section structure → HOD (own department) or admin
//   by-section                         → staff; rows limited to visible sections
//   profile                            → admin, dean, principal, or staff who
//                                        teach / class-teach / mentor the student
const ADMIN = ['admin', 'super_admin'];
const adminOnly = access({ roles: ADMIN });
const hodOrAdmin = access({ roles: ['hod', ...ADMIN] });
const staff = access({ roles: ['faculty', ...ADMIN] });
const canSeeStudent = access({
  roles: ['faculty', 'dean', 'principal', ...ADMIN], scope: studentInParam('id'),
});

// ── Admin-erp: paginated list ─────────────────────────────────────────────────
router.get('/list',     adminOnly, validate(listStudentsRules), studentController.listStudents);

// ── faculty: students by semester+section (no HOD restriction) ───────────────
router.get('/by-section/:semester/:section',
  staff,
  validate([
    param('semester').isInt({ min: 1, max: 8 }).toInt(),
    param('section').isLength({ min: 1, max: 10 }).trim(),
  ]),
  studentController.getStudentsBySection,
);

// ── education_erp: semester/section structure ─────────────────────────────────
router.get('/semesters', hodOrAdmin, studentController.getSemesters);

router.get('/semesters/:semester/sections',
  hodOrAdmin,
  validate([param('semester').isInt({ min: 1, max: 8 }).toInt()]),
  studentController.getSections,
);

router.get('/semesters/:semester/sections/:section',
  hodOrAdmin,
  validate([
    param('semester').isInt({ min: 1, max: 8 }).toInt(),
    param('section').isLength({ min: 1, max: 10 }).trim(),
  ]),
  studentController.getSectionDashboard,
);

// ── faculty_student: simple list ──────────────────────────────────────────────
router.get('/', adminOnly, studentController.getStudents);

// ── Name autocomplete (must precede /:id so "search" isn't read as an id) ────
router.get('/search', hodOrAdmin, studentController.searchByName);

// ── Comprehensive profile ─────────────────────────────────────────────────────
router.get('/:id/profile', canSeeStudent, validate(idParamRule), studentController.getStudentProfile);

// ── Get by ID ─────────────────────────────────────────────────────────────────
router.get('/:id', adminOnly, validate(idParamRule), studentController.getById);

// ── Create (admin-only — registry ownership belongs to admin-frontend) ────────
router.post('/', adminOnly, requireAdmin, validate(createStudentRules), studentController.createStudent);

// ── Update (admin-only) ────────────────────────────────────────────────────────
router.put('/:id', adminOnly, requireAdmin, validate(updateStudentRules), studentController.updateStudent);

// ── Delete (admin-only) ────────────────────────────────────────────────────────
router.delete('/:id', adminOnly, requireAdmin, validate(idParamRule), studentController.deleteStudent);

module.exports = router;
