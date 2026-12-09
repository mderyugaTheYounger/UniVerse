import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { createCourseRouter } from './courseRoutes.js';
import type { SessionUser } from './express.d.ts';

const TEST_JWT_SECRET = 'test-secret-for-course-routes';

function createJwtAuthMiddleware(secret = TEST_JWT_SECRET) {
  return (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided.' });
    }
    jwt.verify(token, secret, (err, user) => {
      if (err) {
        return res.status(403).json({ error: 'Invalid or expired token.' });
      }
      req.user = user as SessionUser;
      next();
    });
  };
}

async function startTestServer(authenticateToken: RequestHandler = createJwtAuthMiddleware()) {
  const app = express();
  app.use(express.json());
  app.use(createCourseRouter({ authenticateToken, allowMemoryFallback: true }));

  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  return {
    baseUrl,
    signToken(userId: number) {
      return jwt.sign({ userId }, TEST_JWT_SECRET);
    },
    close() {
      return new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}

async function requestJson(
  baseUrl: string,
  path: string,
  { method = 'GET', token, body }: { method?: string; token?: string; body?: unknown } = {},
) {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

test('createCourseRouter requires an authenticateToken function', () => {
  // Deliberately invalid calls: the router must reject a missing middleware at runtime.
  assert.throws(() => createCourseRouter(), /authenticateToken/);
  // @ts-expect-error authenticateToken is required
  assert.throws(() => createCourseRouter({}), /authenticateToken/);
});

test('unauthenticated /api/plan requests return 401', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());

  const checks: [string, string, unknown?][] = [
    ['GET', '/api/plan'],
    ['POST', '/api/plan', { course_id: 'CS-1101' }],
    ['PUT', '/api/plan/1', { plan_year: 1 }],
    ['DELETE', '/api/plan/1'],
  ];

  for (const [method, path, body] of checks) {
    const res = await requestJson(srv.baseUrl, path, { method, body });
    assert.equal(res.status, 401, `${method} ${path} should reject unauthenticated requests with 401`);
  }
});

test('router enforces 401 via getCurrentUserId when upstream middleware leaves req.user unset', async (t) => {
  const srv = await startTestServer((_req, _res, next) => next());
  t.after(() => srv.close());

  for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
    const path = method === 'PUT' || method === 'DELETE' ? '/api/plan/1' : '/api/plan';
    const body = method === 'POST' ? { course_id: 'CS-1101' } : undefined;
    const res = await requestJson(srv.baseUrl, path, { method, body });
    assert.equal(res.status, 401, `${method} ${path} should return 401 without req.user.userId`);
  }
});

test('/api/plan validates POST and PUT payloads with 400', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const token = srv.signToken(101);

  const invalidPosts = [
    {},
    { course_id: '   ' },
    { course_id: 123 },
    { course_id: 'CS-1101', plan_year: -1 },
    { course_id: 'CS-1101', plan_year: 11 },
    { course_id: 'CS-1101', plan_year: 1.5 },
    { course_id: 'CS-1101', plan_semester: 'winter' },
    { course_id: 'CS-1101', notes: 42 },
    { course_id: 'CS-1101', notes: 'x'.repeat(1001) },
  ];

  for (const body of invalidPosts) {
    const res = await requestJson(srv.baseUrl, '/api/plan', { method: 'POST', token, body });
    assert.equal(res.status, 400, `Expected 400 for POST payload ${JSON.stringify(body).slice(0, 80)}`);
    assert.ok(res.data.error);
  }

  const created = await requestJson(srv.baseUrl, '/api/plan', {
    method: 'POST',
    token,
    body: { course_id: 'CS-1101' },
  });
  assert.equal(created.status, 201);

  const invalidPuts = [
    { plan_year: '1' },
    { plan_year: 11 },
    { plan_semester: 'autumn' },
    { notes: 'x'.repeat(1001) },
  ];

  for (const body of invalidPuts) {
    const res = await requestJson(srv.baseUrl, `/api/plan/${created.data.entry_id}`, {
      method: 'PUT',
      token,
      body,
    });
    assert.equal(res.status, 400, `Expected 400 for PUT payload ${JSON.stringify(body).slice(0, 80)}`);
    assert.ok(res.data.error);
  }
});

