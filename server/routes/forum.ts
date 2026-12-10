/**
 * server/routes/forum.ts
 *
 * Posted course plans, roommate forum posts, and roommate post comments.
 * Extracted from server/index.js so all forum payload, :id, and pagination
 * validation lives in one place (STORY-07 / SEC-06).
 *
 * Routes registered:
 *   POST   /api/course-plans/posts
 *   GET    /api/course-plans/posts
 *   GET    /api/course-plans/posts/:id            – hides non-public plans
 *   DELETE /api/course-plans/posts/:id
 *   POST   /api/forum/roommates
 *   GET    /api/forum/roommates
 *   GET    /api/forum/roommates/:id
 *   PUT    /api/forum/roommates/:id
 *   DELETE /api/forum/roommates/:id
 *   POST   /api/forum/roommates/:id/comments
 *   DELETE /api/forum/roommates/comments/:id
 */

import { Router } from 'express';
import type { Request, RequestHandler, Response } from 'express';
import type { Kysely } from 'kysely';
import {
  inMemoryReviews as sharedInMemoryReviews,
  inMemoryCoursePlans as sharedInMemoryCoursePlans,
  nextCoursePlanId,
} from './reviewStore.ts';
import type { MemoryCoursePlan, MemoryReview } from './reviewStore.ts';
import { getCurrentUserId } from '../lib/getCurrentUserId.ts';
import {
  createPostedCoursePlan,
  getPostedCoursePlans,
  getPostedCoursePlanById,
  deletePostedCoursePlan,
  createRoommatePost,
  queryRoommatePosts,
  getRoommatePostById,
  updateRoommatePost,
  deleteRoommatePost,
  addCommentToPost,
  deleteComment,
  getReviewsByTarget,
  getReviewSummaries,
} from '../../src/database/forumDB.ts';
import type {
  CleanlinessLevel,
  ForumDatabase,
  HousingStatus,
  NewPostedCoursePlan,
  PostStatus,
  RoommatePost,
  RoommatePostComment,
  RoommatePostFilterOptions,
  RoommatePostUpdate,
  SleepSchedule,
} from '../../src/database/forumDB.ts';
import { getDisplayNamesByIds } from '../../src/database/userDB.ts';
import type { UserDatabase } from '../../src/database/userDB.ts';
import { errorMessage } from '../lib/errors.ts';

type Body = Record<string, unknown> | undefined;
type Validation<T> = { ok: true; data: T } | { ok: false; message: string };

/** A roommate post kept in memory: timestamps are ISO strings rather than Dates. */
type MemoryRoommatePost = Omit<RoommatePost, 'created_at' | 'updated_at'> & {
  created_at: string;
  updated_at: string;
};

/** A roommate post comment kept in memory: created_at is an ISO string. */
type MemoryComment = Omit<RoommatePostComment, 'created_at'> & { created_at: string };

interface MemoryStores {
  reviews: MemoryReview[];
  coursePlans: MemoryCoursePlan[];
  roommatePosts: MemoryRoommatePost[];
  comments: MemoryComment[];
  nextPostId: number;
  nextCommentId: number;
}

export interface ForumRouterDeps {
  forumDb?: Kysely<ForumDatabase> | null;
  userDb?: Kysely<UserDatabase> | null;
  authenticateToken: RequestHandler;
  optionalAuth?: RequestHandler | null;
  allowMemoryFallback?: boolean;
  inMemoryReviews?: MemoryReview[];
  inMemoryCoursePlans?: MemoryCoursePlan[];
}

// ---------------------------------------------------------------------------
// Limits, from src/database/init/002_forum_schema.sql
// ---------------------------------------------------------------------------

const MAX_PLAN_TITLE_LEN = 150;
const MAX_PLAN_DESCRIPTION_LEN = 5000;
const MAX_MAJOR_ID_LEN = 64;
const MAX_PLAN_TERMS = 50;
const MAX_PLAN_COURSES = 200;

const MAX_POST_TITLE_LEN = 200;
const MAX_POST_DESCRIPTION_LEN = 5000;
const MAX_BUDGET = 10000;
const MAX_LOCATION_LEN = 150;
const MAX_MOVE_IN_TERM_LEN = 50;
const MAX_CONTACT_LEN = 150;
const MAX_COMMENT_LEN = 2000;

