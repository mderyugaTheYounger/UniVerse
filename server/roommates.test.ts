import type { AddressInfo } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { Kysely } from 'kysely';
import type { RoommateDatabase } from '../src/database/roommateDB.ts';
import type { UserDatabase } from '../src/database/userDB.ts';
import { createRoommatesRouter } from './routes/roommates.ts';

/** A row held by the in-memory mock databases below. */
type Row = Record<string, unknown>;
type Filter = [column: string, op: string, value: unknown];

function createAuthMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const cookieMatch = (req.headers.cookie || '').match(/universe_session=([^;]+)/);
    const token = header.startsWith('Bearer ') ? header.slice(7) : cookieMatch?.[1];
    if (!token) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    const match = token.match(/^user-(\d+)$/);
    if (!match) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = { userId: Number(match[1]) };
    next();
  };
}

async function startTestServer(
  roommateDb: Kysely<RoommateDatabase> | null,
  userDb: Kysely<UserDatabase> | null = null,
) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/roommates',
    createRoommatesRouter({
      roommateDb,
      userDb,
      authenticateToken: createAuthMiddleware(),
    })
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/**
 * Minimal mocked Kysely handle for roommateDB query builders used by connect & PATCH.
 */
function createMockRoommateDb({
  prefs = new Map<number, Row>(),
  requests = new Map<number, Row>(),
  callOrder = null,
  simulateUniqueViolationOnInsert = false,
  simulateConcurrentUpdateRace = false,
  simulatePreferenceUpsertError = false,
}: {
  prefs?: Map<number, Row>;
  requests?: Map<number, Row>;
  callOrder?: string[] | null;
  simulateUniqueViolationOnInsert?: boolean;
  simulateConcurrentUpdateRace?: boolean;
  simulatePreferenceUpsertError?: boolean;
} = {}) {
  let seq = 100;

  const mock = {
    selectFrom(table: string) {
      const filters: Filter[] = [];
      let isCountQuery = false;
      return {
        selectAll() {
          return this;
        },
        select(arg: unknown) {
          if (typeof arg === 'function') isCountQuery = true;
          return this;
        },
        where(col: unknown, op: string, val: unknown) {
          if (typeof col === 'string') filters.push([col, op, val]);
          return this;
        },
        orderBy() {
          return this;
        },
        limit() {
          return this;
        },
        offset() {
          return this;
        },
        async execute() {
          if (table === 'roommate_preferences') {
            const inFilter = filters.find(([c, op]) => c === 'user_id' && op === 'in');
            if (inFilter) {
              return (inFilter[2] as number[]).map((id) => prefs.get(id)).filter(Boolean);
            }
            return Array.from(prefs.values()).filter((row) =>
              filters.every(([col, op, val]) => {
                if (op === '=') return row[col] === val;
                if (op === '!=') return row[col] !== val;
                return true;
              })
            );
          }
          if (table === 'saved_roommates') {
            return [];
          }
          return [];
        },
        async executeTakeFirst() {
          if (table === 'roommate_preferences' && isCountQuery) {
            const count = Array.from(prefs.values()).filter((row) =>
              filters.every(([col, op, val]) => {
                if (op === '=') return row[col] === val;
                if (op === '!=') return row[col] !== val;
                return true;
              })
            ).length;
            return { count };
          }
          if (table === 'roommate_requests') {
            for (const row of requests.values()) {
              if (filters.every(([col, , val]) => row[col] === val)) {
                return row;
              }
            }
          }
          return undefined;
        },
      };
    },
    insertInto(table: string) {
      let valuesObj: Row = {};
      return {
        values(v: Row) {
          valuesObj = v;
          return this;
        },
        onConflict() {
          return this;
        },
        returningAll() {
          return this;
        },
        async executeTakeFirstOrThrow() {
          if (table === 'roommate_preferences') {
            callOrder?.push('roommateDb:upsert');
            if (simulatePreferenceUpsertError) {
              throw new Error('roommateDb write failed');
            }
            const existing = prefs.get(valuesObj.user_id as number) || {};
            const row = {
              ...existing,
              ...valuesObj,
              updated_at: new Date().toISOString(),
            };
            prefs.set(valuesObj.user_id as number, row);
            return row;
          }
          if (table === 'roommate_requests') {
            if (simulateUniqueViolationOnInsert) {
              throw Object.assign(
                new Error('duplicate key value violates unique constraint "uq_roommate_pending_request"'),
                { code: '23505' },
              );
            }
            const id = seq++;
            const row = {
              request_id: id,
              ...valuesObj,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            };
            requests.set(id, row);
            return row;
          }
          throw new Error(`Unexpected insertInto(${table})`);
        },
      };
    },
    updateTable(table: string) {
      let setObj: Row = {};
      const filters: [string, unknown][] = [];
      return {
        set(s: Row) {
          setObj = s;
          return this;
        },
        where(col: string, _op: string, val: unknown) {
          filters.push([col, val]);
          return this;
        },
        returningAll() {
          return this;
        },
        async executeTakeFirst() {
          if (table === 'roommate_requests') {
            if (simulateConcurrentUpdateRace) return undefined;
            for (const row of requests.values()) {
              if (filters.every(([col, val]) => row[col] === val)) {
                row.status = setObj.status;
                row.updated_at = new Date().toISOString();
                return row;
              }
            }
          }
          return undefined;
        },
      };
    },
  };
  // Only the query-builder calls the routes make are implemented.
  return mock as unknown as Kysely<RoommateDatabase>;
}

