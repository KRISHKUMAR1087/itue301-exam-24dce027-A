const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1';

/**
 * Lightweight fetch wrapper that prepends VITE_API_URL and attaches the Bearer JWT token.
 */
export const api = (path, { token, headers, ...opts } = {}) =>
  fetch(`${BASE_URL}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  });
