/**
 * Unified Routes Index
 * Central routing configuration for all API endpoints
 */

const express = require('express');
const router = express.Router();

// ── Core Routes ──────────────────────────────────────────────────────────────
const authRoutes = require('./auth.routes');
const studentRoutes = require('./student.routes');
const dropdownRoutes = require('./dropdown.routes');
const transferRoutes = require('./transfer.routes');
const exportRoutes = require('./export.routes');
const auditRoutes = require('./audit.routes');
const settingsRoutes = require('./settings.routes');
const adminUsersRoutes = require('./adminUsers.routes');
const analyticsRoutes            = require('./analytics.routes');
const attendanceAnalyticsRoutes  = require('./attendanceAnalytics.routes');

// ── Dashboard Routes ─────────────────────────────────────────────────────────
const dashboardRoutes = require('./dashboard.routes');

// ── Academic Routes (faculty_student) ────────────────────────────────────────
const achievementsRoutes = require('./achievementsRoutes');
const assignmentRoutes = require('./assignmentRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const iaMarksRoutes = require('./iaMarksRoutes');
const aiCheckerRoutes = require('./aiCheckerRoutes');
const scheduleRoutes = require('./schedule.routes');
const meetingRoutes = require('./meeting.routes');

// ── Admin-scoped Faculty & Non-Teaching Staff ─────────────────────────────────
const adminFacultyRoutes       = require('./adminFaculty.routes');
const nonTeachingStaffRoutes   = require('./nonTeachingStaff.routes');

// ── Faculty & Management (education_erp) ─────────────────────────────────────
const facultyRoutes = require('./faculty.routes');
const roleRoutes = require('./role.routes');
const studentListRoutes = require('./studentList.routes');
const slAuthRoutes = require('./slAuth.routes');
const hodAcademicRoutes = require('./hodAcademic.routes');

// ── Extracurricular Activities (education_erp) ───────────────────────────────
const culturalActivityRoutes = require('./culturalActivity.routes');
const sportsActivityRoutes = require('./sportsActivity.routes');
const technicalEventRoutes = require('./technicalEvent.routes');
const hackathonRoutes = require('./hackathon.routes');
const industryProjectRoutes = require('./industryProject.routes');
const otherCurricularRoutes = require('./otherCurricular.routes');

// ── Phase 3 portal APIs ──────────────────────────────────────────────────────
const requestRoutes = require('./request.routes');
const fileRoutes = require('./file.routes');
const studentPortalRoutes = require('./studentPortal.routes');
const crPortalRoutes = require('./crPortal.routes');
const parentPortalRoutes = require('./parentPortal.routes');
const facultyPortalRoutes = require('./facultyPortal.routes');
const hodPortalRoutes = require('./hodPortal.routes');
const labPortalRoutes = require('./labPortal.routes');
const feeRoutes = require('./fee.routes');
const deanPortalRoutes = require('./deanPortal.routes');
const principalPortalRoutes = require('./principalPortal.routes');
const mdPortalRoutes = require('./mdPortal.routes');
const adminPortalRoutes = require('./adminPortal.routes');

// ── Mount Routes ─────────────────────────────────────────────────────────────
// Every mount names its access rule (deny by default, BACKEND_PLAN §2.4).
// Legacy routers keep their own per-route checks below this rule; the app
// refuses to start if any /api route is left without one (assertRouteCoverage).
//
//   STAFF  = faculty (every HOD, class teacher, coordinator also holds it) + admins
//   ADMIN  = admin / super_admin, on an admin-portal session only
// Students, parents, lab technicians and pure MD / principal / dean accounts
// never reach the legacy staff routers.

const { access } = require('../middleware/access');

const ADMIN = ['admin', 'super_admin'];
const STAFF = ['faculty', ...ADMIN];
const FACULTY = ['faculty'];
const HOD = ['hod'];

router.get('/', access.public(), (req, res) => {
  res.json({
    success: true,
    message: 'Unified ERP API is running',
    timestamp: new Date().toISOString(),
  });
});

// Public: logins (session routes inside authenticate themselves)
router.use('/auth', access.public(), authRoutes);
router.use('/hod/auth', access.public(), slAuthRoutes);              // legacy HOD e-mail login

// Core
router.use('/students', access({ roles: STAFF }), studentRoutes);   // per-route rules inside
router.use('/dropdown', access({ roles: STAFF }), dropdownRoutes);  // was public (A7)
router.use('/transfer', access({ roles: ADMIN }), transferRoutes);
router.use('/export', access({ roles: ADMIN }), exportRoutes);
router.use('/audit-logs', access({ roles: STAFF }), auditRoutes);
// The current academic year is read by every portal (the lab portal and fee
// screens show it); changing it, and every other setting, stays admin-only.
router.get('/settings/academic-year', access.authenticated(),
  require('../middleware/authenticate').authenticate, require('../controllers/settings.controller').getAcademicYear);
router.use('/settings', access({ roles: ADMIN }), settingsRoutes);
router.use('/admin-users', access({ roles: ADMIN }), adminUsersRoutes);
router.use('/analytics', access({ roles: STAFF }), analyticsRoutes);
router.use('/analytics/attendance', access({ roles: STAFF }), attendanceAnalyticsRoutes);

// Dashboard
router.use('/dashboard', access({ roles: STAFF }), dashboardRoutes);

// Academic
router.use('/achievements', access({ roles: STAFF }), achievementsRoutes);
router.use('/assignments', access({ roles: STAFF }), assignmentRoutes);
router.use('/attendance', access({ roles: STAFF }), attendanceRoutes);
router.use('/ia-marks', access({ roles: STAFF }), iaMarksRoutes);
router.use('/ai-checker', access({ roles: FACULTY }), aiCheckerRoutes);   // was public (A7)
router.use('/schedules', access({ roles: STAFF }), scheduleRoutes);
router.use('/meetings', access({ roles: STAFF }), meetingRoutes);

// Faculty & Management
router.use('/faculty', access({ roles: STAFF }), facultyRoutes);
router.use('/roles', access({ roles: STAFF }), roleRoutes);
router.use('/hod/student-list', access({ roles: HOD }), studentListRoutes);
router.use('/hod/academic', access({ roles: HOD }), hodAcademicRoutes);

// Admin-only registries (no department scoping)
router.use('/admin/faculty', access({ roles: ADMIN }), adminFacultyRoutes);
router.use('/admin/non-teaching-staff', access({ roles: ADMIN }), nonTeachingStaffRoutes);
// Admin portal (step 13): accounts, roles, master data, settings, imports, audit — after the legacy /admin/* routers
router.use('/admin', access({ roles: ADMIN }), adminPortalRoutes);

// Extracurricular Activities
router.use('/activities/cultural', access({ roles: STAFF }), culturalActivityRoutes);
router.use('/activities/sports', access({ roles: STAFF }), sportsActivityRoutes);
router.use('/activities/technical', access({ roles: STAFF }), technicalEventRoutes);
router.use('/activities/hackathons', access({ roles: STAFF }), hackathonRoutes);
router.use('/activities/industry-projects', access({ roles: STAFF }), industryProjectRoutes);
router.use('/activities/other-curricular', access({ roles: STAFF }), otherCurricularRoutes);

// Phase 3 portal APIs (new response envelope; per-route rules inside)
router.use('/requests', access({ roles: requestRoutes.REQUEST_ROLES }), requestRoutes);
// Student portal: own record only, student-portal sessions only
router.use('/student', access({ roles: ['student'] }), studentPortalRoutes);
// CR features (student portal): active CR of own section only
router.use('/cr', access({ roles: ['cr'] }), crPortalRoutes);
// Parent portal: linked children only
router.use('/parent', access({ roles: ['parent'] }), parentPortalRoutes);
// Faculty portal: own classes, class teacher, mentor, lab in-charge
router.use('/faculty-portal', access({ roles: ['faculty'] }), facultyPortalRoutes);
// HOD portal: own department
router.use('/hod-portal', access({ roles: ['hod'] }), hodPortalRoutes);
// Lab technician portal: assigned labs only
router.use('/lab', access({ roles: ['lab_technician'] }), labPortalRoutes);
// Dean portal: college-wide academics, read-only, no fee data
router.use('/dean', access({ roles: ['dean'] }), deanPortalRoutes);
// MD portal: totals only, read-only
router.use('/md', access({ roles: ['md'] }), mdPortalRoutes);
// Principal portal: college-wide, read-only; fees incl. named defaulters (Q3)
router.use('/principal', access({ roles: ['principal'] }), principalPortalRoutes);
// Fees: Razorpay webhook first (public, signature-checked), then own fees /
// linked child / admin (per-route rules inside)
router.use('/fees/webhooks', access.public(), feeRoutes.webhookRouter);
router.use('/fees', access({ roles: feeRoutes.FEE_ROLES }), feeRoutes);
// Protected downloads (A10): per-file access checks inside
router.use('/files', access({ roles: fileRoutes.FILE_ROLES }), fileRoutes);

module.exports = router;
