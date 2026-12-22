/**
 * Lab technician portal — /api/lab (docs/api/lab.md).
 *
 * Access: role `lab_technician` on a lab-portal session. Scope: labs with an
 * active, unexpired lab_staff_assignments row for the technician (checked on
 * every request); anything else → 404. Requests: POST /api/requests (kind
 * staff; chain in-charge → HOD → dean / principal).
 */

const express = require('express');
const ctrl = require('../controllers/labPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/labPortalValidator');

const router = express.Router();

const labSession = (req, res, next) => {
  if (req.principal.portal !== 'lab' || !req.principal.staff) {
    return next(new ApiError(403, 'Open the lab portal to use this.', null, 'FORBIDDEN'));
  }
  return next();
};
router.use(access({ roles: ['lab_technician'] }), labSession);

const tech = access({ roles: ['lab_technician'] });

router.get('/dashboard', tech, ctrl.dashboard);
router.get('/labs/:labId', tech, validate(v.labId), ctrl.lab);
router.get('/labs/:labId/equipment', tech, validate(v.equipmentList), ctrl.equipment);
router.post('/labs/:labId/equipment', tech, validate(v.equipmentCreate), ctrl.addEquipment);
router.put('/labs/:labId/equipment/:equipmentId', tech, validate(v.equipmentUpdate), ctrl.updateEquipment);
router.get('/labs/:labId/equipment/:equipmentId/maintenance', tech, validate(v.maintenanceList), ctrl.maintenance);
router.post('/labs/:labId/equipment/:equipmentId/maintenance', tech, validate(v.maintenanceCreate), ctrl.addMaintenance);
router.get('/labs/:labId/issues', tech, validate(v.issueList), ctrl.issues);
router.post('/labs/:labId/issues', tech, validate(v.issueCreate), ctrl.reportIssue);
router.get('/labs/:labId/consumables', tech, validate(v.labId), ctrl.consumables);
router.put('/labs/:labId/consumables', tech, validate(v.stock), ctrl.updateStock);
router.post('/labs/:labId/consumable-requests', tech, validate(v.requestCreate), ctrl.requestConsumable);
router.post('/labs/:labId/consumable-requests/:requestId/cancel', tech, validate(v.requestAction), ctrl.cancelRequest);
router.post('/labs/:labId/consumable-requests/:requestId/fulfil', tech, validate(v.requestAction), ctrl.fulfilRequest);
router.get('/labs/:labId/bookings', tech, validate(v.bookings), ctrl.bookings);

module.exports = router;
