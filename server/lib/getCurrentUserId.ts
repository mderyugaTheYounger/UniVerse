/**
 * getCurrentUserId – single source of truth for "who is making this request".
 *
 * TEMPORARY: This module centralises all user-identity logic so it can be
 * swapped for a production-grade session/token strategy in one place.
 *
 * Strategy (in order):
 *   1. If `req.user` has already been populated by upstream JWT middleware
 *      (authenticateToken in server/index.js), use req.user.userId.
 *   2. Otherwise return null so the caller can respond 401.
 *
 * NEVER read user_id from req.body or req.query.
 *
 * Dev note: authenticateToken falls back gracefully when no token is present
 * (returns 401 immediately), so unauthenticated calls never reach here with
 * req.user set. There is NO dev-only bypass; use a valid JWT from /api/auth/google.
 */

import type { Request } from 'express';

/** Returns the signed-in user's id, or null when the request is unauthenticated. */
export function getCurrentUserId(req: Request): number | null {
  const id = req.user?.userId;
  if (typeof id === 'number') return id;
  return null;
}
