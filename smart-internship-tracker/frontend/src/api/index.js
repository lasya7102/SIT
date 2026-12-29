import client from './client';

// Each function returns just the `data` part of the API response: { success, message, data }.
const unwrap = (promise) => promise.then((res) => res.data.data);

export const authApi = {
  register: (payload) => unwrap(client.post('/auth/register', payload)),
  login: (payload) => unwrap(client.post('/auth/login', payload)),
  logout: () => unwrap(client.post('/auth/logout')),
  me: () => unwrap(client.get('/auth/me')),
  changePassword: (payload) => unwrap(client.put('/auth/change-password', payload)),
};

export const profileApi = {
  get: () => unwrap(client.get('/profile')),
  update: (payload) => unwrap(client.put('/profile', payload)),
};

export const internshipApi = {
  list: (params) => unwrap(client.get('/internships', { params })),
  meta: () => unwrap(client.get('/internships/meta')),
  get: (id) => unwrap(client.get(`/internships/${id}`)),
};

export const adminApi = {
  triggerSync: () => unwrap(client.post('/admin/sync')),
  syncStatus: () => unwrap(client.get('/admin/sync/status')),
};

export const resumeApi = {
  list: () => unwrap(client.get('/resumes')),
  // multipart upload; axios sets the correct Content-Type (with boundary) itself
  upload: (file, onProgress) => {
    const form = new FormData();
    form.append('resume', file);
    return unwrap(client.post('/resumes', form, { onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)) }));
  },
  saveSkills: (skills) => unwrap(client.put('/resumes/active/skills', { skills })),
  resetSkills: () => unwrap(client.post('/resumes/active/skills/reset')),
  activate: (id) => unwrap(client.post(`/resumes/${id}/activate`)),
  remove: (id) => unwrap(client.delete(`/resumes/${id}`)),
  // plain links: the browser sends the login cookie, so these open/download directly
  fileUrl: (id, download = false) => `/api/resumes/${id}/file${download ? '?download=1' : ''}`,
};

export const recommendationApi = {
  list: (params) => unwrap(client.get('/recommendations', { params })),
  forInternship: (id) => unwrap(client.get(`/recommendations/internship/${id}`)),
};

export const applicationApi = {
  list: (params) => unwrap(client.get('/applications', { params })),
  statuses: () => unwrap(client.get('/applications/statuses')),
  stats: () => unwrap(client.get('/applications/stats')),
  save: (internshipId) => unwrap(client.put(`/applications/internship/${internshipId}/save`)),
  setStatus: (internshipId, status) => unwrap(client.put(`/applications/internship/${internshipId}/status`, { status })),
  update: (id, changes) => unwrap(client.patch(`/applications/${id}`, changes)),
  remove: (id) => unwrap(client.delete(`/applications/${id}`)),
};

export const skillApi = {
  meta: () => unwrap(client.get('/skills/meta')),
  overview: () => unwrap(client.get('/skills/overview')),
  demand: (role) => unwrap(client.get('/skills/demand', { params: { role } })),
  gap: (role) => unwrap(client.get('/skills/gap', { params: { role } })),
  roadmap: (role) => unwrap(client.get('/skills/roadmap', { params: { role } })),
  // can take 10-30 seconds (Gemini), so a longer timeout than the default
  generateRoadmap: (role) => unwrap(client.post('/skills/roadmap', { role }, { timeout: 90000 })),
  setProgress: (id, skill, completed) => unwrap(client.patch(`/skills/roadmap/${id}/progress`, { skill, completed })),
};

export const notificationApi = {
  list: (params) => unwrap(client.get('/notifications', { params })),
  unreadCount: () => unwrap(client.get('/notifications/unread-count')),
  markRead: (id) => unwrap(client.patch(`/notifications/${id}/read`)),
  markAllRead: () => unwrap(client.post('/notifications/read-all')),
  remove: (id) => unwrap(client.delete(`/notifications/${id}`)),
  removeAll: () => unwrap(client.delete('/notifications')),
  preferences: () => unwrap(client.get('/notifications/preferences')),
  savePreferences: (payload) => unwrap(client.put('/notifications/preferences', payload)),
};

export const reminderApi = {
  list: (params) => unwrap(client.get('/reminders', { params })),
  create: (payload) => unwrap(client.post('/reminders', payload)),
  update: (id, payload) => unwrap(client.patch(`/reminders/${id}`, payload)),
  remove: (id) => unwrap(client.delete(`/reminders/${id}`)),
};

export const analyticsApi = {
  get: () => unwrap(client.get('/analytics')),
};
