// Added when the screens moved into frontend/: every axios client of the moved
// screens uses the app's one login session (src/api/client.js).
//  - Authorization: the in-memory access token of that session
//  - 401 TOKEN_EXPIRED: refresh once through the httpOnly cookie, retry once
//  - 403 PASSWORD_CHANGE_REQUIRED / other 401: handled by the shared session
// Register it right after axios.create(), before the client's own interceptors.
import type { AxiosInstance } from 'axios';
import { getAccessToken, refresh, endSession } from '../../api/client';

export function attachSharedSession(instance: AxiosInstance) {
  instance.defaults.baseURL = '/api';
  instance.interceptors.request.use((config) => {
    const token = getAccessToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  instance.interceptors.response.use(undefined, async (error) => {
    const res = error?.response;
    const code = res?.data?.error?.code;
    const cfg = error?.config;
    if (res?.status === 401 && code === 'TOKEN_EXPIRED' && cfg && !cfg.__retried) {
      cfg.__retried = true;
      if (await refresh()) {
        cfg.headers.Authorization = `Bearer ${getAccessToken()}`;
        return instance.request(cfg);
      }
      endSession('expired');
    }
    return Promise.reject(error);
  });
  return instance;
}

export const sharedToken = () => getAccessToken();
export const endSharedSession = () => endSession('unauthenticated');
