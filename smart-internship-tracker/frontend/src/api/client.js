import axios from 'axios';

// One shared axios instance. withCredentials sends the HTTP-only auth cookie.
const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true
});

// Turn any failure into an Error whose message is safe to show to the user.
client.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';

    // Session expired while using the app: tell AuthContext to log the user out.
    // (Login/register/me failures are handled by their own callers.)
    if (status === 401 && !url.startsWith('/auth/')) {
      window.dispatchEvent(new Event('auth:expired'));
    }

    // Only the backend's own (already student-safe) message is shown. Axios texts such as "Request failed with status
    // code 500" are technical, so they are replaced by a plain sentence.
    const message = error.response?.data?.message
      || (error.request && !error.response ? 'Cannot reach the server. Please check your connection and try again.' : 'Something went wrong. Please try again.');
    const wrapped = new Error(message);
    wrapped.status = status;
    wrapped.code = error.response?.data?.code;
    wrapped.details = error.response?.data?.details;
    return Promise.reject(wrapped);
  }
);

export default client;