test('owner CRUD works and ignores spoofed user_id in body or query', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const token = srv.signToken(101);

  const createRes = await requestJson(srv.baseUrl, '/api/plan', {
    method: 'POST',
    token,
    body: {
      user_id: 999,
      course_id: ' CS-2201 ',
      plan_year: 2,
      plan_semester: 'fall',
      notes: 'Core requirement',
    },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.data.user_id, 101);
  assert.equal(createRes.data.course_id, 'CS-2201');
  assert.equal(createRes.data.plan_year, 2);
  assert.equal(createRes.data.plan_semester, 'fall');
  assert.equal(createRes.data.notes, 'Core requirement');

  const duplicateRes = await requestJson(srv.baseUrl, '/api/plan', {
    method: 'POST',
    token,
    body: { course_id: 'CS-2201' },
  });
  assert.equal(duplicateRes.status, 200);
  assert.equal(duplicateRes.data.entry_id, createRes.data.entry_id);

  const listRes = await requestJson(srv.baseUrl, '/api/plan?user_id=999', { token });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.data.length, 1);
  assert.equal(listRes.data[0].entry_id, createRes.data.entry_id);

  const updateRes = await requestJson(srv.baseUrl, `/api/plan/${createRes.data.entry_id}`, {
    method: 'PUT',
    token,
    body: { plan_year: 3, plan_semester: 'spring', notes: null },
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.plan_year, 3);
  assert.equal(updateRes.data.plan_semester, 'spring');
  assert.equal(updateRes.data.notes, null);

  const deleteRes = await requestJson(srv.baseUrl, `/api/plan/${createRes.data.entry_id}`, {
    method: 'DELETE',
    token,
  });
  assert.equal(deleteRes.status, 200);
  assert.deepEqual(deleteRes.data, { success: true });

  const afterDeleteList = await requestJson(srv.baseUrl, '/api/plan', { token });
  assert.equal(afterDeleteList.status, 200);
  assert.deepEqual(afterDeleteList.data, []);
});

test('cross-user PUT/DELETE return 403 and missing entries return 404', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const ownerToken = srv.signToken(101);
  const otherToken = srv.signToken(202);

  const created = await requestJson(srv.baseUrl, '/api/plan', {
    method: 'POST',
    token: ownerToken,
    body: { course_id: 'CS-3250', plan_year: 3, plan_semester: 'fall' },
  });
  assert.equal(created.status, 201);
  const entryId = created.data.entry_id;

  const otherList = await requestJson(srv.baseUrl, '/api/plan', { token: otherToken });
  assert.equal(otherList.status, 200);
  assert.deepEqual(otherList.data, []);

  const forbiddenPut = await requestJson(srv.baseUrl, `/api/plan/${entryId}`, {
    method: 'PUT',
    token: otherToken,
    body: { plan_year: 4 },
  });
  assert.equal(forbiddenPut.status, 403);

  const forbiddenDelete = await requestJson(srv.baseUrl, `/api/plan/${entryId}`, {
    method: 'DELETE',
    token: otherToken,
  });
  assert.equal(forbiddenDelete.status, 403);

  const ownerList = await requestJson(srv.baseUrl, '/api/plan', { token: ownerToken });
  assert.equal(ownerList.status, 200);
  assert.equal(ownerList.data.length, 1);
  assert.equal(ownerList.data[0].plan_year, 3);

  const missingPut = await requestJson(srv.baseUrl, '/api/plan/999999', {
    method: 'PUT',
    token: ownerToken,
    body: { plan_year: 1 },
  });
  assert.equal(missingPut.status, 404);

  const missingDelete = await requestJson(srv.baseUrl, '/api/plan/999999', {
    method: 'DELETE',
    token: ownerToken,
  });
  assert.equal(missingDelete.status, 404);
});

