import { createHash } from 'node:crypto';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { JwtPayload } from 'jsonwebtoken';
import type { Kysely } from 'kysely';
import type { UserDatabase } from '../../src/database/userDB.ts';

export const SESSION_COOKIE_NAME = 'universe_session';

export interface SessionRevocations {
  has(token: string): Promise<boolean>;
  revoke(token: string, expiresAtSeconds: number, transaction?: Kysely<UserDatabase>): Promise<void>;
}

/**
 * Reads the session JWT from the HttpOnly cookie first, falling back to an
 * Authorization: Bearer header for CLI/test clients.
 */
export function readSessionToken(req: Request): string | null {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (cookieToken) return cookieToken;

  const authHeader = req.headers['authorization'];
  return (authHeader && authHeader.split(' ')[1]) || null;
}

export function createSessionRevocations(db: Kysely<UserDatabase> | null): SessionRevocations {
  const inMemory = new Map<string, Date>();
  const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

  return {
    async has(token: string) {
      const tokenHash = hashToken(token);
      if (!db) return inMemory.has(tokenHash);

      const row = await db.selectFrom('revoked_sessions')
        .select('token_hash')
        .where('token_hash', '=', tokenHash)
        .executeTakeFirst();
      return Boolean(row);
    },

    async revoke(token: string, expiresAtSeconds: number, transaction?: Kysely<UserDatabase>) {
      const tokenHash = hashToken(token);
      const expiresAt = new Date(expiresAtSeconds * 1000);
      const now = new Date();
      if (!db) {
        for (const [hash, expiration] of inMemory) {
          if (expiration <= now) inMemory.delete(hash);
        }
        if (expiresAt > now) inMemory.set(tokenHash, expiresAt);
        return;
      }

      const persist = async (trx: Kysely<UserDatabase>) => {
        await trx.deleteFrom('revoked_sessions').where('expires_at', '<=', now).execute();
        if (expiresAt <= now) return;
        await trx.insertInto('revoked_sessions')
          .values({ token_hash: tokenHash, expires_at: expiresAt })
          .onConflict((conflict) => conflict.column('token_hash').doNothing())
          .execute();
      };
      if (transaction) await persist(transaction);
      else await db.transaction().execute(persist);
    },
  };
}

export function createSessionHandlers({
  jwtSecret,
  sessionRevocations,
  cookieOptions,
}: {
  jwtSecret: string;
  sessionRevocations: SessionRevocations;
  cookieOptions: CookieOptions;
}) {
  async function logout(req: Request, res: Response) {
    res.clearCookie(SESSION_COOKIE_NAME, cookieOptions);
    const token = readSessionToken(req);
    const session = token && verifySessionToken(token);
    if (session) {
      try {
        await sessionRevocations.revoke(token, session.exp);
      } catch (err) {
        console.error('[UniVerse Server] Session revocation failed:', err);
        return res.status(503).json({ signedOut: true, error: 'Session revocation is temporarily unavailable.' });
      }
    }

    return res.json({ success: true });
  }

  function verifySessionToken(token: string): (JwtPayload & { exp: number }) | null {
    try {
      const session = jwt.verify(token, jwtSecret);
      if (typeof session === 'string' || !Number.isFinite(session.exp)) return null;
      return session as JwtPayload & { exp: number };
    } catch {
      return null;
    }
  }

  /**
   * Middleware: Verify JWT from HttpOnly cookie (or Bearer header fallback)
   */
  const authenticateToken: RequestHandler = async (req, res, next) => {
    const token = readSessionToken(req);

    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided.' });
    }

    const session = verifySessionToken(token);
    if (!session) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }

    try {
      if (await sessionRevocations.has(token)) {
        return res.status(403).json({ error: 'Session has been signed out.' });
      }
    } catch (err) {
      console.error('[UniVerse Server] Session verification failed:', err);
      return res.status(503).json({ error: 'Session verification is temporarily unavailable.' });
    }

    req.user = session as unknown as Express.Request['user'];
    next();
  };

  function revokeAuthenticatedSession(req: Request, transaction?: Kysely<UserDatabase>) {
    return sessionRevocations.revoke(readSessionToken(req) as string, req.user?.exp as number, transaction);
  }

  return { authenticateToken, logout, revokeAuthenticatedSession };
}
