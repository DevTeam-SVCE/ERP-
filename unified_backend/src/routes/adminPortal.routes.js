/**
 * Admin portal — /api/admin (docs/api/admin.md). Phase 3 step 13.
 *
 * Access: role admin or super_admin on an ADMIN-PORTAL session. Granting /
 * revoking admin or super_admin, and changing an admin's account, need
 * super_admin (checked in the service). Every write is audited.
 * The legacy /api/admin/faculty and /api/admin/non-teaching-staff routers
 * are mounted before this one and keep their paths.
 */

const express = require('express');
const multer = require('multer');
const ctrl = require('../controllers/adminPortalController');
const { access } = require('../middleware/access');
const { validate } = require('../middleware/validate');
const { ApiError } = require('../utils/response');
const v = require('../validators/adminPortalValidator');

const router = express.Router();
const ADMIN_ROLES = ['admin', 'super_admin'];

const adminSession = (req, res, next) => (req.principal.portal === 'admin'
  ? next() : next(new ApiError(403, 'Open the admin portal to use this.', null, 'FORBIDDEN')));
router.use(access({ roles: ADMIN_ROLES }), adminSession);

const admin = access({ roles: ADMIN_ROLES });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }).single('file');
const optionalUpload = (req, res, next) => (req.is('multipart/form-data')
  ? upload(req, res, (err) => next(err && new ApiError(400, err.message, null, 'UPLOAD_INVALID'))) : next());

router.get('/dashboard', admin, ctrl.dashboard);

router.get('/accounts', admin, validate(v.accountsList), ctrl.accounts);
router.post('/accounts', admin, validate(v.accountCreate), ctrl.createAccount);
router.patch('/accounts/:userId', admin, validate(v.accountUpdate), ctrl.updateAccount);
router.post('/accounts/:userId/reset-password', admin, validate(v.userId), ctrl.resetPassword);
router.patch('/accounts/:userId/status', admin, validate(v.status), ctrl.setStatus);

router.get('/roles/assignments', admin, validate(v.roleList), ctrl.roleAssignments);
router.put('/roles/college/:role', admin, validate(v.collegeRole), ctrl.collegeRole);
router.put('/roles/hod/:departmentId', admin, validate(v.hod), ctrl.hod);
router.post('/roles/grants', admin, validate(v.grant), ctrl.grant);
router.delete('/roles/grants', admin, validate(v.grant), ctrl.revoke);

router.get('/parents', admin, validate(v.parentList), ctrl.parents);
router.post('/parents', admin, validate(v.parentCreate), ctrl.createParent);
router.put('/parents/:parentId', admin, validate(v.parentUpdate), ctrl.updateParent);
router.put('/parents/:parentId/children', admin, validate(v.children), ctrl.setChildren);

router.get('/labs', admin, ctrl.labs);
router.post('/labs', admin, validate(v.labCreate), ctrl.createLab);
router.put('/labs/:labId', admin, validate(v.labUpdate), ctrl.updateLab);
router.put('/labs/:labId/staff', admin, validate(v.labStaff), ctrl.setLabStaff);

router.get('/lab-issues/unassigned', admin, ctrl.unassignedLabIssues);
router.post('/lab-issues/:issueId/route', admin, validate(v.issueId), ctrl.routeLabIssue);

router.get('/academic-settings', admin, ctrl.settingsList);
router.get('/academic-settings/:academicYear', admin, validate(v.settingsYear), ctrl.settings);
router.put('/academic-settings/:academicYear', admin, validate(v.settingsPut), ctrl.putSettings);

router.get('/master/:kind', admin, validate(v.masterList), ctrl.masterList);
router.post('/master/:kind', admin, validate(v.masterCreate), ctrl.masterCreate);
router.put('/master/:kind/:id', admin, validate(v.masterUpdate), ctrl.masterUpdate);
router.put('/programs/:programId/departments', admin, validate(v.programDepartments), ctrl.setProgramDepartments);

router.get('/requests/config', admin, ctrl.requestConfig);
router.put('/requests/types/:typeId', admin, validate(v.requestType), ctrl.updateRequestType);
router.post('/requests/decision-rules', admin, validate(v.decisionRule), ctrl.addDecisionRule);
router.delete('/requests/decision-rules/:ruleId', admin, validate(v.ruleId), ctrl.removeDecisionRule);
router.put('/requests/routes/:kind/:id', admin, validate(v.route), ctrl.updateRoute);

router.get('/admissions/intake', admin, validate(v.intakeList), ctrl.intake);
router.post('/admissions/intake', admin, validate(v.intakePut), ctrl.setIntake);

router.get('/audit-logs', admin, validate(v.audit), ctrl.auditLogs);

router.post('/imports/:kind', admin, optionalUpload, validate(v.importKind), ctrl.importRows);

module.exports = router;
