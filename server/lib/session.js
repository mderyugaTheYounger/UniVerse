export const SESSION_COOKIE_NAME = 'universe_session';

/**
 * Reads the session JWT from the HttpOnly cookie first, falling back to an
 * Authorization: Bearer header for CLI/test clients.
 */
export function readSessionToken(req) {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken) return cookieToken;

  const authHeader = req.headers['authorization'];
  return (authHeader && authHeader.split(' ')[1]) || null;
}
