import test from 'node:test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import { isCampusEmail } from '../src/auth/campusEmail.ts';
import { createSessionHandlers, createSessionRevocations } from './lib/session.ts';

const SECRET = 'test-session-secret';

async function withAuthServer(t: TestContext) {
  const app = express();
  const handlers = createSessionHandlers({
    jwtSecret: SECRET,
    sessionRevocations: createSessionRevocations(null),
    cookieOptions: {},
  });
  app.get('/protected', handlers.authenticateToken, (req, res) => res.json(req.user));
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test('isCampusEmail accepts only charlotte.edu and uncc.edu addresses', () => {
  assert.equal(isCampusEmail(' Student@Charlotte.EDU '), true);
  assert.equal(isCampusEmail('student@uncc.edu'), true);
  assert.equal(isCampusEmail('student@gmail.com'), false);
  assert.equal(isCampusEmail('student@charlotte.edu.example.com'), false);
  assert.equal(isCampusEmail('student@charlotte.edu.evil'), false);
  assert.equal(isCampusEmail(null), false);
});

test('authenticateToken rejects a missing or invalid JWT', async (t) => {
  const base = await withAuthServer(t);
  assert.equal((await fetch(`${base}/protected`)).status, 401);
  const invalid = await fetch(`${base}/protected`, {
    headers: { authorization: 'Bearer not-a-jwt' },
  });
  assert.equal(invalid.status, 403);
});

test('authenticateToken accepts a valid bearer JWT and sets req.user', async (t) => {
  const base = await withAuthServer(t);
  const token = jwt.sign({ userId: 42 }, SECRET, { expiresIn: '1h' });
  const response = await fetch(`${base}/protected`, {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).userId, 42);
});

