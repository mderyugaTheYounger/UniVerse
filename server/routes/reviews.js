/**
 * server/routes/reviews.js
 *
 * Map-place review routes. Only target_type = 'map_tack' is accepted here;
 * all other target types continue to be served by the existing generic routes
 * in server/index.js.
 *
 * Routes registered:
 *   GET  /api/map-reviews          – public listing, paginated, with reviewerName
 *   POST /api/map-reviews          – create (auth required)
 *   PUT  /api/map-reviews/:id      – update own review (auth required)
 *   DELETE /api/map-reviews/:id    – delete own review (auth required)
 */

import { Router } from 'express';
import { getCurrentUserId } from '../lib/getCurrentUserId.js';
import {
  createReview,
  getReviewsByTarget,
  getReviewSummary,
  getReviewById,
  updateReview,
  deleteReview,
} from '../../src/database/forumDB.ts';
import { getDisplayNamesByIds } from '../../src/database/userDB.ts';

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const TARGET_TYPE = 'map_tack';
const MAX_TARGET_ID_LEN = 64;
const MAX_TITLE_LEN = 150;
const MAX_COMMENT_LEN = 2000;

/**
 * Validates and normalises the review fields from req.body.
 * Returns { ok: true, data } or { ok: false, message }.
 */
function validateReviewBody(body) {
  const { targetType, targetId, rating, title, comment } = body;

  if (targetType !== TARGET_TYPE) {
    return { ok: false, message: `targetType must be '${TARGET_TYPE}' for map place reviews.` };
  }

  if (!targetId || typeof targetId !== 'string' || targetId.trim().length === 0) {
    return { ok: false, message: 'targetId is required and must be a non-empty string.' };
  }
  if (targetId.trim().length > MAX_TARGET_ID_LEN) {
    return { ok: false, message: `targetId must be at most ${MAX_TARGET_ID_LEN} characters.` };
  }

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, message: 'rating must be an integer between 1 and 5.' };
  }

  if (title !== undefined && title !== null) {
    if (typeof title !== 'string') {
      return { ok: false, message: 'title must be a string.' };
    }
    if (title.length > MAX_TITLE_LEN) {
      return { ok: false, message: `title must be at most ${MAX_TITLE_LEN} characters.` };
    }
  }

  if (!comment || typeof comment !== 'string' || comment.trim().length === 0) {
    return { ok: false, message: 'comment is required.' };
  }
  if (comment.trim().length > MAX_COMMENT_LEN) {
    return { ok: false, message: `comment must be at most ${MAX_COMMENT_LEN} characters.` };
  }

  return {
    ok: true,
    data: {
      target_type: TARGET_TYPE,
      target_id: targetId.trim(),
      rating,
      title: title ? title.trim() : null,
      comment: comment.trim(),
    },
  };
}

// ---------------------------------------------------------------------------
// In-memory fallback store (mirrors structure in server/index.js)
// ---------------------------------------------------------------------------

let inMemoryReviews = [];
let inMemoryReviewIdSeq = 2000; // offset to avoid collisions with index.js store

// ---------------------------------------------------------------------------
// Factory: creates and returns the router.
// Receives the live DB handles (may be null when Postgres is not configured).
// ---------------------------------------------------------------------------

/**
 * @param {{ forumDb: import('kysely').Kysely<any>|null, userDb: import('kysely').Kysely<any>|null, authenticateToken: import('express').RequestHandler }} deps
 */
