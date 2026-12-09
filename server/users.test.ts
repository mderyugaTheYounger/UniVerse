import type { AddressInfo } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import type { Kysely } from 'kysely';
import type { UserDatabase } from '../src/database/userDB.ts';
import type { RoommateDatabase } from '../src/database/roommateDB.ts';
import type { ForumDatabase } from '../src/database/forumDB.ts';
import type { CoursePlanDatabase } from '../src/database/coursePlanDB.ts';
import { createUsersRouter } from './routes/users.ts';
import type { UsersRouterDeps } from './routes/users.ts';

/** A row held by the in-memory mock database below. */
type Row = Record<string, unknown>;

function createAuthMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.headers.authorization || '';
    const match = header.match(/^Bearer user-(\d+)$/);
    if (!match) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    req.user = { userId: Number(match[1]) };
    next();
  };
}

function createMockUserDb({
  users = new Map<number, Row>(),
  profiles = new Map<number, Row>(),
}: { users?: Map<number, Row>; profiles?: Map<number, Row> } = {}) {
  function buildQuery(table: string) {
    const filters: [string, unknown][] = [];
    let selectedCols: string[] | null = null;
    return {
      select(cols: string[]) {
        selectedCols = cols;
        return this;
      },
      selectAll() {
        selectedCols = null;
        return this;
      },
      where(col: string, _op: string, val: unknown) {
        filters.push([col, val]);
        return this;
      },
      async executeTakeFirst() {
        const store = table === 'users' ? users : profiles;
        for (const row of store.values()) {
          if (filters.every(([col, val]) => row[col] === val)) {
            if (!selectedCols) return { ...row };
            const out: Row = {};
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
    deleteFrom(table: string) {
      const filters: [string, unknown][] = [];
      return {
        where(col: string, _op: string, val: unknown) {
          filters.push([col, val]);
          return this;
        },
        async executeTakeFirst() {
          if (table === 'users') {
            for (const [id, row] of users.entries()) {
              if (filters.every(([col, val]) => row[col] === val)) {
                users.delete(id);
                profiles.delete(id);
                return { numDeletedRows: 1n };
              }
            }
            return { numDeletedRows: 0n };
          }
          return { numDeletedRows: 0n };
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
    insertInto(table: string) {
      let valuesObj: Row = {};
      let updateObj: Row | null = null;
      return {
        values(v: Row) {
          valuesObj = v;
          return this;
        },
        onConflict(fn: (oc: unknown) => void) {
          const oc = {
            column() {
              return {
                doUpdateSet(u: Row) {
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
          const existing = profiles.get(valuesObj.user_id as number);
          if (existing) {
            if (updateObj) Object.assign(existing, updateObj);
            return { ...existing };
          }
          const created = { profile_id: 1, ...valuesObj };
          profiles.set(valuesObj.user_id as number, created);
          return { ...created };
        },
        async executeTakeFirst() {
          return this.executeTakeFirstOrThrow();
        },
      };
    },
  };

  const mock = {
    selectFrom: buildQuery,
    transaction() {
      return {
        async execute<T>(cb: (trx: typeof trxHandle) => Promise<T>) {
          return cb(trxHandle);
        },
      };
    },
  };
  // Only the query-builder calls the routes make are implemented.
  return mock as unknown as Kysely<UserDatabase>;
}

async function startTestServer(
  userDb: Kysely<UserDatabase> | null,
  extraDeps: Partial<UsersRouterDeps> = {},
) {
  const app = express();
  app.use(express.json());
  app.use(
    '/api/users',
    createUsersRouter({
      userDb,
      authenticateToken: createAuthMiddleware(),
      allowMemoryFallback: false,
      ...extraDeps,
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
    assert.equal(users.get(1)?.display_name, 'Updated Student');
    assert.equal(profiles.get(1)?.major, 'Data Science');
  } finally {
    await close();
  }
});

function createMockRelatedDbs() {
  const roommatePrefs = new Map([
    [1, { preference_id: 1, user_id: 1, is_seeking: true }],
    [2, { preference_id: 2, user_id: 2, is_seeking: true }],
  ]);
  const savedRoommates = [
    { user_id: 1, target_user_id: 2 },
    { user_id: 2, target_user_id: 1 },
  ];
  const roommateRequests = [
    { request_id: 10, sender_id: 1, receiver_id: 2, message: 'Hi', status: 'pending' },
    { request_id: 11, sender_id: 2, receiver_id: 3, message: 'Other', status: 'pending' },
  ];
  const reviews = [
    { review_id: 1, user_id: 1, target_type: 'map_tack', target_id: 'h-gold-1', rating: 5 },
    { review_id: 2, user_id: 2, target_type: 'map_tack', target_id: 'h-gold-1', rating: 4 },
    { review_id: 3, user_id: 2, target_type: 'course_plan', target_id: '1', rating: 5 },
    { review_id: 4, user_id: 2, target_type: 'course_plan', target_id: '99', rating: 4 },
  ];
  const postedPlans = [
    { plan_id: 1, user_id: 1, title: 'My Plan' },
    { plan_id: 99, user_id: 2, title: 'Other Plan' },
  ];
  const roommatePosts = [{ post_id: 1, user_id: 1, title: 'Looking' }];
  const comments = [{ comment_id: 1, post_id: 1, user_id: 1, content: 'Bump' }];

  type Filters = [string, unknown][];
  type MockSelect = {
    _filters: Filters;
    selectAll(): MockSelect;
    select(): MockSelect;
    where(col: string, _op: string, val: unknown): MockSelect;
    orderBy(): MockSelect;
    execute(): Promise<Row[]>;
    executeTakeFirst(): Promise<Row | undefined>;
  };

  const makeSelect = (rows: Row[]): MockSelect => ({
    _filters: [],
    selectAll() {
      return this;
    },
    select() {
      return this;
    },
    where(col: string, _op: string, val: unknown) {
      this._filters = [...this._filters, [col, val]];
      return this;
    },
    orderBy() {
      return this;
    },
    async execute() {
      return rows.filter((r) => this._filters.every(([c, v]) => r[c] === v));
    },
    async executeTakeFirst() {
      const list = await this.execute();
      return list[0];
    },
  });

  const roommateDb = {
    selectFrom(table: string) {
      if (table === 'roommate_preferences') return makeSelect(Array.from(roommatePrefs.values()));
      if (table === 'saved_roommates') {
        const q = makeSelect(savedRoommates);
        q.execute = async () =>
          savedRoommates
            .filter((r) => q._filters.every(([c, v]) => r[c as keyof typeof r] === v))
            .map((r) => ({ target_user_id: r.target_user_id }));
        return q;
      }
      if (table === 'roommate_requests') return makeSelect(roommateRequests);
      return makeSelect([]);
    },
    transaction() {
      return {
        async execute<T>(cb: (trx: unknown) => Promise<T>) {
          const trx = {
            deleteFrom(table: string) {
              return {
                where() {
                  return this;
                },
                async execute() {
                  if (table === 'roommate_preferences') {
                    roommatePrefs.delete(1);
                  } else if (table === 'saved_roommates') {
                    for (let i = savedRoommates.length - 1; i >= 0; i--) {
                      if (savedRoommates[i].user_id === 1 || savedRoommates[i].target_user_id === 1) {
                        savedRoommates.splice(i, 1);
                      }
                    }
                  } else if (table === 'roommate_requests') {
                    for (let i = roommateRequests.length - 1; i >= 0; i--) {
                      if (roommateRequests[i].sender_id === 1 || roommateRequests[i].receiver_id === 1) {
                        roommateRequests.splice(i, 1);
                      }
                    }
                  }
                },
              };
            },
          };
          return cb(trx);
        },
      };
    },
  };

  const forumDb = {
    selectFrom(table: string) {
      if (table === 'reviews') return makeSelect(reviews);
      if (table === 'posted_course_plans') return makeSelect(postedPlans);
      if (table === 'roommate_posts') return makeSelect(roommatePosts);
      if (table === 'roommate_post_comments') return makeSelect(comments);
      return makeSelect([]);
    },
    transaction() {
      return {
        async execute<T>(cb: (trx: unknown) => Promise<T>) {
          const trx = {
            selectFrom(table: string) {
              if (table === 'posted_course_plans') return makeSelect(postedPlans);
              return makeSelect([]);
            },
            deleteFrom(table: string) {
              const filters: [string, string, unknown][] = [];
              return {
                where(col: string, op: string, val: unknown) {
                  filters.push([col, op, val]);
                  return this;
                },
                async execute() {
                  const arr: Row[] =
                    table === 'reviews'
                      ? reviews
                      : table === 'posted_course_plans'
                        ? postedPlans
                        : table === 'roommate_posts'
                          ? roommatePosts
                          : comments;
                  for (let i = arr.length - 1; i >= 0; i--) {
                    const row = arr[i] as Row;
                    const matches = filters.every(([col, op, val]) => {
                      if (op === '=') return row[col] === val;
                      if (op === 'in') return Array.isArray(val) && val.includes(row[col]);
                      return false;
                    });
                    if (matches) arr.splice(i, 1);
                  }
                },
              };
            },
          };
          return cb(trx);
        },
      };
    },
  };

  // Only the query-builder calls the account export/delete routes make are implemented.
  return {
    roommateDb: roommateDb as unknown as Kysely<RoommateDatabase>,
    forumDb: forumDb as unknown as Kysely<ForumDatabase>,
    state: { roommatePrefs, savedRoommates, roommateRequests, reviews, postedPlans, roommatePosts, comments },
  };
}

test('GET /api/users/me/export enforces auth, isolates user data, and strips secrets', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'user1@charlotte.edu',
        password_hash: 'hash-1',
        google_id: 'sub-1',
        s3_object_key: 'profile-pictures/1/a.jpg',
        pending_s3_object_key: null,
        display_name: 'User One',
        upload_status: 'UPLOADED',
        created_at: new Date(),
      },
    ],
    [
      2,
      {
        user_id: 2,
        university_id: 1,
        email: 'user2@charlotte.edu',
        display_name: 'User Two',
      },
    ],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1, major: 'CS' }]]);
  const { roommateDb, forumDb } = createMockRelatedDbs();
  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
  });

  try {
    const unauth = await fetch(`${baseUrl}/api/users/me/export`);
    assert.equal(unauth.status, 401);

    const res = await fetch(`${baseUrl}/api/users/me/export`, {
      headers: { Authorization: 'Bearer user-1' },
    });
    assert.equal(res.status, 200);
    const data = await res.json();

    assert.equal(data.account.user_id, 1);
    assert.equal(data.account.email, 'user1@charlotte.edu');
    assert.equal('password_hash' in data.account, false);
    assert.equal('google_id' in data.account, false);
    assert.equal('s3_object_key' in data.account, false);
    assert.equal(data.profile.major, 'CS');
    assert.equal(data.roommates.preference.user_id, 1);
    assert.deepEqual(data.roommates.saved_roommate_ids, [2]);
    assert.equal(data.roommates.requests.outgoing.length, 1);
    assert.equal(data.forum.reviews.length, 1);
    assert.equal(data.forum.reviews[0].user_id, 1);
  } finally {
    await close();
  }
});

test('DELETE /api/users/me requires auth and confirmation, cleans S3 + all DBs, and aborts safely on S3 failure', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'user1@charlotte.edu',
        display_name: 'User One',
        s3_object_key: 'profile-pictures/1/a.jpg',
        pending_s3_object_key: 'profile-pictures/1/b.jpg',
        upload_status: 'UPLOADING',
      },
    ],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1, major: 'CS' }]]);
  const { roommateDb, forumDb, state } = createMockRelatedDbs();

  // 1. Failing S3 delete aborts before any DB rows are removed
  let failS3 = true;
  const deletedS3Keys: string[] = [];
  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
    isS3ConfiguredFn: () => true,
    deleteS3Object: async (key: string) => {
      if (failS3) throw new Error('S3 outage');
      deletedS3Keys.push(key);
    },
  });

  try {
    // Unauthenticated -> 401
    let res = await fetch(`${baseUrl}/api/users/me`, { method: 'DELETE' });
    assert.equal(res.status, 401);

    // Missing confirmation -> 400
    res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'NOPE' }),
    });
    assert.equal(res.status, 400);

    // S3 failure -> 502 and DB records remain intact
    res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 502);
    assert.equal(users.has(1), true);
    assert.equal(state.roommatePrefs.has(1), true);
    assert.equal(state.reviews.some((r) => r.user_id === 1), true);

    // 2. Retry when S3 is healthy -> 200, S3 + all DBs cleaned, cookie cleared
    failS3 = false;
    res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 200);
    assert.deepEqual(deletedS3Keys.sort(), [
      'profile-pictures/1/a.jpg',
      'profile-pictures/1/b.jpg',
    ]);
    assert.equal(users.has(1), false);
    assert.equal(profiles.has(1), false);
    assert.equal(state.roommatePrefs.has(1), false);
    assert.equal(state.roommateRequests.some((r) => r.sender_id === 1), false);
    assert.equal(state.reviews.some((r) => r.user_id === 1), false);
    assert.match(res.headers.get('set-cookie') || '', /universe_session=;/);
  } finally {
    await close();
  }
});

