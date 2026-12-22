const { body, param, query } = require('express-validator');

const id = (name) => param(name).isInt({ min: 1 }).toInt();
const optInt = (f) => f.optional({ nullable: true }).isInt({ min: 1 }).toInt();
const year = (f) => f.matches(/^20\d{2}-\d{2}$/).withMessage('Use an academic year like 2026-27');
const paging = [query('page').optional().isInt({ min: 1, max: 100000 }).toInt(), query('pageSize').optional().isInt({ min: 1, max: 200 }).toInt()];
const text = (f, max = 150) => f.isString().trim().isLength({ min: 1, max });
const optText = (f, max = 150) => f.optional({ nullable: true }).isString().trim().isLength({ max });
const ROLES = ['admin', 'super_admin', 'md', 'principal', 'dean', 'hod', 'exam_coordinator', 'placement_coordinator',
  'timetable_coordinator', 'cultural_coordinator', 'class_teacher', 'cr', 'mentor', 'faculty', 'student', 'parent', 'lab_technician'];
const REL = ['Father', 'Mother', 'Guardian', 'Sibling', 'Other'];
const MASTER = ['departments', 'programs', 'sections', 'subjects'];
const IMPORTS = ['students', 'faculty', 'parents', 'exam-results'];

const masterBody = (create) => {
  return [
    param('kind').isIn(MASTER),
    body('name').if((v, { req }) => create || v !== undefined).isString().trim().isLength({ min: 1, max: 150 }),
    body('code').optional().isString().trim().isLength({ min: 1, max: 30 }),
    body('departmentId').optional().isInt({ min: 1 }).toInt(),
    body('programId').optional().isInt({ min: 1 }).toInt(),
    body('semesterId').optional().isInt({ min: 1 }).toInt(),
    body('credits').optional({ nullable: true }).isFloat({ min: 0, max: 40 }).toFloat(),
    body('isActive').optional().isBoolean().toBoolean(),
    body('totalSemesters').optional({ nullable: true }).isInt({ min: 1, max: 12 }).withMessage('totalSemesters must be 1–12').toInt(),
  ];
};

