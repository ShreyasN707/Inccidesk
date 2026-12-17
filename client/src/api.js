import axios from 'axios';

// The JWT lives in memory only (never localStorage), so a page reload means logging in again.
let token = null;
let onAuthFail = () => {};
export const setToken = (t) => { token = t; };
export const setAuthFailHandler = (fn) => { onAuthFail = fn; };

export const api = axios.create({ baseURL: '/api/v1' });
api.interceptors.request.use((cfg) => {
  if (token) cfg.headers.Authorization = `Bearer ${token}`;
  return cfg;
});
api.interceptors.response.use((r) => r, (err) => {
  if (err.response?.status === 401 && token) onAuthFail(); // expired or revoked session
  return Promise.reject(err);
});

export const errMsg = (e) => e.response?.data?.error?.message || e.message || 'Something went wrong';
