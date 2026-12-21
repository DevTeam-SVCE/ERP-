/**
 * Student portal — /api/student (docs/api/student.md).
 *
 * Access: role `student` on a STUDENT-PORTAL session, own record only. The
 * student is taken from the session, never from the URL or body, so there is
 * no id another student could put in.
 */

const express = require('express');
const ctrl = require('../controllers/studentPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/studentPortalValidator');

const router = express.Router();

/** A student role held on another portal's session (e.g. a faculty account) does not open this portal. */
const studentPortalOnly = (req, res, next) => {
  if (req.principal.portal !== 'student' || !req.principal.student) {
    return next(new ApiError(403, 'Open the student portal to use this.', null, 'FORBIDDEN'));
  }
  return next();
};
router.use(access({ roles: ['student'] }), studentPortalOnly);

const own = access({ roles: ['student'] });

router.get('/dashboard', own, ctrl.dashboard);
router.get('/profile', own, ctrl.profile);
router.get('/timetable', own, ctrl.timetable);
router.get('/attendance', own, validate(v.attendanceQuery), ctrl.attendance);
router.get('/marks', own, ctrl.marks);
router.get('/assignments', own, ctrl.assignments);
router.get('/results', own, ctrl.results);
router.get('/eligibility', own, ctrl.eligibility);
router.get('/announcements', own, validate(v.page), ctrl.announcements);
router.get('/notifications', own, validate(v.notificationsQuery), ctrl.notifications);
router.post('/notifications/read', own, validate(v.markReadRules), ctrl.markRead);

module.exports = router;
