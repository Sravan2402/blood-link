import API from './axios';

// ── Donor ─────────────────────────────────────────────────────────────────
export const getMyEligibility = () => API.get('/eligibility/me');
export const submitQuestionnaire = (data) => API.post('/eligibility/questionnaire', data);

// ── Admin ─────────────────────────────────────────────────────────────────
export const getVerificationQueue = (params) => API.get('/eligibility/queue', { params });
export const getDonorScreening = (donorId) => API.get(`/eligibility/donor/${donorId}`);
export const verifyDonor = (donorId, data) => API.put(`/eligibility/donor/${donorId}/verify`, data);
export const deferDonorTemp = (donorId, data) => API.put(`/eligibility/donor/${donorId}/defer-temp`, data);
export const deferDonorPerm = (donorId, data) => API.put(`/eligibility/donor/${donorId}/defer-perm`, data);
export const recordLabValues = (donorId, data) => API.put(`/eligibility/donor/${donorId}/lab-values`, data);
export const getEligibilityConfig = () => API.get('/eligibility/config');
export const updateEligibilityConfig = (data) => API.put('/eligibility/config', data);
