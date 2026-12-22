/**
 * Principal portal — /api/principal (docs/api/principal.md). Phase 3 step 11.
 *
 * Access: role `principal` on a PRINCIPAL-PORTAL session; scope = college,
 * read-only. Named fee defaulters college-wide (Q3). Requests escalated to
 * the principal: /api/requests/inbox.
 */

const express = require('express');
const ctrl = require('../controllers/principalPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/principalPortalValidator');

const router = express.Router();

const principalSession = (req, res, next) => (req.principal.portal === 'principal'
  ? next() : next(new ApiError(403, 'Open the principal portal to use this.', null, 'FORBIDDEN')));
router.use(access({ roles: ['principal'] }), principalSession);

const principal = access({ roles: ['principal'] });

router.get('/dashboard', principal, validate(v.year), ctrl.dashboard);
router.get('/departments', principal, validate(v.year), ctrl.departments);
router.get('/departments/:departmentId', principal, validate(v.department), ctrl.department);
router.get('/fees', principal, validate(v.fees), ctrl.fees);
router.get('/fees/defaulters', principal, validate(v.defaulters), ctrl.defaulters);
router.get('/labs/escalations', principal, ctrl.labEscalations);

module.exports = router;
