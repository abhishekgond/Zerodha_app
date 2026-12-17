import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3002";
export const SITE_URL = import.meta.env.VITE_SITE_URL || "http://localhost:5173";

// One axios instance: always sends the login cookie to the backend
const api = axios.create({ baseURL: API_URL, withCredentials: true });

// If the session is missing/expired, send the user to the login page
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      window.location.href = `${SITE_URL}/login`;
    }
    return Promise.reject(err);
  }
);

export default api;
