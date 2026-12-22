// Real login against unified_backend (POST /api/auth/login). The portal the
// user opens, and the roles they hold, always come from the server: nothing
// here decides a role.
import { api, ApiError, refresh, setAccessToken } from "./api/client";

// The portals this frontend has screens for. The backend needs the portal at
// login and refuses it unless the user actively holds its role.
// "cr" is not a backend portal: a class representative logs in to the
// student portal and must hold the server role "cr".
export const LOGIN_PORTALS = [
  { value: "student", label: "Student", hint: "USN or library ID" },
  { value: "cr", label: "Class Representative", hint: "USN or library ID" },
  { value: "faculty", label: "Faculty", hint: "Username or college email" },
  { value: "lab", label: "Lab Technician", hint: "Username or college email" },
  { value: "principal", label: "Principal", hint: "Username or college email" },
  { value: "dean", label: "Dean", hint: "Username or college email" },
  { value: "md", label: "Managing Director", hint: "Username or college email" },
  { value: "hod", label: "HOD", hint: "Username or college email" },
  { value: "admin", label: "Admin", hint: "Admin username" },
];

// Where each frontend role lands after login.
export const HOME = { cr: "/", lab: "/lab", md: "/md", dean: "/dean", faculty: "/faculty", student: "/student", principal: "/principal", hod: "/hod", admin: "/admin" };
export const homeFor = (role) => HOME[role] || "/login";

/** Frontend role from the server's user: the session's portal (plus "cr" when chosen and held). */
export function roleOf(user, wanted) {
  if (!user) return null;
  if (wanted === "cr") return user.roles?.some((r) => r.role === "cr") ? "cr" : null;
  return HOME[user.portal] ? user.portal : null;
}

const MESSAGES = {
  INVALID_CREDENTIALS: "Wrong login or password, or this account cannot open this portal.",
  ACCOUNT_LOCKED: "Too many failed attempts. Try again in 15 minutes.",
  RATE_LIMITED: "Too many attempts. Wait a minute and try again.",
  NETWORK_ERROR: "Cannot reach the server. Check that the backend is running.",
};
export const messageFor = (e) => (e instanceof ApiError && MESSAGES[e.code]) || e?.message || "Login failed.";

/**
 * Log in. Resolves to { user, role }. Throws with a user-facing message.
 * For "cr" the student portal is used and the server must list the cr role.
 */
export async function login({ portal, identifier, password }) {
  const serverPortal = portal === "cr" ? "student" : portal;
  let data;
  try {
    data = await api.post("/auth/login", { portal: serverPortal, identifier, password, client: "web" });
  } catch (e) {
    throw new Error(messageFor(e));
  }
  setAccessToken(data.accessToken);
  // The login response leaves out the faculty / student / staff links; /auth/me
  // has them (same user object as after a reload). Falls back if it is refused,
  // e.g. while a password change is required.
  const user = await api.get("/auth/me").catch(() => data.user);
  const role = roleOf(user, portal);
  if (!role) {
    await logout();
    throw new Error(portal === "cr"
      ? "This account is not a class representative."
      : "This portal is not available in this app yet.");
  }
  return { user, role };
}

/** After a reload: use the refresh cookie, then ask the server who we are. */
export async function restoreSession(wanted) {
  const auth = await refresh();
  if (!auth) return null;
  try {
    const me = await api.get("/auth/me");
    return { user: me, role: roleOf(me, wanted) };
  } catch {
    return null;
  }
}

export async function me() {
  return api.get("/auth/me");
}

export async function logout() {
  try {
    await api.post("/auth/logout");
  } catch {
    /* the session may already be gone */
  }
  setAccessToken(null);
}

/** Change the password. The server checks the current one and the policy. */
export async function changePassword(currentPassword, newPassword) {
  return api.post("/auth/change-password", { currentPassword, newPassword });
}
