import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiJson } from '../api/http';
import { mockCourses } from '../data/mockCourseData';
import { StarDisplay } from './shared/ReviewWidgets';
import { formatDate } from './shared/reviewUtils';
import { countPlanCourses } from '../utils/coursePlanPost';
import CoursePlanDetailModal from './CoursePlanDetailModal';
import type { AppUser } from '../types/user';
import type { ReviewSummary } from '../types/review';
import type { CourseSummary, MajorSummary, PostedPlan } from '../types/coursePlan';
import type { ApiError } from '../api/http';
import './ForumCoursePlansSection.css';

interface ForumCoursePlansSectionProps {
  currentUser?: AppUser | null;
  onNavigateToCatalog?: () => void;
  onNavigateToSignIn?: () => void;
  onTotalChange?: (total: number) => void;
}

const PAGE_SIZE = 10;

export default function ForumCoursePlansSection({
  currentUser,
  onNavigateToCatalog,
  onNavigateToSignIn,
  onTotalChange,
}: ForumCoursePlansSectionProps) {
  const [plans, setPlans] = useState<PostedPlan[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selectedMajorId, setSelectedMajorId] = useState('');
  const [viewScope, setViewScope] = useState('all');
  const [majors, setMajors] = useState<MajorSummary[]>([]);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<number | null>(null);
  const [deletingPlanId, setDeletingPlanId] = useState<number | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<PostedPlan | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiJson('/api/majors').catch(() => []),
      apiJson('/api/courses').catch(() => []),
    ]).then(([loadedMajors, loadedCourses]) => {
      if (cancelled) return;
      if (Array.isArray(loadedMajors)) setMajors(loadedMajors);
      if (Array.isArray(loadedCourses)) setCourses(loadedCourses);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveScope = currentUser ? viewScope : 'all';

  const loadPlans = useCallback(async (nextOffset: number, majorId: string, scope: string): Promise<{ plans: PostedPlan[]; total: number }> => {
    const params = new URLSearchParams({
      limit: String(PAGE_SIZE),
      offset: String(nextOffset),
    });
    if (majorId) params.set('major_id', majorId);
    if (scope === 'mine') params.set('mine', 'true');
    const data = await apiJson(`/api/course-plans/posts?${params}`);
    return {
      plans: Array.isArray(data?.plans) ? data.plans : [],
      total: Number(data?.total) || 0,
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadPlans(offset, selectedMajorId, effectiveScope)
      .then((res) => {
        if (cancelled) return;
        setPlans(res.plans);
        setTotal(res.total);
        setErrorNotice(null);
        onTotalChange?.(res.total);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as Partial<ApiError> | undefined;
        const body = err?.body as { error?: string } | null | undefined;
        setPlans([]);
        setTotal(0);
        setErrorNotice(body?.error || err?.message || 'Could not load course plans.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [offset, selectedMajorId, effectiveScope, loadPlans, onTotalChange]);

  const majorMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of majors) {
      map[m.major_id] = `${m.title} (${m.type})`;
    }
    return map;
  }, [majors]);

  const courseMap = useMemo(() => {
    const map: Record<string, CourseSummary> = {};
    for (const c of mockCourses) map[c.course_id] = c;
    for (const c of courses) map[c.course_id] = c;
    return map;
  }, [courses]);

  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? null;

  const handleSummaryChange = useCallback((planId: number, nextSummary: ReviewSummary) => {
    setPlans((prev) =>
      prev.map((p) =>
        p.plan_id === planId
          ? {
              ...p,
              avg_rating: nextSummary.avg_rating,
              review_count: nextSummary.count,
            }
          : p
      )
    );
  }, []);

  const handleDeletePlan = async (planId: number) => {
    setActionError('');
    setDeletingPlanId(planId);
    try {
      await apiJson(`/api/course-plans/posts/${encodeURIComponent(planId)}`, {
        method: 'DELETE',
      });
      setConfirmDeletePlanId(null);
      if (selectedPlan?.plan_id === planId) setSelectedPlan(null);
      setPlans((prev) => prev.filter((p) => p.plan_id !== planId));
      setTotal((prev) => {
        const next = Math.max(0, prev - 1);
        onTotalChange?.(next);
        return next;
      });
    } catch (err) {
      setActionError((err instanceof Error && err.message) || 'Could not delete course plan.');
    } finally {
      setDeletingPlanId(null);
    }
  };

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + PAGE_SIZE, total);

  return (
    <div>
      <div className="forum-plans-toolbar">
        <div className="forum-plans-filter">
          <label htmlFor="forum-plans-major-select">Filter by Major:</label>
          <select
            id="forum-plans-major-select"
            value={selectedMajorId}
            onChange={(e) => {
              setIsLoading(true);
              setSelectedMajorId(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All Majors</option>
            {majors.map((major) => (
              <option key={major.major_id} value={major.major_id}>
                {major.alpha_code} — {major.title} ({major.type})
              </option>
            ))}
          </select>

          {currentUser && (
            <>
              <label htmlFor="forum-plans-scope-select">Show:</label>
              <select
                id="forum-plans-scope-select"
                value={effectiveScope}
                onChange={(e) => {
                  setIsLoading(true);
                  setViewScope(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="all">Community &amp; My Plans</option>
                <option value="mine">My Shared Plans</option>
              </select>
            </>
          )}
        </div>

        {onNavigateToCatalog && (
          <button type="button" className="forum-plan-cta-btn" onClick={onNavigateToCatalog}>
            Share Your Plan in Catalog
          </button>
        )}
      </div>

      {actionError && (
        <aside className="forum-notice forum-notice-error" role="alert">
          {actionError}
        </aside>
      )}

      {errorNotice && (
        <aside className="forum-notice forum-notice-error" role="status">
          <strong>Could not load course plans:</strong> {errorNotice}
        </aside>
      )}

      {!errorNotice && isLoading && (
        <p className="forum-status" role="status">
          Loading community course plans…
        </p>
      )}

      {!errorNotice && !isLoading && plans.length === 0 && (
        <p className="forum-status" role="status">
          {effectiveScope === 'mine'
            ? 'You have not shared any course plans yet. Build a plan in the Course Catalog and click Share Plan to post yours.'
            : 'No community course plans have been shared yet. Build a plan in the Course Catalog and click Share Plan to post yours.'}
        </p>
      )}

      <ul className="forum-review-list">
        {plans.map((plan) => {
          const majorLabel = plan.major_id ? (majorMap[plan.major_id] || 'Major Plan') : 'Course Plan';
          const courseCount = countPlanCourses(plan.plan_data);
          const termCount = Array.isArray(plan.plan_data) ? plan.plan_data.length : 0;
          const isOwn = currentUserId !== null && plan.user_id === currentUserId;
          const isConfirming = confirmDeletePlanId === plan.plan_id;
          const isDeleting = deletingPlanId === plan.plan_id;

          return (
            <li key={plan.plan_id}>
              <article className="forum-review-card">
                <div className="forum-plan-card-header">
                  <div className="forum-review-target">
                    <span className="forum-target-badge">{majorLabel}</span>
                    {!plan.is_public && (
                      <span className="forum-target-badge forum-target-badge--private">Private</span>
                    )}
                    <h2>{plan.title}</h2>
                  </div>
                  <div className="forum-plan-card-stats">
                    {Number(plan.review_count) > 0 ? (
                      <>
                        <StarDisplay rating={Number(plan.avg_rating)} />
                        <span>
                          {Number(plan.avg_rating).toFixed(1)} ({plan.review_count} review
                          {Number(plan.review_count) !== 1 ? 's' : ''})
                        </span>
                      </>
                    ) : (
                      <span>No reviews yet</span>
                    )}
                  </div>
                </div>

                <div className="forum-review-meta">
                  <span className="forum-review-author">
                    Shared by {plan.authorName || 'Student'}
                    {plan.created_at ? ` · ${formatDate(plan.created_at)}` : ''}
                    {` · ${courseCount} course${courseCount !== 1 ? 's' : ''} across ${termCount} term${termCount !== 1 ? 's' : ''}`}
                  </span>
                </div>

                {plan.description && (
                  <p className="forum-review-body" style={{ marginTop: '10px' }}>
                    {plan.description}
                  </p>
                )}

                <div className="forum-plan-card-actions">
                  <button
                    type="button"
                    className="forum-plan-btn-secondary"
                    onClick={() => setSelectedPlan(plan)}
                  >
                    View &amp; Review Plan
                  </button>

                  {isOwn && !isConfirming && (
                    <button
                      type="button"
                      className="forum-plan-btn-danger"
                      disabled={isDeleting}
                      onClick={() => setConfirmDeletePlanId(plan.plan_id)}
                    >
                      Delete Plan
                    </button>
                  )}

                  {isOwn && isConfirming && (
                    <>
                      <button
                        type="button"
                        className="forum-plan-btn-danger"
                        disabled={isDeleting}
                        onClick={() => handleDeletePlan(plan.plan_id)}
                      >
                        {isDeleting ? 'Deleting…' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        className="forum-plan-btn-secondary"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeletePlanId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  )}
                </div>
              </article>
            </li>
          );
        })}
      </ul>

      {!errorNotice && total > PAGE_SIZE && (
        <div className="forum-pagination">
          <button
            type="button"
            className="forum-page-btn"
            onClick={() => {
              setIsLoading(true);
              setOffset(Math.max(0, offset - PAGE_SIZE));
            }}
            disabled={offset === 0}
          >
            &larr; Newer
          </button>
          <span className="forum-page-status">
            Showing {rangeStart}–{rangeEnd} of {total}
          </span>
          <button
            type="button"
            className="forum-page-btn"
            onClick={() => {
              setIsLoading(true);
              setOffset(offset + PAGE_SIZE);
            }}
            disabled={rangeEnd >= total}
          >
            Older &rarr;
          </button>
        </div>
      )}

      {selectedPlan && (
        <CoursePlanDetailModal
          plan={selectedPlan}
          majorLabel={
            selectedPlan.major_id ? (majorMap[selectedPlan.major_id] || 'Major Plan') : 'Course Plan'
          }
          courseMap={courseMap}
          currentUser={currentUser}
          onNavigateToSignIn={onNavigateToSignIn}
          onSummaryChange={handleSummaryChange}
          onDismiss={() => setSelectedPlan(null)}
        />
      )}
    </div>
  );
}
