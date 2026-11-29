import API from './axios';

export const getAdminDashboard = () => API.get('/admin/dashboard');
export const getAdminUsers = (params) => API.get('/admin/users', { params });
export const reinstateUser = (id) => API.put(`/admin/users/${id}/reinstate`);
export const suspendUser = (id, data) => API.put(`/admin/users/${id}/suspend`, data);
export const deleteUser = (id) => API.delete(`/admin/users/${id}`);
export const getAdminRequests = (params) => API.get('/admin/requests', { params });
export const reviewRequest = (id, data) => API.put(`/admin/requests/${id}/review`, data);
export const getAnalytics = () => API.get('/admin/stats/analytics');
export const getPublicStats = () => API.get('/stats/public');
