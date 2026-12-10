/**
 * server/reviewFeed.test.ts
 *
 * Tests for GET /api/reviews/recent (server/routes/reviews.ts): the read-only
 * review feed behind the Forum page.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Request, Response } from 'express';
import type { Kysely } from 'kysely';
import { createReviewsRouter } from './routes/reviews.ts';
import { inMemoryReviews } from './routes/reviewStore.ts';
import type { MemoryReview } from './routes/reviewStore.ts';
import type { ForumDatabase, ReviewTargetType } from '../src/database/forumDB.ts';

const noAuth = (_req: Request, res: Response) => res.status(401).json({ error: 'Authentication required.' });

const PLACES = [
  { id: 'h-gold-1', category: 'housing' },
  { id: 'f-taco-1', category: 'food' },
  { id: 'hub-union', category: 'hub' },
];

type LoadMapPlaces = (() => Promise<{ id: string; category: string }[]>) | null;

type ReviewRow = MemoryReview;

type Filter = [column: string, op: string, value: unknown];

interface QueryCapture {
  limit?: number;
  offset?: number;
  types?: string[];
  targetIds?: string[];
}

/** The mock stands in for a Kysely instance and exposes what it was asked. */
type MockReviewDb = Kysely<ForumDatabase> & { captures: Record<string, QueryCapture> };

async function startTestServer(
  { forumDb = null, loadMapPlaces = async () => PLACES }: { forumDb?: MockReviewDb | null; loadMapPlaces?: LoadMapPlaces } = {},
) {
  const app = express();
  const deps = { forumDb, userDb: null, authenticateToken: noAuth, loadMapPlaces };
  app.use('/api/reviews', createReviewsRouter(deps));
  app.use('/api/map-reviews', createReviewsRouter({ ...deps, mapTackOnly: true }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Minimal Kysely mock for getRecentReviews, recording the query it received. */
function createMockReviewDb(reviews: ReviewRow[]): MockReviewDb {
  const captures: Record<string, QueryCapture> = {};
  const mock = {
    captures,
    fn: { countAll: () => ({ as: () => ({}) }) },
    selectFrom(table: string) {
      const filters: Filter[] = [];
      let limit: number | undefined;
      let offset: number | undefined;
      let aggregate = false;
      const rows = () =>
        reviews.filter((row) =>
          filters.every(([column, op, value]) =>
            op === 'in'
              ? (value as unknown[]).includes(row[column as keyof ReviewRow])
              : row[column as keyof ReviewRow] === value
          )
        );
      const inFilter = (column: string) =>
        filters.find(([c, op]) => c === column && op === 'in')?.[2] as string[] | undefined;
      const q = {
        selectAll: () => q,
        select(arg: unknown) {
          if (arg !== null && typeof arg === 'object') aggregate = true;
          return q;
        },
        where(column: string, op: string, value: unknown) {
          filters.push([column, op, value]);
          return q;
        },
        orderBy: () => q,
        limit: (n: number) => ((limit = n), q),
        offset: (n: number) => ((offset = n), q),
        async execute() {
          captures[table] = {
            limit,
            offset,
            types: inFilter('target_type'),
            targetIds: inFilter('target_id'),
          };
          const all = rows();
          const start = offset ?? 0;
          return all.slice(start, start + (limit ?? all.length));
        },
        async executeTakeFirstOrThrow() {
          if (aggregate) return { count: rows().length };
          return rows()[0];
        },
      };
      return q;
    },
  };
  return mock as unknown as MockReviewDb;
}

const review = (id: number, target_type: ReviewTargetType, target_id: string, created_at: string): ReviewRow => ({
  review_id: id,
  user_id: 1,
  target_type,
  target_id,
  rating: 4,
  title: null,
  comment: `comment ${id}`,
  is_anonymous: false,
  created_at,
  updated_at: created_at,
});

function setMemoryReviews(rows: ReviewRow[]) {
  inMemoryReviews.splice(0, inMemoryReviews.length, ...rows);
}

test('rejects unknown target types with 400', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    for (const type of ['course_plan', 'bogus', 'course,plan', ',']) {
      const res = await fetch(`${baseUrl}/api/reviews/recent?type=${encodeURIComponent(type)}`);
      assert.equal(res.status, 400, `type=${type} should be rejected`);
    }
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
  const { baseUrl, close } = await startTestServer({ forumDb });
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?limit=999&offset=-5`);
    assert.equal(res.status, 200);
    const body = await res.json();

    assert.deepEqual([...(forumDb.captures.reviews.types ?? [])].sort(), ['course', 'major', 'map_tack', 'minor']);
    assert.equal(forumDb.captures.reviews.limit, 100);
    assert.equal(forumDb.captures.reviews.offset, 0);
    assert.equal(forumDb.captures.reviews.targetIds, undefined);

    assert.equal(body.total, 2);
    assert.deepEqual(body.reviews.map((r: ReviewRow) => r.target_type).sort(), ['course', 'map_tack']);
    assert.equal(body.reviews.every((r: ReviewRow & { reviewerName?: string }) => r.reviewerName === 'Student'), true);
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
  const { baseUrl, close } = await startTestServer({ forumDb });
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?type=major,minor`);
    const body = await res.json();
    assert.deepEqual(body.reviews.map((r: ReviewRow) => r.target_type).sort(), ['major', 'minor']);
    assert.equal(body.total, 2);
  } finally {
    await close();
  }
});