const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 20;

// 'unassigned' is a real term value: courseRoutes.js accepts it for saved plan
// entries and 002_forum_schema.sql documents the same set. Course ids are
// opaque strings ('c-101'), not UUIDs, so they are validated by shape only.
const PLAN_SEMESTERS: readonly string[] = ['unassigned', 'fall', 'spring', 'summer'];
const MAX_COURSE_ID_LEN = 64;
const HOUSING_STATUSES: readonly HousingStatus[] = ['have_place', 'need_place', 'flexible'];
const SLEEP_SCHEDULES: readonly SleepSchedule[] = ['early_bird', 'night_owl', 'flexible'];
const CLEANLINESS_LEVELS: readonly CleanlinessLevel[] = ['neat', 'moderate', 'relaxed'];
const POST_STATUSES: readonly PostStatus[] = ['open', 'closed'];

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Param and pagination helpers
// ---------------------------------------------------------------------------

/** Returns the value when it is a positive integer, otherwise null. */
function parsePositiveInt(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/** Clamps a list endpoint's pagination to limit 1..100 and offset >= 0. */
function clampPagination(limit: unknown, offset: unknown) {
  const rawLimit = Number(limit);
  const rawOffset = Number(offset);
  return {
    limit: Number.isFinite(rawLimit)
      ? Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(rawLimit)))
      : DEFAULT_PAGE_SIZE,
    offset: Number.isFinite(rawOffset) ? Math.max(0, Math.trunc(rawOffset)) : 0,
  };
}

function badRequest(res: Response, message: string) {
  return res.status(400).json({ error: message });
}

/** Rejects with 503 when there is no database and memory fallback is off. */
function storeUnavailable(res: Response) {
  return res.status(503).json({ error: 'This feature is temporarily unavailable.' });
}

// ---------------------------------------------------------------------------
// Payload validation
// ---------------------------------------------------------------------------

/**
 * Validates the shape of plan_data: an array of
 * { year: int >= 0, semester, courses: string[] } terms.
 */
function validatePlanData(planData: unknown): string | null {
  if (!Array.isArray(planData)) {
    return 'plan_data must be an array of terms.';
  }
  if (planData.length > MAX_PLAN_TERMS) {
    return `plan_data must contain at most ${MAX_PLAN_TERMS} terms.`;
  }
  for (const term of planData) {
    if (!term || typeof term !== 'object' || Array.isArray(term)) {
      return 'Each plan_data term must be an object.';
    }
    if (!Number.isInteger(term.year) || term.year < 0) {
      return 'Each plan_data term needs an integer year greater than or equal to 0.';
    }
    if (!PLAN_SEMESTERS.includes(term.semester)) {
      return `Each plan_data semester must be one of: ${PLAN_SEMESTERS.join(', ')}.`;
    }
    if (
      !Array.isArray(term.courses) ||
      term.courses.some(
        (c: unknown) => typeof c !== 'string' || c.trim().length === 0 || c.length > MAX_COURSE_ID_LEN
      )
    ) {
      return `Each plan_data term needs a courses array of non-empty strings up to ${MAX_COURSE_ID_LEN} characters.`;
    }
    if (term.courses.length > MAX_PLAN_COURSES) {
      return `Each plan_data term must contain at most ${MAX_PLAN_COURSES} courses.`;
    }
  }
  return null;
}

