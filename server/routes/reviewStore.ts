/**
 * server/routes/reviewStore.ts
 *
 * Shared in-memory review store for development without PostgreSQL.
 *
 * Both the unified reviews router (server/routes/reviews.js) and the forum
 * router (server/routes/forum.js) import this same array reference, so a
 * review written through /api/reviews is visible to course-plan summaries
 * and vice versa. Only used when no forum database is configured.
 */

import type { PostedCoursePlan, Review } from '../../src/database/forumDB.ts';

/** A review kept in memory: timestamps are ISO strings rather than Dates. */
export interface MemoryReview extends Omit<Review, 'created_at' | 'updated_at'> {
  created_at: string;
  updated_at: string;
  reviewerName?: string;
}

/** A posted course plan kept in memory: timestamps are ISO strings rather than Dates. */
export interface MemoryCoursePlan extends Omit<PostedCoursePlan, 'created_at' | 'updated_at'> {
  created_at: string;
  updated_at: string;
}

let nextIdSeq = 2000; // offset to avoid collisions with other in-memory id sequences
let nextPlanSeq = 5000;

export const inMemoryReviews: MemoryReview[] = [];

export const inMemoryCoursePlans: MemoryCoursePlan[] = [];

/** Returns the next in-memory review id. */
export function nextReviewId(): number {
  return nextIdSeq++;
}

/** Returns the next in-memory posted course plan id. */
export function nextCoursePlanId(): number {
  return nextPlanSeq++;
}
