import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { TestContext } from 'node:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createSessionHandlers, createSessionRevocations } from './lib/session.ts';
import type { SessionRevocations } from './lib/session.ts';
import { createUsersRouter } from './routes/users.ts';

const jwtSecret = 'session-test-secret';

async function startServer(t: TestContext, sessionRevocations: SessionRevocations) {
  const app = express();
  const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, path: '/' };
  const { authenticateToken, logout, revokeAuthenticatedSession } = createSessionHandlers({
    jwtSecret,
    sessionRevocations,
    cookieOptions,
  });
  app.use(cookieParser(), express.json());
  app.post('/api/auth/logout', logout);
  app.get('/protected', authenticateToken, (_req, res) => res.sendStatus(204));
  app.use('/api/users', createUsersRouter({
    userDb: null,
    allowMemoryFallback: true,
    authenticateToken,
    revokeAuthenticatedSession,
    sessionCookieOptions: cookieOptions,
  }));

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));

  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (path: string, options?: RequestInit) => fetch(baseUrl + path, options);
}

function sessionHeaders() {
  const token = jwt.sign({ userId: 1 }, jwtSecret, { expiresIn: '7d' });
  return { cookie: `universe_session=${token}`, authorization: `Bearer ${token}` };
}

test('logout rejects the same token in a cookie or bearer header', async (t) => {
  const request = await startServer(t, createSessionRevocations(null));
  const { cookie, authorization } = sessionHeaders();
  assert.equal((await request('/protected', { headers: { cookie } })).status, 204);

  const response = await request('/api/auth/logout', { method: 'POST', headers: { cookie } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie') ?? '', /^universe_session=;/);
  assert.equal((await request('/protected', { headers: { cookie } })).status, 403);
  assert.equal((await request('/protected', { headers: { authorization } })).status, 403);
});

test('logout clears the browser cookie when server revocation fails', async (t) => {
  const request = await startServer(t, {
    async has() {
      return false;
    },
    async revoke() {
      throw new Error('Simulated revocation store outage');
    },
  });

  const response = await request('/api/auth/logout', {
    method: 'POST',
    headers: { cookie: sessionHeaders().cookie },
  });
  assert.equal(response.status, 503);
  assert.match(response.headers.get('set-cookie') ?? '', /^universe_session=;/);
  assert.equal((await response.json()).signedOut, true);
});

test('account deletion revokes the authenticated token', async (t) => {
  const request = await startServer(t, createSessionRevocations(null));
  const { cookie, authorization } = sessionHeaders();
  const response = await request('/api/users/me', {
    method: 'DELETE',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ confirmation: 'DELETE' }),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('set-cookie') ?? '', /^universe_session=;/);
  assert.equal((await request('/protected', { headers: { authorization } })).status, 403);
});

test('revoking a token prunes expired entries and retains live entries', async (t) => {
  const now = 1_800_000_000;
  t.mock.timers.enable({ apis: ['Date'], now: now * 1000 });
  const revocations = createSessionRevocations(null);

  await revocations.revoke('expires-soon', now + 1);
  await revocations.revoke('still-live', now + 3);
  assert.equal(await revocations.has('expires-soon'), true);

  t.mock.timers.tick(1000);
  await revocations.revoke('new-revocation', now + 4);
  assert.equal(await revocations.has('expires-soon'), false);
  assert.equal(await revocations.has('still-live'), true);
  assert.equal(await revocations.has('new-revocation'), true);
});
