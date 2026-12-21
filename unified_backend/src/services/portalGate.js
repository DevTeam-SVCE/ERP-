/**
 * Portal gate — which active roles open which portal (BACKEND_PLAN §2.2).
 *
 * Used at login, at refresh and on EVERY request: a token names a portal, and
 * the user must still hold a role that opens it. A valid password alone never
 * opens a portal.
 */

const PORTALS = ['admin', 'md', 'principal', 'dean', 'hod', 'faculty', 'lab', 'student', 'parent'];

const ADMIN_ROLES = ['admin', 'super_admin'];
const STUDENT_PORTAL_STATUSES = ['Enrolled', 'On Leave'];

const holds = (principal, ...names) => principal.roles.some((r) => names.includes(r.role));
const isUpperActive = (status) => String(status || '').toUpperCase() === 'ACTIVE';

const GATES = {
  admin: (p) => holds(p, ...ADMIN_ROLES),
  md: (p) => holds(p, 'md'),
  principal: (p) => holds(p, 'principal'),
  dean: (p) => holds(p, 'dean'),
  hod: (p) => holds(p, 'hod') && !!p.faculty && isUpperActive(p.faculty.status),
  faculty: (p) => holds(p, 'faculty') && !!p.faculty && isUpperActive(p.faculty.status),
  lab: (p) => holds(p, 'lab_technician') && !!p.staff && isUpperActive(p.staff.status)
    && p.staff.activeLabCount > 0,
  student: (p) => holds(p, 'student') && !!p.student
    && STUDENT_PORTAL_STATUSES.includes(p.student.status),
  parent: (p) => holds(p, 'parent') && !!p.parent
    && String(p.parent.status || 'active') === 'active' && p.parent.childCount > 0,
};

/** True when the principal's account is active and an active role opens `portal`. */
function portalAllowed(principal, portal) {
  if (!principal || principal.status !== 'active') return false;
  const gate = GATES[portal];
  return !!gate && gate(principal);
}

/** Every portal this principal may open right now. */
function portalsFor(principal) {
  return PORTALS.filter((portal) => portalAllowed(principal, portal));
}

/**
 * Roles that count for access decisions on a token of `portal`. Admin roles
 * count only on an admin-portal token, and an admin-portal token carries only
 * admin roles, so administration is never mixed into another session.
 */
function activeRoles(principal, portal) {
  if (portal === 'admin') return principal.roles.filter((r) => ADMIN_ROLES.includes(r.role));
  return principal.roles.filter((r) => !ADMIN_ROLES.includes(r.role));
}

module.exports = {
  PORTALS, ADMIN_ROLES, STUDENT_PORTAL_STATUSES, portalAllowed, portalsFor, activeRoles,
};
