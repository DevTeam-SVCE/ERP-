/**
 * Faculty portal — /api/faculty-portal (docs/api/faculty.md).
 *
 * Access: a faculty-linked session (faculty or HOD portal) with role
 * `faculty`; class-teacher routes also need `class_teacher`, mentor routes
 * `mentor`. Objects are scoped in the service (own class, own section, own
 * mentee, lab in-charge) — anything else is 404.
 */

const express = require('express');
const ctrl = require('../controllers/facultyPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/facultyPortalValidator');

const router = express.Router();

const FACULTY_PORTALS = ['faculty', 'hod'];
const facultySession = (req, res, next) => {
  if (!FACULTY_PORTALS.includes(req.principal.portal) || !req.principal.faculty) {
    return next(new ApiError(403, 'Open the faculty portal to use this.', null, 'FORBIDDEN'));
  }
  return next();
};
router.use(access({ roles: ['faculty'] }), facultySession);

const faculty = access({ roles: ['faculty'] });
const ct = access({ roles: ['class_teacher'] });
const mentor = access({ roles: ['mentor'] });

// Own classes
router.get('/dashboard', faculty, ctrl.dashboard);
router.get('/classes', faculty, validate(v.yearQuery), ctrl.classes);
router.get('/classes/:classId/roster', faculty, validate(v.classId), ctrl.roster);
router.get('/classes/:classId/attendance', faculty, validate(v.attendanceQuery), ctrl.attendance);
router.put('/classes/:classId/attendance', faculty, validate(v.attendanceRules), ctrl.saveAttendance);
router.get('/classes/:classId/marks', faculty, validate(v.classId), ctrl.marks);
router.put('/classes/:classId/marks', faculty, validate(v.marksRules), ctrl.saveMarks);
router.get('/classes/:classId/assignments', faculty, validate(v.classId), ctrl.assignments);
router.post('/classes/:classId/assignments', faculty, validate(v.assignmentCreate), ctrl.createAssignment);
router.put('/classes/:classId/assignments/:assignmentId', faculty, validate(v.assignmentUpdate), ctrl.updateAssignment);
router.put('/classes/:classId/assignments/:assignmentId/grades', faculty, validate(v.gradeRules), ctrl.gradeAssignment);
router.post('/classes/:classId/submit', faculty, validate(v.submitRules), ctrl.submit);

// Class teacher
router.get('/class-teacher/section', ct, validate([v.sectionIdQuery]), ctrl.ctOverview);
router.post('/class-teacher/subjects/:classId/return', ct, validate(v.returnRules), ctrl.ctReturn);
router.post('/class-teacher/forward', ct, validate(v.forwardRules), ctrl.ctForward);
router.put('/class-teacher/crs', ct, validate(v.crsRules), ctrl.ctSetCrs);
router.get('/class-teacher/students', ct, validate([v.sectionIdQuery]), ctrl.ctStudents);

// Mentor
router.get('/mentees', mentor, ctrl.mentees);
router.get('/mentees/:studentId', mentor, validate(v.menteePath), ctrl.mentee);
router.post('/mentees/:studentId/meetings', mentor, validate(v.meetingRules), ctrl.addMeeting);
router.post('/mentees/:studentId/risks', mentor, validate(v.riskRules), ctrl.addRisk);
router.patch('/mentees/:studentId/risks/:riskId', mentor, validate(v.riskUpdateRules), ctrl.updateRisk);

// Lab in-charge (labs where laboratories.faculty_incharge_id = me)
router.get('/labs', faculty, ctrl.labs);
router.post('/labs/issues/:issueId/status', faculty, validate(v.issueStatusRules), ctrl.issueStatus);
router.post('/labs/issues/:issueId/escalate', faculty, validate(v.escalateRules), ctrl.escalate);
router.post('/labs/consumable-requests/:requestId/decision', faculty, validate(v.consumableRules), ctrl.consumableDecision);

module.exports = router;