test('GET /api/majors?include=courses returns majors with courses nested inline', async () => {
  const srv = await startTestServer();
  try {
    const plain = await requestJson(srv.baseUrl, '/api/majors');
    assert.equal(plain.status, 200);
    assert.ok(Array.isArray(plain.data));
    assert.equal(plain.data[0].courses, undefined);

    const batched = await requestJson(srv.baseUrl, '/api/majors?include=courses');
    assert.equal(batched.status, 200);
    assert.ok(batched.data.length > 0);
    for (const major of batched.data) {
      assert.ok(major.major_id, 'major keeps its id');
      assert.ok(Array.isArray(major.courses), 'courses is nested inline');
    }
    // At least one major has a non-empty course list (the mock data provides these).
    assert.ok(batched.data.some((m: { courses: unknown[] }) => m.courses.length > 0));
  } finally {
    await srv.close();
  }
});

test('GET /api/minors?include=courses returns minors with courses nested inline', async () => {
  const srv = await startTestServer();
  try {
    const batched = await requestJson(srv.baseUrl, '/api/minors?include=courses');
    assert.equal(batched.status, 200);
    assert.ok(batched.data.length > 0);
    for (const minor of batched.data) {
      assert.ok(minor.minor_id);
      assert.ok(Array.isArray(minor.courses));
    }
  } finally {
    await srv.close();
  }
});

test('POST /api/plan/bulk enforces auth, validates payloads, and skips duplicates', async (t) => {
  const srv = await startTestServer();
  t.after(() => srv.close());
  const token = srv.signToken(303);

  const unauth = await requestJson(srv.baseUrl, '/api/plan/bulk', {
    method: 'POST',
    body: { course_ids: ['CS-1101'] },
  });
  assert.equal(unauth.status, 401);

  for (const invalidBody of [
    {},
    { course_ids: [] },
    { course_ids: 'CS-1101' },
    { course_ids: ['   '] },
    { course_ids: [123] },
    { course_ids: Array.from({ length: 101 }, (_, i) => `CS-${i}`) },
    { course_ids: ['CS-1101'], plan_semester: 'winter' },
  ]) {
    const bad = await requestJson(srv.baseUrl, '/api/plan/bulk', {
      method: 'POST',
      token,
      body: invalidBody,
    });
    assert.equal(bad.status, 400);
  }

  // Pre-seed one course in Year 2 Fall so bulk add skips it without duplicating
  const existing = await requestJson(srv.baseUrl, '/api/plan', {
    method: 'POST',
    token,
    body: { course_id: 'CS-1101', plan_year: 2, plan_semester: 'fall' },
  });
  assert.equal(existing.status, 201);

  const bulkCreate = await requestJson(srv.baseUrl, '/api/plan/bulk', {
    method: 'POST',
    token,
    body: {
      user_id: 999,
      course_ids: ['CS-1101', 'CS-2201', 'CS-2201', 'CS-3155'],
    },
  });
  assert.equal(bulkCreate.status, 201);
  assert.equal(bulkCreate.data.addedCount, 2);
  assert.equal(bulkCreate.data.skippedCount, 1);
  assert.equal(bulkCreate.data.entries.length, 3);
  assert.ok(bulkCreate.data.entries.every((e: { user_id: number }) => e.user_id === 303));

  const bulkRepeat = await requestJson(srv.baseUrl, '/api/plan/bulk', {
    method: 'POST',
    token,
    body: { course_ids: ['CS-1101', 'CS-2201', 'CS-3155'] },
  });
  assert.equal(bulkRepeat.status, 200);
  assert.equal(bulkRepeat.data.addedCount, 0);
  assert.equal(bulkRepeat.data.skippedCount, 3);

  const list = await requestJson(srv.baseUrl, '/api/plan', { token });
  assert.equal(list.status, 200);
  assert.equal(list.data.length, 3);
  assert.equal(list.data.find((e: { course_id: string }) => e.course_id === 'CS-1101').plan_year, 2);
});
