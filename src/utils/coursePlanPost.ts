export type PlanSemester = 'unassigned' | 'fall' | 'spring' | 'summer';

/** One term of a posted plan's `plan_data`. */
export interface PlanTerm {
  year: number;
  semester: PlanSemester;
  courses: string[];
}

/** The plan entry fields buildPlanDataFromEntries reads. */
export interface PlanEntryLike {
  course_id?: unknown;
  plan_year?: unknown;
  plan_semester?: unknown;
}

const SEMESTER_SORT_ORDER: Record<string, number> = {
  unassigned: 0,
  fall: 1,
  spring: 2,
  summer: 3,
};

const VALID_SEMESTERS = new Set<unknown>(['unassigned', 'fall', 'spring', 'summer']);

/**
 * Converts flat `course_plan_entries` rows into the `plan_data` payload expected
 * by `POST /api/course-plans/posts`:
 *   [{ year: number, semester: 'unassigned'|'fall'|'spring'|'summer', courses: string[] }]
 */
export function buildPlanDataFromEntries(planEntries: readonly (PlanEntryLike | null | undefined)[] | null | undefined): PlanTerm[] {
  if (!Array.isArray(planEntries) || planEntries.length === 0) return [];

  const buckets = new Map<string, PlanTerm>();
  for (const entry of planEntries) {
    const courseId = typeof entry?.course_id === 'string' ? entry.course_id.trim() : '';
    if (!courseId) continue;

    const rawYear = Number(entry?.plan_year);
    const year = Number.isInteger(rawYear) && rawYear >= 0 ? rawYear : 0;
    const semester = VALID_SEMESTERS.has(entry?.plan_semester) ? (entry?.plan_semester as PlanSemester) : 'unassigned';
    const key = `${year}:${semester}`;

    if (!buckets.has(key)) {
      buckets.set(key, { year, semester, courses: [] });
    }
    const bucket = buckets.get(key)!;
    if (!bucket.courses.includes(courseId)) {
      bucket.courses.push(courseId);
    }
  }

  return sortPlanTerms(Array.from(buckets.values()));
}

/** Sorts `plan_data` terms chronologically (unassigned first, then Year 1..N Fall/Spring/Summer). */
export function sortPlanTerms<T extends Partial<PlanTerm>>(planData: readonly T[] | null | undefined): T[] {
  if (!Array.isArray(planData)) return [];
  return [...planData].sort((a, b) => {
    const yearDiff = (Number(a?.year) || 0) - (Number(b?.year) || 0);
    if (yearDiff !== 0) return yearDiff;
    const semA = SEMESTER_SORT_ORDER[a?.semester ?? ''] ?? 99;
    const semB = SEMESTER_SORT_ORDER[b?.semester ?? ''] ?? 99;
    return semA - semB;
  });
}

/** Formats a `(year, semester)` term heading for display. */
export function formatPlanTermLabel(year: number | null | undefined, semester: string | null | undefined): string {
  if (!year || semester === 'unassigned') return 'Unassigned Courses';
  const cap = typeof semester === 'string' && semester.length > 0
    ? semester.charAt(0).toUpperCase() + semester.slice(1)
    : 'Term';
  return `Year ${year} — ${cap}`;
}

/** Counts total courses across a `plan_data` term array. */
export function countPlanCourses(planData: readonly (Partial<PlanTerm> | null | undefined)[] | null | undefined): number {
  if (!Array.isArray(planData)) return 0;
  return planData.reduce(
    (sum, term) => sum + (Array.isArray(term?.courses) ? term.courses.length : 0),
    0
  );
}

/** Returns true when a plan API error indicates the plan database is not configured/available (503). */
export function isPlanUnavailableError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { status?: unknown }).status === 503;
}

/**
 * Resolves which error message should be shown in the CourseCatalogPage alert banner:
 * passive 503 unavailability is suppressed while browsing courses/majors/minors and
 * surfaced only on the Saved Plans tab or after an explicit plan action fails.
 */
export function getVisiblePlanError({
  activeTab,
  planError,
  planUnavailableError,
}: {
  activeTab: string;
  planError: string | null;
  planUnavailableError: string | null;
}): string | null {
  if (planError) return planError;
  return activeTab === 'plans' ? planUnavailableError : null;
}
