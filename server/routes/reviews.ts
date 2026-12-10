/**
 * server/routes/reviews.ts
 *
 * Canonical review routes (STORY-20). Replaces the duplicate generic handlers
 * that used to live inline in server/index.js, so map, course, major, minor,
 * and course-plan reviews all flow through one router with identical
 * validation and reviewerName enrichment.
 *
 * Routes registered:
 *   GET    /                  – public listing, paginated, with reviewerName
 *   GET    /summary           – public aggregate { avg_rating, count }
 *   GET    /recent            – public feed across targets, newest first (Forum page)
 *   POST   /                  – create (auth required)
 *   PUT    /:id               – update own review (auth required)
 *   DELETE /:id               – delete own review (auth required)
 *
 * Mounted on /api/reviews (all target types) and /api/map-reviews
 * (restricted to target_type 'map_tack' via the mapTackOnly option).
 */

import { Router } from 'express';
import type { RequestHandler, Response } from 'express';
import type { Kysely } from 'kysely';
import { getCurrentUserId } from '../lib/getCurrentUserId.ts';
import {
  createReview,
  getReviewsByTarget,
  getReviewSummary,
  getRecentReviews,
  getPostedCoursePlanById,
  PUBLIC_REVIEW_TARGET_TYPES,
  getReviewById,
  updateReview,
  deleteReview,
} from '../../src/database/forumDB.ts';
import type {
  ForumDatabase,
  NewReview,
  ReviewTargetType,
  ReviewUpdate,
} from '../../src/database/forumDB.ts';
import { getDisplayNamesByIds } from '../../src/database/userDB.ts';
import type { UserDatabase } from '../../src/database/userDB.ts';
import { errorFields, errorMessage } from '../lib/errors.ts';
import {
  inMemoryReviews,
  inMemoryCoursePlans as sharedInMemoryCoursePlans,
  nextReviewId,
} from './reviewStore.ts';
import type { MemoryCoursePlan, MemoryReview } from './reviewStore.ts';

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

const TARGET_TYPES: ReviewTargetType[] = ['map_tack', 'course', 'major', 'minor', 'course_plan'];

function isTargetType(value: unknown): value is ReviewTargetType {
  return typeof value === 'string' && (TARGET_TYPES as string[]).includes(value);
}

/** Review fields accepted from a request body after validation. */
interface ReviewData {
  target_type?: ReviewTargetType;
  target_id?: string;
  rating?: number;
  title?: string | null;
  comment?: string;
  is_anonymous?: boolean;
}

type ReviewValidation = { ok: true; data: ReviewData } | { ok: false; message: string };

/** The review fields withReviewerNames reads, shared by DB rows and in-memory reviews. */
interface NameableReview {
  user_id: number | null;
  is_anonymous?: boolean;
  reviewerName?: string;
}

interface MapPlaceSummary {
  id: string | number;
  category: string;
}

export interface ReviewsRouterDeps {
  forumDb: Kysely<ForumDatabase> | null;
  userDb: Kysely<UserDatabase> | null;
  authenticateToken: RequestHandler;
  optionalAuth?: RequestHandler;
  mapTackOnly?: boolean;
  loadMapPlaces?: (() => Promise<MapPlaceSummary[]>) | null;
  inMemoryCoursePlans?: MemoryCoursePlan[];
}
const MAX_TARGET_ID_LEN = 64;
const MAX_TITLE_LEN = 150;
const MAX_COMMENT_LEN = 2000;
const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

/** Map place categories the feed can split map_tack reviews into. */
const PLACE_GROUPS: Record<string, (place: MapPlaceSummary) => boolean> = {
  housing: (place) => place.category === 'housing',
  food: (place) => place.category === 'food' || place.category === 'hub',
};

/** Clamps a list endpoint's pagination to limit 1..100 and offset >= 0. */
function clampPagination(limit: unknown, offset: unknown) {
  const rawLimit = Number(limit);
  const rawOffset = Number(offset);
  return {
    limit: Number.isFinite(rawLimit) && rawLimit !== 0
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(rawLimit)))
      : DEFAULT_PAGE_SIZE,
    offset: Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0,
  };
}

/**
 * Expands the feed's `type` query param into a list of public target types.
 * Returns `{ error }` for anything else (course_plan is never public).
 */
