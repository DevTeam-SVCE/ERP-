const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/parentPortalService');
const student = require('../services/studentPortalService');

const child = (req) => req.params.studentId;

const dashboard = asyncHandler(async (req, res) => success(res, await svc.dashboard(req.principal)));
const summary = asyncHandler(async (req, res) => success(res, await svc.childSummary(req.principal, child(req))));
const attendance = asyncHandler(async (req, res) => {
  const { data, meta } = await svc.attendance(child(req), req.query);
  return success(res, data, meta);
});
const marks = asyncHandler(async (req, res) => success(res, await svc.marks(child(req))));
const results = asyncHandler(async (req, res) => success(res, await svc.results(child(req))));
const eligibility = asyncHandler(async (req, res) => success(res, await svc.eligibility(child(req))));
const notifications = asyncHandler(async (req, res) => {
  const { items, meta } = await student.notifications(req.principal.userId, req.query);
  return success(res, items, meta);
});
const markRead = asyncHandler(async (req, res) => success(res, await student.markNotificationsRead(req.principal.userId, req.body)));

module.exports = { dashboard, summary, attendance, marks, results, eligibility, notifications, markRead };
