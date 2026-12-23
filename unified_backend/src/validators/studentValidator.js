/**
 * Unified Student Validators
 * From Admin-erp — covers all student CRUD and list operations
 *
 * NOTE (Task 1): library_id is now the PRIMARY KEY for students.
 * - libraryId is REQUIRED on create (it is the PK, not auto-generated).
 * - Route :id params are library_id strings, not integers.
 */

const { body, query, param } = require('express-validator');
const { normaliseAcademicYear } = require('../utils/academicYear');

// Same list as the CHECK on students.admission_quota (z_026_admissions_intake.sql).
const ADMISSION_QUOTAS = ['KCET', 'COMEDK', 'Management', 'NRI', 'SNQ', 'Lateral', 'Other'];

const ACADEMIC_YEAR_MESSAGE = 'Academic year must look like 2026-27 (2026-2027, 2026/27 and 26-27 are accepted)';

/**
 * Field rules built fresh for each use. express-validator chains are mutable:
 * calling .optional() on a shared chain changes it everywhere it is used
 * (that once made every required create field optional). Never reuse or
 * modify a chain from another rule list — call this instead.
 *   create: every required field must be present and non-empty.
 *   update: a field may be left out (partial update); a field that is sent
 *           is validated the same way.
 */
function studentFieldRules({ create }) {
  const req = (name, message) => (create
    ? body(name).notEmpty().withMessage(message)
    : body(name).optional().notEmpty().withMessage(message));
  const rules = [
    req('name', 'Name is required').bail().trim().notEmpty().withMessage('Name is required')
      .isLength({ max: 150 }).withMessage('Name must be 150 characters or fewer'),
    body('phone')
      .optional({ checkFalsy: true }).trim()
      .matches(/^[0-9+\-\s]{7,20}$/).withMessage('Phone number is invalid'),
    req('gender', 'Gender is required').bail()
      .isIn(['Male', 'Female', 'Other']).withMessage('Gender must be Male, Female, or Other'),
    body('usn')
      .optional({ checkFalsy: true }).trim()
      .isLength({ max: 50 }).withMessage('USN must be 50 characters or fewer'),
    req('academicYear', 'Academic year is required').bail().trim().notEmpty().withMessage('Academic year is required')
      .isLength({ max: 20 }).withMessage('Academic year must be 20 characters or fewer')
      .custom((v) => normaliseAcademicYear(v) !== null).withMessage(ACADEMIC_YEAR_MESSAGE)
      .customSanitizer((v) => normaliseAcademicYear(v) || v),
    req('programId', 'Program is required').bail()
      .isInt({ min: 1 }).withMessage('Program must be a valid id'),
    req('departmentId', 'Department is required').bail()
      .isInt({ min: 1 }).withMessage('Department must be a valid id'),
    req('semester', 'Semester is required').bail()
      .isInt({ min: 1, max: 8 }).withMessage('Semester must be between 1 and 8'),
    req('sectionId', 'Section is required').bail()
      .isInt({ min: 1 }).withMessage('Section must be a valid id'),
    body('admissionQuota')
      .optional({ values: 'falsy' })
      .isIn(ADMISSION_QUOTAS).withMessage(`Admission quota must be one of: ${ADMISSION_QUOTAS.join(', ')}`),
  ];
  // libraryId is the PK: required on create. On update it may be sent but must
  // equal the current value (400 LIBRARY_ID_IMMUTABLE, checked in the service
  // and the repository).
  rules.splice(3, 0, req('libraryId', 'Library ID is required').bail()
    .trim().notEmpty().withMessage('Library ID is required')
    .isLength({ min: 1, max: 50 }).withMessage('Library ID must be 1–50 characters'));
  return rules;
}

const createStudentRules = studentFieldRules({ create: true });

const updateStudentRules = [
  // :id is a library_id string — validate as non-empty string, not integer
  param('id')
    .trim().notEmpty().withMessage('Student library ID is required')
    .isLength({ min: 1, max: 50 }).withMessage('Invalid student library ID'),
  ...studentFieldRules({ create: false }),
];

// :id is a library_id string — validate as non-empty, max 50 chars
const idParamRule = [
  param('id')
    .trim().notEmpty().withMessage('Student library ID is required')
    .isLength({ min: 1, max: 50 }).withMessage('Invalid student library ID'),
];

const listStudentsRules = [
  query('page').optional().isInt({ min: 1 }).withMessage('page must be >= 1'),
  query('pageSize').optional().isInt({ min: 1, max: 100 }).withMessage('pageSize must be 1-100'),
  query('sortBy').optional().isIn([
    'name', 'usn', 'academic_year', 'semester', 'created_at',
  ]).withMessage('Invalid sortBy field'),
  query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('sortOrder must be asc or desc'),
  query('programId').optional().isInt({ min: 1 }),
  query('departmentId').optional().isInt({ min: 1 }),
  query('sectionId').optional().isInt({ min: 1 }),
  query('semester').optional().isInt({ min: 1, max: 8 }),
  query('academicYear').optional().trim().customSanitizer((v) => normaliseAcademicYear(v) || v),
  query('search').optional().trim(),
];

module.exports = {
  studentFieldRules,
  createStudentRules,
  updateStudentRules,
  idParamRule,
  listStudentsRules,
};
