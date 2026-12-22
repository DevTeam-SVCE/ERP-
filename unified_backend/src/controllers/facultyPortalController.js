const asyncHandler = require('../utils/asyncHandler');
const { success } = require('../utils/apiResponse');
const svc = require('../services/facultyPortalService');

const ok = (fn, status = 200) => asyncHandler(async (req, res) => success(res, await fn(req), null, status));
const p = (req) => req.principal;

module.exports = {
  dashboard: ok((req) => svc.dashboard(p(req))),
  classes: ok((req) => svc.listClasses(p(req), req.query)),
  roster: ok((req) => svc.roster(p(req), req.params.classId)),
  attendance: ok((req) => svc.attendanceDay(p(req), req.params.classId, req.query.date)),
  saveAttendance: ok((req) => svc.saveAttendance(p(req), req.params.classId, req.body)),
  marks: ok((req) => svc.marks(p(req), req.params.classId)),
  saveMarks: ok((req) => svc.saveMarks(p(req), req.params.classId, req.body)),
  assignments: ok((req) => svc.assignments(p(req), req.params.classId)),
  createAssignment: ok((req) => svc.createAssignment(p(req), req.params.classId, req.body), 201),
  updateAssignment: ok((req) => svc.updateAssignment(p(req), req.params.classId, req.params.assignmentId, req.body)),
  gradeAssignment: ok((req) => svc.gradeAssignment(p(req), req.params.classId, req.params.assignmentId, req.body)),
  submit: ok((req) => svc.submit(p(req), req.params.classId, req.body)),

  ctOverview: ok((req) => svc.ctOverview(p(req), req.query)),
  ctReturn: ok((req) => svc.ctReturn(p(req), req.params.classId, req.body)),
  ctForward: ok((req) => svc.ctForward(p(req), req.body)),
  ctSetCrs: ok((req) => svc.ctSetCrs(p(req), req.body)),
  ctStudents: ok((req) => svc.ctStudents(p(req), req.query)),

  mentees: ok((req) => svc.mentees(p(req))),
  mentee: ok((req) => svc.mentee(p(req), req.params.studentId)),
  addMeeting: ok((req) => svc.addMeeting(p(req), req.params.studentId, req.body), 201),
  addRisk: ok((req) => svc.addRisk(p(req), req.params.studentId, req.body), 201),
  updateRisk: ok((req) => svc.updateRisk(p(req), req.params.studentId, req.params.riskId, req.body)),

  labs: ok((req) => svc.labs(p(req))),
  issueStatus: ok((req) => svc.setIssueStatus(p(req), req.params.issueId, req.body)),
  escalate: ok((req) => svc.escalateIssue(p(req), req.params.issueId, req.body)),
  consumableDecision: ok((req) => svc.decideConsumable(p(req), req.params.requestId, req.body)),
};
