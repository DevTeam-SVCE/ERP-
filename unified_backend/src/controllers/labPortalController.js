const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/labPortalService');

const ok = (fn, status = 200) => asyncHandler(async (req, res) => success(res, await fn(req), null, status));
const p = (req) => req.principal;
const P = (req) => req.params;

module.exports = {
  dashboard: ok((req) => svc.dashboard(p(req))),
  lab: ok((req) => svc.labDetail(p(req), P(req).labId)),
  equipment: ok((req) => svc.listEquipment(p(req), P(req).labId, req.query)),
  addEquipment: ok((req) => svc.addEquipment(p(req), P(req).labId, req.body), 201),
  updateEquipment: ok((req) => svc.updateEquipment(p(req), P(req).labId, P(req).equipmentId, req.body)),
  maintenance: ok((req) => svc.listMaintenance(p(req), P(req).labId, P(req).equipmentId)),
  addMaintenance: ok((req) => svc.addMaintenance(p(req), P(req).labId, P(req).equipmentId, req.body), 201),
  issues: ok((req) => svc.listIssues(p(req), P(req).labId, req.query)),
  reportIssue: ok((req) => svc.reportIssue(p(req), P(req).labId, req.body), 201),
  consumables: ok((req) => svc.listConsumables(p(req), P(req).labId)),
  updateStock: ok((req) => svc.updateStock(p(req), P(req).labId, req.body)),
  requestConsumable: ok((req) => svc.requestConsumable(p(req), P(req).labId, req.body), 201),
  cancelRequest: ok((req) => svc.changeRequest(p(req), P(req).labId, P(req).requestId, 'cancel')),
  fulfilRequest: ok((req) => svc.changeRequest(p(req), P(req).labId, P(req).requestId, 'fulfil')),
  bookings: ok((req) => svc.listBookings(p(req), P(req).labId, req.query)),
};