module.exports = {
  accountsList: [...paging, query('kind').optional().isIn(['faculty', 'student', 'staff', 'parent', 'officer']),
    query('status').optional().isIn(['active', 'inactive']), query('role').optional().isIn(ROLES), optText(query('search'), 100)],
  accountCreate: [
    body('kind').isIn(['faculty', 'student', 'staff', 'parent', 'officer']),
    optInt(body('facultyId')), optText(body('studentId'), 50), optInt(body('staffId')), optInt(body('parentId')),
    body('username').if((v, { req }) => req.body.kind === 'officer' || v != null).isString().trim()
      .matches(/^[A-Za-z0-9._-]{3,50}$/).withMessage('3–50 letters, digits, . _ -'),
    body('email').if((v, { req }) => req.body.kind === 'officer' || v != null).isEmail().normalizeEmail({ gmail_remove_dots: false }),
    body().custom((b) => {
      const key = { faculty: 'facultyId', student: 'studentId', staff: 'staffId', parent: 'parentId' }[b.kind];
      if (key && (b[key] == null || b[key] === '')) throw new Error(`${key} is required for a ${b.kind} account`);
      return true;
    }),
  ],
  accountUpdate: [id('userId'),
    body('username').optional().isString().trim().matches(/^[A-Za-z0-9._-]{3,50}$/),
    body('email').optional().isEmail().normalizeEmail({ gmail_remove_dots: false }),
    body().custom((b) => { if (b.username == null && b.email == null) throw new Error('Nothing to change'); return true; })],
  userId: [id('userId')],
  status: [id('userId'), body('status').isIn(['active', 'inactive'])],
  roleList: [query('role').optional().isIn(ROLES), optInt(query('departmentId'))],
  collegeRole: [param('role').isIn(['md', 'principal', 'dean']), body('userId').isInt({ min: 1 }).toInt()],
  hod: [id('departmentId'), body('facultyId').isInt({ min: 1 }).toInt()],
  grant: [body('userId').isInt({ min: 1 }).toInt(), body('role').isIn(ROLES), optInt(body('departmentId'))],
  parentList: [...paging, optText(query('search'), 100)],
  parentCreate: [text(body('name')), optText(body('email'), 150), optText(body('phone'), 20),
    body('children').optional().isArray({ max: 20 }), body('children.*.studentId').optional().isString().trim().notEmpty(),
    body('children.*.relationship').optional({ nullable: true }).isIn(REL)],
  parentUpdate: [id('parentId'), optText(body('name')), optText(body('email'), 150), optText(body('phone'), 20),
    body('status').optional().isIn(['active', 'inactive'])],
  children: [id('parentId'), body('children').isArray({ max: 20 }), body('children.*.studentId').isString().trim().notEmpty(),
    body('children.*.relationship').optional({ nullable: true }).isIn(REL),
    body('children.*.isPrimary').optional().isBoolean().toBoolean()],
  labCreate: [text(body('labName')), optText(body('labCode'), 30), body('departmentId').isInt({ min: 1 }).toInt(),
    body('capacity').optional({ nullable: true }).isInt({ min: 0, max: 1000 }).toInt(), optText(body('location'), 150),
    optInt(body('facultyInchargeId'))],
  labUpdate: [id('labId'), optText(body('labName')), optText(body('labCode'), 30), optInt(body('departmentId')),
    body('capacity').optional({ nullable: true }).isInt({ min: 0, max: 1000 }).toInt(), optText(body('location'), 150),
    body('facultyInchargeId').optional({ nullable: true }).custom((v) => v === null || Number.isInteger(Number(v))),
    body('isActive').optional().isBoolean().toBoolean()],
  issueId: [id('issueId')],
  labStaff: [id('labId'), body('staffIds').isArray({ max: 50 }), body('staffIds.*').isInt({ min: 1 }).toInt()],
  settingsYear: [year(param('academicYear'))],
  settingsPut: [year(param('academicYear')),
    body('currentSemesterType').optional().isIn(['ODD', 'EVEN']),
    ...['minAttendancePercent', 'attendanceWarningPercent', 'condonationPercent', 'iaTestMaxMarks', 'iaFeedOutOf', 'iaScaledMax',
      'assignmentFeedOutOf', 'assignmentScaledMax', 'cieMax', 'minCie'].map((f) => body(f).optional().isFloat({ min: 0, max: 1000 }).toFloat()),
    ...['iaTestsCounted', 'componentDecimals', 'cieDecimals', 'maxCrsPerSection'].map((f) => body(f).optional().isInt({ min: 0, max: 100 }).toInt()),
    body('assignmentCombineMethod').optional().isIn(['sum', 'average']),
    ...['feeClearanceRequired', 'showProvisionalMarks', 'showGradedAssignmentMarks'].map((f) => body(f).optional().isBoolean().toBoolean())],
  masterList: [param('kind').isIn(MASTER), optInt(query('departmentId'))],
  masterCreate: masterBody(true),
  masterUpdate: [...masterBody(false), id('id')],
  requestType: [id('typeId'), body('isActive').optional().isBoolean().toBoolean(),
    body('decisionLevel').optional().isInt({ min: 1, max: 5 }).toInt(), body('requiresDates').optional().isBoolean().toBoolean(),
    body('allowsSectionRequests').optional().isBoolean().toBoolean(), optText(body('description'), 500)],
  decisionRule: [body('requestTypeId').isInt({ min: 1 }).toInt(),
    body('requesterKind').optional({ nullable: true }).isIn(['student', 'parent', 'faculty', 'staff']),
    body('maxDays').optional({ nullable: true }).isInt({ min: 1, max: 365 }).toInt(),
    body('decisionRole').isIn(['class_teacher', 'faculty', 'hod', 'dean', 'principal']), optText(body('notes'), 500)],
  ruleId: [id('ruleId')],
  route: [param('kind').isIn(['category', 'type']), id('id'),
    body('approverRole').optional().isIn(['class_teacher', 'faculty', 'hod', 'dean', 'principal', 'lab_incharge', 'mentor']),
    body('scopeRule').optional().isIn(['section_class_teacher', 'lab_incharge', 'department', 'college']),
    body('escalateAfterDays').optional().isInt({ min: 1, max: 60 }).toInt(), body('isActive').optional().isBoolean().toBoolean()],
  intakeList: [query('academicYear').optional().matches(/^20\d{2}-\d{2}$/)],
  programDepartments: [id('programId'),
    body('departmentIds').isArray({ min: 1, max: 50 }).withMessage('departmentIds: a list of 1–50 department ids'),
    body('departmentIds.*').isInt({ min: 1 }).toInt()],
  intakePut: [year(body('academicYear')), body('programId').isInt({ min: 1 }).toInt(), optInt(body('departmentId')),
    body('quota').isIn(['KCET', 'COMEDK', 'Management', 'NRI', 'SNQ', 'Lateral', 'Other']),
    body('sanctionedSeats').isInt({ min: 0, max: 10000 }).toInt()],
  audit: [...paging, optInt(query('userId')), optText(query('module'), 50), optText(query('action'), 80),
    query('from').optional().isISO8601(), query('to').optional().isISO8601(), optText(query('recordId'), 80)],
  importKind: [param('kind').isIn(IMPORTS), query('dryRun').optional().isBoolean().toBoolean(),
    body('rows').optional().isArray({ min: 1, max: 5000 }),
    // Rows confirmed despite a warning: ?confirmRows=3,5 (also for file uploads) or body confirmRows: [3, 5].
    query('confirmRows').optional().isString().matches(/^\d+(,\d+)*$/).withMessage('Row numbers, comma-separated')
      .customSanitizer((v) => v.split(',').map(Number)),
    body('confirmRows').optional().isArray({ max: 5000 }), body('confirmRows.*').isInt({ min: 2 }).toInt()],
};