test('DELETE /api/users/me returns 503 when S3 or a related database is unavailable', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'user1@charlotte.edu',
        display_name: 'User One',
        s3_object_key: 'profile-pictures/1/a.jpg',
        pending_s3_object_key: null,
        upload_status: 'UPLOADED',
      },
    ],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1 }]]);
  const { roommateDb, forumDb } = createMockRelatedDbs();

  // 1. Missing related DB (forumDb: null) -> 503, user untouched
  const missingDbServer = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb: null,
    isS3ConfiguredFn: () => true,
    deleteS3Object: async () => {},
  });
  try {
    const res = await fetch(`${missingDbServer.baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 503);
    assert.equal(users.has(1), true);
  } finally {
    await missingDbServer.close();
  }

  // 2. S3 unconfigured when user has S3 object -> 503, user untouched
  const missingS3Server = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
    isS3ConfiguredFn: () => false,
    deleteS3Object: null,
  });
  try {
    const res = await fetch(`${missingS3Server.baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 503);
    assert.equal(users.has(1), true);
  } finally {
    await missingS3Server.close();
  }
});

test('DELETE /api/users/me preserves user for idempotent retry after partial DB failure', async () => {
  const users = new Map([
    [
      1,
      {
        user_id: 1,
        university_id: 1,
        email: 'user1@charlotte.edu',
        display_name: 'User One',
        s3_object_key: 'profile-pictures/1/a.jpg',
        pending_s3_object_key: null,
        upload_status: 'UPLOADED',
      },
    ],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1 }]]);
  const { roommateDb, forumDb, state } = createMockRelatedDbs();

  let failForum = true;
  const origForumTx = forumDb.transaction.bind(forumDb);
  type ForumTxCallback = Parameters<ReturnType<typeof origForumTx>['execute']>[0];
  Object.assign(forumDb, {
    transaction: () => ({
      async execute(cb: ForumTxCallback) {
        if (failForum) throw new Error('Forum DB timeout');
        return origForumTx().execute(cb);
      },
    }),
  });

  let s3DeleteCalls = 0;
  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
    isS3ConfiguredFn: () => true,
    deleteS3Object: async () => {
      s3DeleteCalls += 1;
    },
  });

  try {
    // First attempt: S3 & roommateDb succeed, forumDb fails -> 500, user row & cookie preserved
    let res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 500);
    assert.equal(users.has(1), true);
    assert.equal(state.roommatePrefs.has(1), false);
    assert.equal(state.reviews.some((r) => r.user_id === 1), true);
    assert.equal(res.headers.get('set-cookie'), null);

    // Retry after forumDb recovers: succeeds idempotently -> 200
    failForum = false;
    res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 200);
    assert.equal(s3DeleteCalls, 2);
    assert.equal(users.has(1), false);
    assert.equal(state.reviews.some((r) => r.user_id === 1), false);
    assert.match(res.headers.get('set-cookie') || '', /universe_session=;/);
  } finally {
    await close();
  }
});