export function createReviewsRouter({ forumDb, userDb, authenticateToken }) {
  const router = Router();

  // -------------------------------------------------------------------------
  // GET /api/map-reviews
  // Public. Returns { reviews, summary: { avg_rating, count } }, newest first.
  // Each review includes reviewerName (from userDb or fallback "Student").
  // Query params: targetType (required), targetId (required), limit, offset.
  // -------------------------------------------------------------------------
  router.get('/', async (req, res) => {
    const { targetType, targetId, limit = '20', offset = '0' } = req.query;

    if (!targetType || !targetId) {
      return res.status(400).json({ error: 'targetType and targetId query params are required.' });
    }
    if (targetType !== TARGET_TYPE) {
      return res
        .status(400)
        .json({ error: `This endpoint only serves targetType '${TARGET_TYPE}'.` });
    }
    if (typeof targetId !== 'string' || targetId.trim().length === 0 || targetId.trim().length > MAX_TARGET_ID_LEN) {
      return res.status(400).json({ error: `targetId must be a non-empty string of at most ${MAX_TARGET_ID_LEN} chars.` });
    }

    const lim = Math.max(1, Math.min(100, Number(limit) || 20));
    const off = Math.max(0, Number(offset) || 0);
    const tid = targetId.trim();

    if (forumDb) {
      try {
        const { reviews, total } = await getReviewsByTarget(forumDb, TARGET_TYPE, tid, lim, off);
        const summary = await getReviewSummary(forumDb, TARGET_TYPE, tid);

        // Enrich with reviewer display names
        const userIds = [...new Set(reviews.map((r) => r.user_id))];
        let nameMap = new Map();
        if (userDb && userIds.length > 0) {
          try {
            nameMap = await getDisplayNamesByIds(userDb, userIds);
          } catch (nameErr) {
            console.warn('[map-reviews] getDisplayNamesByIds failed, falling back to "Student":', nameErr.message);
          }
        }

        const enriched = reviews.map((r) => ({
          ...r,
          reviewerName: nameMap.get(r.user_id) ?? 'Student',
        }));

        return res.json({ reviews: enriched, total, summary });
      } catch (err) {
        console.warn('[map-reviews] GET DB error, using in-memory fallback:', err.message);
      }
    }

    // In-memory fallback
    const filtered = inMemoryReviews.filter(
      (r) => r.target_type === TARGET_TYPE && r.target_id === tid
    );
    const page = filtered.slice(off, off + lim);
    const avg = filtered.length
      ? filtered.reduce((s, r) => s + r.rating, 0) / filtered.length
      : 0;
    const enriched = page.map((r) => ({ ...r, reviewerName: r.reviewerName ?? 'Student' }));
    return res.json({
      reviews: enriched,
      total: filtered.length,
      summary: { target_type: TARGET_TYPE, target_id: tid, avg_rating: Number(avg.toFixed(2)), count: filtered.length },
    });
  });

  // -------------------------------------------------------------------------
  // POST /api/map-reviews
  // Auth required. Creates a review. 409 if user already reviewed that place.
  // Body: { targetType, targetId, rating, title?, comment }
  // -------------------------------------------------------------------------
  router.post('/', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const validation = validateReviewBody(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.message });
    }

    const payload = { user_id: userId, ...validation.data };

    if (forumDb) {
      try {
        const review = await createReview(forumDb, payload);
        return res.status(201).json({ success: true, review });
      } catch (err) {
        if (err.code === '23505' || err.message?.includes('uq_user_target_review')) {
          return res.status(409).json({
            error: 'You have already reviewed this place. Use PUT /api/map-reviews/:id to update it.',
          });
        }
        console.warn('[map-reviews] POST DB error, using in-memory fallback:', err.message);
      }
    }

    // In-memory fallback
    const dup = inMemoryReviews.find(
      (r) =>
        r.user_id === userId &&
        r.target_type === TARGET_TYPE &&
        r.target_id === payload.target_id
    );
    if (dup) {
      return res.status(409).json({
        error: 'You have already reviewed this place. Use PUT /api/map-reviews/:id to update it.',
      });
    }
    const now = new Date().toISOString();
    const review = { ...payload, review_id: inMemoryReviewIdSeq++, created_at: now, updated_at: now };
    inMemoryReviews.push(review);
    return res.status(201).json({ success: true, review });
  });

  // -------------------------------------------------------------------------
  // PUT /api/map-reviews/:id
  // Auth required. Only the review author may update. 403 otherwise.
  // Body fields (all optional): { rating?, title?, comment? }
  // -------------------------------------------------------------------------
  router.put('/:id', authenticateToken, async (req, res) => {
    const reviewId = Number(req.params.id);
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      return res.status(400).json({ error: 'Invalid review id.' });
    }

    const userId = getCurrentUserId(req);
    if (userId === null) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    // Partial validation for fields that are present
    const { rating, title, comment } = req.body;
    if (rating !== undefined && (!Number.isInteger(rating) || rating < 1 || rating > 5)) {
      return res.status(400).json({ error: 'rating must be an integer between 1 and 5.' });
    }
    if (title !== undefined && title !== null && typeof title === 'string' && title.length > MAX_TITLE_LEN) {
      return res.status(400).json({ error: `title must be at most ${MAX_TITLE_LEN} characters.` });
    }
    if (comment !== undefined) {
      if (typeof comment !== 'string' || comment.trim().length === 0) {
        return res.status(400).json({ error: 'comment must be a non-empty string.' });
      }
      if (comment.trim().length > MAX_COMMENT_LEN) {
        return res.status(400).json({ error: `comment must be at most ${MAX_COMMENT_LEN} characters.` });
      }
    }

    if (forumDb) {
      try {
        const existing = await getReviewById(forumDb, reviewId);
        if (!existing) return res.status(404).json({ error: 'Review not found.' });
        if (existing.user_id !== userId) {
          return res.status(403).json({ error: 'You are not authorised to edit this review.' });
        }
        if (existing.target_type !== TARGET_TYPE) {
          return res.status(400).json({ error: 'This endpoint only manages map_tack reviews.' });
        }

        const updateFields = {};
        if (rating !== undefined) updateFields.rating = rating;
        if (title !== undefined) updateFields.title = typeof title === 'string' ? title.trim() : null;
        if (comment !== undefined) updateFields.comment = comment.trim();

        const review = await updateReview(forumDb, reviewId, updateFields);
        return res.json({ success: true, review });
      } catch (err) {
        console.warn('[map-reviews] PUT DB error:', err.message);
        return res.status(500).json({ error: 'Failed to update review.' });
      }
    }

    // In-memory fallback
    const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    if (inMemoryReviews[idx].user_id !== userId) {
      return res.status(403).json({ error: 'You are not authorised to edit this review.' });
    }
    if (rating !== undefined) inMemoryReviews[idx].rating = rating;
    if (title !== undefined) inMemoryReviews[idx].title = typeof title === 'string' ? title.trim() : null;
    if (comment !== undefined) inMemoryReviews[idx].comment = comment.trim();
    inMemoryReviews[idx].updated_at = new Date().toISOString();
    return res.json({ success: true, review: inMemoryReviews[idx] });
  });

  // -------------------------------------------------------------------------
  // DELETE /api/map-reviews/:id
  // Auth required. Only the review author may delete. 403 otherwise.
  // -------------------------------------------------------------------------
  router.delete('/:id', authenticateToken, async (req, res) => {
    const reviewId = Number(req.params.id);
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      return res.status(400).json({ error: 'Invalid review id.' });
    }

    const userId = getCurrentUserId(req);
    if (userId === null) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (forumDb) {
      try {
        const existing = await getReviewById(forumDb, reviewId);
        if (!existing) return res.status(404).json({ error: 'Review not found.' });
        if (existing.user_id !== userId) {
          return res.status(403).json({ error: 'You are not authorised to delete this review.' });
        }
        if (existing.target_type !== TARGET_TYPE) {
          return res.status(400).json({ error: 'This endpoint only manages map_tack reviews.' });
        }

        await deleteReview(forumDb, reviewId);
        return res.json({ success: true, deleted_id: reviewId });
      } catch (err) {
        console.warn('[map-reviews] DELETE DB error:', err.message);
        return res.status(500).json({ error: 'Failed to delete review.' });
      }
    }

    // In-memory fallback
    const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    if (inMemoryReviews[idx].user_id !== userId) {
      return res.status(403).json({ error: 'You are not authorised to delete this review.' });
    }
    inMemoryReviews.splice(idx, 1);
    return res.json({ success: true, deleted_id: reviewId });
  });

  return router;
}
