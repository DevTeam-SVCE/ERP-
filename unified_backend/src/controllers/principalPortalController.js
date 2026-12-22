const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/principalPortalService');

const ok = (fn) => asyncHandler(async (req, res) => success(res, await fn(req)));

module.exports = {
  dashboard: ok((req) => svc.dashboard(req.principal, req.query)),
  departments: ok((req) => svc.listDepartments(req.query)),
  department: ok((req) => svc.departmentDetail(req.params.departmentId, req.query)),
  fees: ok((req) => svc.fees(req.query)),
  defaulters: ok((req) => svc.defaulters(req.query)),
  labEscalations: ok(() => svc.labEscalations()),
};
