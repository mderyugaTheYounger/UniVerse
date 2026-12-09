/**
 * Label lookup for the Forum page.
 *
 * A review row stores only `target_type` + `target_id`, so the Forum page
 * resolves the human-readable name itself. Course, major, and minor labels
 * come from the same endpoints the catalog uses; map place labels come from
 * /api/map-tacks (the list the map renders), with the bundled place list as a
 * fallback when that request fails.
 */

import { apiJson } from './http.ts';
import { allMockPlaces } from '../data/mappingData';

export interface ForumTab {
  id: string;
  label: string;
  type: string;
  place?: string;
}

export interface TargetLabel {
  label: string;
  badge: string;
}

export type TargetLabels = Record<string, Record<string, TargetLabel>>;

interface MapPlace {
  id: string;
  name: string;
  category: string;
}

/** Forum page categories, each one request against /api/reviews/recent. */
export const FORUM_TABS: ForumTab[] = [
  { id: 'all', label: 'All Reviews', type: 'all' },
  { id: 'housing', label: 'Housing', type: 'map_tack', place: 'housing' },
  { id: 'food', label: 'Food', type: 'map_tack', place: 'food' },
  { id: 'majors', label: 'Majors & Minors', type: 'major,minor' },
  { id: 'courses', label: 'Courses', type: 'course' },
];

/** Builds the /api/reviews/recent URL for one tab and page. */
export function recentReviewsUrl(tab: ForumTab, { limit, offset }: { limit: number; offset: number }): string {
  const params = new URLSearchParams({ type: tab.type, limit: String(limit), offset: String(offset) });
  if (tab.place) params.set('place', tab.place);
  return `/api/reviews/recent?${params}`;
}

/** Place id -> { label, badge }, from a list of map places. */
function buildPlaceLabels(places: MapPlace[]): Record<string, TargetLabel> {
  const labels: Record<string, TargetLabel> = {};
  for (const place of places) {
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
export async function loadTargetLabels(): Promise<TargetLabels> {
  const [mapTacks, courses, majors, minors] = await Promise.all([
    apiJson('/api/map-tacks').catch(() => null),
    apiJson('/api/courses').catch(() => []),
    apiJson('/api/majors').catch(() => []),
    apiJson('/api/minors').catch(() => []),
  ]);

  const places = Array.isArray(mapTacks?.places) ? mapTacks.places : allMockPlaces;
  const labels: TargetLabels = { map_tack: buildPlaceLabels(places), course: {}, major: {}, minor: {} };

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

const FALLBACK_BADGES: Record<string, string> = {
  map_tack: 'Campus place',
  course: 'Course',
  major: 'Major',
  minor: 'Minor',
};

/** Resolves one review's target name and badge, falling back to the raw id. */
export function describeTarget(
  labels: TargetLabels | null | undefined,
  review: { target_type: string; target_id: string },
): TargetLabel {
  const match = labels?.[review.target_type]?.[review.target_id];
  if (match) return match;
  return { label: review.target_id, badge: FALLBACK_BADGES[review.target_type] || 'Review' };
}
