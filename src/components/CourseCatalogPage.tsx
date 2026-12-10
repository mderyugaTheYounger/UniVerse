import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import './CourseCatalogPage.css';
import PrereqTreeViewer from './PrereqTreeViewer';
import CourseReviewsPanel from './CourseReviewsPanel';
import CoursePlanPublishModal from './CoursePlanPublishModal';
import { apiJson } from '../api/http';
import useAccessibleDialog from '../hooks/useAccessibleDialog';
import {
  mockCourses,
  mockMajors,
  mockMinors,
} from '../data/mockCourseData';
import {
  getVisiblePlanError,
  isPlanUnavailableError,
} from '../utils/coursePlanPost';
import type { AppUser } from '../types/user';
import type { MajorSummary } from '../types/coursePlan';
import type { Prerequisite } from './prereqGraph';

// ============================================================================
// Skeleton API Layer
// Replace the mock implementations below with real fetch/React Query calls
// once the CourseDB API is available.
//
// Expected endpoints (align with courseDB.ts / coursePlanDB.ts schema):
//   GET  /api/departments                               → Department[]
//   GET  /api/courses?department=&level=&credits=&q=    → Course[]  (paginated)
//   GET  /api/courses/:course_id/prerequisites          → Course[]
//   GET  /api/majors                                    → Major[]
//   GET  /api/majors/:major_id/courses                  → Course[]
//   GET  /api/minors                                    → Minor[]
//   GET  /api/minors/:minor_id/courses                  → Course[]
//   GET  /api/plan?user_id=                             → CoursePlanEntry[]
//   POST /api/plan                                      → CoursePlanEntry   (save entry)
//   PUT  /api/plan/:entry_id                            → CoursePlanEntry   (move entry)
//   DELETE /api/plan/:entry_id                          → { success: true }
// ============================================================================

interface Department {
  alpha_code: string;
  department_name: string;
}

interface Course {
  course_id: string;
  alpha_code: string;
  numeric_code: string;
  title: string;
  description: string | null;
  credit_hours: number;
}

interface Major extends MajorSummary {
  description?: string | null;
}

interface Minor {
  minor_id: string;
  alpha_code: string;
  title: string;
  description?: string | null;
}

interface MajorWithCourses {
  major: Major;
  courses: Course[];
}

interface MinorWithCourses {
  minor: Minor;
  courses: Course[];
}

/**
 * A saved plan entry. Optimistic entries carry a 'tmp-…' string id until the
 * server responds; `_course` is a local denormalized ref for display.
 */
interface PlanEntry {
  entry_id: number | string;
  user_id: number;
  course_id: string;
  plan_year: number;
  plan_semester: string;
  notes: string | null;
  _course?: Course;
}

interface CourseFilters {
  department?: string;
  level?: string;
  credits?: string;
  q?: string;
}

type CatalogTab = 'courses' | 'majors' | 'minors' | 'plans';
type MovePlanEntry = (entryId: PlanEntry['entry_id'], planYear: number, planSemester: string) => void;
type RemovePlanEntry = (entryId: PlanEntry['entry_id']) => void;

/** The user's id under either field name the app uses. */
function userIdOf(user: AppUser): number | undefined {
  return user.user_id ?? user.id;
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : '';
}

/**
 * Fetches departments from the CourseDB API.
 */
async function apiFetchDepartments(): Promise<Department[]> {
  return await apiJson('/api/departments');
}

/**
 * Fetches courses from the CourseDB API, applying server-side filters.
 * Mirrors: db.selectFrom('courses').where(...) in courseDB.ts
 */
async function apiFetchCourses(params: CourseFilters = {}): Promise<Course[]> {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'ALL') {
      query.set(k, String(v));
    }
  });
  const qs = query.toString();
  return await apiJson(qs ? `/api/courses?${qs}` : '/api/courses');
}

/**
 * Fetches prerequisite courses for a given course_id.
 * Mirrors: prerequisites table join in courseDB.ts
 */
async function apiFetchPrerequisites(courseId: string): Promise<Course[]> {
  try {
    return await apiJson(`/api/courses/${encodeURIComponent(courseId)}/prerequisites`);
  } catch (err) {
    console.warn('apiFetchPrerequisites failed:', err);
    return [];
  }
}

/**
 * Fetches all prerequisite edges ({ course_id, required_course_id }) in one batch.
 */
async function apiFetchAllPrerequisites(): Promise<Prerequisite[]> {
  try {
    const data = await apiJson('/api/courses/prerequisites');
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.warn('apiFetchAllPrerequisites failed:', err);
    return [];
  }
}

/**
 * Fetches majors with their required courses from the CourseDB API.
 * Mirrors: major_requirements join in courseDB.ts
 */
async function apiFetchMajorsWithCourses(): Promise<MajorWithCourses[]> {
  const majors: (Major & { courses: Course[] })[] = await apiJson('/api/majors?include=courses');
  return majors.map(({ courses, ...major }) => ({ major, courses }));
}

/**
 * Fetches minors with their required courses from the CourseDB API.
 */
async function apiFetchMinorsWithCourses(): Promise<MinorWithCourses[]> {
  const minors: (Minor & { courses: Course[] })[] = await apiJson('/api/minors?include=courses');
  return minors.map(({ courses, ...minor }) => ({ minor, courses }));
}

/**
 * Fetches saved course plan entries for the authenticated user.
 * Mirrors: course_plan_entries table in coursePlanDB.ts
 */
async function apiFetchPlan(): Promise<PlanEntry[]> {
  return await apiJson('/api/plan');
}

/**
 * Saves a course plan entry (adds course to a semester slot or the unassigned bucket).
 * Mirrors: INSERT INTO course_plan_entries in coursePlanDB.ts
 */
async function apiSavePlanEntry(
  entry: Pick<PlanEntry, 'course_id' | 'plan_year' | 'plan_semester' | 'notes'>,
): Promise<PlanEntry> {
  return await apiJson('/api/plan', {
    method: 'POST',
    body: JSON.stringify(entry),
  });
}

/**
 * Saves multiple courses to the user's plan in a single request, skipping duplicates.
 */
async function apiSavePlanEntriesBulk(
  courseIds: string[],
): Promise<{ entries?: PlanEntry[]; addedCount?: number; skippedCount?: number } | null> {
  return await apiJson('/api/plan/bulk', {
    method: 'POST',
    body: JSON.stringify({ course_ids: courseIds }),
  });
}

/**
 * Moves a course plan entry to a different year/semester slot (or back to unassigned).
 * Mirrors: UPDATE course_plan_entries SET plan_year, plan_semester in coursePlanDB.ts
 */
async function apiMovePlanEntry(
  entryId: PlanEntry['entry_id'],
  update: Pick<PlanEntry, 'plan_year' | 'plan_semester'>,
): Promise<PlanEntry> {
  return await apiJson(`/api/plan/${encodeURIComponent(entryId)}`, {
    method: 'PUT',
    body: JSON.stringify(update),
  });
}

/**
 * Removes a course plan entry entirely.
 * Mirrors: DELETE FROM course_plan_entries in coursePlanDB.ts
 */
