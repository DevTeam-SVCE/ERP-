/**
 * CR features — /api/cr (docs/api/cr.md). Part of the student portal.
 *
 * Access: role `cr` on a student-portal session, active for the student's
 * current section (checked on every request; otherwise 403). The section is
 * taken from that role, never from the request.
 */

const express = require('express');
const { query } = require('express-validator');
const ctrl = require('../controllers/crPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const { crSection } = require('../services/crPortalService');
const requestRules = require('../validators/requestValidator');
const { page } = require('../validators/studentPortalValidator');

const router = express.Router();

const crOfOwnSection = (req, res, next) => {
  if (req.principal.portal !== 'student') {
    return next(new ApiError(403, 'Open the student portal to use this.', null, 'FORBIDDEN'));
  }
  try { crSection(req.principal); } catch (e) { return next(e); }
  return next();
};
router.use(access({ roles: ['cr'] }), crOfOwnSection);

const cr = access({ roles: ['cr'] });
const status = query('status').optional().isIn(['submitted', 'under_review', 'approved', 'rejected', 'withdrawn', 'cancelled']);

router.get('/dashboard', cr, ctrl.dashboard);
router.get('/requests', cr, validate([...page, status]), ctrl.requests);
router.post('/requests', cr, validate(requestRules.createRules), ctrl.createRequest);
router.get('/timetable', cr, ctrl.timetable);
router.get('/announcements', cr, validate(page), ctrl.announcements);

module.exports = router;
