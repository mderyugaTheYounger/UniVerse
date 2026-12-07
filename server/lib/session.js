import { createHash } from 'node:crypto';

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

    async revoke(token, expiresAtSeconds) {
      const tokenHash = hashToken(token);
      const expiresAt = new Date(expiresAtSeconds * 1000);
      const now = new Date();
      if (!db) {
        for (const [hash, expiration] of inMemory) {
          if (expiration <= now) inMemory.delete(hash);
        }
        inMemory.set(tokenHash, expiresAt);
        return;
      }

      await db.transaction().execute(async (trx) => {
        await trx.deleteFrom('revoked_sessions').where('expires_at', '<=', now).execute();
        await trx.insertInto('revoked_sessions')
          .values({ token_hash: tokenHash, expires_at: expiresAt })
          .onConflict((conflict) => conflict.column('token_hash').doNothing())
          .execute();
      });
    },
  };
}
