/**
 * server/routes/reviewFeed.js
 *
 * Read-only feed of recent reviews for the Forum page. Surfaces the same
 * review rows the course panel and the map panel show, newest first and
 * filterable by target type.
 *
 * Routes registered:
 *   GET /api/reviews/recent?type=all|course|major|minor|map_tack&limit&offset
 */

import { Router } from 'express';
import { PUBLIC_REVIEW_TARGET_TYPES, getRecentReviews } from '../../src/database/forumDB.ts';

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

/** Clamps a list endpoint's pagination to limit 1..100 and offset >= 0. */
function clampPagination(limit, offset) {
  const rawLimit = Number(limit);
  const rawOffset = Number(offset);
  return {
    limit: Number.isFinite(rawLimit)
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(rawLimit)))
      : DEFAULT_PAGE_SIZE,
    offset: Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0,
  };
}

/**
 * Expands the `type` query param into a list of target types.
 * Returns `{ error }` for anything outside the public types.
 */
function parseTypes(raw) {
  if (raw === undefined || raw === '' || raw === 'all') return PUBLIC_REVIEW_TARGET_TYPES;

  const requested = String(raw)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const unknown = requested.filter((type) => !PUBLIC_REVIEW_TARGET_TYPES.includes(type));
  if (unknown.length > 0 || requested.length === 0) {
    return { error: `type must be one of: all, ${PUBLIC_REVIEW_TARGET_TYPES.join(', ')}.` };
  }
  return requested;
}

/**
 * @param {{
 *   forumDb?: import('kysely').Kysely<any> | null,
 *   inMemoryReviews?: object[],
 *   enrichReviews?: (reviews: object[]) => Promise<object[]>,
 *   allowMemoryFallback?: boolean,
 * }} deps
 */
export function createReviewFeedRouter({
  forumDb = null,
  inMemoryReviews = [],
  enrichReviews = async (reviews) => reviews,
  allowMemoryFallback = false,
} = {}) {
  const router = Router();

  router.get('/api/reviews/recent', async (req, res) => {
    const types = parseTypes(req.query.type);
    if (types.error) {
      return res.status(400).json({ error: types.error });
    }
    const { limit, offset } = clampPagination(req.query.limit, req.query.offset);

    if (forumDb) {
      const result = await getRecentReviews(forumDb, { types, limit, offset });
      return res.json({ reviews: await enrichReviews(result.reviews), total: result.total });
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
    }

    const filtered = inMemoryReviews
      .filter((review) => types.includes(review.target_type))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const page = filtered.slice(offset, offset + limit);
    return res.json({ reviews: await enrichReviews(page), total: filtered.length });
  });

  return router;
}
