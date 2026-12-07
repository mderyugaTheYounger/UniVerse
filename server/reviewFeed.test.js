/**
 * server/reviewFeed.test.js
 *
 * Tests for GET /api/reviews/recent (server/routes/reviewFeed.js): the
 * read-only review feed behind the Forum page.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createReviewFeedRouter } from './routes/reviewFeed.js';

async function startTestServer({ forumDb = null, inMemoryReviews = [], allowMemoryFallback = true } = {}) {
  const app = express();
  app.use(
    createReviewFeedRouter({
      forumDb,
      inMemoryReviews,
      enrichReviews: async (reviews) => reviews.map((r) => ({ ...r, reviewerName: 'Test Student' })),
      allowMemoryFallback,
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

/** Minimal Kysely mock for getRecentReviews, recording the query it received. */
function createMockReviewDb(reviews) {
  const captures = {};
  return {
    captures,
    fn: { countAll: () => ({ as: () => ({}) }) },
    selectFrom(table) {
      const state = { filters: [], limit: undefined, offset: undefined, aggregate: false };
      const rows = () =>
        reviews.filter((row) =>
          state.filters.every(([column, op, value]) =>
            op === 'in' ? value.includes(row[column]) : row[column] === value
          )
        );
      const q = {
        selectAll: () => q,
        select(arg) {
          if (arg !== null && typeof arg === 'object') state.aggregate = true;
          return q;
        },
        where(column, op, value) {
          state.filters.push([column, op, value]);
          return q;
        },
        orderBy: () => q,
        limit: (n) => ((state.limit = n), q),
        offset: (n) => ((state.offset = n), q),
        async execute() {
          captures[table] = {
            limit: state.limit,
            offset: state.offset,
            types: state.filters.find(([, op]) => op === 'in')?.[2],
          };
          const all = rows();
          const start = state.offset ?? 0;
          return all.slice(start, start + (state.limit ?? all.length));
        },
        async executeTakeFirstOrThrow() {
          if (state.aggregate) return { count: rows().length };
          return rows()[0];
        },
      };
      return q;
    },
  };
}

const review = (id, target_type, target_id, created_at) => ({
  review_id: id,
  user_id: 1,
  target_type,
  target_id,
  rating: 4,
  title: null,
  comment: `comment ${id}`,
  created_at,
});

test('rejects unknown target types with 400', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    for (const type of ['course_plan', 'bogus', 'course,plan']) {
      const res = await fetch(`${baseUrl}/api/reviews/recent?type=${encodeURIComponent(type)}`);
      assert.equal(res.status, 400, `type=${type} should be rejected`);
    }
  } finally {
    await close();
  }
});

test('returns 503 when no database is configured and fallback is off', async () => {
  const { baseUrl, close } = await startTestServer({ allowMemoryFallback: false });
  try {
    assert.equal((await fetch(`${baseUrl}/api/reviews/recent`)).status, 503);
  } finally {
    await close();
  }
});

test('queries only public target types and clamps pagination', async () => {
  const forumDb = createMockReviewDb([
    review(1, 'course', 'c-101', '2026-01-03T00:00:00Z'),
    review(2, 'course_plan', '7', '2026-01-04T00:00:00Z'),
    review(3, 'map_tack', 'h-gold-1', '2026-01-05T00:00:00Z'),
  ]);
  const { baseUrl, close } = await startTestServer({ forumDb, allowMemoryFallback: false });
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?limit=999&offset=-5`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.deepEqual(
      forumDb.captures.reviews.types.sort(),
      ['course', 'major', 'map_tack', 'minor']
    );
    assert.equal(forumDb.captures.reviews.limit, 100);
    assert.equal(forumDb.captures.reviews.offset, 0);

    assert.equal(body.total, 2);
    assert.deepEqual(body.reviews.map((r) => r.target_type).sort(), ['course', 'map_tack']);
    assert.equal(body.reviews.every((r) => r.reviewerName === 'Test Student'), true);
  } finally {
    await close();
  }
});

test('filters to the requested target types', async () => {
  const forumDb = createMockReviewDb([
    review(1, 'course', 'c-101', '2026-01-03T00:00:00Z'),
    review(2, 'major', 'm-cs-bs', '2026-01-04T00:00:00Z'),
    review(3, 'minor', 'min-se', '2026-01-05T00:00:00Z'),
    review(4, 'map_tack', 'h-gold-1', '2026-01-06T00:00:00Z'),
  ]);
  const { baseUrl, close } = await startTestServer({ forumDb, allowMemoryFallback: false });
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?type=major,minor`);
    const body = await res.json();
    assert.deepEqual(body.reviews.map((r) => r.target_type).sort(), ['major', 'minor']);
    assert.equal(body.total, 2);
  } finally {
    await close();
  }
});

test('in-memory fallback returns newest first and paginates', async () => {
  const inMemoryReviews = [
    review(1, 'course', 'c-101', '2026-01-01T00:00:00Z'),
    review(2, 'course', 'c-102', '2026-01-03T00:00:00Z'),
    review(3, 'course', 'c-103', '2026-01-02T00:00:00Z'),
    review(4, 'course_plan', '9', '2026-01-09T00:00:00Z'),
  ];
  const { baseUrl, close } = await startTestServer({ inMemoryReviews });
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?type=course&limit=2&offset=0`);
    const body = await res.json();

    assert.equal(body.total, 3, 'course_plan reviews are never counted');
    assert.deepEqual(body.reviews.map((r) => r.review_id), [2, 3]);

    const next = await (await fetch(`${baseUrl}/api/reviews/recent?type=course&limit=2&offset=2`)).json();
    assert.deepEqual(next.reviews.map((r) => r.review_id), [1]);
  } finally {
    await close();
  }
});