function validatePostedPlanBody(body: Body): Validation<Omit<NewPostedCoursePlan, 'user_id'>> {
  const { title, description, major_id, is_public, plan_data } = body ?? {};

  if (typeof title !== 'string' || title.trim().length === 0) {
    return { ok: false, message: 'title is required and must be a non-empty string.' };
  }
  if (title.trim().length > MAX_PLAN_TITLE_LEN) {
    return { ok: false, message: `title must be at most ${MAX_PLAN_TITLE_LEN} characters.` };
  }
  if (description !== undefined && description !== null) {
    if (typeof description !== 'string' || description.length > MAX_PLAN_DESCRIPTION_LEN) {
      return {
        ok: false,
        message: `description must be a string of at most ${MAX_PLAN_DESCRIPTION_LEN} characters.`,
      };
    }
  }
  if (major_id !== undefined && major_id !== null) {
    if (typeof major_id !== 'string' || major_id.length > MAX_MAJOR_ID_LEN) {
      return { ok: false, message: `major_id must be at most ${MAX_MAJOR_ID_LEN} characters.` };
    }
  }
  if (is_public !== undefined && typeof is_public !== 'boolean') {
    return { ok: false, message: 'is_public must be a boolean.' };
  }

  const planDataError = validatePlanData(plan_data);
  if (planDataError) {
    return { ok: false, message: planDataError };
  }

  return {
    ok: true,
    data: {
      title: title.trim(),
      description: (description as string | null | undefined) ?? null,
      major_id: (major_id as string | null | undefined) ?? null,
      is_public: (is_public as boolean | undefined) ?? true,
      plan_data,
    },
  };
}

/**
 * Validates roommate post fields. `requireTitleAndDescription` is set on
 * create; updates validate only the fields that were provided.
 */
function validateRoommatePostBody(
  body: Body,
  { requireTitleAndDescription }: { requireTitleAndDescription: boolean },
): Validation<RoommatePostUpdate> {
  const source: Record<string, unknown> = body ?? {};
  // Built field by field below; every value is checked against the column's type.
  const data: Record<string, unknown> = {};

  if (requireTitleAndDescription || source.title !== undefined) {
    if (typeof source.title !== 'string' || source.title.trim().length === 0) {
      return { ok: false, message: 'title is required and must be a non-empty string.' };
    }
    if (source.title.trim().length > MAX_POST_TITLE_LEN) {
      return { ok: false, message: `title must be at most ${MAX_POST_TITLE_LEN} characters.` };
    }
    data.title = source.title.trim();
  }

  if (requireTitleAndDescription || source.description !== undefined) {
    if (typeof source.description !== 'string' || source.description.trim().length === 0) {
      return { ok: false, message: 'description is required and must be a non-empty string.' };
    }
    if (source.description.trim().length > MAX_POST_DESCRIPTION_LEN) {
      return { ok: false, message: `description must be at most ${MAX_POST_DESCRIPTION_LEN} characters.` };
    }
    data.description = source.description.trim();
  }

  if (source.budget_max !== undefined) {
    if (source.budget_max === null) {
      data.budget_max = null;
    } else if (typeof source.budget_max !== 'number' || !Number.isInteger(source.budget_max) || source.budget_max < 0 || source.budget_max > MAX_BUDGET) {
      return { ok: false, message: `budget_max must be an integer between 0 and ${MAX_BUDGET}.` };
    } else {
      data.budget_max = source.budget_max;
    }
  }

  const enumFields: [string, readonly string[], boolean][] = [
    ['housing_status', HOUSING_STATUSES, true],
    ['sleep_schedule', SLEEP_SCHEDULES, true],
    ['cleanliness', CLEANLINESS_LEVELS, true],
    ['status', POST_STATUSES, false],
  ];
  for (const [field, allowed, nullable] of enumFields) {
    const value = source[field];
    if (value === undefined) continue;
    if (value === null) {
      if (!nullable) return { ok: false, message: `${field} must be one of: ${allowed.join(', ')}.` };
      data[field] = null;
      continue;
    }
    if (!isOneOf(value, allowed)) {
      return { ok: false, message: `${field} must be one of: ${allowed.join(', ')}.` };
    }
    data[field] = value;
  }

  const optionalStrings: [string, number][] = [
    ['location_preference', MAX_LOCATION_LEN],
    ['move_in_term', MAX_MOVE_IN_TERM_LEN],
    ['contact_info', MAX_CONTACT_LEN],
  ];
  for (const [field, maxLen] of optionalStrings) {
    const value = source[field];
    if (value === undefined) continue;
    if (value === null) {
      data[field] = null;
      continue;
    }
    if (typeof value !== 'string' || value.trim().length > maxLen) {
      return { ok: false, message: `${field} must be a string of at most ${maxLen} characters.` };
    }
    data[field] = value.trim();
  }

  for (const field of ['pets_ok', 'smoking_ok']) {
    if (source[field] === undefined) continue;
    if (typeof source[field] !== 'boolean') {
      return { ok: false, message: `${field} must be a boolean.` };
    }
    data[field] = source[field];
  }

  return { ok: true, data: data as RoommatePostUpdate };
}

