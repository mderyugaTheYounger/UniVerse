/**
 * Shared fetch wrapper for API requests that always includes session cookies.
 */
export async function apiFetch(url, options = {}) {
  return fetch(url, {
    ...options,
    credentials: 'include',
  });
}

/**
 * Fetch wrapper that parses JSON and throws an Error (with .status and .body)
 * on non-2xx responses.
 */
export async function apiJson(url, options = {}) {
  const { headers, ...rest } = options;
  const res = await apiFetch(url, {
    ...rest,
    headers: {
      ...(rest.body && typeof rest.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body?.error || `Request failed (${res.status})`);
    error.status = res.status;
    error.body = body;
    throw error;
  }
  return body;
}
