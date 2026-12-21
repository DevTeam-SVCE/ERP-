/**
 * Requests engine — HTTP only (docs/api/requests.md).
 */

const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const requestService = require('../services/requestService');

const types = asyncHandler(async (req, res) => success(res, await requestService.listTypes(req.principal)));

const create = asyncHandler(async (req, res) => {
  const data = await requestService.createRequest(req.principal, req.body);
  return success(res, data, null, 201);
});

const mine = asyncHandler(async (req, res) => {
  const { items, meta } = await requestService.listMine(req.principal, req.query);
  return success(res, items, meta);
});

const inbox = asyncHandler(async (req, res) => {
  const { items, meta } = await requestService.inbox(req.principal, req.query);
  return success(res, items, meta);
});

const getOne = asyncHandler(async (req, res) => success(res, await requestService.getRequest(req.principal, req.params.id)));

const decide = asyncHandler(async (req, res) => success(
  res, await requestService.decide(req.principal, req.params.id, req.body),
));

const withdraw = asyncHandler(async (req, res) => success(res, await requestService.withdraw(req.principal, req.params.id)));

const escalate = asyncHandler(async (req, res) => success(res, await requestService.escalateNow(req.principal, req.params.id)));

module.exports = {
  types, create, mine, inbox, getOne, decide, withdraw, escalate,
};