test('GET /api/users/me/export returns 503 when roommateDb or forumDb is unavailable', async () => {
  const users = new Map([
    [1, { user_id: 1, university_id: 1, email: 'user1@charlotte.edu', display_name: 'User One' }],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1 }]]);
  const { roommateDb, forumDb } = createMockRelatedDbs();

  const noRoommate = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb: null,
    forumDb,
  });
  try {
    const res = await fetch(`${noRoommate.baseUrl}/api/users/me/export`, {
      headers: { Authorization: 'Bearer user-1' },
    });
    assert.equal(res.status, 503);
  } finally {
    await noRoommate.close();
  }

  const noForum = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb: null,
  });
  try {
    const res = await fetch(`${noForum.baseUrl}/api/users/me/export`, {
      headers: { Authorization: 'Bearer user-1' },
    });
    assert.equal(res.status, 503);
  } finally {
    await noForum.close();
  }
});

test('GET /api/users/me/export returns 503 when roommateDb or forumDb is unavailable even with allowMemoryFallback=true', async () => {
  const users = new Map([
    [1, { user_id: 1, university_id: 1, email: 'user1@charlotte.edu', display_name: 'User One' }],
  ]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1 }]]);
  const { roommateDb, forumDb } = createMockRelatedDbs();

  const cases = [
    { userDb: createMockUserDb({ users, profiles }), roommateDb: null, forumDb },
    { userDb: createMockUserDb({ users, profiles }), roommateDb, forumDb: null },
    { userDb: null, roommateDb: null, forumDb: null },
  ];

  for (const deps of cases) {
    const srv = await startTestServer(deps.userDb, {
      roommateDb: deps.roommateDb,
      forumDb: deps.forumDb,
      allowMemoryFallback: true,
    });
    try {
      const res = await fetch(`${srv.baseUrl}/api/users/me/export`, {
        headers: { Authorization: 'Bearer user-1' },
      });
      assert.equal(res.status, 503);
    } finally {
      await srv.close();
    }
  }
});

