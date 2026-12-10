/**
 * server/forum.test.ts
 *
 * STORY-07 / SEC-06: payload, :id, pagination, and private-plan validation on
 * the forum, posted course plan, and comment routes in server/routes/forum.ts.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { RequestHandler } from 'express';
import type { Kysely } from 'kysely';
import { createForumRouter } from './routes/forum.ts';
import type { ForumDatabase } from '../src/database/forumDB.ts';
import type { UserDatabase } from '../src/database/userDB.ts';

type Row = Record<string, unknown>;
type TableName = 'posted_course_plans' | 'roommate_posts' | 'roommate_post_comments' | 'reviews';
type FilterEntry = [col: string, op: string, val: unknown] | ((row: Row) => boolean);

/** Mock expression builder handed to where() callbacks. */
interface MockEb {
  (col: string, op: string, val: unknown): boolean;
  or: (conds: unknown[]) => boolean;
}

/** A mocked forum DB: typed as Kysely for the router, plus the captured pagination. */
type MockForumDb = Kysely<ForumDatabase> & {
  captures: Partial<Record<TableName, { limit?: number; offset?: number }>>;
};

function createAuthMiddleware(): RequestHandler {
  return (req, res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Authentication required.' });
    const match = token.match(/^user-(\d+)$/);
    if (!match) return res.status(403).json({ error: 'Invalid or expired token.' });
    req.user = { userId: Number(match[1]) };
    next();
  };
}

function createOptionalAuth(): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const match = token?.match(/^user-(\d+)$/);
    if (match) req.user = { userId: Number(match[1]) };
    next();
  };
}

