const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/hodPortalService');

const ok = (fn, status = 200) => asyncHandler(async (req, res) => success(res, await fn(req), null, status));
const p = (req) => req.principal;
const P = (req) => req.params;

module.exports = {
  dashboard: ok((req) => svc.dashboard(p(req), req.query)),
  sections: ok((req) => svc.sections(p(req), req.query)),
  section: ok((req) => svc.sectionDetail(p(req), P(req).sectionId, req.query)),
  approvals: ok((req) => svc.approvals(p(req), req.query)),
  review: ok((req) => svc.review(p(req), P(req).sectionId, P(req).kind, req.query)),
  decide: ok((req) => svc.decide(p(req), P(req).sectionId, P(req).kind, req.body, req.query)),
  reopen: ok((req) => svc.reopen(p(req), P(req).sectionId, P(req).kind, req.body, req.query)),
  faculty: ok((req) => svc.faculty(p(req), req.query)),
  classTeacher: ok((req) => svc.setClassTeacher(p(req), P(req).sectionId, req.body, req.query)),
  crs: ok((req) => svc.setCrs(p(req), P(req).sectionId, req.body, req.query)),
  coordinatorRoles: ok((req) => svc.setCoordinatorRoles(p(req), P(req).facultyId, req.body, req.query)),
  timetable: ok((req) => svc.timetable(p(req), req.query)),
  createSlot: ok((req) => svc.saveSlot(p(req), req.body, req.query), 201),
  updateSlot: ok((req) => svc.saveSlot(p(req), req.body, req.query, P(req).timetableId)),
  deleteSlot: ok((req) => svc.deleteSlot(p(req), P(req).timetableId, req.query)),
  fees: asyncHandler(async (req, res) => {
    const { data, meta } = await svc.fees(p(req), req.query);
    return success(res, data, meta);
  }),
  labs: ok((req) => svc.labs(p(req), req.query)),
  issueStatus: ok((req) => svc.issueStatus(p(req), P(req).issueId, req.body, req.query)),
};
