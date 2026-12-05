import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createUsersRouter } from './routes/users.js';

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

function createMockUserDb({ users = new Map(), profiles = new Map() } = {}) {
  function buildQuery(table) {
    const filters = [];
    let selectedCols = null;
    return {
      select(cols) {
        selectedCols = cols;
        return this;
      },
      selectAll() {
        selectedCols = null;
        return this;
      },
      where(col, _op, val) {
        filters.push([col, val]);
        return this;
      },
      async executeTakeFirst() {
        const store = table === 'users' ? users : profiles;
        for (const row of store.values()) {
          if (filters.every(([col, val]) => row[col] === val)) {
            if (!selectedCols) return { ...row };
            const out = {};
            for (const c of selectedCols) out[c] = row[c];
            return out;
          }
        }
        return undefined;
      },
    };
  }

  const trxHandle = {
    selectFrom: buildQuery,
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
        returning() {
          return this;
        },
        async executeTakeFirst() {
          if (table !== 'users') return undefined;
          for (const row of users.values()) {
            if (filters.every(([col, val]) => row[col] === val)) {
              Object.assign(row, setObj);
              return {
                user_id: row.user_id,
                email: row.email,
                display_name: row.display_name,
                avatar_url: row.avatar_url ?? null,
              };
            }
          }
          return undefined;
        },
      };
    },
    insertInto(table) {
      let valuesObj = null;
      let updateObj = null;
      return {
        values(v) {
          valuesObj = v;
          return this;
        },
        onConflict(fn) {
          const oc = {
            column() {
              return {
                doUpdateSet(u) {
                  updateObj = u;
                  return oc;
                },
                doNothing() {
                  return oc;
                },
              };
            },
          };
          fn(oc);
          return this;
        },
        returningAll() {
          return this;
        },
        async executeTakeFirstOrThrow() {
          if (table !== 'profiles') throw new Error(`Unexpected insertInto(${table})`);
          const existing = profiles.get(valuesObj.user_id);
          if (existing) {
            if (updateObj) Object.assign(existing, updateObj);
            return { ...existing };
          }
          const created = { profile_id: 1, ...valuesObj };
          profiles.set(valuesObj.user_id, created);
          return { ...created };
        },
        async executeTakeFirst() {
          return this.executeTakeFirstOrThrow();
        },
      };
    },
  };

  return {
    selectFrom: buildQuery,
    transaction() {
      return {
        async execute(cb) {
          return cb(trxHandle);
        },
      };
    },
  };
}

async function startTestServer(userDb) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/users',
    createUsersRouter({
      userDb,
      authenticateToken: createAuthMiddleware(),
      allowMemoryFallback: false,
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

test('GET /api/users/me/profile returns 401 when unauthenticated', async () => {
  const { baseUrl, close } = await startTestServer(createMockUserDb());
  try {
    const res = await fetch(`${baseUrl}/api/users/me/profile`);
    assert.equal(res.status, 401);
  } finally {
    await close();
  }
});

test('GET /api/users/me/profile returns profile without password_hash or google_id', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'student@charlotte.edu',
        password_hash: 'secret-hash',
        google_id: 'google-sub-123',
        display_name: 'Niner Student',
        avatar_url: null,
        auth_provider: 'google',
        created_at: new Date(),
      },
    ],
  ]);
  const profiles = new Map([
    [
      1,
      {
        profile_id: 10,
        user_id: 1,
        bio: 'CS major',
        interests: 'Hiking',
        graduation_year: 2027,
        major: 'Computer Science',
        degree_level: 'Undergraduate',
        gender_identity: 'Non-binary',
        contact_preferred: 'email',
        contact_phone: '704-555-0100',
        contact_social_handle: '@niner',
      },
    ],
  ]);

  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }));
  try {
    const res = await fetch(`${baseUrl}/api/users/me/profile`, {
      headers: { Authorization: 'Bearer user-1' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.profile.display_name, 'Niner Student');
    assert.equal(data.profile.major, 'Computer Science');
    assert.equal(data.profile.contact_phone, '704-555-0100');
    assert.equal('password_hash' in data.profile, false);
    assert.equal('google_id' in data.profile, false);
  } finally {
    await close();
  }
});

test('PUT /api/users/me/profile validates input (400) and updates display_name and profile together', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'student@charlotte.edu',
        display_name: 'Old Name',
        avatar_url: null,
      },
    ],
  ]);
  const profiles = new Map();
  const db = createMockUserDb({ users, profiles });
  const { baseUrl, close } = await startTestServer(db);

  try {
    // Missing display_name -> 400
    let res = await fetch(`${baseUrl}/api/users/me/profile`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_name: '' }),
    });
    assert.equal(res.status, 400);

    // Non-string major -> 400
    res = await fetch(`${baseUrl}/api/users/me/profile`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_name: 'New Name', major: 12345 }),
    });
    assert.equal(res.status, 400);

    // Out-of-range graduation_year -> 400
    res = await fetch(`${baseUrl}/api/users/me/profile`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_name: 'New Name', graduation_year: 1800 }),
    });
    assert.equal(res.status, 400);

    // Valid update -> 200 and updates both users.display_name and profiles
    res = await fetch(`${baseUrl}/api/users/me/profile`, {
      method: 'PUT',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        display_name: 'Updated Student',
        major: 'Data Science',
        degree_level: 'Graduate',
        graduation_year: 2028,
        interests: 'Climbing, Robotics',
        contact_preferred: 'phone',
        contact_phone: '704-555-0199',
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.profile.display_name, 'Updated Student');
    assert.equal(data.profile.major, 'Data Science');
    assert.equal(data.profile.graduation_year, 2028);
    assert.equal(data.profile.interests, 'Climbing, Robotics');
    assert.equal(users.get(1).display_name, 'Updated Student');
    assert.equal(profiles.get(1).major, 'Data Science');
  } finally {
    await close();
  }
});