async function startTestServer({
  forumDb = null,
  userDb = null,
  allowMemoryFallback = true,
}: {
  forumDb?: Kysely<ForumDatabase> | null;
  userDb?: Kysely<UserDatabase> | null;
  allowMemoryFallback?: boolean;
} = {}) {
  const app = express();
  app.use(express.json());
  app.use(
    createForumRouter({
      forumDb,
      userDb,
      authenticateToken: createAuthMiddleware(),
      optionalAuth: createOptionalAuth(),
      allowMemoryFallback,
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

const auth = (userId: number) => ({ Authorization: `Bearer user-${userId}`, 'Content-Type': 'application/json' });

/**
 * Minimal mocked Kysely handle for the forum query builders, recording the
 * limit/offset each list query was executed with.
 */
function createMockForumDb({
  plans = [],
  posts = [],
  comments = [],
  reviews = [],
}: { plans?: Row[]; posts?: Row[]; comments?: Row[]; reviews?: Row[] } = {}): MockForumDb {
  const tables: Record<TableName, Row[]> = { posted_course_plans: plans, roommate_posts: posts, roommate_post_comments: comments, reviews };
  const captures: MockForumDb['captures'] = {};
  const idKeys: Record<TableName, string> = { posted_course_plans: 'plan_id', roommate_posts: 'post_id', roommate_post_comments: 'comment_id', reviews: 'review_id' };
  let seq = 5000;

  const matches = (row: Row, filters: FilterEntry[]) =>
    filters.every((entry) => {
      if (typeof entry === 'function') return entry(row);
      const [col, op, val] = entry;
      if (op === '=') return row[col] === val;
      if (op === 'is') return row[col] === val;
      if (op === 'in') return Array.isArray(val) && val.map(String).includes(String(row[col]));
      return true;
    });

  const makeEb = (row: Row): MockEb => {
    const eb = ((col: string, op: string, val: unknown) => matches(row, [[col, op, val]])) as MockEb;
    eb.or = (conds) => conds.some(Boolean);
    return eb;
  };

  function builder(table: TableName) {
    const state: { filters: FilterEntry[]; limit?: number; offset?: number; aggregate: boolean } = {
      filters: [],
      aggregate: false,
    };
    const q = {
      selectAll: () => q,
      select(arg: unknown) {
        // countAll()/avg() aggregates arrive as objects; select('col') as strings
        if (typeof arg === 'function' || Array.isArray(arg) || (arg !== null && typeof arg === 'object')) {
          state.aggregate = true;
        }
        return q;
      },
      where(col: string | ((eb: MockEb) => boolean), op?: string, val?: unknown) {
        if (typeof col === 'string') state.filters.push([col, op ?? '=', val]);
        else if (typeof col === 'function') state.filters.push((row) => col(makeEb(row)));
        return q;
      },
      orderBy: () => q,
      groupBy: () => q,
      limit: (n: number) => ((state.limit = n), q),
      offset: (n: number) => ((state.offset = n), q),
      async execute() {
        captures[table] = { limit: state.limit, offset: state.offset };
        return tables[table].filter((r) => matches(r, state.filters));
      },
      async executeTakeFirst(): Promise<Row | undefined> {
        return (await q.execute())[0];
      },
      async executeTakeFirstOrThrow() {
        const rows = await q.execute();
        if (state.aggregate) return { avg_rating: null, count: rows.length };
        if (rows.length === 0) throw new Error(`no ${table} row`);
        return rows[0];
      },
    };
    return q;
  }

  return {
    captures,
    fn: { countAll: () => ({ as: () => ({}) }), avg: () => ({ as: () => ({}) }) },
    selectFrom: builder,
    insertInto(table: TableName) {
      return {
        values(row: Row) {
          const created = { ...row, [idKeys[table]]: seq++ };
          tables[table].push(created);
          return { returningAll: () => ({ executeTakeFirstOrThrow: async () => created }) };
        },
      };
    },
    updateTable(table: TableName) {
      const state: { patch?: Row; filter?: [string, string, unknown] } = {};
      const q = {
        set: (patch: Row) => ((state.patch = patch), q),
        where: (col: string, op: string, val: unknown) => ((state.filter = [col, op, val]), q),
        returningAll: () => q,
        async executeTakeFirst() {
          const [col, , val] = state.filter!;
          const row = tables[table].find((r) => r[col] === val);
          if (!row) return undefined;
          Object.assign(row, state.patch);
          return row;
        },
      };
      return q;
    },
    deleteFrom(table: TableName) {
      let filter: [string, string, unknown] = ['', '=', undefined];
      const q = {
        where: (col: string, op: string, val: unknown) => ((filter = [col, op, val]), q),
        returning: () => q,
        async executeTakeFirst() {
          const [col, , val] = filter;
          const idx = tables[table].findIndex((r) => r[col] === val);
          if (idx === -1) return undefined;
          tables[table].splice(idx, 1);
          return { [col]: val };
        },
      };
      return q;
    },
  } as unknown as MockForumDb;
}

const validPlan = () => [{ year: 1, semester: 'fall', courses: ['c-101'] }];

test('invalid :id params return 400 across forum routes', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const calls: [string, string, Record<string, string> | null, object | null][] = [
      ['GET', '/api/course-plans/posts/abc', null, null],
      ['DELETE', '/api/course-plans/posts/abc', auth(1), null],
      ['GET', '/api/forum/roommates/abc', null, null],
      ['PUT', '/api/forum/roommates/abc', auth(1), {}],
      ['DELETE', '/api/forum/roommates/abc', auth(1), null],
      ['POST', '/api/forum/roommates/abc/comments', auth(1), { content: 'hi' }],
      ['DELETE', '/api/forum/roommates/comments/abc', auth(1), null],
    ];
    for (const [method, path, headers, body] of calls) {
      const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers: headers ?? undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(res.status, 400, `${method} ${path} should be 400`);
    }
  } finally {
    await close();
  }
});

test('forum routes return 503 when no database is configured and fallback is off', async () => {
  const { baseUrl, close } = await startTestServer({ allowMemoryFallback: false });
  try {
    const res = await fetch(`${baseUrl}/api/forum/roommates`);
    assert.equal(res.status, 503);
  } finally {
    await close();
  }
});

test('POST /api/course-plans/posts rejects malformed payloads', async () => {
  const { baseUrl, close } = await startTestServer();
  const post = (body: object) =>
    fetch(`${baseUrl}/api/course-plans/posts`, { method: 'POST', headers: auth(1), body: JSON.stringify(body) });
  try {
    const cases = [
      { plan_data: validPlan() },
      { title: 'x'.repeat(151), plan_data: validPlan() },
      { title: 'ok', plan_data: 'nope' },
      { title: 'ok', plan_data: [{ year: -1, semester: 'fall', courses: [] }] },
      { title: 'ok', plan_data: [{ year: 1, semester: 'winter', courses: [] }] },
      { title: 'ok', plan_data: [{ year: 1, semester: 'fall', courses: Array(201).fill('c') }] },
      { title: 'ok', plan_data: [{ year: 1, semester: 'fall', courses: [''] }] },
      { title: 'ok', plan_data: [{ year: 1, semester: 'fall', courses: ['   '] }] },
      { title: 'ok', plan_data: [{ year: 1, semester: 'fall', courses: ['c'.repeat(65)] }] },
      { title: 'ok', plan_data: Array.from({ length: 51 }, () => ({ year: 1, semester: 'fall', courses: [] })) },
      { title: 'ok', plan_data: validPlan(), major_id: 'm'.repeat(65) },
      { title: 'ok', plan_data: validPlan(), is_public: 'yes' },
    ];
    for (const body of cases) {
      const res = await post(body);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body).slice(0, 80)}`);
    }
    const ok = await post({ title: 'Senior year', plan_data: validPlan() });
    assert.equal(ok.status, 201);
  } finally {
    await close();
  }
});

test('GET /api/course-plans/posts/:id hides non-public plans from non-owners', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await fetch(`${baseUrl}/api/course-plans/posts`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ title: 'Private', plan_data: validPlan(), is_public: false }),
    });
    assert.equal(created.status, 201);
    const { plan } = await created.json();

    const anon = await fetch(`${baseUrl}/api/course-plans/posts/${plan.plan_id}`);
    assert.equal(anon.status, 404);
    const other = await fetch(`${baseUrl}/api/course-plans/posts/${plan.plan_id}`, { headers: auth(2) });
    assert.equal(other.status, 404);
    const owner = await fetch(`${baseUrl}/api/course-plans/posts/${plan.plan_id}`, { headers: auth(1) });
    assert.equal(owner.status, 200);

    // Caller's own private plans appear in list for the owner & under ?mine=true, never for others
    const otherList = await (await fetch(`${baseUrl}/api/course-plans/posts`, { headers: auth(2) })).json();
    assert.ok(!otherList.plans.some((p: { plan_id: number }) => p.plan_id === plan.plan_id));
    const ownerList = await (await fetch(`${baseUrl}/api/course-plans/posts`, { headers: auth(1) })).json();
    assert.ok(ownerList.plans.some((p: { plan_id: number; is_public: boolean }) => p.plan_id === plan.plan_id && p.is_public === false));
    const mineList = await (await fetch(`${baseUrl}/api/course-plans/posts?mine=true`, { headers: auth(1) })).json();
    assert.ok(mineList.plans.some((p: { plan_id: number }) => p.plan_id === plan.plan_id));
    assert.equal((await fetch(`${baseUrl}/api/course-plans/posts?mine=true`)).status, 401);

    // Owner can delete their private plan from that list
    assert.equal(
      (await fetch(`${baseUrl}/api/course-plans/posts/${plan.plan_id}`, { method: 'DELETE', headers: auth(1) })).status,
      200
    );
  } finally {
    await close();
  }
});

test('GET /api/course-plans/posts/:id hides who wrote anonymous reviews', async () => {
  const plan = { plan_id: 7, user_id: 1, title: 'Open', plan_data: validPlan(), is_public: true };
  const review = (id: number, userId: number, isAnonymous: boolean) => ({
    review_id: id,
    user_id: userId,
    target_type: 'course_plan',
    target_id: '7',
    rating: 4,
    comment: 'ok',
    is_anonymous: isAnonymous,
    reviewerName: `User ${userId}`,
  });
  const forumDb = createMockForumDb({ plans: [plan], reviews: [review(1, 2, true), review(2, 3, false)] });
  const { baseUrl, close } = await startTestServer({ forumDb, allowMemoryFallback: false });
  try {
    const res = await fetch(`${baseUrl}/api/course-plans/posts/7`);
    assert.equal(res.status, 200);
    const { reviews } = await res.json();
    const anon = reviews.find((r: { review_id: number }) => r.review_id === 1);
    assert.equal(anon.user_id, null);
    assert.equal(anon.reviewerName, 'Student');
    const named = reviews.find((r: { review_id: number }) => r.review_id === 2);
    assert.equal(named.user_id, 3);
    assert.equal(named.reviewerName, 'User 3');
  } finally {
    await close();
  }
});

test('POST /api/forum/roommates validates enums, budget, and lengths', async () => {
  const { baseUrl, close } = await startTestServer();
  const post = (body: object) =>
    fetch(`${baseUrl}/api/forum/roommates`, { method: 'POST', headers: auth(1), body: JSON.stringify(body) });
  const base = { title: 'Looking', description: 'Quiet roommate wanted' };
  try {
    const cases = [
      { ...base, title: '' },
      { ...base, title: 'x'.repeat(201) },
      { ...base, description: '' },
      { ...base, housing_status: 'couch' },
      { ...base, sleep_schedule: 'always_awake' },
      { ...base, cleanliness: 'spotless' },
      { ...base, budget_max: 10001 },
      { ...base, budget_max: 12.5 },
      { ...base, pets_ok: 'yes' },
      { ...base, contact_info: 'c'.repeat(151) },
    ];
    for (const body of cases) {
      const res = await post(body);
      assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body).slice(0, 80)}`);
    }
    const ok = await post({ ...base, budget_max: 1200, housing_status: 'need_place', pets_ok: true });
    assert.equal(ok.status, 201);
    assert.equal((await ok.json()).post.budget_max, 1200);
  } finally {
    await close();
  }
});

