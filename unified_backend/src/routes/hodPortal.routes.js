/**
 * HOD portal — /api/hod-portal (docs/api/hod.md).
 *
 * Access: role `hod` on a HOD-portal session. Scope: the HOD's department
 * (sections.department_id, faculty.department_id, laboratories.department_id);
 * anything outside → 404. Requests: GET /api/requests/inbox.
 */

const express = require('express');
const ctrl = require('../controllers/hodPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/hodPortalValidator');

const router = express.Router();

const hodSession = (req, res, next) => {
  if (req.principal.portal !== 'hod') {
    return next(new ApiError(403, 'Open the HOD portal to use this.', null, 'FORBIDDEN'));
  }
  return next();
};
router.use(access({ roles: ['hod'] }), hodSession);

const hod = access({ roles: ['hod'] });

router.get('/dashboard', hod, validate(v.common), ctrl.dashboard);
router.get('/sections', hod, validate(v.common), ctrl.sections);
router.get('/sections/:sectionId', hod, validate(v.section), ctrl.section);
router.put('/sections/:sectionId/class-teacher', hod, validate(v.classTeacher), ctrl.classTeacher);
router.put('/sections/:sectionId/crs', hod, validate(v.crs), ctrl.crs);

router.get('/approvals', hod, validate(v.approvalsList), ctrl.approvals);
router.get('/approvals/:sectionId/:kind', hod, validate(v.review), ctrl.review);
router.post('/approvals/:sectionId/:kind/decision', hod, validate(v.decision), ctrl.decide);
router.post('/approvals/:sectionId/:kind/reopen', hod, validate(v.reopen), ctrl.reopen);

router.get('/faculty', hod, validate(v.common), ctrl.faculty);
router.put('/faculty/:facultyId/coordinator-roles', hod, validate(v.coordinatorRoles), ctrl.coordinatorRoles);

router.get('/timetable', hod, validate(v.timetableGet), ctrl.timetable);
router.post('/timetable', hod, validate(v.slotCreate), ctrl.createSlot);
router.put('/timetable/:timetableId', hod, validate(v.slotUpdate), ctrl.updateSlot);
router.delete('/timetable/:timetableId', hod, validate(v.slotDelete), ctrl.deleteSlot);

router.get('/fees', hod, validate(v.fees), ctrl.fees);
router.get('/labs', hod, validate(v.common), ctrl.labs);
router.post('/labs/issues/:issueId/status', hod, validate(v.issueStatus), ctrl.issueStatus);

module.exports = router;
