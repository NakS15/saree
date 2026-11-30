import axios from 'axios';

const api = axios.create({
  baseURL:         process.env.REACT_APP_API_URL || '/api/v1',
  withCredentials: true,
  timeout:         15000,
});

// ─── Request interceptor — attach access token ────────────────────────────────
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Response interceptor — auto-refresh on 401 ───────────────────────────────
export const MAINTENANCE_EVENT = 'site-maintenance';
let isRefreshing   = false;
let failedQueue    = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  failedQueue = [];
};

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 503 && err.response.data?.maintenance) window.dispatchEvent(new Event(MAINTENANCE_EVENT));

    // Sign-in and refresh calls report their own 401s; every other call (including /auth/me) gets one refresh attempt
    const isAuthCall = /\/auth\/(login|register|refresh-token|verify-otp|forgot-password|reset-password|2fa\/verify)/.test(original?.url || '');
    if (err.response?.status === 401 && original && !original._retry && !isAuthCall) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => failedQueue.push({ resolve, reject }))
          .then((token) => { original.headers.Authorization = `Bearer ${token}`; return api(original); })
          .catch(Promise.reject);
      }

      original._retry  = true;
      isRefreshing     = true;

      try {
        const { data } = await axios.post(
          `${process.env.REACT_APP_API_URL || '/api/v1'}/auth/refresh-token`,
          {},
          { withCredentials: true }
        );
        localStorage.setItem('accessToken', data.accessToken);
        processQueue(null, data.accessToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch (refreshErr) {
        processQueue(refreshErr, null);
        localStorage.removeItem('accessToken');
        return Promise.reject(refreshErr);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(err);
  }
);

export default api;
