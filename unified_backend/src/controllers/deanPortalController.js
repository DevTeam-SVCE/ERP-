const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/deanPortalService');

const ok = (fn) => asyncHandler(async (req, res) => success(res, await fn(req)));

module.exports = {
  dashboard: ok((req) => svc.dashboard(req.principal, req.query)),
  department: ok((req) => svc.departmentAcademics(req.params.departmentId, req.query)),
  section: ok((req) => svc.sectionAcademics(req.params.sectionId, req.query)),
  workflows: ok((req) => svc.listWorkflows(req.query)),
  eligibility: ok((req) => svc.eligibility(req.query)),
  results: ok((req) => svc.results(req.query)),
};
