// The old HOD / Faculty screens read their user from their own AuthContext in
// the unified-frontend shape. This builds that shape from the shared session
// (/auth/me), the same fields the old HODTokenBridge / FacultyTokenBridge set.
export function legacyUser(user, { isHOD }) {
  const f = user?.faculty || {};
  const code = f.departmentCode || (user?.roles || []).find((r) => r.departmentCode)?.departmentCode || "";
  return {
    id: f.employeeId || user?.userId,
    username: user?.username,
    name: user?.name || user?.username,
    email: user?.email || "",
    designation: f.designation || "",
    department: { id: f.departmentId || "", name: f.departmentName || "", code },
    departmentCode: code,
    isHOD,
    roles: (user?.roles || []).map((r) => String(r.role || r).toUpperCase()),
    photoUrl: null,
  };
}