async function apiDeletePlanEntry(entryId: PlanEntry['entry_id']): Promise<void> {
  await apiJson(`/api/plan/${encodeURIComponent(entryId)}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// Custom hook: debounce
// ============================================================================
function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

// ============================================================================
// Sub-component: SkeletonRows — loading placeholder rows
// ============================================================================
function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="course-list-row course-list-row--skeleton" aria-hidden="true">
          <div className="skeleton-cell skeleton-code" />
          <div className="skeleton-cell skeleton-title" />
          <div className="skeleton-cell skeleton-dept" />
          <div className="skeleton-cell skeleton-credits" />
          <div className="skeleton-cell skeleton-prereq" />
        </div>
      ))}
    </>
  );
}

// ============================================================================
// Sub-component: CourseListRow — single expandable course row
// ============================================================================
interface CourseListRowProps {
  course: Course;
  isInPlan: boolean;
  onAddToPlan: (course: Course) => void;
  currentUser?: AppUser | null;
  onNavigateToSignIn?: () => void;
}

function CourseListRow({ course, isInPlan, onAddToPlan, currentUser, onNavigateToSignIn }: CourseListRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [prereqs, setPrereqs] = useState<Course[] | null>(null); // null = not yet fetched
  const [loadingPrereqs, setLoadingPrereqs] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);

  const handleExpand = useCallback(async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && prereqs === null) {
      setLoadingPrereqs(true);
      try {
        const data = await apiFetchPrerequisites(course.course_id);
        setPrereqs(data);
      } finally {
        setLoadingPrereqs(false);
      }
    }
  }, [expanded, prereqs, course.course_id]);

  return (
    <article className={`course-list-row ${expanded ? 'course-list-row--expanded' : ''}`}>
      {/* Collapsed summary row */}
      <button
        type="button"
        className="course-row-summary"
        onClick={handleExpand}
        aria-expanded={expanded}
        aria-controls={`course-detail-${course.course_id}`}
      >
        <span className="course-row-code">
          <span className="course-code-badge">
            {course.alpha_code} {course.numeric_code}
          </span>
        </span>
        <span className="course-row-title">{course.title}</span>
        <span className="course-row-dept">{course.alpha_code}</span>
        <span className="course-row-credits">{course.credit_hours} cr</span>
        <span className="course-row-chevron" aria-hidden="true">
          {expanded ? '▲' : '▼'}
        </span>
      </button>

      {/* Expanded detail panel */}
      {expanded && (
        <div
          id={`course-detail-${course.course_id}`}
          className="course-row-detail"
          ref={detailRef}
        >
          <p className="course-detail-desc">{course.description}</p>

          <div className="course-detail-meta">
            <div className="course-detail-meta-item">
              <span className="course-meta-label">Credit Hours</span>
              <span>{course.credit_hours}</span>
            </div>
            <div className="course-detail-meta-item">
              <span className="course-meta-label">Department</span>
              <span>{course.alpha_code}</span>
            </div>
            <div className="course-detail-meta-item">
              <span className="course-meta-label">Course Code</span>
              <span>{course.numeric_code}</span>
            </div>
          </div>

          <div className="course-detail-prereqs">
            <span className="course-meta-label">Prerequisites</span>
            {loadingPrereqs ? (
              <div className="prereq-loading">Loading prerequisites…</div>
            ) : prereqs === null ? null : prereqs.length === 0 ? (
              <span className="course-none-tag">None — open to all eligible undergraduates</span>
            ) : (
              <div className="course-tag-group">
                {prereqs.map((pr) => (
                  <span key={pr.course_id} className="course-prereq-tag">
                    {pr.alpha_code} {pr.numeric_code}: {pr.title}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="course-detail-actions">
            <button
              type="button"
              className={isInPlan ? 'btn-secondary btn--active' : 'btn-primary'}
              onClick={() => !isInPlan && onAddToPlan(course)}
              aria-disabled={isInPlan}
            >
              {isInPlan ? 'Added to Plan' : 'Add to Plan'}
            </button>
          </div>

          <CourseReviewsPanel
            course={course}
            currentUser={currentUser}
            onNavigateToSignIn={onNavigateToSignIn}
          />
        </div>
      )}
    </article>
  );
}

// ============================================================================
// Sub-component: CourseListHeader — sortable column header row
// ============================================================================
function CourseListHeader() {
  return (
    <div className="course-list-header" aria-hidden="true">
      <span className="course-row-code">Code</span>
      <span className="course-row-title">Title</span>
      <span className="course-row-dept">Dept</span>
      <span className="course-row-credits">Credits</span>
      <span className="course-row-chevron" />
    </div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================
interface CourseCatalogPageProps {
  currentUser?: AppUser | null;
  isSeekingRoommate?: boolean;
  onNavigateToLanding?: () => void;
  onNavigateToMap?: () => void;
  onNavigateToRoommates?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSignIn?: () => void;
  onNavigateToForum?: () => void;
  onLogout?: () => void;
}

export default function CourseCatalogPage({
  currentUser,
  isSeekingRoommate,
  onNavigateToLanding,
  onNavigateToRoommates,
  onNavigateToMap,
  onNavigateToProfile,
  onNavigateToSignIn,
  onNavigateToForum,
  onLogout,
}: CourseCatalogPageProps) {
  // ---- Tab state ----
  const [activeTab, setActiveTab] = useState<CatalogTab>('courses');

  // ---- Course filter state ----
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [selectedLevel, setSelectedLevel] = useState('ALL');
  const [selectedCredits, setSelectedCredits] = useState('ALL');
  const debouncedQuery = useDebounce(searchQuery, 280);

  // ---- API data state ----
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [allCatalogCourses, setAllCatalogCourses] = useState<Course[]>([]);
  const [prerequisiteEdges, setPrerequisiteEdges] = useState<Prerequisite[]>([]);
  const [majorsData, setMajorsData] = useState<MajorWithCourses[]>([]);
  const [minorsData, setMinorsData] = useState<MinorWithCourses[]>([]);
  const [loadingDepts, setLoadingDepts] = useState(false);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [loadingMajors, setLoadingMajors] = useState(false);
  const [loadingMinors, setLoadingMinors] = useState(false);
  const [courseError, setCourseError] = useState<string | null>(null);
  const [majorsError, setMajorsError] = useState<string | null>(null);
  const [minorsError, setMinorsError] = useState<string | null>(null);
  const [courseRefreshKey, setCourseRefreshKey] = useState(0);
  const [majorsRefreshKey, setMajorsRefreshKey] = useState(0);
  const [minorsRefreshKey, setMinorsRefreshKey] = useState(0);

  // ---- Saved Plan state ----
  // planEntries shape: { entry_id, course_id, plan_year, plan_semester, notes }
  // plan_year=0 / plan_semester='unassigned' represents the unassigned bucket.
  const [planEntries, setPlanEntries] = useState<PlanEntry[]>([]);
  const [planYears, setPlanYears] = useState(4);       // user can extend beyond 4
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planUnavailableError, setPlanUnavailableError] = useState<string | null>(null);
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [bulkAddingKey, setBulkAddingKey] = useState<string | null>(null);
  const [loginPromptTarget, setLoginPromptTarget] = useState<{ label: string } | null>(null); // item awaiting auth

  // Courses lookup map for plan display (merge API list + mock fallback).
  // Keep this separate from planEntries so loading the plan cannot retrigger
  // the plan request whenever an entry is merged into state.
  const catalogCourseMap = useMemo(() => {
    const map: Record<string, Course> = {};
    mockCourses.forEach((c) => { map[c.course_id] = c; });
    allCatalogCourses.forEach((c) => { map[c.course_id] = c; });
    return map;
  }, [allCatalogCourses]);

  // Load departments, full course lookup, and prerequisite edges once on mount
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (!cancelled) setLoadingDepts(true);
      try {
        const [nextDepartments, allCourses, prerequisites] = await Promise.all([
          apiFetchDepartments(),
          apiFetchCourses(),
          apiFetchAllPrerequisites(),
        ]);
        if (cancelled) return;
        setDepartments(nextDepartments);
        setAllCatalogCourses(allCourses);
        setPrerequisiteEdges(prerequisites);
      } catch (err) {
        if (!cancelled) console.warn('Initial catalog lookup failed:', err);
      } finally {
        if (!cancelled) setLoadingDepts(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Load courses whenever filters change (debounced query)
  useEffect(() => {
    if (activeTab !== 'courses') return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingCourses(true);
      setCourseError(null);
      try {
        const nextCourses = await apiFetchCourses({
          department: selectedDept,
          level: selectedLevel,
          credits: selectedCredits,
          q: debouncedQuery,
        });
        if (!cancelled) setCourses(nextCourses);
      } catch (err) {
        if (!cancelled) setCourseError(messageOf(err));
      } finally {
        if (!cancelled) setLoadingCourses(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab, selectedDept, selectedLevel, selectedCredits, debouncedQuery, courseRefreshKey]);

  // Load majors when that tab becomes active
  useEffect(() => {
    if (activeTab !== 'majors' || majorsData.length > 0) return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingMajors(true);
      setMajorsError(null);
      try {
        const data = await apiFetchMajorsWithCourses();
        if (!cancelled) setMajorsData(data);
      } catch (err) {
        if (!cancelled) setMajorsError(messageOf(err) || 'Could not load majors.');
      } finally {
        if (!cancelled) setLoadingMajors(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab, majorsData.length, majorsRefreshKey]);

  // Load minors when that tab becomes active
  useEffect(() => {
    if (activeTab !== 'minors' || minorsData.length > 0) return;
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingMinors(true);
      setMinorsError(null);
      try {
        const data = await apiFetchMinorsWithCourses();
        if (!cancelled) setMinorsData(data);
      } catch (err) {
        if (!cancelled) setMinorsError(messageOf(err) || 'Could not load minors.');
      } finally {
        if (!cancelled) setLoadingMinors(false);
      }
    })();
    return () => { cancelled = true; };
  }, [activeTab, minorsData.length, minorsRefreshKey]);

  // Load saved plan whenever authenticated so all tabs reflect saved state accurately
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      await Promise.resolve();
      if (cancelled) return;

      if (!currentUser) {
        setPlanEntries([]);
        setPlanLoading(false);
        setPlanUnavailableError(null);
        return;
      }

      setPlanLoading(true);
      try {
        const serverEntries = await apiFetchPlan();
        if (cancelled || !Array.isArray(serverEntries)) return;
        const activeUserId = userIdOf(currentUser);
        setPlanEntries((prev) => {
          const serverMap = new Map(serverEntries.map((e) => [e.course_id, e]));
          const pendingLocal = prev.filter(
            (e) =>
              String(e.entry_id).startsWith('tmp-') &&
              e.user_id === activeUserId &&
              !serverMap.has(e.course_id)
          );
          const merged = serverEntries.map((e) => {
            const existing = prev.find((p) => p.course_id === e.course_id);
            return {
              ...e,
              _course: existing?._course ?? catalogCourseMap[e.course_id],
            };
          });
          return [...merged, ...pendingLocal];
        });
        setPlanError(null);
        setPlanUnavailableError(null);
      } catch (err) {
        if (!cancelled) {
          console.warn('Failed to load plan entries:', err);
          if (isPlanUnavailableError(err)) {
            setPlanUnavailableError(messageOf(err) || 'Course plan database is not configured.');
          } else {
            setPlanError(messageOf(err) || 'Could not load your saved course plan.');
          }
        }
      } finally {
        if (!cancelled) setPlanLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [currentUser, activeTab, catalogCourseMap]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedDept('ALL');
    setSelectedLevel('ALL');
    setSelectedCredits('ALL');
  };

  /**
   * Called from the course list "Add to Plan" button.
   * Prompts guests to sign in; for authenticated users, saves to the unassigned bucket
   * while keeping the user on their current tab.
   */
  const handleAddToPlan = useCallback(
    (course: Course) => {
      if (!currentUser) {
        setLoginPromptTarget({
          label: `${course.alpha_code} ${course.numeric_code}: ${course.title}`,
        });
        return;
      }

      const userId = userIdOf(currentUser);
      if (userId === undefined) return;

      // Check for duplicate for the active user
      if (planEntries.some((e) => e.course_id === course.course_id && e.user_id === userId)) {
        return;
      }
      setPlanError(null);
      setPlanNotice(null);

      const optimistic: PlanEntry = {
        entry_id: `tmp-${Date.now()}-${course.course_id}`,
        user_id: userId,
        course_id: course.course_id,
        plan_year: 0,
        plan_semester: 'unassigned',
        notes: null,
        _course: course, // local denormalized ref for display
      };

      setPlanEntries((prev) => [...prev, optimistic]);

      apiSavePlanEntry({
        course_id: course.course_id,
        plan_year: 0,
        plan_semester: 'unassigned',
        notes: null,
      })
        .then((saved) => {
          setPlanEntries((prev) => {
            const hasOptimistic = prev.some((e) => e.entry_id === optimistic.entry_id);
            if (hasOptimistic) {
              return prev.map((e) =>
                e.entry_id === optimistic.entry_id ? { ...saved, _course: course } : e
              );
            }
            if (!prev.some((e) => e.course_id === course.course_id)) {
              return [...prev, { ...saved, _course: course }];
            }
            return prev;
          });
          setPlanNotice(`Added ${course.alpha_code} ${course.numeric_code} to your plan.`);
        })
        .catch((err) => {
          console.error('Failed to save plan entry to API:', err);
          setPlanEntries((prev) => prev.filter((e) => e.entry_id !== optimistic.entry_id));
          setPlanError(messageOf(err) || `Could not add ${course.alpha_code} ${course.numeric_code} to your plan.`);
        });
    },
    [currentUser, planEntries]
  );

  /**
   * Adds every missing course from a major or minor to the user's plan in one click
   * without leaving the current tab.
   */
  const handleAddAllToPlan = useCallback(
    async (coursesList: Course[], groupLabel: string, groupKey: string) => {
      if (!Array.isArray(coursesList) || coursesList.length === 0) return;

      if (!currentUser) {
        setLoginPromptTarget({
          label: `all courses in ${groupLabel}`,
        });
        return;
      }

      const userId = userIdOf(currentUser);
      const existingIds = new Set(
        planEntries.filter((e) => e.user_id === userId).map((e) => e.course_id)
      );
      const uniqueMissing: Course[] = [];
      const seenIds = new Set<string>();
      for (const course of coursesList) {
        if (!course?.course_id || existingIds.has(course.course_id) || seenIds.has(course.course_id)) {
          continue;
        }
        seenIds.add(course.course_id);
        uniqueMissing.push(course);
      }

      if (uniqueMissing.length === 0) {
        setPlanError(null);
        setPlanNotice(`All courses in ${groupLabel} are already in your plan.`);
        return;
      }

      setBulkAddingKey(groupKey);
      setPlanError(null);
      setPlanNotice(null);

      try {
        const missingById = new Map(uniqueMissing.map((c) => [c.course_id, c]));
        const result = await apiSavePlanEntriesBulk(uniqueMissing.map((c) => c.course_id));
        const returnedEntries = Array.isArray(result?.entries) ? result.entries : [];

        setPlanEntries((prev) => {
          const next = [...prev];
          const indexByCourseId = new Map(next.map((e, idx) => [e.course_id, idx]));
          for (const entry of returnedEntries) {
            const enriched: PlanEntry = {
              ...entry,
              _course: missingById.get(entry.course_id) ?? catalogCourseMap[entry.course_id],
            };
            const existingIdx = indexByCourseId.get(entry.course_id);
            if (existingIdx !== undefined) {
              next[existingIdx] = { ...next[existingIdx], ...enriched };
            } else {
              indexByCourseId.set(entry.course_id, next.length);
              next.push(enriched);
            }
          }
          return next;
        });

        const addedCount = Number(result?.addedCount ?? 0);
        const skippedCount = Number(result?.skippedCount ?? 0);
        if (addedCount > 0 && skippedCount > 0) {
          setPlanNotice(
            `Added ${addedCount} course${addedCount !== 1 ? 's' : ''} from ${groupLabel} to your plan (${skippedCount} already in plan).`
          );
        } else if (addedCount > 0) {
          setPlanNotice(
            `Added ${addedCount} course${addedCount !== 1 ? 's' : ''} from ${groupLabel} to your plan.`
          );
        } else {
          setPlanNotice(`All courses in ${groupLabel} are already in your plan.`);
        }
      } catch (err) {
        console.error('Failed to bulk-add plan entries:', err);
        setPlanError(messageOf(err) || `Could not add courses from ${groupLabel} to your plan.`);
      } finally {
        setBulkAddingKey(null);
      }
    },
    [currentUser, planEntries, catalogCourseMap]
  );

  /**
   * Move a plan entry to a different year/semester (or back to unassigned).
   */
  const handleMovePlanEntry = useCallback(
    (entryId: PlanEntry['entry_id'], plan_year: number, plan_semester: string) => {
      if (!currentUser || String(entryId).startsWith('tmp-')) return;
      setPlanError(null);
      let previousEntry: PlanEntry | null = null;
      setPlanEntries((prev) =>
        prev.map((e) => {
          if (e.entry_id === entryId) {
            previousEntry = e;
            return { ...e, plan_year, plan_semester };
          }
          return e;
        })
      );
      apiMovePlanEntry(entryId, { plan_year, plan_semester }).catch((err) => {
        console.error('Failed to move plan entry:', err);
        if (previousEntry) {
          const restored: PlanEntry = previousEntry;
          setPlanEntries((prev) =>
            prev.map((e) => (e.entry_id === entryId ? restored : e))
          );
        }
        setPlanError(messageOf(err) || 'Could not update course semester.');
      });
    },
    [currentUser]
  );

  /**
   * Remove a course from the plan entirely.
   */
  const handleRemovePlanEntry = useCallback(
    (entryId: PlanEntry['entry_id']) => {
      if (!currentUser || String(entryId).startsWith('tmp-')) return;
      setPlanError(null);
      let removedEntry: PlanEntry | null = null;
      let removedIndex = -1;
      setPlanEntries((prev) => {
        removedIndex = prev.findIndex((e) => e.entry_id === entryId);
        if (removedIndex !== -1) removedEntry = prev[removedIndex];
        return prev.filter((e) => e.entry_id !== entryId);
      });
      apiDeletePlanEntry(entryId).catch((err) => {
        console.error('Failed to delete plan entry:', err);
        if (removedEntry) {
          const restored: PlanEntry = removedEntry;
          setPlanEntries((prev) => {
            if (prev.some((e) => e.entry_id === entryId)) return prev;
            const copy = [...prev];
            copy.splice(Math.min(removedIndex, copy.length), 0, restored);
            return copy;
          });
        }
        setPlanError(messageOf(err) || 'Could not remove course from your plan.');
      });
    },
    [currentUser]
  );

  const activeUserId = currentUser ? (userIdOf(currentUser) ?? null) : null;
  const visiblePlanEntries = useMemo(
    () => (activeUserId === null ? [] : planEntries.filter((e) => e.user_id === activeUserId)),
    [activeUserId, planEntries]
  );
  const planCourseIds = useMemo(
    () => new Set(visiblePlanEntries.map((e) => e.course_id)),
    [visiblePlanEntries]
  );
  const visiblePlanError = getVisiblePlanError({
    activeTab,
    planError,
    planUnavailableError,
  });

  // Credit hour options derived from loaded courses (falling back to mock list before load)
  const creditOptions = useMemo(() => {
    const source = allCatalogCourses.length > 0 ? allCatalogCourses : mockCourses;
    const unique = [...new Set(source.map((c) => c.credit_hours))].sort((a, b) => a - b);
    return unique;
  }, [allCatalogCourses]);

  const activeFiltersCount = [
    selectedDept !== 'ALL',
    selectedLevel !== 'ALL',
    selectedCredits !== 'ALL',
    searchQuery.trim() !== '',
  ].filter(Boolean).length;

  // Courses lookup map for plan display (merge API list + mock fallback + plan entry refs)
  const courseMap = useMemo(() => {
    const map: Record<string, Course> = { ...catalogCourseMap };
    planEntries.forEach((e) => {
      if (e._course && e._course.course_id) {
        map[e._course.course_id] = e._course;
      }
    });
    return map;
  }, [catalogCourseMap, planEntries]);

  const prereqCoursesById = useMemo(() => {
    const grouped: Record<string, Course[]> = {};
    for (const edge of prerequisiteEdges) {
      const reqCourse = courseMap[edge.required_course_id];
      if (!reqCourse) continue;
      if (!grouped[edge.course_id]) grouped[edge.course_id] = [];
      grouped[edge.course_id].push(reqCourse);
    }
    return grouped;
  }, [prerequisiteEdges, courseMap]);

  return (
    <div className="catalog-page">
      {/* ---- Top Navigation Header ---- */}
      <header className="catalog-header">
        <div className="catalog-header-left">
          <button
            type="button"
            className="catalog-header-brand"
            onClick={onNavigateToLanding}
            title="Go to UniVerse Home"
          >
            UniVerse
          </button>
          <button type="button" className="catalog-back-btn" onClick={onNavigateToLanding}>
            &larr; Back to Home
          </button>
        </div>

        <nav className="catalog-header-nav" aria-label="Catalog Navigation">
          <button
            type="button"
            className="catalog-nav-link active"
            onClick={() => setActiveTab('courses')}
          >
            Course Catalog
          </button>
          {onNavigateToMap && (
            <button type="button" className="catalog-nav-link" onClick={onNavigateToMap}>
              Housing Map
            </button>
          )}
          {isSeekingRoommate !== false && onNavigateToRoommates && (
            <button type="button" className="catalog-nav-link" onClick={onNavigateToRoommates}>
              Roommate Finder
            </button>
          )}
          {onNavigateToForum && (
            <button type="button" className="catalog-nav-link" onClick={onNavigateToForum}>
              Forum
            </button>
          )}
          {currentUser ? (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                type="button"
                className="catalog-header-profile-btn"
                onClick={onNavigateToProfile}
              >
                {currentUser.fullName || currentUser.email}
              </button>
              {onLogout && (
                <button type="button" className="catalog-back-btn" onClick={onLogout}>
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="catalog-header-profile-btn"
              onClick={onNavigateToSignIn}
            >
              Sign In
            </button>
          )}
        </nav>
      </header>

      {/* ---- Hero Banner ---- */}
      <section className="catalog-banner">
        <div className="catalog-banner-inner">
          <span className="catalog-badge-institution">UNC Charlotte Academic Registry</span>
          <h1 data-page-title tabIndex={-1}>Course Catalog &amp; Degree Pathways</h1>
          <p>
            Explore academic departments, course prerequisites, and official degree requirements
            modeled from the UniVerse course database. Plan ahead for upcoming semesters.
          </p>
        </div>
      </section>

      {/* ---- Tabs Bar ---- */}
      <nav className="catalog-tabs-bar" aria-label="Course Catalog Views">
        <div className="catalog-tabs-inner">
          <button
            type="button"
            className={`catalog-tab-btn ${activeTab === 'courses' ? 'active' : ''}`}
            aria-pressed={activeTab === 'courses'}
            onClick={() => setActiveTab('courses')}
          >
            All Courses
            {courses.length > 0 && (
              <span className="tab-count">{courses.length}</span>
            )}
          </button>
          <button
            type="button"
            className={`catalog-tab-btn ${activeTab === 'majors' ? 'active' : ''}`}
            aria-pressed={activeTab === 'majors'}
            onClick={() => setActiveTab('majors')}
          >
            Majors and Concentrations
            <span className="tab-count">{majorsData.length || mockMajors.length}</span>
          </button>
          <button
            type="button"
            className={`catalog-tab-btn ${activeTab === 'minors' ? 'active' : ''}`}
            aria-pressed={activeTab === 'minors'}
            onClick={() => setActiveTab('minors')}
          >
            Minors
            <span className="tab-count">{minorsData.length || mockMinors.length}</span>
          </button>
          <button
            type="button"
            className={`catalog-tab-btn ${activeTab === 'plans' ? 'active' : ''}`}
            aria-pressed={activeTab === 'plans'}
            onClick={() => setActiveTab('plans')}
          >
            Saved Plans
            {visiblePlanEntries.length > 0 && (
              <span className="tab-count">{visiblePlanEntries.length}</span>
            )}
          </button>
        </div>
      </nav>

      {/* ---- Main Content ---- */}
      <main className="catalog-content">
        {visiblePlanError && (
          <div className="catalog-feedback catalog-feedback--error" role="alert">
            <span>{visiblePlanError}</span>
            <button
              type="button"
              className="catalog-feedback-dismiss"
              onClick={() => {
                setPlanError(null);
                if (activeTab === 'plans') setPlanUnavailableError(null);
              }}
              aria-label="Dismiss error"
            >
              &times;
            </button>
          </div>
        )}
        {planNotice && (
          <div className="catalog-feedback catalog-feedback--success" role="status">
            <span>{planNotice}</span>
            <div className="catalog-feedback-actions">
              {activeTab !== 'plans' && (
                <button
                  type="button"
                  className="catalog-feedback-link"
                  onClick={() => setActiveTab('plans')}
                >
                  View Saved Plans
                </button>
              )}
              <button
                type="button"
                className="catalog-feedback-dismiss"
                onClick={() => setPlanNotice(null)}
                aria-label="Dismiss notification"
              >
                &times;
              </button>
            </div>
          </div>
        )}

        {/* ================================================================
            VIEW 1: ALL COURSES — filterable, expandable list
            ================================================================ */}
        {activeTab === 'courses' && (
          <section aria-label="Course Search and List">
            {/* Search & filter bar */}
            <div className="catalog-filter-card">
              <div className="catalog-filter-row">
                {/* Full-text search */}
                <div className="catalog-search-wrap">
                  <label htmlFor="course-search-input" className="sr-only">
                    Search courses
                  </label>
                  <span className="search-icon" aria-hidden="true">&#128269;</span>
                  <input
                    id="course-search-input"
                    type="search"
                    className="catalog-search-input"
                    placeholder="Search by code, title, or keyword…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoComplete="off"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="search-clear-btn"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                    >
                      &times;
                    </button>
                  )}
                </div>

                {/* Department filter */}
                <div className="catalog-field catalog-field--inline">
                  <label htmlFor="dept-select">Department</label>
                  <select
                    id="dept-select"
                    value={selectedDept}
                    onChange={(e) => setSelectedDept(e.target.value)}
                    disabled={loadingDepts}
                  >
                    <option value="ALL">All Departments</option>
                    {departments.map((dept) => (
                      <option key={dept.alpha_code} value={dept.alpha_code}>
                        {dept.alpha_code} &ndash; {dept.department_name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Level filter */}
                <div className="catalog-field catalog-field--inline">
                  <label htmlFor="level-select">Level</label>
                  <select
                    id="level-select"
                    value={selectedLevel}
                    onChange={(e) => setSelectedLevel(e.target.value)}
                  >
                    <option value="ALL">All Levels</option>
                    <option value="1000">1000 — Introductory</option>
                    <option value="2000">2000 — Intermediate</option>
                    <option value="3000">3000 — Advanced</option>
                    <option value="4000">4000 — Senior / Capstone</option>
                    <option value="5000">5000 — Graduate</option>
                    <option value="6000">6000 — Graduate</option>
                    <option value="7000">7000 — Graduate</option>
                    <option value="8000">8000 — Doctoral</option>
                  </select>
                </div>

                {/* Credit hours filter */}
                <div className="catalog-field catalog-field--inline">
                  <label htmlFor="credits-select">Credits</label>
                  <select
                    id="credits-select"
                    value={selectedCredits}
                    onChange={(e) => setSelectedCredits(e.target.value)}
                  >
                    <option value="ALL">Any Credits</option>
                    {creditOptions.map((cr) => (
                      <option key={cr} value={String(cr)}>
                        {cr} Credit{cr !== 1 ? 's' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Reset */}
                {activeFiltersCount > 0 && (
                  <button type="button" className="catalog-reset-btn" onClick={handleResetFilters}>
                    Clear{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
                  </button>
                )}
              </div>

              {/* Results status bar */}
              <div className="catalog-results-status" role="status" aria-live="polite" aria-atomic="true">
                {loadingCourses ? (
                  <span className="status-loading">Fetching courses…</span>
                ) : courseError ? (
                  <span className="status-error">Error: {courseError}</span>
                ) : (
                  <span>
                    Showing <strong>{courses.length}</strong> course
                    {courses.length !== 1 ? 's' : ''}
                    {activeFiltersCount > 0 && ' matching current filters'}
                  </span>
                )}
                <span>
                  In plan: <strong>{visiblePlanEntries.length}</strong>
                </span>
              </div>
            </div>

            {/* Course list */}
            <div className="course-list" role="list">
              {loadingCourses ? (
                <>
                  <CourseListHeader />
                  <SkeletonRows count={8} />
                </>
              ) : courseError ? (
                <div className="course-list-empty">
                  <p>Could not load courses. Please try again.</p>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setCourseRefreshKey((key) => key + 1)}
                  >
                    Retry
                  </button>
                </div>
              ) : courses.length === 0 ? (
                <div className="course-list-empty">
                  <p>No courses match your filters.</p>
                  <button type="button" className="btn-secondary" onClick={handleResetFilters}>
                    Clear Filters
                  </button>
                </div>
              ) : (
                <>
                  <CourseListHeader />
                  {courses.map((course) => (
                    <CourseListRow
                      key={course.course_id}
                      course={course}
                      isInPlan={planCourseIds.has(course.course_id)}
                      onAddToPlan={handleAddToPlan}
                      currentUser={currentUser}
                      onNavigateToSignIn={onNavigateToSignIn}
                    />
                  ))}
                </>
              )}
            </div>
          </section>
        )}

        {/* ================================================================
            VIEW 2: MAJORS & CONCENTRATIONS
            ================================================================ */}
        {activeTab === 'majors' && (
          <section aria-label="Majors and Concentrations">
            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Academic major specifications defined in the UniVerse schema. Expand a degree to
              inspect all required courses, credit totals, and prerequisite chains.
            </p>

            {loadingMajors ? (
              <div className="course-list">
                <SkeletonRows count={4} />
              </div>
            ) : majorsError ? (
              <div className="course-list-empty">
                <p>Could not load majors: {majorsError}</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setMajorsRefreshKey((k) => k + 1)}
                >
                  Retry
                </button>
              </div>
            ) : (
              majorsData.map(({ major, courses: reqCourses }) => {
                const totalCredits = reqCourses.reduce((sum, c) => sum + c.credit_hours, 0);
                const missingCount = reqCourses.filter((c) => !planCourseIds.has(c.course_id)).length;
                const allAdded = reqCourses.length > 0 && missingCount === 0;
                const groupKey = `major:${major.major_id}`;
                const isBulkAdding = bulkAddingKey === groupKey;
                return (
                  <article key={major.major_id} className="major-card">
                    <div className="major-card-header">
                      <div className="major-title-block">
                        <h3>{major.title}</h3>
                        <div className="major-subtitle">
                          Department: {major.alpha_code} &bull; Degree: {major.type}
                        </div>
                      </div>
                      <div className="major-card-header-actions">
                        <span className="degree-type-badge">{major.type} Degree</span>
                        {reqCourses.length > 0 && (
                          <button
                            type="button"
                            className={allAdded ? 'btn-secondary btn--active' : 'btn-primary'}
                            disabled={allAdded || isBulkAdding}
                            onClick={() => handleAddAllToPlan(reqCourses, major.title, groupKey)}
                          >
                            {isBulkAdding
                              ? 'Adding...'
                              : allAdded
                                ? 'All Courses in Plan'
                                : 'Add All to Plan'}
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="major-desc">{major.description}</p>

                    {reqCourses.length > 0 ? (
                      <>
                        <h4 style={{ color: 'var(--niner-green)', marginBottom: '8px' }}>
                          Required Core Courses ({reqCourses.length} courses &bull; {totalCredits}{' '}
                          credit hours)
                        </h4>

                        <div className="requirements-table-wrap">
                          <table className="catalog-table">
                            <thead>
                              <tr>
                                <th>Course Code</th>
                                <th>Title</th>
                                <th>Credits</th>
                                <th>Prerequisites</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {reqCourses.map((rc) => {
                                const prereqs = prereqCoursesById[rc.course_id] ?? [];
                                return (
                                  <tr key={rc.course_id}>
                                    <td>
                                      <strong>
                                        {rc.alpha_code} {rc.numeric_code}
                                      </strong>
                                    </td>
                                    <td>{rc.title}</td>
                                    <td>{rc.credit_hours} hrs</td>
                                    <td>
                                      {prereqs.length > 0 ? (
                                        prereqs.map((p) => (
                                          <span
                                            key={p.course_id}
                                            className="course-prereq-tag"
                                            style={{ marginRight: '4px' }}
                                          >
                                            {p.alpha_code} {p.numeric_code}
                                          </span>
                                        ))
                                      ) : (
                                        <span style={{ color: 'var(--text-muted)' }}>None</span>
                                      )}
                                    </td>
                                    <td>
                                      <span className="course-major-tag">Degree Core</span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    ) : (
                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
                        Concentration coursework is chosen from elective options (see description above) in addition to the Computer Science Major Core.
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </section>
        )}

        {/* ================================================================
            VIEW 3: MINORS — expandable list
            ================================================================ */}
        {activeTab === 'minors' && (
          <section aria-label="Academic Minors">
            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>
              Academic minor curriculum requirements. Designed for complementary domain study.
            </p>

            {loadingMinors ? (
              <div className="course-list">
                <SkeletonRows count={3} />
              </div>
            ) : minorsError ? (
              <div className="course-list-empty">
                <p>Could not load minors: {minorsError}</p>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setMinorsRefreshKey((k) => k + 1)}
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className="course-list">
                {minorsData.map(({ minor, courses: reqCourses }) => {
                  const totalCredits = reqCourses.reduce((sum, c) => sum + c.credit_hours, 0);
                  const groupKey = `minor:${minor.minor_id}`;
                  return (
                    <MinorRow
                      key={minor.minor_id}
                      minor={minor}
                      reqCourses={reqCourses}
                      totalCredits={totalCredits}
                      planCourseIds={planCourseIds}
                      isBulkAdding={bulkAddingKey === groupKey}
                      onAddAllToPlan={() =>
                        handleAddAllToPlan(reqCourses, `${minor.title} Minor`, groupKey)
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================================================================
            VIEW 4: SAVED PLANS
            ================================================================ */}
        {activeTab === 'plans' && (
          <SavedPlansView
            currentUser={currentUser}
            planEntries={visiblePlanEntries}
            planYears={planYears}
            setPlanYears={setPlanYears}
            planLoading={planLoading}
            courseMap={courseMap}
            majors={majorsData.map((m) => m.major)}
            prerequisiteEdges={prerequisiteEdges}
            onMove={handleMovePlanEntry}
            onRemove={handleRemovePlanEntry}
            onNavigateToSignIn={onNavigateToSignIn}
            onNavigateToForum={onNavigateToForum}
          />
        )}
      </main>

      {/* ---- Login Prompt Modal (triggered when a guest tries to save courses) ---- */}
      {loginPromptTarget && !currentUser && (
        <LoginPromptModal
          targetLabel={loginPromptTarget.label}
          onSignIn={() => { setLoginPromptTarget(null); onNavigateToSignIn?.(); }}
          onDismiss={() => setLoginPromptTarget(null)}
        />
      )}

      {/* ---- Footer ---- */}
      <footer>
        <p>&copy; 2026 UniVerse. Academic course data aligned with UNC Charlotte requirements.</p>
      </footer>
    </div>
  );
}

// ============================================================================
// Sub-component: MinorRow — expandable minor entry
// ============================================================================
interface MinorRowProps {
  minor: Minor;
  reqCourses: Course[];
  totalCredits: number;
  planCourseIds: Set<string>;
  isBulkAdding: boolean;
  onAddAllToPlan: () => void;
}

function MinorRow({ minor, reqCourses, totalCredits, planCourseIds, isBulkAdding, onAddAllToPlan }: MinorRowProps) {
  const [expanded, setExpanded] = useState(false);
  const missingCount = reqCourses.filter((c) => !planCourseIds.has(c.course_id)).length;
  const allAdded = reqCourses.length > 0 && missingCount === 0;
  return (
    <article className={`course-list-row ${expanded ? 'course-list-row--expanded' : ''}`}>
      <button
        type="button"
        className="course-row-summary"
        onClick={() => setExpanded((p) => !p)}
        aria-expanded={expanded}
        aria-controls={`minor-detail-${minor.minor_id}`}
      >
        <span className="course-row-code">
          <span className="course-code-badge">{minor.alpha_code}</span>
        </span>
        <span className="course-row-title">{minor.title} Minor</span>
        <span className="course-row-dept">{minor.alpha_code}</span>
        <span className="course-row-credits">{totalCredits} cr total</span>
        <span className="course-row-chevron" aria-hidden="true">
          {expanded ? '▲' : '▼'}
        </span>
      </button>

      {expanded && (
        <div id={`minor-detail-${minor.minor_id}`} className="course-row-detail">
          <p className="course-detail-desc">{minor.description}</p>
          <div className="course-meta-label" style={{ marginBottom: '8px' }}>
            Required Courses ({reqCourses.length}):
          </div>
          <ul className="minor-course-list">
            {reqCourses.map((rc) => (
              <li key={rc.course_id}>
                <span className="course-prereq-tag">
                  {rc.alpha_code} {rc.numeric_code}
                </span>
                <span className="minor-course-title">{rc.title}</span>
                <span className="course-credits-badge">{rc.credit_hours} cr</span>
              </li>
            ))}
          </ul>
          {reqCourses.length > 0 && (
            <div className="course-detail-actions">
              <button
                type="button"
                className={allAdded ? 'btn-secondary btn--active' : 'btn-primary'}
                disabled={allAdded || isBulkAdding}
                onClick={onAddAllToPlan}
              >
                {isBulkAdding
                  ? 'Adding...'
                  : allAdded
                    ? 'All Courses in Plan'
                    : 'Add All to Plan'}
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}


// ============================================================================
// Sub-component: LoginPromptModal
// Shown when a guest tries to add a course to their plan.
// ============================================================================
function LoginPromptModal({
  targetLabel,
  onSignIn,
  onDismiss,
}: {
  targetLabel: string;
  onSignIn: () => void;
  onDismiss: () => void;
}) {
  const dialogRef = useAccessibleDialog(true, onDismiss);
  return (
    <div
      className="catalog-modal-overlay"
      role="dialog"
      ref={dialogRef}
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby="login-prompt-title"
      onClick={onDismiss}
    >
      <div className="catalog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="catalog-modal-header">
          <div>
            <h3 id="login-prompt-title" style={{ margin: 0, fontSize: '18px' }}>
              Sign in to save courses
            </h3>
          </div>
          <button
            type="button"
            className="catalog-modal-close-btn"
            onClick={onDismiss}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.6', margin: '0 0 16px' }}>
          You need an account to save <strong>{targetLabel}</strong> to your course plan. Sign in
          or create a free account to get started.
        </p>

        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-secondary" onClick={onDismiss}>
            Cancel
          </button>
          <button type="button" className="btn-primary" onClick={onSignIn}>
            Sign In / Create Account
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// Sub-component: CourseDetailModal
// Displays full course details and student reviews when a course is clicked
// inside the Saved Plans planning window.
// ============================================================================
function CourseDetailModal({
  course,
  currentUser,
  onNavigateToSignIn,
  onDismiss,
}: {
  course: Course;
  currentUser?: AppUser | null;
  onNavigateToSignIn?: () => void;
  onDismiss: () => void;
}) {
  const [prereqs, setPrereqs] = useState<Course[] | null>(null);

  useEffect(() => {
    let active = true;
    apiFetchPrerequisites(course.course_id).then((data) => {
      if (active) setPrereqs(data);
    });
    return () => {
      active = false;
    };
  }, [course.course_id]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onDismiss]);

  return (
    <div
      className="catalog-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="course-detail-modal-title"
      onClick={onDismiss}
    >
      <div
        className="catalog-modal catalog-modal--wide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="catalog-modal-header">
          <div className="catalog-modal-heading">
            <span className="course-code-badge" style={{ marginBottom: '6px', display: 'inline-block' }}>
              {course.alpha_code} {course.numeric_code}
            </span>
            <h3 id="course-detail-modal-title" className="catalog-modal-title">
              {course.title}
            </h3>
          </div>
          <button
            type="button"
            className="catalog-modal-close-btn"
            onClick={onDismiss}
            aria-label="Close course details"
          >
            &times;
          </button>
        </div>

        <p className="course-detail-desc">{course.description}</p>

        <div className="course-detail-meta">
          <div className="course-detail-meta-item">
            <span className="course-meta-label">Credit Hours</span>
            <span>{course.credit_hours}</span>
          </div>
          <div className="course-detail-meta-item">
            <span className="course-meta-label">Department</span>
            <span>{course.alpha_code}</span>
          </div>
          <div className="course-detail-meta-item">
            <span className="course-meta-label">Course Code</span>
            <span>{course.numeric_code}</span>
          </div>
        </div>

        <div className="course-detail-prereqs">
          <span className="course-meta-label">Prerequisites</span>
          {prereqs === null ? (
            <div className="prereq-loading">Loading prerequisites...</div>
          ) : prereqs.length === 0 ? (
            <span className="course-none-tag">None — open to all eligible undergraduates</span>
          ) : (
            <div className="course-tag-group">
              {prereqs.map((pr) => (
                <span key={pr.course_id} className="course-prereq-tag">
                  {pr.alpha_code} {pr.numeric_code}: {pr.title}
                </span>
              ))}
            </div>
          )}
        </div>

        <CourseReviewsPanel
          course={course}
          currentUser={currentUser}
          onNavigateToSignIn={() => {
            onDismiss();
            onNavigateToSignIn?.();
          }}
        />
      </div>
    </div>
  );
}

// ============================================================================
// Sub-component: PlanCourseChip
// A clickable course chip shown inside plan semester slots or the unassigned bucket.
// ============================================================================
const SEMESTERS = ['fall', 'spring', 'summer'];

interface PlanCourseChipProps {
  entry: PlanEntry;
  course: Course | undefined;
  onMove: MovePlanEntry;
  onRemove: RemovePlanEntry;
  onSelectCourse?: (course: Course) => void;
  planYears: number;
}

function PlanCourseChip({ entry, course, onMove, onRemove, onSelectCourse, planYears }: PlanCourseChipProps) {
  const [showMover, setShowMover] = useState(false);
  const isPendingSave = String(entry.entry_id).startsWith('tmp-');
  const displayCode = course ? `${course.alpha_code} ${course.numeric_code}` : 'Course';
  const displayTitle = course ? course.title : `Saved course (${String(entry.course_id).slice(0, 8)})`;
  const displayCredits = course ? `${course.credit_hours} cr` : '—';

  return (
    <div className="plan-chip">
      <button
        type="button"
        className="plan-chip-trigger"
        disabled={!course}
        onClick={() => course && onSelectCourse?.(course)}
        title={
          course
            ? `View details and reviews for ${displayCode}`
            : 'Course details are currently unavailable'
        }
        aria-label={
          course
            ? `View details and reviews for ${displayCode}: ${displayTitle}`
            : displayTitle
        }
      >
        <span className="course-code-badge plan-chip-badge">
          {displayCode}
        </span>
        <span className="plan-chip-title">{displayTitle}</span>
        <span className="plan-chip-cr">{displayCredits}</span>
      </button>
      <div className="plan-chip-actions">
        <button
          type="button"
          className="plan-chip-btn"
          title={isPendingSave ? 'Saving to your plan…' : 'Move to semester'}
          disabled={isPendingSave}
          onClick={() => setShowMover((p) => !p)}
          aria-expanded={showMover}
        >
          {isPendingSave ? 'Saving…' : 'Move'}
        </button>
        <button
          type="button"
          className="plan-chip-btn plan-chip-btn--remove"
          title={isPendingSave ? 'Saving to your plan…' : 'Remove from plan'}
          disabled={isPendingSave}
          onClick={() => onRemove(entry.entry_id)}
          aria-label={`Remove ${displayCode} from plan`}
        >
          &times;
        </button>
      </div>

      {showMover && (
        <div className="plan-chip-mover" role="menu">
          <div className="plan-chip-mover-label">Move to:</div>
          <button
            type="button"
            role="menuitem"
            className="plan-chip-mover-opt"
            onClick={() => { onMove(entry.entry_id, 0, 'unassigned'); setShowMover(false); }}
          >
            Unassigned
          </button>
          {Array.from({ length: planYears }, (_, yi) =>
            SEMESTERS.map((sem) => (
              <button
                key={`${yi + 1}-${sem}`}
                type="button"
                role="menuitem"
                className="plan-chip-mover-opt"
                onClick={() => { onMove(entry.entry_id, yi + 1, sem); setShowMover(false); }}
              >
                Year {yi + 1} &mdash; {sem.charAt(0).toUpperCase() + sem.slice(1)}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Sub-component: SavedPlansView
// The main Saved Plans tab content.
// ============================================================================
interface SavedPlansViewProps {
  currentUser?: AppUser | null;
  planEntries: PlanEntry[];
  planYears: number;
  setPlanYears: (years: number) => void;
  planLoading: boolean;
  courseMap: Record<string, Course>;
  majors: Major[];
  prerequisiteEdges: Prerequisite[];
  onMove: MovePlanEntry;
  onRemove: RemovePlanEntry;
  onNavigateToSignIn?: () => void;
  onNavigateToForum?: () => void;
}

function SavedPlansView({
  currentUser,
  planEntries,
  planYears,
  setPlanYears,
  planLoading,
  courseMap,
  majors,
  prerequisiteEdges,
  onMove,
  onRemove,
  onNavigateToSignIn,
  onNavigateToForum,
}: SavedPlansViewProps) {
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [planYearsDraft, setPlanYearsDraft] = useState(String(planYears));

  const commitPlanYears = () => {
    const parsedYears = Number(planYearsDraft);
    const nextYears = Number.isFinite(parsedYears)
      ? Math.max(4, Math.min(8, Math.round(parsedYears)))
      : 4;
    setPlanYears(nextYears);
    setPlanYearsDraft(String(nextYears));
  };

  // If not logged in, show a gate
  if (!currentUser) {
    return (
      <section aria-label="Saved Plans">
        <div className="plan-auth-gate">
          <div className="plan-auth-gate-inner">
            <h2>Sign in to access your course plan</h2>
            <p>
              Save courses, build a multi-year schedule, and track your degree progress — all in one
              place. Your plan is stored securely and synced with your UniVerse account.
            </p>
            <button type="button" className="btn-primary" onClick={onNavigateToSignIn}>
              Sign In / Create Account
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (planLoading) {
    return (
      <section aria-label="Saved Plans">
        <div className="course-list">
          <SkeletonRows count={5} />
        </div>
      </section>
    );
  }

  const unassigned = planEntries.filter((e) => e.plan_year === 0 || e.plan_semester === 'unassigned');
  const scheduled  = planEntries.filter((e) => e.plan_year > 0 && e.plan_semester !== 'unassigned');

  const totalCredits = planEntries.reduce((sum, e) => {
    const c = e._course ?? courseMap[e.course_id];
    return sum + (c?.credit_hours ?? 0);
  }, 0);

  return (
    <section aria-label="Saved Plans">
      {/* Plan header / stats */}
      <div className="plan-header-bar">
        <div>
          <h2 className="plan-title">My Course Plan</h2>
          <p className="plan-subtitle">
            {planEntries.length} course{planEntries.length !== 1 ? 's' : ''} saved &bull;{' '}
            {totalCredits} total credit hours &bull; Click any course to view details and student reviews
          </p>
        </div>
        <div className="plan-header-controls">
          <button
            type="button"
            className="btn-primary"
            disabled={planEntries.length === 0}
            title={planEntries.length === 0 ? 'Add courses to your plan before sharing' : 'Share your plan for community review'}
            onClick={() => setShowPublishModal(true)}
          >
            Share Plan
          </button>
          <label className="plan-years-label" htmlFor="plan-years-input">
            Years shown:
          </label>
          <input
            id="plan-years-input"
            type="number"
            className="plan-years-input"
            min={4}
            max={8}
            step={1}
            value={planYearsDraft}
            onChange={(e) => setPlanYearsDraft(e.target.value)}
            onBlur={commitPlanYears}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>
      </div>

      {planEntries.length === 0 && (
        <div className="plan-empty-state">
          <p>Your plan is empty. Browse the <strong>All Courses</strong> tab and click <strong>Add to Plan</strong> on any course to get started.</p>
        </div>
      )}

      {/* ---- Unassigned Bucket ---- */}
      <div className="plan-section">
        <div className="plan-section-header">
          <h3 className="plan-section-title">Unassigned Courses</h3>
          <span className="plan-section-count">
            {unassigned.length} course{unassigned.length !== 1 ? 's' : ''}
          </span>
        </div>
        <p className="plan-section-desc">
          Courses saved to your plan but not yet placed in a semester. Click any course to inspect
          details and student reviews, or use <strong>Move</strong> to assign it to a year and semester.
        </p>
        <div className="plan-chip-list">
          {unassigned.length === 0 ? (
            <span className="plan-empty-bucket">No unassigned courses</span>
          ) : (
            unassigned.map((entry) => (
              <PlanCourseChip
                key={entry.entry_id}
                entry={entry}
                course={entry._course ?? courseMap[entry.course_id]}
                onMove={onMove}
                onRemove={onRemove}
                onSelectCourse={setSelectedCourse}
                planYears={planYears}
              />
            ))
          )}
        </div>
      </div>

      {/* ---- Year / Semester Schedule Grid ---- */}
      <div className="plan-section">
        <div className="plan-section-header">
          <h3 className="plan-section-title">{planYears}-Year Schedule</h3>
          <span className="plan-section-count">
            {scheduled.length} course{scheduled.length !== 1 ? 's' : ''} placed
          </span>
        </div>

        <div className="plan-schedule-grid">
          {Array.from({ length: planYears }, (_, yi) => {
            const year = yi + 1;
            return (
              <div key={year} className="plan-year-col">
                <div className="plan-year-header">Year {year}</div>
                {SEMESTERS.map((sem) => {
                  const semEntries = scheduled.filter(
                    (e) => e.plan_year === year && e.plan_semester === sem
                  );
                  const semCredits = semEntries.reduce((s, e) => {
                    const c = e._course ?? courseMap[e.course_id];
                    return s + (c?.credit_hours ?? 0);
                  }, 0);
                  return (
                    <div key={sem} className="plan-semester-slot">
                      <div className="plan-semester-label">
                        <span>{sem.charAt(0).toUpperCase() + sem.slice(1)}</span>
                        {semCredits > 0 && (
                          <span className="plan-sem-credits">{semCredits} cr</span>
                        )}
                      </div>
                      <div className="plan-chip-list plan-chip-list--slot">
                        {semEntries.length === 0 ? (
                          <span className="plan-slot-empty">No courses</span>
                        ) : (
                          semEntries.map((entry) => (
                            <PlanCourseChip
                              key={entry.entry_id}
                              entry={entry}
                              course={entry._course ?? courseMap[entry.course_id]}
                              onMove={onMove}
                              onRemove={onRemove}
                              onSelectCourse={setSelectedCourse}
                              planYears={planYears}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      {/* ---- Prerequisite Chain Tree ---- */}
      <div className="plan-section">
        <div className="plan-section-header">
          <h3 className="plan-section-title">Prerequisite Chain Tree</h3>
          <span className="plan-section-count">
            {planEntries.length} course{planEntries.length !== 1 ? 's' : ''} in plan
          </span>
        </div>
        <p className="plan-section-desc">
          Visual map of every course in your plan and its prerequisite chain. Courses shown with a
          dashed border are required prerequisites that are not yet in your plan. Click any node
          to inspect its prerequisites and student reviews; scroll and drag to navigate.
        </p>
        <PrereqTreeViewer
          planEntries={planEntries}
          courseMap={courseMap}
          prerequisites={prerequisiteEdges}
          currentUser={currentUser}
          onNavigateToSignIn={onNavigateToSignIn}
        />
      </div>

      {selectedCourse && (
        <CourseDetailModal
          key={selectedCourse.course_id}
          course={selectedCourse}
          currentUser={currentUser}
          onNavigateToSignIn={onNavigateToSignIn}
          onDismiss={() => setSelectedCourse(null)}
        />
      )}

      {showPublishModal && (
        <CoursePlanPublishModal
          planEntries={planEntries}
          majors={majors}
          onNavigateToForum={onNavigateToForum}
          onDismiss={() => setShowPublishModal(false)}
        />
      )}
    </section>
  );
}
