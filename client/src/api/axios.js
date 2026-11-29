import axios from 'axios';

const API = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT token to every request
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('bloodlink_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Handle 401 globally — but NOT for auth endpoints (login/register)
// so that wrong-password errors surface as normal error messages in the UI.
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const isAuthEndpoint = error.config?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && !isAuthEndpoint) {
      localStorage.removeItem('bloodlink_token');
      localStorage.removeItem('bloodlink_user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export default API;
