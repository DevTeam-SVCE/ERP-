/**
 * MD portal — /api/md (docs/api/md.md). Phase 3 step 12.
 *
 * Access: role `md` on an MD-PORTAL session; scope = college; TOTALS ONLY
 * (no name, USN, library id, contact or single-student row); read-only.
 */

const express = require('express');
const ctrl = require('../controllers/mdPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/mdPortalValidator');

const router = express.Router();

const mdSession = (req, res, next) => (req.principal.portal === 'md'
  ? next() : next(new ApiError(403, 'Open the MD portal to use this.', null, 'FORBIDDEN')));
router.use(access({ roles: ['md'] }), mdSession);

const md = access({ roles: ['md'] });

router.get('/dashboard', md, validate(v.year), ctrl.dashboard);
router.get('/admissions', md, validate(v.year), ctrl.admissions);
router.get('/fees', md, validate(v.year), ctrl.fees);
router.get('/results', md, validate(v.year), ctrl.results);
router.get('/placements', md, validate(v.year), ctrl.placements);

module.exports = router;
