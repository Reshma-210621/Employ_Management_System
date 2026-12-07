
import axios from "axios";

// Create Axios instance
const api = axios.create({
  baseURL: "https://employpro-backend.onrender.com/api/",
  headers: {
    "Content-Type": "application/json",
  },
});

// STEP 1: Attach access token to every API request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("access");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// STEP 2: Handle expired access tokens
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    // Refresh only when the response is 401
    // and this request has not already been retried
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      const refreshToken = localStorage.getItem("refresh");

      if (!refreshToken) {
        logoutUser();
        return Promise.reject(error);
      }

      try {
        // Request a new access token
        const response = await axios.post(
          "http://127.0.0.1:8000/api/token/refresh/",
          {
            refresh: refreshToken,
          }
        );

        const newAccessToken = response.data.access;

        // Save the new access token
        localStorage.setItem("access", newAccessToken);

        // Attach new token to original request
        originalRequest.headers.Authorization =
          `Bearer ${newAccessToken}`;

        // Retry original request
        return api(originalRequest);

      } catch (refreshError) {
        logoutUser();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

// STEP 3: Logout when refresh fails
function logoutUser() {
  localStorage.removeItem("access");
  localStorage.removeItem("refresh");

  window.dispatchEvent(new Event("auth:logout"));
}

export default api;
