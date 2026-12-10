/**
 * server/reviews.test.ts
 *
 * STORY-20: the consolidated reviews router serves every target type, accepts
 * camelCase and snake_case target fields, returns reviewerName on GET/POST/PUT,
 * and the /api/map-reviews alias is restricted to target_type 'map_tack'.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Kysely } from 'kysely';
import { createReviewsRouter } from './routes/reviews.ts';
import type { MemoryCoursePlan } from './routes/reviewStore.ts';
import type { ForumDatabase } from '../src/database/forumDB.ts';
import type { UserDatabase } from '../src/database/userDB.ts';

/** The review fields these tests read from JSON responses. */
interface ReviewJson {
  comment: string;
  reviewerName?: string;
  user_id?: number | null;
  is_own?: boolean;
}

/** Fills the fields an in-memory posted plan needs; tests pass only what they check. */
function memPlan(fields: Pick<MemoryCoursePlan, 'plan_id' | 'user_id' | 'is_public' | 'title'>): MemoryCoursePlan {
  const now = new Date().toISOString();
  return { description: null, major_id: null, plan_data: [], created_at: now, updated_at: now, ...fields };
}

function closeServer(server: Server) {
  return new Promise<void>((resolve) => server.close(() => resolve()));
}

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

// Fake userDb whose getDisplayNamesByIds returns a name for user 1.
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
        return [{ user_id: 1, display_name: 'Ada Lovelace' }];
      },
    };
  },
} as unknown as Kysely<UserDatabase>;

// Sets req.user for the viewer when a bearer token is present, else continues.
function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  const match = token.match(/^user-(\d+)$/);
  if (match) req.user = { userId: Number(match[1]) };
  next();
}

async function startTestServer() {
  const app = express();
  app.use(express.json());
  const deps = { forumDb: null, userDb: fakeUserDb, authenticateToken: createAuthMiddleware(), optionalAuth };
  app.use('/api/reviews', createReviewsRouter(deps));
  app.use('/api/map-reviews', createReviewsRouter({ ...deps, mapTackOnly: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => closeServer(server),
  };
}

const auth = (userId: number) => ({ Authorization: `Bearer user-${userId}`, 'Content-Type': 'application/json' });

test('POST /api/reviews accepts snake_case and returns reviewerName', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'Great course' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.review.target_type, 'course');
    assert.equal(body.review.reviewerName, 'Ada Lovelace');
  } finally {
    await close();
  }
});

test('POST /api/reviews accepts camelCase target fields for any target type', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ targetType: 'major', targetId: 'm-cs-bs', rating: 4, comment: 'Solid' }),
    });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.equal(body.review.target_type, 'major');
    assert.equal(body.review.target_id, 'm-cs-bs');
  } finally {
    await close();
  }
});

test('GET /api/reviews returns reviews with reviewerName and a summary', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'minor', target_id: 'min-se', rating: 3, comment: 'ok' }),
    });
    const res = await fetch(`${baseUrl}/api/reviews?target_type=minor&target_id=min-se`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.total, 1);
    assert.equal(body.reviews[0].reviewerName, 'Ada Lovelace');
    assert.equal(body.summary.count, 1);
    assert.equal(body.summary.avg_rating, 3);
  } finally {
    await close();
  }
});

test('PUT /api/reviews/:id returns the updated review with reviewerName', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await (
      await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify({ target_type: 'course', target_id: 'c-129', rating: 2, comment: 'meh' }),
      })
    ).json();
    const id = created.review.review_id;
    const res = await fetch(`${baseUrl}/api/reviews/${id}`, {
      method: 'PUT',
      headers: auth(1),
      body: JSON.stringify({ rating: 5, comment: 'changed my mind' }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.review.rating, 5);
    assert.equal(body.review.reviewerName, 'Ada Lovelace');
  } finally {
    await close();
  }
});

test('PUT /api/reviews/:id clears the headline when title is null', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await (
      await fetch(`${baseUrl}/api/reviews`, {
        method: 'POST',
        headers: auth(1),
        body: JSON.stringify({
          target_type: 'course',
          target_id: 'c-777',
          rating: 4,
          title: 'Old headline',
          comment: 'ok',
        }),
      })
    ).json();
    assert.equal(created.review.title, 'Old headline');

    const res = await fetch(`${baseUrl}/api/reviews/${created.review.review_id}`, {
      method: 'PUT',
      headers: auth(1),
      body: JSON.stringify({ title: null }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.review.title, null, 'null title should clear the headline');
  } finally {
    await close();
  }
});

