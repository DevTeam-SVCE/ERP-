/**
 * Admin portal (Phase 3 step 13; docs/api/admin.md).
 *
 * Accounts (temporary passwords shown once, sessions revoked on reset /
 * deactivation — effective on the next request), role hand-overs and grants
 * (exclusive roles → 409; admin / super_admin only by a super_admin; the last
 * super_admin cannot be removed), parents, labs, academic settings, master
 * data, request routing rules, admissions intake, imports (dry run first),
 * audit log. Every write is audited; no password, hash or token is ever
 * logged or returned (apart from the one-time temporary password).
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { withTransaction, query } = require('../config/db');
const { ApiError } = require('../utils/response');
const repo = require('../repositories/adminPortalRepository');
const deanRepo = require('../repositories/deanPortalRepository');
const facultyRepo = require('../repositories/facultyPortalRepository');
const { withExamResultsWriter } = require('../repositories/examResults.writer');
const { normaliseAcademicYear } = require('../utils/academicYear');

const BCRYPT_COST = 10;
const TEMP_PASSWORD_HOURS = 72;
const notFound = (what) => new ApiError(404, what, null, 'NOT_FOUND');
const conflict = (message, code, details = null) => new ApiError(409, message, details, code);
const badRequest = (message, code = 'VALIDATION_ERROR', details = null) => new ApiError(400, message, details, code);
const forbidden = (message) => new ApiError(403, message, null, 'FORBIDDEN');
const num = (v) => (v == null ? null : Number(v));
const page = (q) => ({ page: q.page || 1, pageSize: q.pageSize || 50 });
const meta = (rows, p) => ({ ...p, total: rows.length ? Number(rows[0].total) : 0 });
const plain = { query };
const tx = (principal, fn) => withTransaction(fn, { actorUserId: principal.userId });
const audit = (db, principal, action, module, id, details) => facultyRepo.audit(db, principal.userId, action, module, id, details);
const isSuper = (principal) => (principal.roles || []).some((r) => (r.role || r.role_name || r) === 'super_admin');

/** 12 characters, letters and digits (meets the password policy), no look-alikes. */
function temporaryPassword() {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const pick = (set) => set[crypto.randomInt(set.length)];
  const chars = [pick(letters), pick(digits), ...Array.from({ length: 10 }, () => pick(all))];
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

const accountItem = (a) => ({
  userId: Number(a.user_id), username: a.username, email: a.email, kind: a.kind, name: a.person_name, status: a.status,
  mustChangePassword: a.must_change_password, temporaryPasswordExpiresAt: a.temp_password_expires_at,
  lastLogin: a.last_login, createdAt: a.created_at, roles: a.roles || [],
  facultyId: num(a.faculty_id), studentId: a.student_id, staffId: num(a.staff_id), parentId: num(a.parent_id),
});

// ── dashboard ────────────────────────────────────────────────────────────────

async function dashboard() {
  const year = await deanRepo.collegeYear();
  const [c, holders, missing, noCt, settingsRows, imports, recent, unassignedIssues] = await Promise.all([
    repo.dashboardCounts(), repo.collegeRoleHolders(), repo.hodsMissing(),
    year ? repo.sectionsWithoutClassTeacher(year) : 0, repo.settingsList(),
    repo.recentAudit(['IMPORT_STUDENTS', 'IMPORT_FACULTY', 'IMPORT_PARENTS', 'IMPORT_EXAM_RESULTS'], 5),
    repo.recentAudit(null, 10),
    repo.unassignedLabIssueCount(),
  ]);
  const s = settingsRows.find((x) => x.academic_year === year) || settingsRows[0] || null;
  const holder = Object.fromEntries(holders.map((h) => [h.role_name, h.holders]));
  return {
    accounts: {
      active: c.active, inactive: c.inactive, mustChangePassword: c.must_change, lockedNow: c.locked_now,
      withoutLogin: { faculty: c.faculty_without, students: c.students_without, parents: c.parents_without, labStaff: c.staff_without },
    },
    roles: { md: holder.md || null, principal: holder.principal || null, dean: holder.dean || null,
      hodsMissing: missing, sectionsWithoutClassTeacher: noCt },
    labs: { unassignedIssues },
    academicSettings: s && { academicYear: s.academic_year, semesterType: s.current_semester_type,
      minAttendance: num(s.min_attendance_percent), minCie: num(s.min_cie) },
    imports: imports.map((i) => ({ kind: i.action.replace('IMPORT_', '').toLowerCase(), at: i.created_at, by: i.username,
      rows: i.new_value && i.new_value.rows, errors: i.new_value && i.new_value.errors })),
    recentAudit: recent.map((a) => ({ at: a.created_at, user: a.username, action: a.action, module: a.module, recordId: a.record_id })),
  };
}

// ── accounts ─────────────────────────────────────────────────────────────────

async function listAccounts(q) {
  const p = page(q);
  const rows = await repo.accounts({ ...q, ...p });
  return { items: rows.map(accountItem), meta: meta(rows, p) };
}

async function guardAdminTarget(db, principal, target, { notSelf = false } = {}) {
  if (!target) throw notFound('Account not found.');
  if (notSelf && Number(target.user_id) === Number(principal.userId)) {
    throw conflict('You cannot do this to your own account (use change password / ask another admin).', 'OWN_ACCOUNT');
  }
  if ((target.roles || []).some((r) => r === 'admin' || r === 'super_admin') && !isSuper(principal)) {
    throw forbidden('Only a super admin can change an admin account.');
  }
}

async function createAccount(principal, b) {
  const password = temporaryPassword();
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  const userId = await tx(principal, async (db) => {
    let username; let email; let link = {};
    if (b.kind === 'officer') {
      ({ username, email } = b);
    } else {
      const idKey = { faculty: 'facultyId', student: 'studentId', staff: 'staffId', parent: 'parentId' }[b.kind];
      const who = await repo.person(db, b.kind, b[idKey]);
      if (!who) throw notFound(`${b.kind[0].toUpperCase()}${b.kind.slice(1)} not found.`);
      if (who.user_id) throw conflict('This person already has a login.', 'ACCOUNT_EXISTS', { userId: Number(who.user_id) });
      username = b.username || {
        faculty: who.username, student: `stu_${String(who.id).toLowerCase()}`,
        staff: `staff_${String(who.employee_id || who.id).toLowerCase()}`, parent: `parent_${who.id}`,
      }[b.kind];
      email = b.email || who.email || `${username}@no-email.invalid`;
      link = { faculty: b.kind === 'faculty' ? who.id : null, student: b.kind === 'student' ? who.id : null,
        staff: b.kind === 'staff' ? who.id : null };
    }
    const taken = await repo.usernameOrEmailTaken(db, username, email);
    if (taken.username || taken.email) {
      throw conflict(`That ${taken.username ? 'username' : 'email'} is already used by another login.`, 'DUPLICATE',
        { field: taken.username ? 'username' : 'email' });
    }
    let id;
    if (b.kind === 'faculty') {
      // Same path as the faculty insert trigger (username / email from the faculty row), then a temporary password.
      id = await repo.ensureFacultyUser(db, b.facultyId);
      await repo.updateAccount(db, id, { username, email });
      await repo.setTempPassword(db, id, hash, TEMP_PASSWORD_HOURS);
    } else {
      id = await repo.insertUser(db, { username, email, hash, ...link, expiresHours: TEMP_PASSWORD_HOURS });
    }
    if (b.kind === 'parent') await repo.linkParentUser(db, b.parentId, id);
    await audit(db, principal, 'ACCOUNT_CREATED', 'accounts', id, { kind: b.kind, username });
    return id;
  });
  const a = await repo.account(plain, userId);
  return { account: accountItem(a), temporaryPassword: password, shownOnce: true };
}

async function updateAccount(principal, userId, b) {
  return tx(principal, async (db) => {
    const a = await repo.account(db, userId, { lock: true });
    await guardAdminTarget(db, principal, a);
    const taken = await repo.usernameOrEmailTaken(db, b.username, b.email, userId);
    if (taken.username || taken.email) {
      throw conflict(`That ${taken.username ? 'username' : 'email'} is already used by another login.`, 'DUPLICATE',
        { field: taken.username ? 'username' : 'email' });
    }
    await repo.updateAccount(db, userId, b);
    await audit(db, principal, 'ACCOUNT_UPDATED', 'accounts', userId,
      { username: b.username ? { from: a.username, to: b.username } : undefined, email: b.email ? { from: a.email, to: b.email } : undefined });
    return accountItem(await repo.account(db, userId));
  });
}

async function resetPassword(principal, userId) {
  const password = temporaryPassword();
  const hash = await bcrypt.hash(password, BCRYPT_COST);
  await tx(principal, async (db) => {
    const a = await repo.account(db, userId, { lock: true });
    await guardAdminTarget(db, principal, a, { notSelf: true });
    await repo.setTempPassword(db, userId, hash, TEMP_PASSWORD_HOURS);
    await repo.revokeSessions(db, userId, 'password_reset_by_admin');
    await audit(db, principal, 'PASSWORD_RESET', 'accounts', userId, { username: a.username });
  });
  return { userId: Number(userId), temporaryPassword: password, shownOnce: true, sessionsRevoked: true,
    expiresInHours: TEMP_PASSWORD_HOURS };
}

async function setStatus(principal, userId, { status }) {
  return tx(principal, async (db) => {
    const a = await repo.account(db, userId, { lock: true });
    await guardAdminTarget(db, principal, a, { notSelf: true });
    if (status === 'inactive' && (a.roles || []).includes('super_admin') && (await repo.activeSuperAdmins(db)) <= 1) {
      throw conflict('This is the last active super admin.', 'LAST_SUPER_ADMIN');
    }
    if (a.status !== status) {
      await repo.setAccountStatus(db, userId, status);
      if (status !== 'active') await repo.revokeSessions(db, userId, 'deactivated_by_admin');
      await audit(db, principal, 'ACCOUNT_STATUS', 'accounts', userId, { from: a.status, to: status });
    }
    return { userId: Number(userId), status, changed: a.status !== status };
  });
}

// ── roles ────────────────────────────────────────────────────────────────────

async function roleAssignments(q) {
  const rows = await repo.roleAssignments(q);
  return rows.map((r) => ({
    userRoleId: Number(r.user_role_id), role: r.role_name, userId: Number(r.user_id), username: r.username, name: r.person_name,
    departmentId: num(r.scope_department_id), department: r.department_code, sectionId: num(r.scope_section_id),
    academicYear: r.scope_academic_year, assignedAt: r.assigned_at,
  }));
}

async function activeAccount(db, userId) {
  const a = await repo.account(db, userId, { lock: true });
  if (!a) throw notFound('Account not found.');
  if (a.status !== 'active') throw conflict('That account is not active.', 'ACCOUNT_INACTIVE');
  if (['student', 'parent'].includes(a.kind)) throw badRequest('Students and parents cannot hold this role.', 'ROLE_NOT_ALLOWED');
  return a;
}

/** md / principal / dean: hand over (old holder revoked in the same transaction). */
async function handOverCollegeRole(principal, role, { userId }) {
  return tx(principal, async (db) => {
    await activeAccount(db, userId);
    const holders = await repo.activeHolders(db, role);
    if (holders.length === 1 && holders[0].userId === Number(userId)) return { role, userId: Number(userId), changed: false, previous: [] };
    for (const h of holders) await repo.setRole(db, h.userId, role, null, false, 'handed over by admin');
    await repo.setRole(db, userId, role, null, true, 'appointed by admin');
    for (const h of holders) await facultyRepo.notify(db, h.userId, 'Role handed over', `You are no longer ${role}.`);
    await facultyRepo.notify(db, userId, 'New role', `You are now ${role}. Open the ${role} portal.`);
    await audit(db, principal, 'ROLE_HANDOVER', 'roles', userId, { role, from: holders.map((h) => h.userId), to: Number(userId) });
    return { role, userId: Number(userId), changed: true, previous: holders.map((h) => h.userId) };
  });
}

async function handOverHod(principal, departmentId, { facultyId }) {
  return tx(principal, async (db) => {
    const d = await repo.departmentRow(db, departmentId);
    if (!d) throw notFound('Department not found.');
    const f = await repo.facultyWithUser(db, facultyId);
    if (!f) throw notFound('Faculty member not found.');
    if (Number(f.department_id) !== Number(departmentId)) {
      throw badRequest(`${f.name} is not in ${d.department_code}.`, 'WRONG_DEPARTMENT');
    }
    if (!f.user_id) throw conflict(`${f.name} has no login yet: create the account first.`, 'NO_LOGIN');
    if (f.user_status !== 'active' || String(f.status || '').toUpperCase() === 'INACTIVE') {
      throw conflict(`${f.name} is not active.`, 'ACCOUNT_INACTIVE');
    }
    const holders = await repo.activeHolders(db, 'hod', departmentId);
    if (holders.length === 1 && holders[0].userId === Number(f.user_id)) {
      return { departmentId: Number(departmentId), facultyId: Number(facultyId), changed: false, previous: [] };
    }
    for (const h of holders) await repo.setRole(db, h.userId, 'hod', departmentId, false, 'handed over by admin');
    await repo.setRole(db, f.user_id, 'hod', departmentId, true, 'appointed by admin');
    for (const h of holders) await facultyRepo.notify(db, h.userId, 'HOD handed over', `You are no longer HOD of ${d.department_code}.`);
    await facultyRepo.notify(db, f.user_id, 'HOD', `You are now HOD of ${d.department_code}. Open the HOD portal.`);
    await audit(db, principal, 'ROLE_HANDOVER', 'roles', f.user_id,
      { role: 'hod', departmentId: Number(departmentId), department: d.department_code, from: holders.map((h) => h.userId), to: Number(f.user_id) });
    return { departmentId: Number(departmentId), facultyId: Number(facultyId), changed: true, previous: holders.map((h) => h.userId) };
  });
}

const MANAGED_ELSEWHERE = {
  class_teacher: 'class teachers are appointed by the HOD (HOD portal)',
  cr: 'CRs are appointed by the HOD or class teacher',
  mentor: 'mentors follow mentor assignments',
  faculty: 'the faculty role follows the faculty record',
  student: 'the student role follows the student record',
  parent: 'the parent role follows the parent record',
  lab_technician: 'lab technicians follow lab staff assignments (PUT /admin/labs/:labId/staff)',
};

/** Grant or revoke a scoped role. */
async function grant(principal, b, active) {
  const { role } = b;
  const userId = Number(b.userId);
  if (MANAGED_ELSEWHERE[role]) throw conflict(`Not here: ${MANAGED_ELSEWHERE[role]}.`, 'ROLE_MANAGED_ELSEWHERE');
  if (['admin', 'super_admin'].includes(role) && !isSuper(principal)) throw forbidden('Only a super admin can grant or revoke admin roles.');
  return tx(principal, async (db) => {
    const a = active ? await activeAccount(db, userId) : await repo.account(db, userId, { lock: true });
    if (!a) throw notFound('Account not found.');
    const dept = b.departmentId != null ? Number(b.departmentId) : null;
    if ((role === 'hod' || repo.COORDINATOR_ROLES.includes(role)) && dept == null) {
      throw badRequest('departmentId is required.', 'DEPARTMENT_REQUIRED');
    }
    if (active && role === 'hod') {
      const f = a.faculty_id && await repo.facultyWithUser(db, a.faculty_id);
      if (!f || Number(f.department_id) !== dept) throw badRequest('A HOD must be a faculty member of that department.', 'WRONG_DEPARTMENT');
    }
    if (active && (repo.COLLEGE_ROLES.includes(role) || role === 'hod')) {
      const holders = await repo.activeHolders(db, role, role === 'hod' ? dept : null);
      const others = holders.filter((h) => h.userId !== userId);
      if (others.length) {
        throw conflict(`${role === 'hod' ? 'This department already has a HOD' : `There is already a ${role}`}: use the hand-over.`,
          'ROLE_EXCLUSIVE', { holders: others.map((h) => h.userId) });
      }
    }
    if (!active && ['admin', 'super_admin'].includes(role) && userId === Number(principal.userId)) {
      throw conflict('You cannot remove your own admin role.', 'OWN_ACCOUNT');
    }
    if (!active && role === 'super_admin' && (await repo.activeSuperAdmins(db)) <= 1 && (a.roles || []).includes('super_admin')) {
      throw conflict('This is the last active super admin.', 'LAST_SUPER_ADMIN');
    }
    const before = await repo.userHasRole(db, userId, role, dept);
    if (repo.COORDINATOR_ROLES.includes(role)) {
      if (a.kind !== 'faculty') throw badRequest('Coordinators must be faculty members.', 'ROLE_NOT_ALLOWED');
      await repo.setCoordinator(db, a.faculty_id, role, dept, active);
    } else {
      await repo.setRole(db, userId, role, dept, active, active ? 'granted by admin' : 'revoked by admin');
    }
    const after = await repo.userHasRole(db, userId, role, dept);
    if (before !== after) {
      await audit(db, principal, active ? 'ROLE_GRANTED' : 'ROLE_REVOKED', 'roles', userId, { role, departmentId: dept });
      await facultyRepo.notify(db, userId, active ? 'New role' : 'Role removed',
        `${active ? 'You now have' : 'You no longer have'} the ${role} role${dept ? ' for your department' : ''}.`);
    }
    return { userId, role, departmentId: dept, active: after, changed: before !== after };
  });
}

// ── parents ──────────────────────────────────────────────────────────────────

/** Names compared ignoring case, full stops and extra spaces. */
const nameKey = (n) => String(n || '').toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
const sameName = (a, b) => nameKey(a) === nameKey(b);
const phoneDigits = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

async function listParents(q) {
  const p = page(q);
  const rows = await repo.parents({ ...q, ...p });
  return {
    items: rows.map((r) => ({ parentId: Number(r.parent_id), name: r.name, email: r.email, phone: r.phone, status: r.status,
      hasLogin: r.user_id != null, children: r.children })),
    meta: meta(rows, p),
  };
}

async function createParent(principal, b) {
  return tx(principal, async (db) => {
    if (b.phone && phoneDigits(b.phone).length === 10 && await repo.parentByPhone(db, phoneDigits(b.phone))) {
      throw conflict('A parent with this phone number exists.', 'DUPLICATE', { field: 'phone' });
    }
    const id = await repo.insertParent(db, b);
    if (b.children) await setChildrenTx(db, principal, id, b.children);
    await audit(db, principal, 'PARENT_CREATED', 'parents', id, { name: b.name });
    return { parentId: id };
  });
}

async function updateParent(principal, parentId, b) {
  return tx(principal, async (db) => {
    const r = await repo.updateParent(db, parentId, b);
    if (!r) throw notFound('Parent not found.');
    if (b.status && b.status !== 'active' && r.user_id) {
      await repo.setAccountStatus(db, r.user_id, 'inactive');
      await repo.revokeSessions(db, r.user_id, 'parent_deactivated');
    }
    await audit(db, principal, 'PARENT_UPDATED', 'parents', parentId, { fields: Object.keys(b) });
    return { parentId: Number(parentId) };
  });
}

async function setChildrenTx(db, principal, parentId, children) {
  const ids = [...new Set(children.map((c) => c.studentId))];
  const found = await repo.existingStudents(db, ids);
  const missing = ids.filter((i) => !found.has(i));
  if (missing.length) throw badRequest(`Unknown student: ${missing.join(', ')}.`, 'STUDENT_NOT_FOUND', { missing });
  const removed = await repo.setChildren(db, parentId, children);
  await audit(db, principal, 'PARENT_CHILDREN_SET', 'parents', parentId, { children: ids, removed });
  return { children: ids, removed };
}

async function setChildren(principal, parentId, { children }) {
  return tx(principal, async (db) => {
    const r = await repo.updateParent(db, parentId, {});
    if (!r) throw notFound('Parent not found.');
    return { parentId: Number(parentId), ...(await setChildrenTx(db, principal, parentId, children)) };
  });
}

// ── labs ─────────────────────────────────────────────────────────────────────

async function listLabs() {
  return (await repo.labs()).map((l) => ({
    labId: Number(l.lab_id), name: l.lab_name, code: l.lab_code, departmentId: Number(l.department_id), department: l.department_code,
    capacity: l.capacity, location: l.location, isActive: l.is_active, facultyInchargeId: num(l.faculty_incharge_id),
    incharge: l.incharge, technicians: l.technicians,
  }));
}

async function createLab(principal, b) {
  return tx(principal, async (db) => {
    const id = await repo.insertLab(db, b);
    await audit(db, principal, 'LAB_CREATED', 'labs', id, b);
    return { labId: id };
  });
}

async function updateLab(principal, labId, b) {
  return tx(principal, async (db) => {
    const before = await repo.lab(db, labId);
    if (!before) throw notFound('Lab not found.');
    await repo.updateLab(db, labId, b);
    await audit(db, principal, 'LAB_UPDATED', 'labs', labId, b);
    return { labId: Number(labId) };
  });
}

async function setLabStaff(principal, labId, { staffIds }) {
  return tx(principal, async (db) => {
    if (!(await repo.lab(db, labId))) throw notFound('Lab not found.');
    const ids = [...new Set(staffIds.map(Number))];
    const found = await repo.staffExisting(db, ids);
    const missing = ids.filter((i) => !found.has(i));
    if (missing.length) throw badRequest(`Unknown staff member: ${missing.join(', ')}.`, 'STAFF_NOT_FOUND', { missing });
    const r = await repo.setLabStaff(db, labId, ids, principal.userId);
    if (r.added.length || r.removed.length) await audit(db, principal, 'LAB_STAFF_SET', 'labs', labId, r);
    return { labId: Number(labId), staffIds: ids, ...r };
  });
}

// ── lab issues nobody can act on ─────────────────────────────────────────────

const PROBLEM_TEXT = {
  nobody_assigned: 'Nobody was assigned: the lab has no in-charge, its department no HOD, and there was no principal.',
  escalated_to_inactive_account: 'Escalated to an account that is no longer active.',
  incharge_without_active_login: 'The lab in-charge has no active login.',
};

async function unassignedLabIssues() {
  return (await repo.unassignedLabIssues()).map((i) => ({
    issueId: Number(i.issue_id), title: i.title, severity: i.severity, status: i.status, reportedAt: i.created_at,
    labId: Number(i.lab_id), lab: i.lab_code || i.lab_name, department: i.department_code,
    problem: i.problem, message: PROBLEM_TEXT[i.problem],
    canRouteNow: i.has_incharge || i.has_hod || i.has_principal,
    fix: 'Appoint a lab in-charge, the HOD or the principal, then POST /admin/lab-issues/:issueId/route.',
  }));
}

/** Route again after an appointment: in-charge (active login), else HOD, else principal. */
async function routeLabIssue(principal, issueId) {
  return tx(principal, async (db) => {
    const i = await repo.labIssueForRouting(db, issueId);
    if (!i) throw notFound('Lab issue not found.');
    if (['resolved', 'closed'].includes(i.status)) throw conflict('This issue is already closed.', 'ISSUE_CLOSED');
    let to; let route;
    if (i.incharge_user_id) {
      to = Number(i.incharge_user_id); route = 'incharge';
      await repo.routeLabIssue(db, issueId, { facultyId: i.faculty_incharge_id });
    } else if (i.hod_user_id || i.principal_user_id) {
      route = i.hod_user_id ? 'hod' : 'principal';
      to = Number(i.hod_user_id || i.principal_user_id);
      await repo.routeLabIssue(db, issueId, { escalateTo: to,
        reason: i.hod_user_id ? 'Lab has no faculty in-charge (routed by admin)'
          : 'Lab has no faculty in-charge and its department has no HOD (routed by admin)' });
    } else {
      throw conflict('Still nobody to route to: appoint a lab in-charge, the HOD or the principal first.', 'NO_ONE_TO_ROUTE_TO');
    }
    await facultyRepo.notify(db, to, `Lab issue: ${i.title}`, `${i.lab_code || i.lab_name}: routed to you by the admin office.`);
    await audit(db, principal, 'LAB_ISSUE_ROUTED', 'lab_issue_reports', issueId, { route, toUserId: to });
    return { issueId: Number(issueId), route, toUserId: to };
  });
}

// ── academic settings ────────────────────────────────────────────────────────

const settingsItem = (s) => s && Object.fromEntries([
  ['academicYear', s.academic_year],
  ...Object.entries(repo.SETTINGS_COLUMNS).map(([k, col]) => [k, typeof s[col] === 'string' && /^-?\d+(\.\d+)?$/.test(s[col]) ? Number(s[col]) : s[col]]),
  ['updatedAt', s.updated_at],
]);

async function listSettings() {
  return (await repo.settingsList()).map(settingsItem);
}

async function getSettings(year) {
  const s = await repo.settings(plain, year);
  if (!s) throw notFound(`No academic settings for ${year}.`);
  return settingsItem(s);
}

async function putSettings(principal, year, body) {
  const changes = Object.fromEntries(Object.entries(body).filter(([k, v]) => repo.SETTINGS_COLUMNS[k] && v !== undefined));
  if (!Object.keys(changes).length) throw badRequest('Nothing to change.');
  return tx(principal, async (db) => {
    const before = await repo.settings(db, year, { lock: true });
    try {
      await repo.upsertSettings(db, year, changes, !!before);
    } catch (err) {
      if (err.code === '23514') {
        throw badRequest('These settings break a rule: condonation ≤ warning ≤ minimum attendance ≤ 100; 1–3 IA tests; '
          + 'IA scaled + assignment scaled = CIE max; minimum CIE ≤ CIE max; decimals 0–4; 1–10 CRs per section.',
        'SETTINGS_INVALID', { constraint: err.constraint });
      }
      throw err;
    }
    const after = await repo.settings(db, year);
    await audit(db, principal, before ? 'SETTINGS_UPDATED' : 'SETTINGS_CREATED', 'settings', year,
      { academicYear: year, changes, previous: before ? Object.fromEntries(Object.keys(changes).map((k) => [k, before[repo.SETTINGS_COLUMNS[k]]])) : null });
    return settingsItem(after);
  });
}

// ── master data ──────────────────────────────────────────────────────────────

async function masterList(kind, q) {
  return repo.masterList(kind, q);
}

async function masterCreate(principal, kind, body) {
  return tx(principal, async (db) => {
    const id = await repo.masterInsert(db, kind, body);
    await audit(db, principal, 'MASTER_CREATED', `master.${kind}`, id, body);
    return repo.masterGet(db, kind, id);
  });
}

async function masterUpdate(principal, kind, id, body) {
  return tx(principal, async (db) => {
    const before = await repo.masterGet(db, kind, id);
    if (!before) throw notFound('Not found.');
    if (!(await repo.masterUpdate(db, kind, id, body))) throw badRequest('Nothing to change.');
    await audit(db, principal, 'MASTER_UPDATED', `master.${kind}`, id, { changes: body });
    return repo.masterGet(db, kind, id);
  });
}

// ── which departments offer a program (z_040) ────────────────────────────────

/**
 * Replace the set of departments that offer a program. Refused (409) while
 * students of the program are in a department left out of the new set.
 */
async function setProgramDepartments(principal, programId, departmentIds) {
  const ids = [...new Set(departmentIds.map(Number))].sort((a, b) => a - b);
  return tx(principal, async (db) => {
    const program = await repo.programForUpdate(db, programId);
    if (!program) throw notFound('Program not found.');
    const known = await repo.existingDepartmentIds(db, ids);
    const unknown = ids.filter((d) => !known.includes(d));
    if (unknown.length) throw badRequest('Unknown department.', 'VALIDATION_ERROR', { field: 'departmentIds', unknown });
    const before = await repo.programDepartmentIds(db, programId);
    const outside = await repo.programStudentsOutside(db, programId, ids);
    if (outside.length) {
      throw conflict(`Students of ${program.program_code} are in departments left out of the list.`,
        'PROGRAM_DEPARTMENT_IN_USE', { students: outside });
    }
    await repo.replaceProgramDepartments(db, programId, ids);
    await audit(db, principal, 'PROGRAM_DEPARTMENTS_SET', 'master.programs', programId,
      { program: program.program_code, before, after: ids });
    return { programId: Number(programId), departmentIds: ids };
  });
}

// ── request configuration ────────────────────────────────────────────────────

async function requestConfig() {
  const [types, routes] = await Promise.all([repo.requestTypes(), repo.requestRoutes()]);
  return {
    types: types.map((t) => ({
      requestTypeId: Number(t.request_type_id), name: t.type_name, appliesTo: t.applies_to, category: t.category,
      description: t.description, isActive: t.is_active, decisionLevel: t.decision_level, requiresDates: t.requires_dates,
      allowsSectionRequests: t.allows_section_requests, decisionRules: t.decision_rules, typeRoutes: t.type_routes,
    })),
    categoryRoutes: routes.map((r) => ({
      routeId: Number(r.route_id), requesterKind: r.requester_kind, category: r.category, level: r.level,
      approverRole: r.approver_role, scopeRule: r.scope_rule, escalateAfterDays: r.escalate_after_days, isActive: r.is_active,
    })),
    note: 'Edits apply to requests raised afterwards; requests in flight keep the decision point fixed when they were raised.',
  };
}

async function updateRequestType(principal, typeId, b) {
  return tx(principal, async (db) => {
    const t = await repo.requestType(db, typeId);
    if (!t) throw notFound('Request type not found.');
    await repo.updateRequestType(db, typeId, b);
    await audit(db, principal, 'REQUEST_TYPE_UPDATED', 'requests.config', typeId, { type: t.type_name, changes: b });
    return { requestTypeId: Number(typeId) };
  });
}

async function addDecisionRule(principal, b) {
  return tx(principal, async (db) => {
    const t = await repo.requestType(db, b.requestTypeId);
    if (!t) throw notFound('Request type not found.');
    const chains = await repo.chainRoles(db, b.requestTypeId, b.requesterKind || null);
    const bad = chains.filter((c) => !c.roles.includes(b.decisionRole)).map((c) => c.requester_kind);
    if (!chains.length || bad.length) {
      throw badRequest(`${b.decisionRole} is not in the approval chain of ${t.type_name}${bad.length ? ` for ${bad.join(', ')}` : ''}.`,
        'DECISION_ROLE_NOT_IN_CHAIN', { chains: chains.map((c) => ({ requesterKind: c.requester_kind, roles: c.roles })) });
    }
    const id = await repo.insertDecisionRule(db, b);
    await audit(db, principal, 'DECISION_RULE_ADDED', 'requests.config', id, { type: t.type_name, ...b });
    return { ruleId: id };
  });
}

async function removeDecisionRule(principal, ruleId) {
  return tx(principal, async (db) => {
    const r = await repo.decisionRule(db, ruleId);
    if (!r || !r.is_active) throw notFound('Decision rule not found.');
    await repo.deactivateDecisionRule(db, ruleId);
    await audit(db, principal, 'DECISION_RULE_REMOVED', 'requests.config', ruleId,
      { requestTypeId: Number(r.request_type_id), decisionRole: r.decision_role, requesterKind: r.requester_kind, maxDays: r.max_days });
    return { ruleId: Number(ruleId), active: false };
  });
}

async function updateRoute(principal, kind, id, b) {
  const [table, idCol] = kind === 'type' ? ['request_type_routes', 'type_route_id'] : ['request_routes', 'route_id'];
  return tx(principal, async (db) => {
    const before = await repo.routeRow(db, table, idCol, id);
    if (!before) throw notFound('Route not found.');
    const after = await repo.updateRoute(db, table, idCol, id, b);
    await audit(db, principal, 'REQUEST_ROUTE_UPDATED', 'requests.config', id,
      { table, changes: b, previous: { approverRole: before.approver_role, scopeRule: before.scope_rule,
        escalateAfterDays: before.escalate_after_days, isActive: before.is_active } });
    return { id: Number(id), approverRole: after.approver_role, scopeRule: after.scope_rule,
      escalateAfterDays: after.escalate_after_days, isActive: after.is_active };
  });
}

// ── admissions intake ────────────────────────────────────────────────────────

async function listIntake(q) {
  return (await repo.intake(q.academicYear)).map((r) => ({
    intakeId: Number(r.intake_id), academicYear: r.academic_year, programId: Number(r.program_id), program: r.program_code,
    departmentId: num(r.department_id), department: r.department_code, quota: r.quota, sanctionedSeats: r.sanctioned_seats,
    filledSeats: r.filled_seats ?? 0, fillPercent: num(r.fill_percent),
  }));
}

async function setIntake(principal, b) {
  return tx(principal, async (db) => {
    const r = await repo.upsertIntake(db, b);
    await audit(db, principal, r.created ? 'INTAKE_CREATED' : 'INTAKE_UPDATED', 'admissions', r.intakeId,
      { ...b, previous: r.previous });
    return { intakeId: r.intakeId, created: r.created };
  });
}

// ── audit log ────────────────────────────────────────────────────────────────

async function auditLogs(q) {
  const p = page(q);
  const rows = await repo.auditLogs({ ...q, ...p });
  return {
    items: rows.map((a) => ({ auditId: Number(a.audit_id), at: a.created_at, userId: num(a.user_id), user: a.username,
      action: a.action, module: a.module, recordId: a.record_id, oldValue: a.old_value, newValue: a.new_value })),
    meta: meta(rows, p),
  };
}

// ── imports ──────────────────────────────────────────────────────────────────

const canon = (k) => String(k || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SPECS = {
  students: ['libraryId', 'usn', 'name', 'gender', 'email', 'phone', 'programCode', 'departmentCode', 'semester', 'section',
    'academicYear', 'admissionYear', 'admissionQuota'],
  faculty: ['employeeId', 'name', 'email', 'phone', 'designation', 'departmentCode', 'username'],
  parents: ['name', 'phone', 'email', 'studentLibraryId', 'relationship'],
  'exam-results': ['libraryId', 'subjectCode', 'academicYear', 'examType', 'attempt', 'marksObtained', 'maxMarks', 'grade',
    'resultStatus', 'publish'],
};
const REQUIRED = {
  students: ['libraryId', 'name', 'gender', 'programCode', 'departmentCode', 'semester', 'section', 'academicYear'],
  faculty: ['employeeId', 'name', 'email', 'designation', 'departmentCode'],
  parents: ['name', 'phone', 'studentLibraryId'],
  'exam-results': ['libraryId', 'subjectCode', 'academicYear', 'examType', 'resultStatus'],
};
const MAX_ROWS = 5000;
const RELATIONSHIPS = ['Father', 'Mother', 'Guardian', 'Sibling', 'Other'];

/** Rows from a JSON body or an uploaded CSV / XLSX (first sheet, first row = headers). */
async function readRows(file, bodyRows) {
  let raw;
  if (Array.isArray(bodyRows)) raw = bodyRows;
  else if (file) {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    const name = String(file.originalname || '').toLowerCase();
    if (name.endsWith('.csv') || /csv|text\/plain/.test(file.mimetype || '')) {
      const { Readable } = require('stream');
      await wb.csv.read(Readable.from(file.buffer));
    } else {
      await wb.xlsx.load(file.buffer);
    }
    const ws = wb.worksheets[0];
    if (!ws) throw badRequest('The file has no sheet.', 'IMPORT_EMPTY');
    const headers = [];
    raw = [];
    ws.eachRow({ includeEmpty: false }, (row, n) => {
      const vals = row.values.slice(1).map((v) => (v && typeof v === 'object' && 'text' in v ? v.text : v));
      if (n === 1) vals.forEach((v, i) => { headers[i] = v; });
      else raw.push(Object.fromEntries(headers.map((h, i) => [h, vals[i]])));
    });
  } else throw badRequest('Send a CSV / XLSX file (field "file") or { rows: [...] }.', 'IMPORT_EMPTY');
  if (!raw.length) throw badRequest('No rows to import.', 'IMPORT_EMPTY');
  if (raw.length > MAX_ROWS) throw badRequest(`At most ${MAX_ROWS} rows per import.`, 'IMPORT_TOO_LARGE');
  return raw;
}

function shape(kind, raw) {
  const byCanon = Object.fromEntries(SPECS[kind].map((k) => [canon(k), k]));
  return raw.map((r) => {
    const out = {};
    for (const [k, v] of Object.entries(r)) {
      const key = byCanon[canon(k)];
      if (key) out[key] = v == null || String(v).trim() === '' ? null : (typeof v === 'string' ? v.trim() : v);
    }
    return out;
  });
}

async function validateRows(db, kind, rows) {
  const L = await repo.lookups(db);
  const errors = [];
  const err = (i, field, message) => errors.push({ row: i + 2, field, message });   // +2: header row, 1-based
  const warnings = [];
  const seen = new Map();
  const dup = (i, field, value) => {
    if (value == null) return;
    const k = `${field}|${String(value).toLowerCase()}`;
    if (seen.has(k)) err(i, field, `duplicate of row ${seen.get(k)}`); else seen.set(k, i + 2);
  };
  const out = rows.map((r, i) => {
    for (const f of REQUIRED[kind]) if (r[f] == null) err(i, f, 'required');
    if (r.email != null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.email))) err(i, 'email', 'not a valid e-mail address');
    const x = { ...r };
    if (kind === 'students' || kind === 'faculty') {
      x.departmentId = r.departmentCode != null ? L.dept.get(String(r.departmentCode).toUpperCase()) : null;
      if (r.departmentCode != null && !x.departmentId) err(i, 'departmentCode', `unknown department ${r.departmentCode}`);
    }
    if (kind === 'students') {
      x.programId = r.programCode != null ? L.program.get(String(r.programCode).toUpperCase()) : null;
      if (r.programCode != null && !x.programId) err(i, 'programCode', `unknown program ${r.programCode}`);
      if (x.programId && x.departmentId && !L.programOfferedIn(x.programId, x.departmentId)) {
        err(i, 'programCode', `program ${r.programCode} is not offered by department ${r.departmentCode}`);
      }
      x.semesterId = L.semester.get(Number(r.semester));
      if (r.semester != null && !x.semesterId) err(i, 'semester', 'semester must be 1–8');
      x.sectionId = x.departmentId && x.semesterId && r.section != null
        ? L.section.get(`${x.departmentId}|${x.semesterId}|${String(r.section).toUpperCase()}`) : null;
      if (r.section != null && x.departmentId && x.semesterId && !x.sectionId) err(i, 'section', `no section ${r.section} in that department / semester`);
      if (r.gender != null && !['Male', 'Female', 'Other'].includes(r.gender)) err(i, 'gender', 'Male, Female or Other');
      for (const f of ['academicYear', 'admissionYear']) {
        if (r[f] != null) {
          x[f] = normaliseAcademicYear(r[f]);
          if (!x[f] && f === 'academicYear') err(i, f, 'must look like 2026-27');
          if (!x[f] && f === 'admissionYear') x[f] = String(r[f]);
        }
      }
      if (r.admissionQuota != null && !['KCET', 'COMEDK', 'Management', 'NRI', 'SNQ', 'Lateral', 'Other'].includes(r.admissionQuota)) {
        err(i, 'admissionQuota', 'KCET, COMEDK, Management, NRI, SNQ, Lateral or Other');
      }
      x.libraryId = r.libraryId != null ? String(r.libraryId) : null;
      x.usn = r.usn != null ? String(r.usn).toUpperCase() : null;
      dup(i, 'libraryId', x.libraryId); dup(i, 'usn', x.usn); dup(i, 'email', r.email);
    }
    if (kind === 'faculty') {
      x.employeeId = String(r.employeeId ?? '');
      x.username = r.username || (r.employeeId != null ? String(r.employeeId).toLowerCase() : null);
      dup(i, 'employeeId', r.employeeId); dup(i, 'email', r.email); dup(i, 'username', x.username);
    }
    if (kind === 'parents') {
      x.phoneDigits = phoneDigits(r.phone);
      if (r.phone != null && x.phoneDigits.length !== 10) err(i, 'phone', 'needs a 10-digit mobile number');
      x.studentLibraryId = r.studentLibraryId != null ? String(r.studentLibraryId) : null;
      if (r.relationship != null && !RELATIONSHIPS.includes(r.relationship)) err(i, 'relationship', RELATIONSHIPS.join(', '));
      dup(i, 'parentChild', `${x.phoneDigits}|${x.studentLibraryId}`);
    }
    if (kind === 'exam-results') {
      const s = r.subjectCode != null ? L.subject.get(String(r.subjectCode).toUpperCase()) : null;
      if (r.subjectCode != null && !s) err(i, 'subjectCode', `unknown subject ${r.subjectCode}`);
      x.subjectId = s && s.id; x.semesterId = s && s.semesterId;
      x.libraryId = r.libraryId != null ? String(r.libraryId) : null;
      x.academicYear = normaliseAcademicYear(r.academicYear);
      if (r.academicYear != null && !x.academicYear) err(i, 'academicYear', 'must look like 2026-27');
      if (r.examType != null && !['SEE', 'Backlog', 'Supplementary', 'Practical', 'CIE-Consolidated'].includes(r.examType)) {
        err(i, 'examType', 'SEE, Backlog, Supplementary, Practical or CIE-Consolidated');
      }
      if (r.resultStatus != null && !['pending', 'pass', 'fail', 'absent', 'withheld', 'cancelled'].includes(r.resultStatus)) {
        err(i, 'resultStatus', 'pending, pass, fail, absent, withheld or cancelled');
      }
      x.attempt = r.attempt != null ? Number(r.attempt) : 1;
      if (!Number.isInteger(x.attempt) || x.attempt < 1) err(i, 'attempt', 'a whole number ≥ 1');
      x.marksObtained = r.marksObtained != null ? Number(r.marksObtained) : null;
      x.maxMarks = r.maxMarks != null ? Number(r.maxMarks) : null;
      if ([x.marksObtained, x.maxMarks].some((v) => v != null && !Number.isFinite(v))) err(i, 'marksObtained', 'numbers only');
      if (x.maxMarks != null && x.maxMarks <= 0) err(i, 'maxMarks', 'must be more than 0');
      if (x.marksObtained != null && (x.marksObtained < 0 || (x.maxMarks != null && x.marksObtained > x.maxMarks))) {
        err(i, 'marksObtained', 'between 0 and maxMarks');
      }
      x.publish = [true, 'true', 'TRUE', 'yes', 'Yes', 1, '1'].includes(r.publish);
      dup(i, 'result', `${x.libraryId}|${x.subjectId}|${x.academicYear}|${r.examType}|${x.attempt}`);
    }
    return x;
  });
  // Against the database.
  const col = (k) => out.map((x) => x[k]).filter((v) => v != null);
  const check = async (table, column, key, field, mustExist) => {
    const found = await repo.existing(db, table, column, col(key));
    out.forEach((x, i) => {
      if (x[key] == null) return;
      const has = found.has(String(x[key]).toLowerCase());
      if (mustExist && !has) err(i, field, `unknown ${field} ${x[key]}`);
      if (!mustExist && has) err(i, field, `${x[key]} already exists`);
    });
  };
  if (kind === 'students') {
    await check('students', 'library_id', 'libraryId', 'libraryId', false);
    await check('students', 'usn', 'usn', 'usn', false);
    await check('students', 'email', 'email', 'email', false);
  }
  if (kind === 'faculty') {
    await check('faculty', 'employee_id', 'employeeId', 'employeeId', false);
    await check('faculty', 'email', 'email', 'email', false);
    await check('faculty', 'username', 'username', 'username', false);
  }
  if (kind === 'parents') {
    await check('students', 'library_id', 'studentLibraryId', 'studentLibraryId', true);
    // Same phone, different name → warning; linking needs the admin's confirmation (confirmRows).
    const existingByPhone = await repo.parentsByPhones(db, [...new Set(out.map((x) => x.phoneDigits).filter((p) => p.length === 10))]);
    const firstInFile = new Map();
    out.forEach((x, i) => {
      if (x.phoneDigits.length !== 10 || x.name == null) return;
      const known = existingByPhone.get(x.phoneDigits);
      const first = firstInFile.get(x.phoneDigits);
      if (known && sameName(known.name, x.name) === false) {
        warnings.push({ row: i + 2, field: 'name', code: 'PARENT_NAME_MISMATCH', existingParentId: known.parentId,
          existingName: known.name, name: x.name,
          message: `Phone matches parent #${known.parentId} "${known.name}", but this row says "${x.name}". Confirm to link to that parent.` });
      } else if (!known && first && sameName(first.name, x.name) === false) {
        warnings.push({ row: i + 2, field: 'name', code: 'PARENT_NAME_MISMATCH', sameAsRow: first.row, existingName: first.name, name: x.name,
          message: `Same phone as row ${first.row} ("${first.name}"), but this row says "${x.name}". Both would be one parent. Confirm to link.` });
      }
      if (!first) firstInFile.set(x.phoneDigits, { row: i + 2, name: x.name });
    });
  }
  if (kind === 'exam-results') await check('students', 'library_id', 'libraryId', 'libraryId', true);
  errors.sort((a, b) => a.row - b.row);
  return { rows: out, errors, warnings };
}

