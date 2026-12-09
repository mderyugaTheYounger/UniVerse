/**
 * Shared Express augmentation: the session middleware (server/lib/session.js)
 * and test stubs attach the decoded session JWT to `req.user`.
 */
export interface SessionUser {
  userId: number;
  email?: string;
  displayName?: string;
  /** JWT expiry, seconds since the epoch. */
  exp?: number;
  [claim: string]: unknown;
}

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser;
    }
  }
}
