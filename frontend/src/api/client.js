// The one API client for every portal.
//
// - Calls go to /api/... (the Vite dev server forwards them to unified_backend).
// - The access token (15 min) is kept in memory only, never in localStorage.
//   The refresh token is an httpOnly cookie on /api/auth that the browser
//   sends by itself (client: "web"), so a reload can restore the session.
// - 401 TOKEN_EXPIRED → refresh once, then retry the request once.
// - 401 SESSION_INVALID / failed refresh → "session-ended" event (the app
//   goes to the login screen).
// - 403 PASSWORD_CHANGE_REQUIRED → "password-change-required" event.
//
// Errors are thrown as ApiError with status, code, message and requestId.

let accessToken = null;
let refreshing = null;
const listeners = new Map();

export class ApiError extends Error {
  constructor(status, code, message, { details = null, requestId = null } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export function on(event, fn) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(fn);
  return () => listeners.get(event).delete(fn);
}
const emit = (event, payload) => (listeners.get(event) || []).forEach((fn) => fn(payload));

export const setAccessToken = (t) => { accessToken = t || null; };
export const hasAccessToken = () => !!accessToken;
/** For the moved Admin / HOD / Faculty screens' axios clients (src/rn/api/sharedSession.ts). */
export const getAccessToken = () => accessToken;
/** End the session from outside this client (the app goes to the login screen). */
export function endSession(reason = "unauthenticated") {
  setAccessToken(null);
  emit("session-ended", { reason });
}

async function parse(res) {
  const requestId = res.headers.get("X-Request-Id");
  let body = null;
  try {
    body = await res.json();
  } catch {
    /* empty or not JSON */
  }
  if (res.ok && body && body.success !== false) return { data: body.data, meta: body.meta ?? null };
  const err = body?.error || {};
  const message = res.status >= 500
    ? `Something went wrong on the server${err.requestId || requestId ? ` (request id ${err.requestId || requestId})` : ""}.`
    : err.message || body?.message || `Request failed (${res.status}).`;
  throw new ApiError(res.status, err.code || null, message, {
    details: err.details ?? body?.details ?? null,
    requestId: err.requestId || requestId,
  });
}

async function send(path, { method = "GET", body, query } = {}) {
  const qs = query
    ? "?" + new URLSearchParams(Object.entries(query).filter(([, v]) => v != null && v !== "")).toString()
    : "";
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let res;
  try {
    res = await fetch(`/api${path}${qs}`, {
      method, headers, credentials: "same-origin",
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Cannot reach the server. Check that the backend is running.");
  }
  return parse(res);
}

/** Get a new access token from the refresh cookie. Resolves to the auth payload or null. */
export function refresh() {
  if (!refreshing) {
    refreshing = send("/auth/refresh", { method: "POST", body: { client: "web" } })
      .then(({ data }) => { setAccessToken(data.accessToken); return data; })
      .catch(() => { setAccessToken(null); return null; })
      .finally(() => { refreshing = null; });
  }
  return refreshing;
}

/**
 * Call the API. Returns { data, meta }.
 * @param {string} path e.g. "/student/dashboard"
 * @param {{method?: string, body?: any, query?: object, retry?: boolean}} [opts]
 */
export async function request(path, opts = {}) {
  try {
    return await send(path, opts);
  } catch (e) {
    if (!(e instanceof ApiError)) throw e;
    const isAuthCall = path.startsWith("/auth/login") || path.startsWith("/auth/refresh");
    if (e.status === 401 && e.code === "TOKEN_EXPIRED" && opts.retry !== false && !isAuthCall) {
      if (await refresh()) return request(path, { ...opts, retry: false });
      emit("session-ended", { reason: "expired" });
      throw new ApiError(401, "SESSION_INVALID", "Your session has ended. Please log in again.");
    }
    if (e.status === 401 && !isAuthCall && e.code !== "INVALID_CREDENTIALS") {
      setAccessToken(null);
      emit("session-ended", { reason: e.code || "unauthenticated" });
    }
    if (e.status === 403 && e.code === "PASSWORD_CHANGE_REQUIRED") emit("password-change-required");
    throw e;
  }
}

export const api = {
  get: (path, query) => request(path, { query }).then((r) => r.data),
  getWithMeta: (path, query) => request(path, { query }),
  post: (path, body) => request(path, { method: "POST", body: body ?? {} }).then((r) => r.data),
  put: (path, body) => request(path, { method: "PUT", body: body ?? {} }).then((r) => r.data),
};
