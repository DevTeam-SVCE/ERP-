const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/crPortalService');

const dashboard = asyncHandler(async (req, res) => success(res, await svc.dashboard(req.principal)));
const requests = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.listRequests(req.principal, req.query);
  return success(res, items, meta);
});
const createRequest = asyncHandler(async (req, res) => success(res, await svc.createRequest(req.principal, req.body), null, 201));
const timetable = asyncHandler(async (req, res) => success(res, await svc.timetable(req.principal)));
const announcements = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.announcements(req.principal, req.query);
  return success(res, items, meta);
});

module.exports = { dashboard, requests, createRequest, timetable, announcements };
