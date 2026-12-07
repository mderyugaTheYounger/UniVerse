import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';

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

export function createSessionRevocations(db) {
  const inMemory = new Map();
  const hashToken = (token) => createHash('sha256').update(token).digest('hex');

  return {
    async has(token) {
      const tokenHash = hashToken(token);
      if (!db) return inMemory.has(tokenHash);

      const row = await db.selectFrom('revoked_sessions')
        .select('token_hash')
        .where('token_hash', '=', tokenHash)
        .executeTakeFirst();
      return Boolean(row);
    },

    async revoke(token, expiresAtSeconds, transaction) {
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

      const persist = async (trx) => {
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

export function createSessionHandlers({ jwtSecret, sessionRevocations, cookieOptions }) {
  async function logout(req, res) {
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

  function verifySessionToken(token) {
    try {
      const session = jwt.verify(token, jwtSecret);
      return Number.isFinite(session?.exp) ? session : null;
    } catch {
      return null;
    }
  }

  /**
   * Middleware: Verify JWT from HttpOnly cookie (or Bearer header fallback)
   */
  async function authenticateToken(req, res, next) {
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

    req.user = session;
    next();
  }

  function revokeAuthenticatedSession(req, transaction) {
    return sessionRevocations.revoke(readSessionToken(req), req.user.exp, transaction);
  }

  return { authenticateToken, logout, revokeAuthenticatedSession };
}