test('DELETE /api/users/me deletes reviews on deleted user course plans without touching unrelated reviews', async () => {
  const users = new Map([
    [1, { user_id: 1, university_id: 1, email: 'user1@charlotte.edu', display_name: 'User One' }],
    [2, { user_id: 2, university_id: 1, email: 'user2@charlotte.edu', display_name: 'User Two' }],
  ]);
  const profiles = new Map([
    [1, { profile_id: 10, user_id: 1 }],
    [2, { profile_id: 20, user_id: 2 }],
  ]);
  const { roommateDb, forumDb, state } = createMockRelatedDbs();
  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
  });

  try {
    const res = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(res.status, 200);

    // User 1's own review (1) and User 2's review on User 1's course plan (3) are both deleted
    assert.equal(state.reviews.some((r) => r.review_id === 1), false);
    assert.equal(state.reviews.some((r) => r.review_id === 3), false);
    // Unrelated reviews (2 on map_tack, 4 on User 2's course plan 99) and User 2 remain intact
    assert.equal(state.reviews.some((r) => r.review_id === 2), true);
    assert.equal(state.reviews.some((r) => r.review_id === 4), true);
    assert.equal(state.postedPlans.some((p) => p.plan_id === 99), true);
    assert.equal(users.has(2), true);
  } finally {
    await close();
  }
});

