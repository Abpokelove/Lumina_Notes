const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const API_BASE = configuredApiUrl
  ? configuredApiUrl.endsWith('/api')
    ? configuredApiUrl
    : `${configuredApiUrl}/api`
  : '/api';
const TOKEN_KEY = 'lumina_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const token = getStoredToken();

  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const studyApi = {
  getHealth: () => request('/health'),

  // Auth
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),
  addCourse: (name) =>
    request('/auth/courses', { method: 'POST', body: JSON.stringify({ name }) }),
  deleteCourse: (name) =>
    request(`/auth/courses/${encodeURIComponent(name)}`, { method: 'DELETE' }),

  // Notes
  getNotes: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/notes${qs ? `?${qs}` : ''}`);
  },
  createNote: (payload) =>
    request('/notes', { method: 'POST', body: JSON.stringify(payload) }),
  updateNote: (id, payload) =>
    request(`/notes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  togglePinNote: (id) =>
    request(`/notes/${id}/pin`, { method: 'PATCH' }),
  deleteNote: (id) =>
    request(`/notes/${id}`, { method: 'DELETE' }),

  // Whiteboards
  getWhiteboards: () => request('/whiteboards'),
  createWhiteboard: (payload) =>
    request('/whiteboards', { method: 'POST', body: JSON.stringify(payload) }),
  updateWhiteboard: (id, payload) =>
    request(`/whiteboards/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteWhiteboard: (id) =>
    request(`/whiteboards/${id}`, { method: 'DELETE' }),

  // Study Library & Assistant
  getDocuments: () => request('/rag/documents'),
  uploadDocument: (file, { title, subject } = {}) => {
    const fd = new FormData();
    fd.append('file', file);
    if (title) fd.append('title', title);
    if (subject) fd.append('subject', subject);
    return request('/rag/upload', { method: 'POST', body: fd });
  },
  deleteDocument: (id) =>
    request(`/rag/documents/${id}`, { method: 'DELETE' }),

  getMessages: () => request('/rag/messages'),
  clearMessages: () =>
    request('/rag/messages', { method: 'DELETE' }),
  askRag: (payload) =>
    request('/rag/ask', { method: 'POST', body: JSON.stringify(payload) }),
};
