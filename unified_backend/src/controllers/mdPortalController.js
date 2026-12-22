const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/mdPortalService');

const ok = (fn) => asyncHandler(async (req, res) => success(res, await fn(req.query)));

module.exports = {
  dashboard: ok(svc.dashboard),
  admissions: ok(svc.admissions),
  fees: ok(svc.fees),
  results: ok(svc.results),
  placements: ok(svc.placements),
};