async function writeRows(db, principal, kind, rows) {
  let created = 0; let linked = 0;
  if (kind === 'students') for (const r of rows) { await repo.insertStudent(db, r); created += 1; }
  if (kind === 'faculty') for (const r of rows) { await repo.insertFaculty(db, r); created += 1; }
  if (kind === 'parents') {
    for (const r of rows) {
      let id = await repo.parentByPhone(db, r.phoneDigits);
      if (!id) { id = await repo.insertParent(db, r); created += 1; }
      await db.query(
        `INSERT INTO student_parents (student_id, parent_id, relationship) VALUES ($1, $2, COALESCE($3, 'Guardian'))
         ON CONFLICT (student_id, parent_id) DO UPDATE SET relationship = COALESCE(EXCLUDED.relationship, student_parents.relationship)`,
        [r.studentLibraryId, id, r.relationship || null],
      );
      linked += 1;
    }
  }
  if (kind === 'exam-results') {
    const batch = crypto.randomUUID();
    for (const r of rows) { await repo.upsertExamResult(db, r, principal.userId, batch); created += 1; }
    return { written: created, batchId: batch };
  }
  return { created, linked };
}

async function importRows(principal, kind, { file, rows: bodyRows, dryRun, confirmRows = [] }) {
  const raw = await readRows(file, bodyRows);
  const shaped = shape(kind, raw);
  const confirmed = new Set(confirmRows.map(Number));
  const run = async (db) => {
    const { rows, errors, warnings } = await validateRows(db, kind, shaped);
    const summary = { kind, rows: rows.length, errors: errors.length, warnings: warnings.length, dryRun: !!dryRun };
    const unconfirmed = warnings.filter((w) => !confirmed.has(w.row));
    const lists = { errorList: errors.slice(0, 500), warningList: warnings.slice(0, 500) };
    if (dryRun || errors.length) return { ...summary, committed: false, ...lists };
    if (unconfirmed.length) return { ...summary, committed: false, needsConfirmation: true, ...lists, warningList: unconfirmed };
    const written = await writeRows(db, principal, kind, rows);
    await audit(db, principal, `IMPORT_${kind.replace('-', '_').toUpperCase()}`, 'imports', null, {
      ...summary, ...written,
      confirmedNameMismatches: warnings.map((w) => ({ row: w.row, parentId: w.existingParentId ?? null, sameAsRow: w.sameAsRow ?? null,
        existingName: w.existingName, name: w.name })),
    });
    return { ...summary, committed: true, ...written, ...lists };
  };
  const result = kind === 'exam-results'
    ? await withExamResultsWriter('admin_import', run, { actorUserId: principal.userId })
    : await tx(principal, run);
  if (result.needsConfirmation) {
    throw new ApiError(409, `${result.warningList.length} row(s) match an existing parent's phone with a different name: `
      + 'check them and send their row numbers in confirmRows. Nothing was imported.',
    { warnings: result.warningList }, 'PARENT_CONFIRMATION_REQUIRED');
  }
  if (!result.committed && !dryRun) {
    throw new ApiError(422, `${result.errors} row(s) have errors: nothing was imported.`, { errors: result.errorList }, 'IMPORT_HAS_ERRORS');
  }
  return result;
}

module.exports = {
  dashboard, listAccounts, createAccount, updateAccount, resetPassword, setStatus,
  roleAssignments, handOverCollegeRole, handOverHod, grant,
  listParents, createParent, updateParent, setChildren,
  listLabs, createLab, updateLab, setLabStaff,
  listSettings, getSettings, putSettings,
  masterList, masterCreate, masterUpdate, setProgramDepartments,
  requestConfig, updateRequestType, addDecisionRule, removeDecisionRule, updateRoute,
  unassignedLabIssues, routeLabIssue,
  listIntake, setIntake, auditLogs, importRows, temporaryPassword,
};
