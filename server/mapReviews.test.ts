import test from 'node:test';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import assert from 'node:assert/strict';
import express from 'express';
import { createReviewsRouter } from './routes/reviews.ts';

async function startServer(t: TestContext) {
  const app = express();
  app.use(express.json());
  const authenticateToken = (req: Request, res: Response, next: NextFunction) => {
    const userId = Number(req.headers['x-test-user']);
    if (!userId) return res.status(401).json({ error: 'Authentication required.' });
    req.user = { userId };
    next();
  };
  // Mirrors the app mount (server/index.js), which restricts this alias to
  // target_type 'map_tack' via mapTackOnly.
  app.use('/api/map-reviews', createReviewsRouter({
    forumDb: null,
    userDb: null,
    authenticateToken,
    mapTackOnly: true, // matches the /api/map-reviews mount in server/index.js
  }));
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test('map review listing validates target query parameters', async (t) => {
  const base = await startServer(t);
  assert.equal((await fetch(`${base}/api/map-reviews`)).status, 400);
  assert.equal((await fetch(`${base}/api/map-reviews?targetType=course&targetId=CS101`)).status, 400);
});

test('map reviews validate, reject duplicates, and enforce review ownership', async (t) => {
  const base = await startServer(t);
  const headers = { 'content-type': 'application/json', 'x-test-user': '701' };
  const invalid = await fetch(`${base}/api/map-reviews`, {
    method: 'POST', headers,
    body: JSON.stringify({ targetType: 'map_tack', targetId: 'library', rating: 6, comment: 'Nice' }),
  });
  assert.equal(invalid.status, 400);

  const body = { targetType: 'map_tack', targetId: 'test-map-review-library', rating: 5, comment: ' Helpful place ' };
  const created = await fetch(`${base}/api/map-reviews`, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal(created.status, 201);
  const { review } = await created.json();
  assert.equal(review.comment, 'Helpful place');

  const duplicate = await fetch(`${base}/api/map-reviews`, { method: 'POST', headers, body: JSON.stringify(body) });
  assert.equal(duplicate.status, 409);

  const forbidden = await fetch(`${base}/api/map-reviews/${review.review_id}`, {
    method: 'PUT', headers: { 'content-type': 'application/json', 'x-test-user': '702' },
    body: JSON.stringify({ comment: 'Changed by another user' }),
  });
  assert.equal(forbidden.status, 403);
});