test('export includes and account deletion removes saved course plan entries', async () => {
  const users = new Map([[1, { user_id: 1, university_id: 1, email: 'user1@charlotte.edu', display_name: 'User One' }]]);
  const profiles = new Map([[1, { profile_id: 10, user_id: 1 }]]);
  const { roommateDb, forumDb } = createMockRelatedDbs();
  const entries = [{ entry_id: 1, user_id: 1, course_id: 'u1' }, { entry_id: 2, user_id: 2, course_id: 'u2' }];
  type EntryQuery = {
    uid?: unknown;
    selectAll(): EntryQuery;
    where(_c: string, _o: string, v: unknown): EntryQuery;
    orderBy(): EntryQuery;
    execute(): Promise<unknown>;
  };
  const coursePlanDb = {
    selectFrom() {
      const q: EntryQuery = {
        selectAll: () => q,
        where: (_c, _o, v) => ((q.uid = v), q),
        orderBy: () => q,
        execute: async () => entries.filter((e) => e.user_id === q.uid),
      };
      return q;
    },
    deleteFrom() {
      const q: Pick<EntryQuery, 'uid' | 'where' | 'execute'> = {
        where: (_c, _o, v) => ((q.uid = v), q) as EntryQuery,
        execute: async () => {
          for (let i = entries.length - 1; i >= 0; i--) if (entries[i].user_id === q.uid) entries.splice(i, 1);
        },
      };
      return q;
    },
  };
  const { baseUrl, close } = await startTestServer(createMockUserDb({ users, profiles }), {
    roommateDb,
    forumDb,
    coursePlanDb: coursePlanDb as unknown as Kysely<CoursePlanDatabase>,
  });
  try {
    const headers = { Authorization: 'Bearer user-1', 'Content-Type': 'application/json' };
    const exp = await fetch(`${baseUrl}/api/users/me/export`, { headers });
    assert.equal(exp.status, 200);
    assert.deepEqual((await exp.json()).course_plan.map((e: { entry_id: number }) => e.entry_id), [1]);

    const del = await fetch(`${baseUrl}/api/users/me`, {
      method: 'DELETE',
      headers,
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    assert.equal(del.status, 200);
    assert.deepEqual(entries.map((e) => e.user_id), [2]);
  } finally {
    await close();
  }
});
