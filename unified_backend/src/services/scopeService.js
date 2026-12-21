/**
 * Scope rules shared by routes (BACKEND_PLAN §2.5).
 *
 *   admin (admin portal), dean, principal → college-wide academics
 *   hod                                   → sections of their department
 *   faculty                               → sections they teach / are class teacher of, their mentees
 */

const scopeRepo = require('../repositories/scopeRepository');
const { activeRoles } = require('./portalGate');

const COLLEGE_WIDE = ['admin', 'super_admin', 'dean', 'principal'];

function staffScope(principal) {
  const roles = activeRoles(principal, principal.portal);
  return {
    collegeWide: roles.some((r) => COLLEGE_WIDE.includes(r.role)),
    hodDepartmentIds: roles.filter((r) => r.role === 'hod' && r.departmentId != null).map((r) => r.departmentId),
    classTeacherSectionIds: roles.filter((r) => r.role === 'class_teacher' && r.sectionId != null).map((r) => r.sectionId),
    facultyId: principal.faculty ? principal.faculty.facultyId : null,
  };
}

/** Section ids the caller may see, or null for "all sections". */
async function visibleSectionIds(principal) {
  const scope = staffScope(principal);
  if (scope.collegeWide) return null;
  return scopeRepo.staffSectionIds(scope);
}

async function canSeeStudent(principal, libraryId) {
  const scope = staffScope(principal);
  if (scope.collegeWide) return true;
  return scopeRepo.staffCanSeeStudent(String(libraryId), scope);
}

/** access() scope resolver: the student in req.params[param] must be visible. */
const studentInParam = (param) => (req, principal) => canSeeStudent(principal, req.params[param]);

module.exports = { staffScope, visibleSectionIds, canSeeStudent, studentInParam };
