import { serverUrl } from './school.js';

// Every request to the server goes through here.
// The browser adds the login cookie by itself, so there is no token to handle.
export async function api(path, { method = 'GET', body } = {}) {
  const isForm = body instanceof FormData; // used for file uploads
  const response = await fetch(serverUrl(path), {
    method,
    headers: body && !isForm ? { 'Content-Type': 'application/json' } : {},
    body: isForm ? body : JSON.stringify(body),
  });

  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) window.dispatchEvent(new Event('logged-out')); // the login has ended, see AuthContext
    const error = new Error(data.error || 'The server could not be reached.');
    error.status = response.status;
    throw error;
  }
  return data;
}
