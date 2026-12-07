/**
 * Label lookup for the Forum page.
 *
 * A review row stores only `target_type` + `target_id`, so the Forum page
 * resolves the human-readable name itself. Course, major, and minor labels
 * come from the same endpoints the catalog uses (so they follow the database
 * wiring when it lands); map place labels come from the bundled place list the
 * map renders from today.
 */

import { apiJson } from './http.js';
import { allMockPlaces } from '../data/mappingData';

/** Forum page categories, each one request against /api/reviews/recent. */
export const FORUM_TABS = [
  { id: 'all', label: 'All Reviews', type: 'all' },
  { id: 'places', label: 'Housing & Food', type: 'map_tack' },
  { id: 'majors', label: 'Majors & Minors', type: 'major,minor' },
  { id: 'courses', label: 'Courses', type: 'course' },
];

/** Place id -> { label, badge }, from the bundled campus place list. */
function buildPlaceLabels() {
  const labels = {};
  for (const place of allMockPlaces) {
    labels[place.id] = {
      label: place.name,
      badge: place.category === 'housing' ? 'Housing' : 'Food',
    };
  }
  return labels;
}

/**
 * Builds a `target_type -> target_id -> { label, badge }` lookup.
 * A failed lookup never blocks the feed: unknown targets fall back to their id.
 */
export async function loadTargetLabels() {
  const labels = { map_tack: buildPlaceLabels(), course: {}, major: {}, minor: {} };

  const [courses, majors, minors] = await Promise.all([
    apiJson('/api/courses').catch(() => []),
    apiJson('/api/majors').catch(() => []),
    apiJson('/api/minors').catch(() => []),
  ]);

  for (const course of Array.isArray(courses) ? courses : []) {
    const code = [course.alpha_code, course.numeric_code].filter(Boolean).join(' ');
    labels.course[course.course_id] = { label: course.title, badge: code || 'Course' };
  }
  for (const major of Array.isArray(majors) ? majors : []) {
    labels.major[major.major_id] = { label: major.title, badge: major.type ? `Major ${major.type}` : 'Major' };
  }
  for (const minor of Array.isArray(minors) ? minors : []) {
    labels.minor[minor.minor_id] = { label: minor.title, badge: 'Minor' };
  }

  return labels;
}

const FALLBACK_BADGES = {
  map_tack: 'Campus place',
  course: 'Course',
  major: 'Major',
  minor: 'Minor',
};

/** Resolves one review's target name and badge, falling back to the raw id. */
export function describeTarget(labels, review) {
  const match = labels?.[review.target_type]?.[review.target_id];
  if (match) return match;
  return { label: review.target_id, badge: FALLBACK_BADGES[review.target_type] || 'Review' };
}