test('/api/map-reviews accepts map_tack but rejects other target types', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const ok = await fetch(`${baseUrl}/api/map-reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'map_tack', target_id: 'spot-1', rating: 5, comment: 'nice view' }),
    });
    assert.equal(ok.status, 201);

    const rejected = await fetch(`${baseUrl}/api/map-reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'nope' }),
    });
    assert.equal(rejected.status, 400);

    const badRead = await fetch(`${baseUrl}/api/map-reviews?target_type=course&target_id=c-101`);
    assert.equal(badRead.status, 400);
  } finally {
    await close();
  }
});

test('a review written via /api/reviews shares the store with /api/map-reviews', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'map_tack', target_id: 'shared-spot', rating: 4, comment: 'shared' }),
    });
    const res = await fetch(`${baseUrl}/api/map-reviews?target_type=map_tack&target_id=shared-spot`);
    const body = await res.json();
    assert.equal(body.total, 1);
    assert.equal(body.reviews[0].comment, 'shared');
  } finally {
    await close();
  }
});

test('POST /api/reviews requires auth and valid fields', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const noAuth = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target_type: 'course', target_id: 'c-101', rating: 5, comment: 'x' }),
    });
    assert.equal(noAuth.status, 401);

    const badType = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'nope', target_id: 'x', rating: 5, comment: 'x' }),
    });
    assert.equal(badType.status, 400);

    const badRating = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'x', rating: 9, comment: 'x' }),
    });
    assert.equal(badRating.status, 400);
  } finally {
    await close();
  }
});

test('anonymous reviews hide identity but keep is_own for the author', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({
        target_type: 'course',
        target_id: 'c-anon-1',
        rating: 5,
        comment: 'Posting anonymously',
        is_anonymous: true,
      }),
    });
    assert.equal(created.status, 201);
    const { review } = await created.json();
    assert.equal(review.reviewerName, 'Student');
    assert.equal(review.user_id, null, 'anonymous review hides user_id');
    assert.equal(review.is_own, true, 'author still recognizes their own review');

    // A different viewer sees no owner identity and is_own = false.
    const otherView = await fetch(`${baseUrl}/api/reviews?target_type=course&target_id=c-anon-1`, {
      headers: auth(2),
    });
    const otherBody = await otherView.json();
    const theirs = otherBody.reviews.find((r: ReviewJson) => r.comment === 'Posting anonymously');
    assert.equal(theirs.reviewerName, 'Student');
    assert.equal(theirs.user_id, null);
    assert.equal(theirs.is_own, false);

    // The author viewing the list still sees is_own = true.
    const ownView = await fetch(`${baseUrl}/api/reviews?target_type=course&target_id=c-anon-1`, {
      headers: auth(1),
    });
    const ownBody = await ownView.json();
    assert.equal(ownBody.reviews.find((r: ReviewJson) => r.comment === 'Posting anonymously').is_own, true);
  } finally {
    await close();
  }
});

test('non-anonymous reviews still expose the reviewer name', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    const created = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course', target_id: 'c-named-1', rating: 4, comment: 'Named' }),
    });
    const { review } = await created.json();
    assert.equal(review.reviewerName, 'Ada Lovelace');
    assert.equal(review.user_id, 1);
    assert.equal(review.is_own, true);
  } finally {
    await close();
  }
});

