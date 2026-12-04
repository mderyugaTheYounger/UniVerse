import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createRoommatesRouter } from './routes/roommates.js';

function createAuthMiddleware() {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer user-(\d+)$/);
    if (!match) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.user = { userId: Number(match[1]) };
    next();
  };
}

async function startTestServer(roommateDb) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/roommates',
    createRoommatesRouter({
      roommateDb,
      userDb: null,
      authenticateToken: createAuthMiddleware(),
    })
  );
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

/**
 * Minimal mocked Kysely handle for roommateDB query builders used by connect & PATCH.
 */
function createMockRoommateDb({
  prefs = new Map(),
  requests = new Map(),
  simulateUniqueViolationOnInsert = false,
  simulateConcurrentUpdateRace = false,
} = {}) {
  let seq = 100;

  return {
    selectFrom(table) {
      const filters = [];
      return {
        selectAll() {
          return this;
        },
        where(col, _op, val) {
          filters.push([col, val]);
          return this;
        },
        async execute() {
          if (table === 'roommate_preferences') {
            const ids = filters.find(([c]) => c === 'user_id')?.[1] || [];
            return ids.map((id) => prefs.get(id)).filter(Boolean);
          }
          return [];
        },
        async executeTakeFirst() {
          if (table === 'roommate_requests') {
            for (const row of requests.values()) {
              if (filters.every(([col, val]) => row[col] === val)) {
                return row;
              }
            }
          }
          return undefined;
        },
      };
    },
    insertInto(table) {
      let valuesObj = null;
      return {
        values(v) {
          valuesObj = v;
          return this;
        },
        returningAll() {
          return this;
        },
        async executeTakeFirstOrThrow() {
          if (table === 'roommate_requests') {
            if (simulateUniqueViolationOnInsert) {
              const err = new Error('duplicate key value violates unique constraint "uq_roommate_pending_request"');
              err.code = '23505';
              throw err;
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
    updateTable(table) {
      let setObj = null;
      const filters = [];
      return {
        set(s) {
          setObj = s;
          return this;
        },
        where(col, _op, val) {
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