function validateCommentBody(body: Body): Validation<{ content: string; parent_comment_id: number | null }> {
  const { content, parent_comment_id } = body ?? {};

  if (typeof content !== 'string' || content.trim().length === 0) {
    return { ok: false, message: 'content is required and must be a non-empty string.' };
  }
  if (content.trim().length > MAX_COMMENT_LEN) {
    return { ok: false, message: `content must be at most ${MAX_COMMENT_LEN} characters.` };
  }
  if (parent_comment_id !== undefined && parent_comment_id !== null) {
    if (typeof parent_comment_id !== 'number' || !Number.isInteger(parent_comment_id) || parent_comment_id <= 0) {
      return { ok: false, message: 'parent_comment_id must be a positive integer.' };
    }
  }

  return {
    ok: true,
    data: { content: content.trim(), parent_comment_id: (parent_comment_id as number | null | undefined) ?? null },
  };
}

// ---------------------------------------------------------------------------
// In-memory stores, used only without a database (see ../storage.ts)
// ---------------------------------------------------------------------------

function createMemoryStores(inMemoryReviews: MemoryReview[], inMemoryCoursePlans: MemoryCoursePlan[]): MemoryStores {
  return {
    reviews: inMemoryReviews,
    coursePlans: inMemoryCoursePlans,
    roommatePosts: [],
    comments: [],
    nextPostId: 1,
    nextCommentId: 1,
  };
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

/** The signed-in user's id; only called on routes behind authenticateToken. */
function sessionUserId(req: Request): number {
  if (!req.user) throw new Error('authenticateToken must run before this handler.');
  return req.user.userId;
}

export function createForumRouter({
  forumDb = null,
  userDb = null,
  authenticateToken,
  optionalAuth = null,
  allowMemoryFallback = false,
  inMemoryReviews = sharedInMemoryReviews,
  inMemoryCoursePlans = sharedInMemoryCoursePlans,
}: ForumRouterDeps) {
  const router = Router();
  const store = createMemoryStores(inMemoryReviews, inMemoryCoursePlans);
  const readsPlanDetail = optionalAuth ? [optionalAuth] : [];

  async function withAuthorNames<P extends { user_id: number; authorName?: string }>(plans: P[]) {
    if (!plans.length) return [];
    const userIds = [...new Set(plans.map((p) => p.user_id).filter((id) => typeof id === 'number'))];
    let nameMap = new Map<number, string>();
    if (userDb && userIds.length > 0) {
      try {
        nameMap = await getDisplayNamesByIds(userDb, userIds);
      } catch (err) {
        console.warn('[forum] getDisplayNamesByIds failed:', errorMessage(err));
      }
    }
    return plans.map((p) => ({
      ...p,
      authorName: nameMap.get(p.user_id) ?? p.authorName ?? 'Student',
    }));
  }

  /**
   * Hides who wrote anonymous reviews, matching the reviews router: no user_id
   * and a generic "Student" name. Non-anonymous reviews are returned as stored.
   */
  function maskAnonymousReviews<R extends { is_anonymous?: boolean }>(reviews: R[]) {
    return reviews.map((r) =>
      r.is_anonymous ? { ...r, user_id: null, reviewerName: 'Student' } : r
    );
  }

  // -------------------------------------------------------------------------
  // Posted course plans
  // -------------------------------------------------------------------------
  router.post('/api/course-plans/posts', authenticateToken, async (req, res) => {
    const validation = validatePostedPlanBody(req.body);
    if (!validation.ok) return badRequest(res, validation.message);

    const payload = { user_id: sessionUserId(req), ...validation.data };

    if (forumDb) {
      try {
        const plan = await createPostedCoursePlan(forumDb, payload);
        const [enriched] = await withAuthorNames([plan]);
        return res.status(201).json({ success: true, plan: enriched });
      } catch (err) {
        console.warn('[UniVerse Forum] createPostedCoursePlan DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to publish course plan.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const now = new Date().toISOString();
    const plan: MemoryCoursePlan & { authorName?: string } = {
      ...payload,
      description: payload.description ?? null,
      major_id: payload.major_id ?? null,
      is_public: payload.is_public ?? true,
      plan_data: payload.plan_data,
      authorName: req.user?.displayName,
      plan_id: nextCoursePlanId(),
      created_at: now,
      updated_at: now,
    };
    store.coursePlans.push(plan);
    const [enriched] = await withAuthorNames([plan]);
    return res.status(201).json({ success: true, plan: enriched });
  });

  router.get('/api/course-plans/posts', ...readsPlanDetail, async (req, res) => {
    const major_id = typeof req.query.major_id === 'string' ? req.query.major_id : undefined;
    const mineOnly = req.query.mine === 'true' || req.query.mine === '1';
    const callerId = getCurrentUserId(req);
    if (mineOnly && callerId === null) {
      return res.status(401).json({ error: 'Authentication required to view your shared plans.' });
    }
    const { limit, offset } = clampPagination(req.query.limit, req.query.offset);

    if (forumDb) {
      try {
        const result = await getPostedCoursePlans(forumDb, major_id || undefined, limit, offset, {
          viewerUserId: callerId,
          mineOnly,
        });
        // Attach review summaries in one grouped query instead of one per plan.
        const summaries = await getReviewSummaries(
          forumDb,
          'course_plan',
          result.plans.map((plan) => String(plan.plan_id))
        );
        const enrichedPlans = await withAuthorNames(result.plans);
        const plans = enrichedPlans.map((plan) => {
          const summary = summaries.get(String(plan.plan_id));
          return {
            ...plan,
            avg_rating: summary?.avg_rating ?? 0,
            review_count: summary?.count ?? 0,
          };
        });
        return res.json({ plans, total: result.total });
      } catch (err) {
        console.warn('[UniVerse Forum] getPostedCoursePlans DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to load course plans.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const visiblePlans = store.coursePlans
      .filter((p) => {
        if (mineOnly) return p.user_id === callerId;
        return p.is_public || (callerId !== null && p.user_id === callerId);
      })
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime() ||
          b.plan_id - a.plan_id
      );
    const filtered = major_id ? visiblePlans.filter((p) => p.major_id === major_id) : visiblePlans;
    const page = await withAuthorNames(filtered.slice(offset, offset + limit));
    const withSummaries = page.map((plan) => {
      const planReviews = store.reviews.filter(
        (r) => r.target_type === 'course_plan' && r.target_id === String(plan.plan_id)
      );
      const avg = planReviews.length ? planReviews.reduce((s, r) => s + r.rating, 0) / planReviews.length : 0;
      return { ...plan, avg_rating: Number(avg.toFixed(2)), review_count: planReviews.length };
    });
    return res.json({ plans: withSummaries, total: filtered.length });
  });

  router.get('/api/course-plans/posts/:id', ...readsPlanDetail, async (req, res) => {
    const planId = parsePositiveInt(req.params.id);
    if (planId === null) return badRequest(res, 'Invalid course plan id.');
    const callerId = getCurrentUserId(req);

    if (forumDb) {
      try {
        const plan = await getPostedCoursePlanById(forumDb, planId);
        if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
        if (!plan.is_public && plan.user_id !== callerId) {
          return res.status(404).json({ error: 'Course plan not found.' });
        }
        const [enrichedPlan] = await withAuthorNames([plan]);
        const { reviews } = await getReviewsByTarget(forumDb, 'course_plan', String(planId));
        return res.json({ plan: enrichedPlan, reviews: maskAnonymousReviews(reviews) });
      } catch (err) {
        console.warn('[UniVerse Forum] getPostedCoursePlanById DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to load course plan.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const plan = store.coursePlans.find((p) => p.plan_id === planId);
    if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
    if (!plan.is_public && plan.user_id !== callerId) {
      return res.status(404).json({ error: 'Course plan not found.' });
    }
    const [enrichedPlan] = await withAuthorNames([plan]);
    const reviews = store.reviews.filter(
      (r) => r.target_type === 'course_plan' && r.target_id === String(planId)
    );
    return res.json({ plan: enrichedPlan, reviews: maskAnonymousReviews(reviews) });
  });

  router.delete('/api/course-plans/posts/:id', authenticateToken, async (req, res) => {
    const planId = parsePositiveInt(req.params.id);
    if (planId === null) return badRequest(res, 'Invalid course plan id.');

    if (forumDb) {
      try {
        const plan = await getPostedCoursePlanById(forumDb, planId);
        if (!plan) return res.status(404).json({ error: 'Course plan not found.' });
        if (plan.user_id !== sessionUserId(req)) return res.status(403).json({ error: 'Not authorized.' });
        await deletePostedCoursePlan(forumDb, planId);
        return res.json({ success: true, deleted_id: planId });
      } catch (err) {
        console.warn('[UniVerse Forum] deletePostedCoursePlan DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to delete course plan.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const idx = store.coursePlans.findIndex((p) => p.plan_id === planId);
    if (idx === -1) return res.status(404).json({ error: 'Course plan not found.' });
    if (store.coursePlans[idx].user_id !== sessionUserId(req)) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    store.coursePlans.splice(idx, 1);
    for (let i = store.reviews.length - 1; i >= 0; i--) {
      if (store.reviews[i].target_type === 'course_plan' && store.reviews[i].target_id === String(planId)) {
        store.reviews.splice(i, 1);
      }
    }
    return res.json({ success: true, deleted_id: planId });
  });

  // -------------------------------------------------------------------------
  // Roommate forum posts
  // -------------------------------------------------------------------------
  router.post('/api/forum/roommates', authenticateToken, async (req, res) => {
    const validation = validateRoommatePostBody(req.body, { requireTitleAndDescription: true });
    if (!validation.ok) return badRequest(res, validation.message);

    // requireTitleAndDescription guarantees title and description.
    const payload = {
      user_id: sessionUserId(req),
      ...validation.data,
      title: validation.data.title as string,
      description: validation.data.description as string,
      status: validation.data.status ?? 'open',
    };

    if (forumDb) {
      const post = await createRoommatePost(forumDb, payload);
      return res.status(201).json({ success: true, post });
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const now = new Date().toISOString();
    const post: MemoryRoommatePost = {
      budget_max: null,
      housing_status: null,
      location_preference: null,
      move_in_term: null,
      sleep_schedule: null,
      cleanliness: null,
      pets_ok: false,
      smoking_ok: false,
      contact_info: null,
      ...payload,
      post_id: store.nextPostId++,
      created_at: now,
      updated_at: now,
    };
    store.roommatePosts.push(post);
    return res.status(201).json({ success: true, post });
  });

  router.get('/api/forum/roommates', async (req, res) => {
    const { status = 'open', maxBudget, sleepSchedule, cleanliness, petsOk, smokingOk } = req.query as Record<string, unknown>;
    const { limit, offset } = clampPagination(req.query.limit, req.query.offset);

    if (!isOneOf(status, POST_STATUSES)) {
      return badRequest(res, `status must be one of: ${POST_STATUSES.join(', ')}.`);
    }
    if (maxBudget !== undefined && (!Number.isFinite(Number(maxBudget)) || Number(maxBudget) < 0)) {
      return badRequest(res, 'maxBudget must be a non-negative number.');
    }
    if (sleepSchedule !== undefined && !isOneOf(sleepSchedule, SLEEP_SCHEDULES)) {
      return badRequest(res, `sleepSchedule must be one of: ${SLEEP_SCHEDULES.join(', ')}.`);
    }
    if (cleanliness !== undefined && !isOneOf(cleanliness, CLEANLINESS_LEVELS)) {
      return badRequest(res, `cleanliness must be one of: ${CLEANLINESS_LEVELS.join(', ')}.`);
    }
    for (const flag of [petsOk, smokingOk]) {
      if (flag !== undefined && flag !== 'true' && flag !== 'false') {
        return badRequest(res, 'petsOk and smokingOk must be true or false.');
      }
    }

    const filters: RoommatePostFilterOptions = {
      status,
      limit,
      offset,
      ...(maxBudget !== undefined && { maxBudget: Number(maxBudget) }),
      ...(isOneOf(sleepSchedule, SLEEP_SCHEDULES) && { sleepSchedule }),
      ...(isOneOf(cleanliness, CLEANLINESS_LEVELS) && { cleanliness }),
      ...(petsOk !== undefined && { petsOk: petsOk === 'true' }),
      ...(smokingOk !== undefined && { smokingOk: smokingOk === 'true' }),
    };

    if (forumDb) {
      const result = await queryRoommatePosts(forumDb, filters);
      return res.json(result);
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    let filtered = store.roommatePosts.filter((p) => p.status === status);
    const { maxBudget: budgetLimit } = filters;
    if (budgetLimit !== undefined) {
      filtered = filtered.filter((p) => p.budget_max == null || p.budget_max <= budgetLimit);
    }
    if (filters.sleepSchedule) filtered = filtered.filter((p) => p.sleep_schedule === filters.sleepSchedule);
    if (filters.cleanliness) filtered = filtered.filter((p) => p.cleanliness === filters.cleanliness);
    if (filters.petsOk !== undefined) filtered = filtered.filter((p) => p.pets_ok === filters.petsOk);
    if (filters.smokingOk !== undefined) filtered = filtered.filter((p) => p.smoking_ok === filters.smokingOk);
    const page = filtered.slice(offset, offset + limit);
    return res.json({ posts: page, total: filtered.length });
  });

  router.get('/api/forum/roommates/:id', async (req, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (postId === null) return badRequest(res, 'Invalid post id.');

    if (forumDb) {
      const result = await getRoommatePostById(forumDb, postId);
      if (!result) return res.status(404).json({ error: 'Post not found.' });
      return res.json(result);
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const post = store.roommatePosts.find((p) => p.post_id === postId);
    if (!post) return res.status(404).json({ error: 'Post not found.' });
    const comments = store.comments.filter((c) => c.post_id === postId);
    return res.json({ post, comments });
  });

  router.put('/api/forum/roommates/:id', authenticateToken, async (req, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (postId === null) return badRequest(res, 'Invalid post id.');

    const validation = validateRoommatePostBody(req.body, { requireTitleAndDescription: false });
    if (!validation.ok) return badRequest(res, validation.message);
    const update = validation.data;

    if (forumDb) {
      try {
        const existing = await forumDb
          .selectFrom('roommate_posts')
          .selectAll()
          .where('post_id', '=', postId)
          .executeTakeFirst();
        if (!existing) return res.status(404).json({ error: 'Post not found.' });
        if (existing.user_id !== sessionUserId(req)) return res.status(403).json({ error: 'Not authorized.' });
        const post = await updateRoommatePost(forumDb, postId, update);
        return res.json({ success: true, post });
      } catch (err) {
        console.warn('[UniVerse Forum] updateRoommatePost DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to update post.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const idx = store.roommatePosts.findIndex((p) => p.post_id === postId);
    if (idx === -1) return res.status(404).json({ error: 'Post not found.' });
    if (store.roommatePosts[idx].user_id !== sessionUserId(req)) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    // Updateable allows Date timestamps; validation never sets them, so the merge stays string-dated.
    Object.assign(store.roommatePosts[idx], update as Partial<MemoryRoommatePost>, { updated_at: new Date().toISOString() });
    return res.json({ success: true, post: store.roommatePosts[idx] });
  });

  router.delete('/api/forum/roommates/:id', authenticateToken, async (req, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (postId === null) return badRequest(res, 'Invalid post id.');

    if (forumDb) {
      try {
        const existing = await forumDb
          .selectFrom('roommate_posts')
          .selectAll()
          .where('post_id', '=', postId)
          .executeTakeFirst();
        if (!existing) return res.status(404).json({ error: 'Post not found.' });
        if (existing.user_id !== sessionUserId(req)) return res.status(403).json({ error: 'Not authorized.' });
        await deleteRoommatePost(forumDb, postId);
        return res.json({ success: true, deleted_id: postId });
      } catch (err) {
        console.warn('[UniVerse Forum] deleteRoommatePost DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to delete post.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const idx = store.roommatePosts.findIndex((p) => p.post_id === postId);
    if (idx === -1) return res.status(404).json({ error: 'Post not found.' });
    if (store.roommatePosts[idx].user_id !== sessionUserId(req)) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    store.roommatePosts.splice(idx, 1);
    store.comments = store.comments.filter((c) => c.post_id !== postId);
    return res.json({ success: true, deleted_id: postId });
  });

  // -------------------------------------------------------------------------
  // Roommate post comments
  // -------------------------------------------------------------------------
  router.post('/api/forum/roommates/:id/comments', authenticateToken, async (req, res) => {
    const postId = parsePositiveInt(req.params.id);
    if (postId === null) return badRequest(res, 'Invalid post id.');

    const validation = validateCommentBody(req.body);
    if (!validation.ok) return badRequest(res, validation.message);
    const { content, parent_comment_id: parentCommentId } = validation.data;

    const payload = {
      post_id: postId,
      user_id: sessionUserId(req),
      content,
      parent_comment_id: parentCommentId,
    };

    if (forumDb) {
      const postExists = await forumDb
        .selectFrom('roommate_posts')
        .select('post_id')
        .where('post_id', '=', postId)
        .executeTakeFirst();
      if (!postExists) return res.status(404).json({ error: 'Post not found.' });

      if (parentCommentId !== null) {
        const parent = await forumDb
          .selectFrom('roommate_post_comments')
          .select(['comment_id', 'post_id'])
          .where('comment_id', '=', parentCommentId)
          .executeTakeFirst();
        if (!parent || parent.post_id !== postId) {
          return badRequest(res, 'parent_comment_id must belong to the same post.');
        }
      }

      const comment = await addCommentToPost(forumDb, payload);
      return res.status(201).json({ success: true, comment });
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const postExists = store.roommatePosts.find((p) => p.post_id === postId);
    if (!postExists) return res.status(404).json({ error: 'Post not found.' });

    if (parentCommentId !== null) {
      const parent = store.comments.find((c) => c.comment_id === parentCommentId);
      if (!parent || parent.post_id !== postId) {
        return badRequest(res, 'parent_comment_id must belong to the same post.');
      }
    }

    const comment: MemoryComment = {
      ...payload,
      comment_id: store.nextCommentId++,
      created_at: new Date().toISOString(),
    };
    store.comments.push(comment);
    return res.status(201).json({ success: true, comment });
  });

  router.delete('/api/forum/roommates/comments/:id', authenticateToken, async (req, res) => {
    const commentId = parsePositiveInt(req.params.id);
    if (commentId === null) return badRequest(res, 'Invalid comment id.');

    if (forumDb) {
      try {
        const existing = await forumDb
          .selectFrom('roommate_post_comments')
          .selectAll()
          .where('comment_id', '=', commentId)
          .executeTakeFirst();
        if (!existing) return res.status(404).json({ error: 'Comment not found.' });
        if (existing.user_id !== sessionUserId(req)) return res.status(403).json({ error: 'Not authorized.' });
        await deleteComment(forumDb, commentId);
        return res.json({ success: true, deleted_id: commentId });
      } catch (err) {
        console.warn('[UniVerse Forum] deleteComment DB error:', errorMessage(err));
        return res.status(500).json({ error: 'Failed to delete comment.' });
      }
    }
    if (!allowMemoryFallback) return storeUnavailable(res);

    const idx = store.comments.findIndex((c) => c.comment_id === commentId);
    if (idx === -1) return res.status(404).json({ error: 'Comment not found.' });
    if (store.comments[idx].user_id !== sessionUserId(req)) {
      return res.status(403).json({ error: 'Not authorized.' });
    }
    // Also remove child replies
    const idsToRemove = new Set([commentId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of store.comments) {
        if (c.parent_comment_id !== null && idsToRemove.has(c.parent_comment_id) && !idsToRemove.has(c.comment_id)) {
          idsToRemove.add(c.comment_id);
          changed = true;
        }
      }
    }
    store.comments = store.comments.filter((c) => !idsToRemove.has(c.comment_id));
    return res.json({ success: true, deleted_id: commentId });
  });

  return router;
}