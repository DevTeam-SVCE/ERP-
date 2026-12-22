const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/adminPortalService');

const ok = (fn, status = 200) => asyncHandler(async (req, res) => success(res, await fn(req), null, status));
const p = (req) => req.principal;

module.exports = {
  dashboard: ok(() => svc.dashboard()),
  accounts: ok((req) => svc.listAccounts(req.query)),
  createAccount: ok((req) => svc.createAccount(p(req), req.body), 201),
  updateAccount: ok((req) => svc.updateAccount(p(req), req.params.userId, req.body)),
  resetPassword: ok((req) => svc.resetPassword(p(req), req.params.userId)),
  setStatus: ok((req) => svc.setStatus(p(req), req.params.userId, req.body)),
  roleAssignments: ok((req) => svc.roleAssignments(req.query)),
  collegeRole: ok((req) => svc.handOverCollegeRole(p(req), req.params.role, req.body)),
  hod: ok((req) => svc.handOverHod(p(req), req.params.departmentId, req.body)),
  grant: ok((req) => svc.grant(p(req), req.body, true), 201),
  revoke: ok((req) => svc.grant(p(req), req.body, false)),
  parents: ok((req) => svc.listParents(req.query)),
  createParent: ok((req) => svc.createParent(p(req), req.body), 201),
  updateParent: ok((req) => svc.updateParent(p(req), req.params.parentId, req.body)),
  setChildren: ok((req) => svc.setChildren(p(req), req.params.parentId, req.body)),
  labs: ok(() => svc.listLabs()),
  createLab: ok((req) => svc.createLab(p(req), req.body), 201),
  updateLab: ok((req) => svc.updateLab(p(req), req.params.labId, req.body)),
  setLabStaff: ok((req) => svc.setLabStaff(p(req), req.params.labId, req.body)),
  settingsList: ok(() => svc.listSettings()),
  settings: ok((req) => svc.getSettings(req.params.academicYear)),
  putSettings: ok((req) => svc.putSettings(p(req), req.params.academicYear, req.body)),
  masterList: ok((req) => svc.masterList(req.params.kind, req.query)),
  masterCreate: ok((req) => svc.masterCreate(p(req), req.params.kind, req.body), 201),
  masterUpdate: ok((req) => svc.masterUpdate(p(req), req.params.kind, req.params.id, req.body)),
  setProgramDepartments: ok((req) => svc.setProgramDepartments(p(req), req.params.programId, req.body.departmentIds)),
  requestConfig: ok(() => svc.requestConfig()),
  updateRequestType: ok((req) => svc.updateRequestType(p(req), req.params.typeId, req.body)),
  addDecisionRule: ok((req) => svc.addDecisionRule(p(req), req.body), 201),
  removeDecisionRule: ok((req) => svc.removeDecisionRule(p(req), req.params.ruleId)),
  updateRoute: ok((req) => svc.updateRoute(p(req), req.params.kind, req.params.id, req.body)),
  unassignedLabIssues: ok(() => svc.unassignedLabIssues()),
  routeLabIssue: ok((req) => svc.routeLabIssue(p(req), req.params.issueId)),
  intake: ok((req) => svc.listIntake(req.query)),
  setIntake: ok((req) => svc.setIntake(p(req), req.body)),
  auditLogs: ok((req) => svc.auditLogs(req.query)),
  importRows: ok((req) => svc.importRows(p(req), req.params.kind, {
    file: req.file, rows: req.body && req.body.rows, dryRun: req.query.dryRun,
    confirmRows: [...(req.query.confirmRows || []), ...((req.body && req.body.confirmRows) || [])],
  })),
};
