import API from './axios';

export const createRequest = (data) => API.post('/requests', data);
export const getRequests = (params) => API.get('/requests', { params });
export const getNearbyRequests = (params) => API.get('/requests/nearby', { params });
export const getRequest = (id) => API.get(`/requests/${id}`);
export const respondToRequest = (id, data) => API.put(`/requests/${id}/respond`, data);
export const markOnTheWay = (id, data) => API.put(`/requests/${id}/on-the-way`, data);
export const updateDonorLocation = (id, data) => API.put(`/requests/${id}/update-donor-location`, data);
export const confirmArrival = (id, data) => API.put(`/requests/${id}/confirm-arrival`, data);
export const markDonated = (id) => API.put(`/requests/${id}/mark-donated`);
export const cancelRequest = (id) => API.put(`/requests/${id}/cancel`);
export const flagRequest = (id, data) => API.post(`/requests/${id}/flag`, data);
export const getMyHistory = () => API.get('/requests/my/history');