test('place=housing|food splits map_tack reviews by place category', async () => {
  const forumDb = createMockReviewDb([
    review(1, 'map_tack', 'h-gold-1', '2026-01-03T00:00:00Z'),
    review(2, 'map_tack', 'f-taco-1', '2026-01-04T00:00:00Z'),
    review(3, 'map_tack', 'hub-union', '2026-01-05T00:00:00Z'),
    review(4, 'course', 'h-gold-1', '2026-01-06T00:00:00Z'),
  ]);
  const { baseUrl, close } = await startTestServer({ forumDb });
  try {
    const housing = await (await fetch(`${baseUrl}/api/reviews/recent?type=map_tack&place=housing`)).json();
    assert.deepEqual(housing.reviews.map((r: ReviewRow) => r.review_id), [1]);
    assert.equal(housing.total, 1);

    const food = await (await fetch(`${baseUrl}/api/reviews/recent?type=map_tack&place=food`)).json();
    assert.deepEqual(food.reviews.map((r: ReviewRow) => r.review_id).sort(), [2, 3], 'hubs count as food');
    assert.deepEqual([...(forumDb.captures.reviews.targetIds ?? [])].sort(), ['f-taco-1', 'hub-union']);
  } finally {
    await close();
  }
});

test('place is validated and only allowed with type=map_tack', async () => {
  const { baseUrl, close } = await startTestServer({ forumDb: createMockReviewDb([]) });
  try {
    assert.equal((await fetch(`${baseUrl}/api/reviews/recent?type=map_tack&place=gym`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/reviews/recent?type=course&place=food`)).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/reviews/recent?place=food`)).status, 400);
  } finally {
    await close();
  }
});

test('place returns 503 when map places cannot be loaded', async () => {
  for (const loadMapPlaces of [null, async () => { throw new Error('db down'); }]) {
    const { baseUrl, close } = await startTestServer({ forumDb: createMockReviewDb([]), loadMapPlaces });
    try {
      assert.equal((await fetch(`${baseUrl}/api/reviews/recent?type=map_tack&place=housing`)).status, 503);
    } finally {
      await close();
    }
  }
});

test('in-memory fallback returns newest first, paginates, and splits places', async () => {
  setMemoryReviews([
    review(1, 'course', 'c-101', '2026-01-01T00:00:00Z'),
    review(2, 'course', 'c-102', '2026-01-03T00:00:00Z'),
    review(3, 'course', 'c-103', '2026-01-02T00:00:00Z'),
    review(4, 'course_plan', '9', '2026-01-09T00:00:00Z'),
    review(5, 'map_tack', 'h-gold-1', '2026-01-05T00:00:00Z'),
    review(6, 'map_tack', 'f-taco-1', '2026-01-06T00:00:00Z'),
  ]);
  const { baseUrl, close } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/reviews/recent?type=course&limit=2&offset=0`);
    const body = await res.json();
    assert.equal(body.total, 3);
    assert.deepEqual(body.reviews.map((r: ReviewRow) => r.review_id), [2, 3]);

    const next = await (await fetch(`${baseUrl}/api/reviews/recent?type=course&limit=2&offset=2`)).json();
    assert.deepEqual(next.reviews.map((r: ReviewRow) => r.review_id), [1]);

    const all = await (await fetch(`${baseUrl}/api/reviews/recent`)).json();
    assert.equal(all.total, 5, 'course_plan reviews are never counted');

    const housing = await (await fetch(`${baseUrl}/api/reviews/recent?type=map_tack&place=housing`)).json();
    assert.deepEqual(housing.reviews.map((r: ReviewRow) => r.review_id), [5]);
  } finally {
    setMemoryReviews([]);
    await close();
  }
});

test('the map-only alias does not expose the feed', async () => {
  const { baseUrl, close } = await startTestServer();
  try {
    assert.equal((await fetch(`${baseUrl}/api/map-reviews/recent`)).status, 404);
  } finally {
    await close();
  }
});