test('GET /api/roommates returns 401 when unauthenticated', async () => {
  const { baseUrl, close } = await startTestServer(createMockRoommateDb());
  try {
    const res = await fetch(`${baseUrl}/api/roommates`);
    assert.equal(res.status, 401);
  } finally {
    await close();
  }
});

test('GET /api/roommates returns 403 for invalid session cookie', async () => {
  const { baseUrl, close } = await startTestServer(createMockRoommateDb());
  try {
    const res = await fetch(`${baseUrl}/api/roommates`, {
      headers: { cookie: 'universe_session=expired-or-invalid' },
    });
    assert.equal(res.status, 403);
  } finally {
    await close();
  }
});

test('GET /api/roommates returns 200 with seeking candidates when authenticated', async () => {
  const prefs = new Map([
    [1, { user_id: 1, is_seeking: true, budget_max: 900, preferred_areas: [], amenities: [] }],
    [2, { user_id: 2, is_seeking: true, budget_max: 850, preferred_areas: [], amenities: [] }],
    [3, { user_id: 3, is_seeking: false, budget_max: 800, preferred_areas: [], amenities: [] }],
  ]);
  const { baseUrl, close } = await startTestServer(createMockRoommateDb({ prefs }));
  try {
    const res = await fetch(`${baseUrl}/api/roommates`, {
      headers: { cookie: 'universe_session=user-1' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.total, 1);
    assert.equal(data.candidates.length, 1);
    assert.equal(data.candidates[0].user_id, 2);
  } finally {
    await close();
  }
});

test('POST /:targetUserId/connect validates target, seeking status, duplicates, and 23505', async () => {
  const prefs = new Map([
    [2, { user_id: 2, is_seeking: true }],
    [3, { user_id: 3, is_seeking: false }],
  ]);
  const requests = new Map();
  const db = createMockRoommateDb({ prefs, requests });
  const { baseUrl, close } = await startTestServer(db);

  try {
    // Invalid target id -> 400
    let res = await fetch(`${baseUrl}/api/roommates/abc/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi!' }),
    });
    assert.equal(res.status, 400);

    // Self-connect -> 400
    res = await fetch(`${baseUrl}/api/roommates/1/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi!' }),
    });
    assert.equal(res.status, 400);

    // Missing target -> 404
    res = await fetch(`${baseUrl}/api/roommates/999/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi!' }),
    });
    assert.equal(res.status, 404);

    // Non-seeking target -> 404
    res = await fetch(`${baseUrl}/api/roommates/3/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi!' }),
    });
    assert.equal(res.status, 404);

    // Valid seeking target -> 201
    res = await fetch(`${baseUrl}/api/roommates/2/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Looking for a roommate!' }),
    });
    assert.equal(res.status, 201);

    // Duplicate pending request -> 409
    res = await fetch(`${baseUrl}/api/roommates/2/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Following up!' }),
    });
    assert.equal(res.status, 409);
  } finally {
    await close();
  }
});

test('POST /:targetUserId/connect maps Postgres 23505 unique violation to 409', async () => {
  const prefs = new Map([[2, { user_id: 2, is_seeking: true }]]);
  const db = createMockRoommateDb({ prefs, simulateUniqueViolationOnInsert: true });
  const { baseUrl, close } = await startTestServer(db);

  try {
    const res = await fetch(`${baseUrl}/api/roommates/2/connect`, {
      method: 'POST',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Hi!' }),
    });
    assert.equal(res.status, 409);
  } finally {
    await close();
  }
});

test('PATCH /requests/:requestId enforces 404, 403, and 409 on non-pending or raced updates', async () => {
  const requests = new Map([
    [10, { request_id: 10, sender_id: 1, receiver_id: 2, message: 'Hi', status: 'pending' }],
  ]);
  const db = createMockRoommateDb({ requests });
  const { baseUrl, close } = await startTestServer(db);

  try {
    // Missing request -> 404
    let res = await fetch(`${baseUrl}/api/roommates/requests/999`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer user-2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(res.status, 404);

    // Sender cannot respond -> 403
    res = await fetch(`${baseUrl}/api/roommates/requests/10`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(res.status, 403);

    // Receiver accepts -> 200
    res = await fetch(`${baseUrl}/api/roommates/requests/10`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer user-2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(res.status, 200);

    // Re-responding to already responded request -> 409
    res = await fetch(`${baseUrl}/api/roommates/requests/10`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer user-2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'declined' }),
    });
    assert.equal(res.status, 409);
  } finally {
    await close();
  }

  // Concurrent race where status changed between SELECT and conditional UPDATE -> 409
  const racedDb = createMockRoommateDb({
    requests: new Map([
      [11, { request_id: 11, sender_id: 1, receiver_id: 2, message: 'Hi', status: 'pending' }],
    ]),
    simulateConcurrentUpdateRace: true,
  });
  const raced = await startTestServer(racedDb);
  try {
    const res = await fetch(`${raced.baseUrl}/api/roommates/requests/11`, {
      method: 'PATCH',
      headers: { Authorization: 'Bearer user-2', 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'accepted' }),
    });
    assert.equal(res.status, 409);
  } finally {
    await raced.close();
  }
});

