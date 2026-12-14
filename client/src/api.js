// All data comes from our own backend. The browser never talks to YouTube's API.
const BASE = `${import.meta.env.VITE_API_URL || ''}/api`;
const TOKEN_KEY = 'et10_admin_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

async function request(path, { method = 'GET', body, admin = false } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (admin && getToken()) headers.Authorization = `Bearer ${getToken()}`;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (admin && res.status === 401) setToken(null);
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));
  return p.toString() ? `?${p}` : '';
};

export const api = {
  weekly: (week) => request(`/charts/weekly${qs({ week })}`),
  monthly: (month) => request(`/charts/monthly${qs({ month })}`),
  yearly: (year) => request(`/charts/yearly${qs({ year })}`),
  rising: () => request('/charts/rising'),
  song: (id) => request(`/songs/${id}`),
  artists: (q) => request(`/artists${qs({ q })}`),
  artist: (id) => request(`/artists/${id}`),
  newMusic: (language) => request(`/new-music${qs({ language })}`),
  search: (q) => request(`/search${qs({ q })}`),
  languages: () => request('/languages'),
};

export const admin = {
  login: (email, password) => request('/admin/login', { method: 'POST', body: { email, password } }),
  get: (path) => request(`/admin${path}`, { admin: true }),
  post: (path, body = {}) => request(`/admin${path}`, { method: 'POST', body, admin: true }),
  put: (path, body) => request(`/admin${path}`, { method: 'PUT', body, admin: true }),
  del: (path) => request(`/admin${path}`, { method: 'DELETE', admin: true }),
};
