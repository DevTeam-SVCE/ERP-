// @ts-nocheck
// Plain module-level store (not React state) so the axios request interceptor
// can read the current token synchronously without importing React/context.
// AuthContext is the only thing that calls setToken(); everything else reads.
//
// logoutHandler lives here (rather than importing AuthContext directly into
// axiosInstance.ts) to avoid a circular import: AuthContext -> authService ->
// axiosInstance. This mirrors hod-portal/faculty-portal's
// getAuthToken()/logoutFromOutsideReact() pattern for handling 401s outside React.
import { sharedToken, endSharedSession } from './sharedSession';
let currentToken = null;
let logoutHandler = () => {};

export const setToken = (token) => {
  currentToken = token;
};

// frontend/: the token is the app's shared in-memory session token, never stored.
export const getToken = () => sharedToken();

export const setLogoutHandler = (fn) => {
  logoutHandler = fn;
};

export const triggerLogout = () => { logoutHandler(); endSharedSession(); };
