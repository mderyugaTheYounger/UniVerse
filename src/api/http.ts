/**
 * Shared fetch wrapper for API requests that always includes session cookies.
 */
export async function apiFetch(url: string, options: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...options,
    credentials: 'include',
  });
}

/**
 * Fetch wrapper that parses JSON and throws an Error (with .status and .body)
 * on non-2xx responses.
 */
/** An Error carrying the HTTP status and parsed body of a failed API response. */
export type ApiError = Error & { status: number; body: unknown };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- callers define the response shape at the call site
export async function apiJson(url: string, options: RequestInit = {}): Promise<any> {
  const { headers, ...rest } = options;
  const res = await apiFetch(url, {
    ...rest,
    headers: {
      ...(rest.body && typeof rest.body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(headers as Record<string, string> | undefined),
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error: ApiError = Object.assign(
      new Error(body?.error || `Request failed (${res.status})`),
      { status: res.status, body },
    );
    throw error;
  }
  return body;
}