test('course_plan reviews reject nonexistent or non-owner private plans when forumDb is configured', async () => {
  const plans = [
    { plan_id: 10, user_id: 1, title: 'Public Plan', is_public: true },
    { plan_id: 11, user_id: 1, title: 'Private Plan', is_public: false },
  ];
  type Row = Record<string, unknown>;
  const reviews: Row[] = [];
  let seq = 1;
  const mockForumDb = {
    fn: { countAll: () => ({ as: () => ({}) }), avg: () => ({ as: () => ({}) }) },
    selectFrom(table: string) {
      const filters: [string, unknown][] = [];
      let aggregate = false;
      const q = {
        selectAll: () => q,
        select(arg: unknown) {
          if (typeof arg === 'function' || Array.isArray(arg) || (arg && typeof arg === 'object')) {
            aggregate = true;
          }
          return q;
        },
        where(col: string, _op: string, val: unknown) {
          filters.push([col, val]);
          return q;
        },
        orderBy: () => q,
        limit: () => q,
        offset: () => q,
        async execute() {
          const rows: Row[] = table === 'posted_course_plans' ? plans : reviews;
          return rows.filter((r) => filters.every(([c, v]) => r[c] === v));
        },
        async executeTakeFirst(): Promise<Row | undefined> {
          return (await q.execute())[0];
        },
        async executeTakeFirstOrThrow() {
          const rows = await q.execute();
          if (aggregate) return { avg_rating: null, count: rows.length };
          return rows[0];
        },
      };
      return q;
    },
    insertInto() {
      return {
        values(row: Row) {
          const created = { ...row, review_id: seq++, created_at: new Date(), updated_at: new Date() };
          reviews.push(created);
          return { returningAll: () => ({ executeTakeFirstOrThrow: async () => created }) };
        },
      };
    },
  } as unknown as Kysely<ForumDatabase>;

  const app = express();
  app.use(express.json());
  app.use('/api/reviews', createReviewsRouter({
    forumDb: mockForumDb,
    userDb: fakeUserDb,
    authenticateToken: createAuthMiddleware(),
    optionalAuth,
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const missing = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(2),
      body: JSON.stringify({ target_type: 'course_plan', target_id: '999', rating: 5, comment: 'Ghost' }),
    });
    assert.equal(missing.status, 404);

    const privPost = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(2),
      body: JSON.stringify({ target_type: 'course_plan', target_id: '11', rating: 5, comment: 'Snooping' }),
    });
    assert.equal(privPost.status, 404);

    const privGet = await fetch(`${baseUrl}/api/reviews?target_type=course_plan&target_id=11`, {
      headers: auth(2),
    });
    assert.equal(privGet.status, 404);

    const privSummary = await fetch(`${baseUrl}/api/reviews/summary?target_type=course_plan&target_id=11`, {
      headers: auth(2),
    });
    assert.equal(privSummary.status, 404);

    const ownerPrivSummary = await fetch(`${baseUrl}/api/reviews/summary?target_type=course_plan&target_id=11`, {
      headers: auth(1),
    });
    assert.equal(ownerPrivSummary.status, 200);

    const selfPost = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(1),
      body: JSON.stringify({ target_type: 'course_plan', target_id: '10', rating: 5, comment: 'Self rate' }),
    });
    assert.equal(selfPost.status, 403);

    const pubPost = await fetch(`${baseUrl}/api/reviews`, {
      method: 'POST',
      headers: auth(2),
      body: JSON.stringify({ target_type: 'course_plan', target_id: '10', rating: 5, comment: 'Solid plan' }),
    });
    assert.equal(pubPost.status, 201);
  } finally {
    await closeServer(server);
  }
});

test('in-memory course_plan reviews enforce private visibility across GET, GET /summary, and POST and block self-reviews', async () => {
  const { inMemoryCoursePlans } = await import('./routes/reviewStore.ts');
  inMemoryCoursePlans.push(
    memPlan({ plan_id: 910, user_id: 1, is_public: true, title: 'Mem Public' }),
    memPlan({ plan_id: 911, user_id: 1, is_public: false, title: 'Mem Private' })
  );
  const { baseUrl, close } = await startTestServer();
  try {
    // Non-owner cannot list, summarize, or post to private plan 911
    assert.equal(
      (await fetch(`${baseUrl}/api/reviews?target_type=course_plan&target_id=911`, { headers: auth(2) })).status,
      404
    );
    assert.equal(
      (await fetch(`${baseUrl}/api/reviews/summary?target_type=course_plan&target_id=911`, { headers: auth(2) })).status,
      404
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reviews`, {
          method: 'POST',
          headers: auth(2),
          body: JSON.stringify({ target_type: 'course_plan', target_id: '911', rating: 5, comment: 'Secret' }),
        })
      ).status,
      404
    );
    // Owner can view summary & list of own private plan
    assert.equal(
      (await fetch(`${baseUrl}/api/reviews/summary?target_type=course_plan&target_id=911`, { headers: auth(1) })).status,
      200
    );
    // Owner cannot review own public or private plan (403)
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reviews`, {
          method: 'POST',
          headers: auth(1),
          body: JSON.stringify({ target_type: 'course_plan', target_id: '910', rating: 5, comment: 'Self' }),
        })
      ).status,
      403
    );
    // Another user can review public plan 910
    assert.equal(
      (
        await fetch(`${baseUrl}/api/reviews`, {
          method: 'POST',
          headers: auth(2),
          body: JSON.stringify({ target_type: 'course_plan', target_id: '910', rating: 5, comment: 'Helpful!' }),
        })
      ).status,
      201
    );
  } finally {
    inMemoryCoursePlans.length = 0;
    await close();
  }
});
