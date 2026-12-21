/**
 * Student portal — HTTP only. The student is always the session's own record.
 */

const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/studentPortalService');

const me = (req) => req.principal.student.libraryId;
const isCR = (req) => req.principal.roles.some((r) => r.role === 'cr' && r.sectionId === req.principal.student.sectionId);

const dashboard = asyncHandler(async (req, res) => success(res, await svc.dashboard(me(req), {
  userId: req.principal.userId, isCR: isCR(req),
})));
const profile = asyncHandler(async (req, res) => success(res, await svc.profile(me(req))));
const timetable = asyncHandler(async (req, res) => success(res, await svc.timetable(me(req))));
const attendance = asyncHandler(async (req, res) => {
  const { data, meta } = await svc.attendance(me(req), req.query);
  return success(res, data, meta);
});
const marks = asyncHandler(async (req, res) => success(res, await svc.marks(me(req))));
const assignments = asyncHandler(async (req, res) => success(res, await svc.assignments(me(req))));
const results = asyncHandler(async (req, res) => success(res, await svc.results(me(req))));
const eligibility = asyncHandler(async (req, res) => success(res, await svc.eligibility(me(req))));
const announcements = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.announcements(me(req), req.query);
  return success(res, items, meta);
});
const notifications = asyncHandler(async (req, res) => {
  const { items, meta } = await svc.notifications(req.principal.userId, req.query);
  return success(res, items, meta);
});
const markRead = asyncHandler(async (req, res) => success(res, await svc.markNotificationsRead(req.principal.userId, req.body)));

module.exports = {
  dashboard, profile, timetable, attendance, marks, assignments, results, eligibility,
  announcements, notifications, markRead,
};