test('PUT /api/forum/roommates/:id validates the fields it is given', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await fetch(`${baseUrl}/api/forum/roommates`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ title: 'Looking', description: 'Quiet roommate wanted' }),
    });
    const { post } = await created.json();
    const put = (body: object) =>
      fetch(`${baseUrl}/api/forum/roommates/${post.post_id}`, {
        method: 'PUT',
        headers: auth(1),
        body: JSON.stringify(body),
      });

    assert.equal((await put({ status: 'archived' })).status, 400);
    assert.equal((await put({ sleep_schedule: 'nocturnal' })).status, 400);
    assert.equal((await put({ budget_max: -1 })).status, 400);
    assert.equal((await put({ title: 'x'.repeat(201) })).status, 400);

    const ok = await put({ status: 'closed', cleanliness: 'neat' });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).post.status, 'closed');
  } finally {
    await close();
  }
});

test('GET /api/forum/roommates rejects bad filter values', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?status=archived`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?maxBudget=-1`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?sleepSchedule=nocturnal`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?petsOk=maybe`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?status=open&petsOk=true`)).status, 200);
  } finally {
    await close();
  }
});

test('comments validate content and keep parent_comment_id within the same post', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const makePost = async (title: string) => {
      const res = await fetch(`${baseUrl}/api/forum/roommates`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify({ title, description: 'Quiet roommate wanted' }),
      });
      return (await res.json()).post;
    };
    const postA = await makePost('A');
    const postB = await makePost('B');

    const comment = (postId: number, body: object) =>
      fetch(`${baseUrl}/api/forum/roommates/${postId}/comments`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify(body),
      });

    assert.equal((await comment(postA.post_id, { content: '' })).status, 400);
    assert.equal((await comment(postA.post_id, { content: 'x'.repeat(2001) })).status, 400);
    assert.equal((await comment(postA.post_id, { content: 'hi', parent_comment_id: 0 })).status, 400);

    const first = await comment(postA.post_id, { content: 'Anyone else looking?' });
    assert.equal(first.status, 201);
    const parent = (await first.json()).comment;

    assert.equal((await comment(postB.post_id, { content: 'reply', parent_comment_id: parent.comment_id })).status, 400);
    assert.equal((await comment(postA.post_id, { content: 'reply', parent_comment_id: parent.comment_id })).status, 201);
  } finally {
    await close();
  }
});

test('list endpoints clamp pagination before querying the database', async () => {
  const forumDb = createMockForumDb();
  const { baseUrl, close } = await startTestServer({ forumDb, allowMemoryFallback: false });
  try {
    assert.equal((await fetch(`${baseUrl}/api/course-plans/posts?limit=999&offset=-5`)).status, 200);
    assert.deepEqual(forumDb.captures.posted_course_plans, { limit: 100, offset: 0 });

    assert.equal((await fetch(`${baseUrl}/api/forum/roommates?limit=1000&offset=abc`)).status, 200);
    assert.deepEqual(forumDb.captures.roommate_posts, { limit: 100, offset: 0 });
  } finally {
    await close();
  }
});

test('posted course plans include authorName when userDb is available', async () => {
  const fakeUserDb = {
    selectFrom() {
      return {
        select() {
          return this;
        },
        where() {
          return this;
        },
        async execute() {
          return [{ user_id: 1, display_name: 'Maya Patel' }];
        },
      };
    },
  } as unknown as Kysely<UserDatabase>;
  const forumDb = createMockForumDb();
  const { baseUrl, close } = await startTestServer({ forumDb, userDb: fakeUserDb, allowMemoryFallback: false });
  try {
    const createRes = await fetch(`${baseUrl}/api/course-plans/posts`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ title: 'AI Track', plan_data: validPlan() }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.plan.authorName, 'Maya Patel');

    const listRes = await fetch(`${baseUrl}/api/course-plans/posts`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.equal(list.plans[0].authorName, 'Maya Patel');

    const detailRes = await fetch(`${baseUrl}/api/course-plans/posts/${created.plan.plan_id}`);
    assert.equal(detailRes.status, 200);
    const detail = await detailRes.json();
    assert.equal(detail.plan.authorName, 'Maya Patel');
  } finally {
    await close();
  }
});

test('POST /api/course-plans/posts serializes plan_data as JSON for jsonb storage and handles DB errors', async () => {
  const insertedRows: { table: TableName; row: Row }[] = [];
  const baseMock = createMockForumDb();
  const baseInsertInto = baseMock.insertInto.bind(baseMock) as unknown as (
    table: TableName
  ) => { values: (row: Row) => unknown };
  const serializingCheckDb = {
    ...baseMock,
    insertInto(table: TableName) {
      const inner = baseInsertInto(table);
      return {
        values(row: Row) {
          insertedRows.push({ table, row });
          return inner.values(row);
        },
      };
    },
  } as unknown as MockForumDb;

  const okSrv = await startTestServer({ forumDb: serializingCheckDb, allowMemoryFallback: false });
  try {
    const createRes = await fetch(`${okSrv.baseUrl}/api/course-plans/posts`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ title: 'Systems Track', plan_data: validPlan() }),
    });
    assert.equal(createRes.status, 201);
    assert.equal(insertedRows.length, 1);
    assert.equal(typeof insertedRows[0].row.plan_data, 'string');
    assert.deepEqual(JSON.parse(insertedRows[0].row.plan_data as string), validPlan());

    const created = await createRes.json();
    assert.deepEqual(created.plan.plan_data, validPlan());

    const listRes = await fetch(`${okSrv.baseUrl}/api/course-plans/posts`);
    assert.equal(listRes.status, 200);
    const list = await listRes.json();
    assert.deepEqual(list.plans[0].plan_data, validPlan());
  } finally {
    await okSrv.close();
  }

  const failingDb = {
    ...createMockForumDb(),
    insertInto() {
      return {
        values() {
          return {
            returningAll() {
              return {
                executeTakeFirstOrThrow: async () => {
                  throw new Error('simulated postgres failure');
                },
              };
            },
          };
        },
      };
    },
  } as unknown as MockForumDb;
  const failSrv = await startTestServer({ forumDb: failingDb, allowMemoryFallback: false });
  try {
    const failRes = await fetch(`${failSrv.baseUrl}/api/course-plans/posts`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ title: 'Broken DB Plan', plan_data: validPlan() }),
    });
    assert.equal(failRes.status, 500);
    const body = await failRes.json();
    assert.equal(body.error, 'Failed to publish course plan.');
  } finally {
    await failSrv.close();
  }
});