function parseFeedTypes(raw: unknown): ReviewTargetType[] | { error: string } {
  if (raw === undefined || raw === '' || raw === 'all') return PUBLIC_REVIEW_TARGET_TYPES;

  const requested = String(raw)
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

  const unknown = requested.filter((type) => !(PUBLIC_REVIEW_TARGET_TYPES as string[]).includes(type));
  if (unknown.length > 0 || requested.length === 0) {
    return { error: `type must be one of: all, ${PUBLIC_REVIEW_TARGET_TYPES.join(', ')}.` };
  }
  return requested as ReviewTargetType[];
}

/** Reads a target field accepting either camelCase or snake_case; undefined when absent. */
function readTargetField(body: Record<string, unknown> | undefined, camel: string, snake: string): unknown {
  if (body?.[snake] !== undefined) return body[snake];
  return body?.[camel];
}

/**
 * Validates and normalises review fields from a request body.
 * Accepts both `targetType`/`targetId` and `target_type`/`target_id`.
 */
function validateReviewBody(
  body: Record<string, unknown> | undefined,
  { requireTarget = false, mapTackOnly = false } = {},
): ReviewValidation {
  const rawType = readTargetField(body, 'targetType', 'target_type');
  const rawId = readTargetField(body, 'targetId', 'target_id');
  const { rating, title, comment } = body ?? {};
  const rawAnonymous = body?.is_anonymous !== undefined ? body.is_anonymous : body?.isAnonymous;

  const hasTarget = rawType !== undefined || rawId !== undefined;
  const data: ReviewData = {};

  // A create (requireTarget) must carry a target; a PUT may omit it.
  if (requireTarget || hasTarget) {
    const effectiveType = mapTackOnly ? 'map_tack' : rawType;
    if (mapTackOnly && rawType !== undefined && rawType !== 'map_tack') {
      return { ok: false, message: "targetType must be 'map_tack' for map place reviews." };
    }
    if (effectiveType === undefined) {
      return { ok: false, message: 'target_type is required.' };
    }
    if (!isTargetType(effectiveType)) {
      return { ok: false, message: `target_type must be one of: ${TARGET_TYPES.join(', ')}` };
    }
    if (rawId === undefined || rawId === null || String(rawId).trim().length === 0) {
      return { ok: false, message: 'target_id is required and must be a non-empty string.' };
    }
    const targetId = String(rawId).trim();
    if (targetId.length > MAX_TARGET_ID_LEN) {
      return { ok: false, message: `target_id must be at most ${MAX_TARGET_ID_LEN} characters.` };
    }
    data.target_type = effectiveType;
    data.target_id = targetId;
  }

  if (rating !== undefined) {
    if (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { ok: false, message: 'rating must be an integer between 1 and 5.' };
    }
    data.rating = rating;
  }

  if (title !== undefined) {
    // A null title (or an empty/whitespace string) clears the headline on PUT.
    if (title === null || (typeof title === 'string' && title.trim().length === 0)) {
      data.title = null;
    } else {
      if (typeof title !== 'string') {
        return { ok: false, message: 'title must be a string.' };
      }
      if (title.trim().length > MAX_TITLE_LEN) {
        return { ok: false, message: `title must be at most ${MAX_TITLE_LEN} characters.` };
      }
      data.title = title.trim();
    }
  }

  if (comment !== undefined) {
    if (typeof comment !== 'string' || comment.trim().length === 0) {
      return { ok: false, message: 'comment is required.' };
    }
    if (comment.trim().length > MAX_COMMENT_LEN) {
      return { ok: false, message: `comment must be at most ${MAX_COMMENT_LEN} characters.` };
    }
    data.comment = comment.trim();
  }

  if (rawAnonymous !== undefined) {
    if (typeof rawAnonymous !== 'boolean') {
      return { ok: false, message: 'is_anonymous must be a boolean.' };
    }
    data.is_anonymous = rawAnonymous;
  }

  return { ok: true, data };
}

// ---------------------------------------------------------------------------
// Factory: creates and returns the router.
// Receives the live DB handles (may be null when Postgres is not configured).
// ---------------------------------------------------------------------------

