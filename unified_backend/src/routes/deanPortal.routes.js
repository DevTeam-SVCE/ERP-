/**
 * Dean portal — /api/dean (docs/api/dean.md). Phase 3 step 10.
 *
 * Access: role `dean` on a DEAN-PORTAL session; scope = academics,
 * college-wide, read-only. No fee data (Q3). Requests escalated to the dean:
 * GET /api/requests/inbox.
 */

const express = require('express');
const ctrl = require('../controllers/deanPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/deanPortalValidator');

const router = express.Router();

/** The dean role on another portal's session (e.g. a faculty login) does not open this portal. */
const deanSession = (req, res, next) => (req.principal.portal === 'dean'
  ? next() : next(new ApiError(403, 'Open the dean portal to use this.', null, 'FORBIDDEN')));
router.use(access({ roles: ['dean'] }), deanSession);

const dean = access({ roles: ['dean'] });

router.get('/dashboard', dean, validate(v.dashboard), ctrl.dashboard);
router.get('/departments/:departmentId/academics', dean, validate(v.department), ctrl.department);
router.get('/sections/:sectionId/academics', dean, validate(v.section), ctrl.section);
router.get('/workflows', dean, validate(v.workflows), ctrl.workflows);
router.get('/eligibility', dean, validate(v.eligibility), ctrl.eligibility);
router.get('/results', dean, validate(v.results), ctrl.results);

module.exports = router;