function createMockUserDb({
  profiles = new Map<number, Row>(),
  callOrder = null,
  simulateUpsertError = false,
}: {
  profiles?: Map<number, Row>;
  callOrder?: string[] | null;
  simulateUpsertError?: boolean;
} = {}) {
  const mock = {
    insertInto(table: string) {
      let valuesObj: Row = {};
      return {
        values(v: Row) {
          valuesObj = v;
          return this;
        },
        onConflict() {
          return this;
        },
        async execute() {
          if (table === 'profiles') {
            callOrder?.push('userDb:upsert');
            if (simulateUpsertError) {
              throw new Error('userDb sync failed');
            }
            const existing = profiles.get(valuesObj.user_id as number) || {};
            profiles.set(valuesObj.user_id as number, { ...existing, ...valuesObj });
            return [];
          }
          throw new Error(`Unexpected insertInto(${table})`);
        },
      };
    },
    selectFrom() {
      return {
        leftJoin() {
          return this;
        },
        select() {
          return this;
        },
        where() {
          return this;
        },
        async execute() {
          return [];
        },
      };
    },
  };
  return mock as unknown as Kysely<UserDatabase>;
}

test('PUT /api/roommates/me writes roommateDb before userDb and returns profileSynced: true on success', async () => {
  const prefs = new Map<number, Row>();
  const profiles = new Map<number, Row>();
  const callOrder: string[] = [];
  const roommateDb = createMockRoommateDb({ prefs, callOrder });
  const userDb = createMockUserDb({ profiles, callOrder });
  const { baseUrl, close } = await startTestServer(roommateDb, userDb);

  try {
    const res = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is_seeking: true,
        budget_max: 1200,
        bio: 'Quiet grad student',
        interests: 'Reading, hiking',
        graduation_year: 2027,
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.profileSynced, true);
    assert.equal(data.preference?.user_id, 1);
    assert.deepEqual(callOrder, ['roommateDb:upsert', 'userDb:upsert']);
    assert.equal(prefs.get(1)?.budget_max, 1200);
    assert.equal(profiles.get(1)?.bio, 'Quiet grad student');
  } finally {
    await close();
  }
});

test('PUT /api/roommates/me returns 200 with profileSynced: false when userDb sync throws and keeps roommateDb write', async () => {
  const prefs = new Map();
  const callOrder: string[] = [];
  const roommateDb = createMockRoommateDb({ prefs, callOrder });
  const userDb = createMockUserDb({ callOrder, simulateUpsertError: true });
  const { baseUrl, close } = await startTestServer(roommateDb, userDb);

  try {
    const res = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is_seeking: true,
        budget_max: 1100,
        bio: 'Updated bio',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.profileSynced, false);
    assert.equal(data.preference?.user_id, 1);
    assert.deepEqual(callOrder, ['roommateDb:upsert', 'userDb:upsert']);
    assert.equal(prefs.get(1)?.budget_max, 1100);
  } finally {
    await close();
  }
});

test('PUT /api/roommates/me returns 500 when roommateDb throws and never calls userDb', async () => {
  const callOrder: string[] = [];
  const roommateDb = createMockRoommateDb({ callOrder, simulatePreferenceUpsertError: true });
  const userDb = createMockUserDb({ callOrder });
  const { baseUrl, close } = await startTestServer(roommateDb, userDb);

  try {
    const res = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is_seeking: true,
        budget_max: 1000,
        bio: 'Should not sync',
      }),
    });
    assert.equal(res.status, 500);
    assert.deepEqual(callOrder, ['roommateDb:upsert']);
  } finally {
    await close();
  }
});

test('PUT /api/roommates/me rejects missing/invalid token and uses token userId instead of req.body', async () => {
  const prefs = new Map();
  const profiles = new Map();
  const roommateDb = createMockRoommateDb({ prefs });
  const userDb = createMockUserDb({ profiles });
  const { baseUrl, close } = await startTestServer(roommateDb, userDb);

  try {
    const unauthRes = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_seeking: true }),
    });
    assert.equal(unauthRes.status, 401);

    const invalidRes = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer bad-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_seeking: true }),
    });
    assert.equal(invalidRes.status, 403);

    const validRes = await fetch(`${baseUrl}/api/roommates/me`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-42', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: 999,
        is_seeking: true,
        budget_max: 950,
        bio: 'Token user',
      }),
    });
    assert.equal(validRes.status, 200);
    const data = await validRes.json();
    assert.equal(data.preference?.user_id, 42);
    assert.equal(prefs.has(42), true);
    assert.equal(prefs.has(999), false);
    assert.equal(profiles.has(42), true);
    assert.equal(profiles.has(999), false);
  } finally {
    await close();
  }
});
