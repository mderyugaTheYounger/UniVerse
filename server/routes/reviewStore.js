/**
 * server/routes/reviewStore.js
 *
 * Shared in-memory review store for development without PostgreSQL.
 *
 * Both the unified reviews router (server/routes/reviews.js) and the forum
 * router (server/routes/forum.js) import this same array reference, so a
 * review written through /api/reviews is visible to course-plan summaries
 * and vice versa. Only used when no forum database is configured.
 */

let nextIdSeq = 2000; // offset to avoid collisions with other in-memory id sequences

/** @type {object[]} */
export const inMemoryReviews = [];

/** @returns {number} the next in-memory review id */
export function nextReviewId() {
  return nextIdSeq++;
}