export function createReviewsRouter({
  forumDb,
  userDb,
  authenticateToken,
  optionalAuth = (_req, _res, next) => next(),
  mapTackOnly = false,
  loadMapPlaces = null,
  inMemoryCoursePlans = sharedInMemoryCoursePlans,
}: ReviewsRouterDeps) {
  const router = Router();

  /**
   * Enriches reviews with a reviewerName and viewer-relative ownership.
   * Anonymous reviews never expose a name or user_id, but still report is_own
   * so the author can edit or delete their own anonymous review.
   * viewerUserId is the signed-in viewer, or null when anonymous.
   */
  async function withReviewerNames<R extends NameableReview>(reviews: R[], viewerUserId: number | null = null) {
    if (!reviews.length) return [];
    const userIds = [
      ...new Set(reviews.filter((r) => !r.is_anonymous).map((r) => r.user_id).filter((id): id is number => typeof id === 'number')),
    ];
    let nameMap = new Map<number, string>();
    if (userDb && userIds.length > 0) {
      try {
        nameMap = await getDisplayNamesByIds(userDb, userIds);
      } catch (nameErr) {
        console.warn('[reviews] getDisplayNamesByIds failed, falling back to "Student":', errorMessage(nameErr));
      }
    }
    // Prefer the DB display name, then any name stamped at write time (memory
    // mode), then "Student". Anonymous reviews show no name and no user_id.
    return reviews.map((r) => ({
      ...r,
      user_id: r.is_anonymous ? null : r.user_id,
      is_own: viewerUserId !== null && r.user_id === viewerUserId,
      reviewerName: r.is_anonymous
        ? 'Student'
        : ((r.user_id !== null ? nameMap.get(r.user_id) : undefined) ?? r.reviewerName ?? 'Student'),
    }));
  }

  /** Rejects target types other than map_tack on the alias mount. */
  function rejectNonMapTack(res: Response, targetType: string): boolean {
    if (mapTackOnly && targetType !== 'map_tack') {
      res.status(400).json({ error: "This endpoint only serves targetType 'map_tack'." });
      return true;
    }
    return false;
  }

  /**
   * Shared visibility & self-review guard for target_type === 'course_plan'
   * across both PostgreSQL (forumDb) and the in-memory store.
   *
   * - Missing plans or private plans viewed by non-owners -> 404.
   * - Plan author attempting to review their own plan -> 403.
   */
  async function checkCoursePlanAccess(
    res: Response,
    targetType: string | undefined,
    targetId: string | undefined,
    viewerUserId: number | null,
    { forWrite = false } = {},
  ): Promise<boolean> {
    if (targetType !== 'course_plan') return true;
    const planId = Number(targetId);
    if (!Number.isInteger(planId) || planId <= 0) {
      res.status(404).json({ error: 'Course plan not found.' });
      return false;
    }
    const plan = forumDb
      ? await getPostedCoursePlanById(forumDb, planId)
      : inMemoryCoursePlans.find((p) => p.plan_id === planId);
    if (!plan || (!plan.is_public && plan.user_id !== viewerUserId)) {
      res.status(404).json({ error: 'Course plan not found.' });
      return false;
    }
    if (forWrite && plan.user_id === viewerUserId) {
      res.status(403).json({ error: 'You cannot review your own shared course plan.' });
      return false;
    }
    return true;
  }

  // -------------------------------------------------------------------------
  // GET / – public listing with reviewerName and summary.
  // -------------------------------------------------------------------------
  router.get('/', optionalAuth, async (req, res) => {
    const rawType = req.query.target_type ?? req.query.targetType;
    const rawId = req.query.target_id ?? req.query.targetId;

    if (!rawType || !rawId) {
      return res.status(400).json({ error: 'target_type and target_id query params are required.' });
    }
    if (!isTargetType(rawType)) {
      return res.status(400).json({ error: `target_type must be one of: ${TARGET_TYPES.join(', ')}` });
    }
    if (rejectNonMapTack(res, rawType)) return;
    const targetId = String(rawId).trim();
    if (!targetId || targetId.length > MAX_TARGET_ID_LEN) {
      return res.status(400).json({ error: `target_id must be 1 to ${MAX_TARGET_ID_LEN} characters.` });
    }

    const lim = Math.max(1, Math.min(MAX_PAGE_SIZE, Number(req.query.limit) || DEFAULT_PAGE_SIZE));
    const off = Math.max(0, Number(req.query.offset) || 0);
    const viewerUserId = getCurrentUserId(req);

    if (!(await checkCoursePlanAccess(res, rawType, targetId, viewerUserId))) return;

    if (forumDb) {
      const { reviews, total } = await getReviewsByTarget(forumDb, rawType, targetId, lim, off);
      const summary = await getReviewSummary(forumDb, rawType, targetId);
      return res.json({ reviews: await withReviewerNames(reviews, viewerUserId), total, summary });
    }

    const filtered = inMemoryReviews
      .filter((r) => r.target_type === rawType && r.target_id === targetId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    const page = filtered.slice(off, off + lim);
    const avg = filtered.length ? filtered.reduce((s, r) => s + r.rating, 0) / filtered.length : 0;
    return res.json({
      reviews: await withReviewerNames(page, viewerUserId),
      total: filtered.length,
      summary: {
        target_type: rawType,
        target_id: targetId,
        avg_rating: Number(avg.toFixed(2)),
        count: filtered.length,
      },
    });
  });

  // -------------------------------------------------------------------------
  // GET /summary – public aggregate (respects private course_plan visibility).
  // -------------------------------------------------------------------------
  router.get('/summary', optionalAuth, async (req, res) => {
    const rawType = req.query.target_type ?? req.query.targetType;
    const rawId = req.query.target_id ?? req.query.targetId;

    if (!rawType || !rawId) {
      return res.status(400).json({ error: 'target_type and target_id query params are required.' });
    }
    if (!isTargetType(rawType)) {
      return res.status(400).json({ error: `target_type must be one of: ${TARGET_TYPES.join(', ')}` });
    }
    if (rejectNonMapTack(res, rawType)) return;
    const targetId = String(rawId).trim();
    const viewerUserId = getCurrentUserId(req);

    if (!(await checkCoursePlanAccess(res, rawType, targetId, viewerUserId))) return;

    if (forumDb) {
      return res.json(await getReviewSummary(forumDb, rawType, targetId));
    }

    const filtered = inMemoryReviews.filter(
      (r) => r.target_type === rawType && r.target_id === targetId
    );
    const avg = filtered.length ? filtered.reduce((s, r) => s + r.rating, 0) / filtered.length : 0;
    return res.json({
      target_type: rawType,
      target_id: targetId,
      avg_rating: Number(avg.toFixed(2)),
      count: filtered.length,
    });
  });

  // -------------------------------------------------------------------------
  // GET /recent – public feed across every public target, newest first.
  //   ?type=all|course|major|minor|map_tack (comma-separated)
  //   ?place=housing|food  (only with type=map_tack)
  // Only on the full mount; the map-only alias has no feed.
  // -------------------------------------------------------------------------
  if (!mapTackOnly) {
    router.get('/recent', async (req, res) => {
      const types = parseFeedTypes(req.query.type);
      if (!Array.isArray(types)) {
        return res.status(400).json({ error: types.error });
      }
      const { limit, offset } = clampPagination(req.query.limit, req.query.offset);

      let targetIds: string[] | undefined;
      const place = req.query.place;
      if (place !== undefined && place !== '' && place !== 'all') {
        const matchesGroup =
          typeof place === 'string' && Object.hasOwn(PLACE_GROUPS, place) ? PLACE_GROUPS[place] : undefined;
        if (!matchesGroup) {
          return res.status(400).json({ error: `place must be one of: all, ${Object.keys(PLACE_GROUPS).join(', ')}.` });
        }
        if (types.length !== 1 || types[0] !== 'map_tack') {
          return res.status(400).json({ error: 'place can only be used with type=map_tack.' });
        }
        if (!loadMapPlaces) {
          return res.status(503).json({ error: 'Map places are temporarily unavailable.' });
        }
        try {
          const places = await loadMapPlaces();
          targetIds = places.filter(matchesGroup).map((p) => String(p.id));
        } catch (err) {
          console.warn('[reviews] loadMapPlaces failed:', errorMessage(err));
          return res.status(503).json({ error: 'Map places are temporarily unavailable.' });
        }
      }

      if (forumDb) {
        const result = await getRecentReviews(forumDb, { types, targetIds, limit, offset });
        return res.json({ reviews: await withReviewerNames(result.reviews), total: result.total });
      }

      const idSet = targetIds ? new Set(targetIds) : null;
      const filtered = inMemoryReviews
        .filter((r) => types.includes(r.target_type) && (!idSet || idSet.has(r.target_id)))
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
            b.review_id - a.review_id
        );
      return res.json({
        reviews: await withReviewerNames(filtered.slice(offset, offset + limit)),
        total: filtered.length,
      });
    });
  }

  // -------------------------------------------------------------------------
  // POST / – create (auth required). 409 on duplicate.
  // -------------------------------------------------------------------------
  router.post('/', authenticateToken, async (req, res) => {
    const userId = getCurrentUserId(req);
    if (userId === null) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    const validation = validateReviewBody(req.body, { requireTarget: true, mapTackOnly });
    if (!validation.ok) {
      return res.status(400).json({ error: validation.message });
    }

    // requireTarget guarantees target_type/target_id; the reviews table enforces rating and comment.
    const payload = { user_id: userId, ...validation.data } as NewReview;

    if (!(await checkCoursePlanAccess(res, payload.target_type, payload.target_id, userId, { forWrite: true }))) {
      return;
    }

    if (forumDb) {
      try {
        const review = await createReview(forumDb, payload);
        const [enriched] = await withReviewerNames([review], userId);
        return res.status(201).json({ success: true, review: enriched });
      } catch (err) {
        const { code, message } = errorFields(err);
        if (code === '23505' || message?.includes('uq_user_target_review')) {
          return res.status(409).json({ error: 'You have already reviewed this item.' });
        }
        throw err;
      }
    }

    const dup = inMemoryReviews.find(
      (r) =>
        r.user_id === userId &&
        r.target_type === payload.target_type &&
        r.target_id === payload.target_id
    );
    if (dup) {
      return res.status(409).json({ error: 'You have already reviewed this item.' });
    }
    const now = new Date().toISOString();
    const review = {
      ...payload,
      reviewerName: req.user?.displayName,
      review_id: nextReviewId(),
      created_at: now,
      updated_at: now,
    } as MemoryReview;
    inMemoryReviews.push(review);
    const [enriched] = await withReviewerNames([review], userId);
    return res.status(201).json({ success: true, review: enriched });
  });

  // -------------------------------------------------------------------------
  // PUT /:id – update own review (auth required).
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

    const validation = validateReviewBody(req.body, { mapTackOnly });
    if (!validation.ok) {
      return res.status(400).json({ error: validation.message });
    }
    const { rating, title, comment, is_anonymous } = validation.data;

    if (forumDb) {
      try {
        const existing = await getReviewById(forumDb, reviewId);
        if (!existing) return res.status(404).json({ error: 'Review not found.' });
        if (existing.user_id !== userId) {
          return res.status(403).json({ error: 'Not authorized.' });
        }
        if (rejectNonMapTack(res, existing.target_type)) return;

        const updateFields: ReviewUpdate = {};
        if (rating !== undefined) updateFields.rating = rating;
        if (title !== undefined) updateFields.title = title;
        if (comment !== undefined) updateFields.comment = comment;
        if (is_anonymous !== undefined) updateFields.is_anonymous = is_anonymous;

        const review = await updateReview(forumDb, reviewId, updateFields);
        if (!review) return res.status(404).json({ error: 'Review not found.' });
        const [enriched] = await withReviewerNames([review], userId);
        return res.json({ success: true, review: enriched });
      } catch (err) {
        console.warn('[reviews] PUT DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to update review.' });
      }
    }

    const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    if (inMemoryReviews[idx].user_id !== userId) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    if (rejectNonMapTack(res, inMemoryReviews[idx].target_type)) return;
    if (rating !== undefined) inMemoryReviews[idx].rating = rating;
    if (title !== undefined) inMemoryReviews[idx].title = title;
    if (comment !== undefined) inMemoryReviews[idx].comment = comment;
    if (is_anonymous !== undefined) inMemoryReviews[idx].is_anonymous = is_anonymous;
    inMemoryReviews[idx].updated_at = new Date().toISOString();
    const [enriched] = await withReviewerNames([inMemoryReviews[idx]], userId);
    return res.json({ success: true, review: enriched });
  });

  // -------------------------------------------------------------------------
  // DELETE /:id – delete own review (auth required).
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
          return res.status(403).json({ error: 'Not authorized.' });
        }
        if (rejectNonMapTack(res, existing.target_type)) return;
        await deleteReview(forumDb, reviewId);
        return res.json({ success: true, deleted_id: reviewId });
      } catch (err) {
        console.warn('[reviews] DELETE DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to delete review.' });
      }
    }

    const idx = inMemoryReviews.findIndex((r) => r.review_id === reviewId);
    if (idx === -1) return res.status(404).json({ error: 'Review not found.' });
    if (inMemoryReviews[idx].user_id !== userId) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    if (rejectNonMapTack(res, inMemoryReviews[idx].target_type)) return;
    inMemoryReviews.splice(idx, 1);
    return res.json({ success: true, deleted_id: reviewId });
  });

  return router;
}
