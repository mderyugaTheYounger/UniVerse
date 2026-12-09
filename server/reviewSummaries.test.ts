// getReviewSummaries: one grouped query for many targets (STORY-21 AC2).
import test from 'node:test';
import assert from 'node:assert/strict';
import type { Kysely } from 'kysely';
import { getReviewSummaries } from '../src/database/forumDB.ts';
import type { ForumDatabase } from '../src/database/forumDB.ts';

interface ReviewRow {
  target_type: string;
  target_id: string | number;
  rating: number;
}

// Minimal Kysely stand-in supporting the exact chain getReviewSummaries uses.
function fakeDb(rows: ReviewRow[]): Kysely<ForumDatabase> {
  const agg = () => ({ as: (alias: string) => alias });
  const db = {
    fn: { avg: agg, countAll: agg },
    selectFrom() {
      const filters: [string, unknown][] = [];
      const q = {
        where: (col: string, _op: string, val: unknown) => (filters.push([col, val]), q),
        select: () => q,
        groupBy: () => q,
        async execute() {
          const [typeCol, typeVal] = filters[0];
          const ids = filters[1][1] as string[];
          const subset = rows.filter(
            (r) => r[typeCol as keyof ReviewRow] === typeVal && ids.includes(String(r.target_id)),
          );
          const byId = new Map<string, { target_id: string | number; ratings: number[]; count: number }>();
          for (const r of subset) {
            const g = byId.get(String(r.target_id)) ?? { target_id: r.target_id, ratings: [], count: 0 };
            g.ratings.push(r.rating);
            g.count += 1;
            byId.set(String(r.target_id), g);
          }
          return [...byId.values()].map((g) => ({
            target_id: g.target_id,
            avg_rating: g.ratings.reduce((s, v) => s + v, 0) / g.ratings.length,
            count: g.count,
          }));
        },
      };
      return q;
    },
  };
  // Only the query-builder calls getReviewSummaries makes are implemented.
  return db as unknown as Kysely<ForumDatabase>;
}

test('getReviewSummaries groups ratings per target in one query', async () => {
  const db = fakeDb([
    { target_type: 'course_plan', target_id: '1', rating: 5 },
    { target_type: 'course_plan', target_id: '1', rating: 3 },
    { target_type: 'course_plan', target_id: '2', rating: 4 },
    { target_type: 'course_plan', target_id: '99', rating: 1 }, // not requested
    { target_type: 'course', target_id: '1', rating: 2 }, // wrong type
  ]);

  const summaries = await getReviewSummaries(db, 'course_plan', ['1', '2', '3']);
  assert.deepEqual(summaries.get('1'), { avg_rating: 4, count: 2 });
  assert.deepEqual(summaries.get('2'), { avg_rating: 4, count: 1 });
  assert.equal(summaries.has('3'), false, 'targets with no reviews are absent');
  assert.equal(summaries.has('99'), false, 'unrequested ids are excluded');
});

test('getReviewSummaries returns an empty map for no ids', async () => {
  const summaries = await getReviewSummaries(fakeDb([]), 'course_plan', []);
  assert.equal(summaries.size, 0);
});
