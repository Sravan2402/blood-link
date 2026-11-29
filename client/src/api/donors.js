import API from './axios';

export const searchDonors = (params) => API.get('/donors', { params });
export const getLeaderboard = (params) => API.get('/donors/leaderboard', { params });
export const getDonorById = (id) => API.get(`/donors/${id}`);
export const getDonorPassport = (donorId) => API.get(`/donors/passport/${donorId}`);
