import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/http';
import useAccessibleDialog from '../hooks/useAccessibleDialog';
import { StarDisplay, ReviewForm } from './shared/ReviewWidgets';
import { formatDate, extractErrorMessage } from './shared/reviewUtils';
import { sortPlanTerms, formatPlanTermLabel, countPlanCourses } from '../utils/coursePlanPost';
import type { AppUser } from '../types/user';
import type { Review, ReviewSummary } from '../types/review';
import type { CourseSummary, PostedPlan } from '../types/coursePlan';
import './CourseReviewsPanel.css';

interface CoursePlanDetailModalProps {
  plan: PostedPlan;
  majorLabel?: string;
  courseMap: Record<string, CourseSummary>;
  currentUser?: AppUser | null;
  onNavigateToSignIn?: () => void;
  onSummaryChange?: (planId: number, summary: ReviewSummary) => void;
  onDismiss: () => void;
}

const REVIEWS_API = '/api/reviews';
const PAGE_SIZE = 5;

export default function CoursePlanDetailModal({
  plan,
  majorLabel,
  courseMap,
  currentUser,
  onNavigateToSignIn,
  onSummaryChange,
  onDismiss,
}: CoursePlanDetailModalProps) {
  const dialogRef = useAccessibleDialog(true, onDismiss);
  const planId = plan?.plan_id;
  const targetId = planId != null ? String(planId) : '';

  const [reviews, setReviews] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<ReviewSummary | null>(
    plan?.review_count != null
      ? { avg_rating: Number(plan.avg_rating) || 0, count: Number(plan.review_count) || 0 }
      : null
  );
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const activePlanRef = useRef(targetId);
  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? null;
  const isSignedIn = Boolean(currentUser);
  const isPlanAuthor = currentUserId !== null && plan?.user_id === currentUserId;

  const fetchPlanReviews = useCallback(
    async (tid: string, offset = 0, append = false) => {
      if (!tid) return;
      try {
        const res = await apiFetch(
          `${REVIEWS_API}?target_type=course_plan&target_id=${encodeURIComponent(tid)}&limit=${PAGE_SIZE}&offset=${offset}`
        );
        if (activePlanRef.current !== tid) return;
        if (!res.ok) {
          setFetchError(`Unable to load plan reviews (${res.status}).`);
          return;
        }
        const data = await res.json();
        if (activePlanRef.current !== tid) return;
        setFetchError('');
        setReviews((prev) =>
          append ? [...prev, ...(data.reviews ?? [])] : (data.reviews ?? [])
        );
        setTotal(data.total ?? 0);
        if (data.summary) {
          setSummary(data.summary);
          onSummaryChange?.(planId, data.summary);
        }
      } catch {
        if (activePlanRef.current === tid) {
          setFetchError('Unable to connect to the review service.');
        }
      } finally {
        if (activePlanRef.current === tid) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [onSummaryChange, planId]
  );

  useEffect(() => {
    activePlanRef.current = targetId;
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled || activePlanRef.current !== targetId) return;
      setLoading(true);
      fetchPlanReviews(targetId, 0, false);
    });
    return () => {
      cancelled = true;
    };
  }, [targetId, fetchPlanReviews]);

  function handleFormSuccess(msg: string) {
    setShowForm(false);
    setEditingReview(null);
    setActionError('');
    setActionSuccess(msg);
    setLoading(true);
    fetchPlanReviews(targetId, 0, false);
  }

  async function handleConfirmDelete(review: Review) {
    setActionError('');
    setDeletingId(review.review_id);
    try {
      const res = await apiFetch(`${REVIEWS_API}/${encodeURIComponent(review.review_id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        setActionError(await extractErrorMessage(res));
        return;
      }
      setConfirmDeleteId(null);
      setActionSuccess('Your review has been removed.');
      setLoading(true);
      fetchPlanReviews(targetId, 0, false);
    } catch {
      setActionError('Network error. Unable to delete review.');
    } finally {
      setDeletingId(null);
    }
  }

  const terms = sortPlanTerms(plan?.plan_data);
  const totalCourses = countPlanCourses(terms);
  const userOwnReview = isSignedIn
    ? reviews.find(
        (r) => Boolean(r.is_own) || (currentUserId !== null && r.user_id === currentUserId)
      )
    : null;

  return (
    <div
      className="plan-detail-overlay"
      role="dialog"
      ref={dialogRef}
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby="plan-detail-modal-title"
      onClick={onDismiss}
    >
      <div className="plan-detail-modal" onClick={(e) => e.stopPropagation()}>
        <div className="plan-detail-header">
          <div>
            {majorLabel && <span className="forum-target-badge">{majorLabel}</span>}
            {!plan.is_public && (
              <span className="forum-target-badge forum-target-badge--private" style={{ marginLeft: '6px' }}>
                Private
              </span>
            )}
            <h2 id="plan-detail-modal-title">{plan.title}</h2>
            <p className="forum-review-author" style={{ margin: 0 }}>
              Shared by {plan.authorName || 'Student'}
              {plan.created_at ? ` · ${formatDate(plan.created_at)}` : ''}
              {` · ${totalCourses} course${totalCourses !== 1 ? 's' : ''}`}
            </p>
          </div>
          <button
            type="button"
            className="plan-detail-close"
            onClick={onDismiss}
            aria-label="Close course plan details"
          >
            &times;
          </button>
        </div>

        {plan.description && <p className="plan-detail-desc">{plan.description}</p>}

        <div className="plan-detail-terms-grid">
          {terms.map((term) => (
            <div key={`${term.year}-${term.semester}`} className="plan-detail-term-card">
              <h3>{formatPlanTermLabel(term.year, term.semester)}</h3>
              <ul className="plan-detail-course-list">
                {(term.courses || []).map((courseId) => {
                  const c = courseMap[courseId];
                  return (
                    <li key={courseId} className="plan-detail-course-item">
                      {c ? (
                        <>
                          <span className="plan-detail-course-code">
                            {c.alpha_code} {c.numeric_code}
                          </span>
                          <span className="plan-detail-course-title">{c.title}</span>
                          <span className="plan-detail-course-cr">{c.credit_hours} cr</span>
                        </>
                      ) : (
                        <span className="plan-detail-course-title">{courseId}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <section className="crp-root" aria-label={`Reviews for ${plan.title}`}>
          <div className="crp-header">
            <div className="crp-header-title-group">
              <h3 className="crp-heading">Plan Reviews</h3>
              {summary && summary.count > 0 ? (
                <div className="crp-summary">
                  <span className="crp-avg">{Number(summary.avg_rating).toFixed(1)}</span>
                  <StarDisplay rating={summary.avg_rating} size={14} />
                  <span className="crp-count">
                    ({summary.count} review{summary.count !== 1 ? 's' : ''})
                  </span>
                </div>
              ) : !loading ? (
                <span className="crp-empty-summary">No reviews yet</span>
              ) : null}
            </div>

            {isSignedIn && !isPlanAuthor && !showForm && !editingReview && !userOwnReview && (
              <button
                type="button"
                className="forum-plan-cta-btn"
                onClick={() => {
                  setShowForm(true);
                  setActionError('');
                }}
              >
                Review This Plan
              </button>
            )}
          </div>

          {isSignedIn && isPlanAuthor && (
            <p className="crp-empty-summary" style={{ margin: '0 0 12px', display: 'block' }}>
              You cannot rate or review your own shared course plan.
            </p>
          )}

          {actionSuccess && (
            <p className="crp-alert crp-alert--success" role="status">
              {actionSuccess}
            </p>
          )}
          {actionError && (
            <p className="crp-alert crp-alert--error" role="alert">
              {actionError}
            </p>
          )}

          {!isSignedIn && (
            <div className="crp-auth-notice">
              <span>Sign in with your UNC Charlotte Google account to review this course plan.</span>
              {onNavigateToSignIn && (
                <button
                  type="button"
                  className="forum-plan-cta-btn"
                  onClick={() => {
                    onDismiss();
                    onNavigateToSignIn();
                  }}
                >
                  Sign In
                </button>
              )}
            </div>
          )}

          {isSignedIn && showForm && (
            <ReviewForm
              apiBase={REVIEWS_API}
              createTarget={() => ({ target_type: 'course_plan', target_id: targetId })}
              initialValues={null}
              submitLabel="Submit Plan Review"
              onSuccess={() => handleFormSuccess('Review submitted.')}
              onCancel={() => setShowForm(false)}
            />
          )}

          {loading && (
            <p className="crp-loading" role="status">
              Loading plan reviews…
            </p>
          )}
          {fetchError && (
            <p className="crp-alert crp-alert--error" role="alert">
              {fetchError}
            </p>
          )}
          {!loading && !fetchError && reviews.length === 0 && (
            <p className="crp-empty-state">No reviews have been posted for this plan yet.</p>
          )}

          {!loading && reviews.length > 0 && (
            <ul className="crp-list">
              {reviews.map((review) => {
                const isOwn =
                  isSignedIn &&
                  (Boolean(review.is_own) ||
                    (currentUserId !== null && review.user_id === currentUserId));
                const isDeleting = deletingId === review.review_id;
                const isConfirmingDelete = confirmDeleteId === review.review_id;

                if (editingReview?.review_id === review.review_id) {
                  return (
                    <li key={review.review_id} className="crp-item crp-item--editing">
                      <ReviewForm
                        apiBase={REVIEWS_API}
                        createTarget={() => ({ target_type: 'course_plan', target_id: targetId })}
                        initialValues={editingReview}
                        submitLabel="Save Changes"
                        onSuccess={() => handleFormSuccess('Review updated.')}
                        onCancel={() => setEditingReview(null)}
                      />
                    </li>
                  );
                }

                return (
                  <li key={review.review_id} className={`crp-item${isOwn ? ' crp-item--own' : ''}`}>
                    <div className="crp-item-top">
                      <div className="crp-item-meta">
                        <StarDisplay rating={review.rating} size={13} />
                        <span className="crp-item-author">
                          {review.is_anonymous ? 'Student' : (review.reviewerName || 'Student')}
                        </span>
                        {isOwn && <span className="crp-own-badge">Your Review</span>}
                      </div>
                      <span className="crp-item-date">{formatDate(review.created_at)}</span>
                    </div>
                    {review.title && <div className="crp-item-title">{review.title}</div>}
                    <p className="crp-item-comment">{review.comment}</p>
                    {isOwn && (
                      <div className="crp-item-actions">
                        {!isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              className="crp-action-btn"
                              disabled={isDeleting}
                              onClick={() => {
                                setEditingReview(review);
                                setShowForm(false);
                                setConfirmDeleteId(null);
                              }}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="crp-action-btn crp-action-btn--danger"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(review.review_id)}
                            >
                              Delete
                            </button>
                          </>
                        ) : (
                          <div className="crp-delete-confirm">
                            <span className="crp-delete-confirm-text">Delete this review?</span>
                            <button
                              type="button"
                              className="crp-action-btn crp-action-btn--danger"
                              disabled={isDeleting}
                              onClick={() => handleConfirmDelete(review)}
                            >
                              {isDeleting ? 'Deleting…' : 'Confirm Delete'}
                            </button>
                            <button
                              type="button"
                              className="crp-action-btn"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          {reviews.length < total && (
            <button
              type="button"
              className="forum-plan-btn-secondary"
              style={{ marginTop: '12px' }}
              onClick={() => {
                setLoadingMore(true);
                fetchPlanReviews(targetId, reviews.length, true);
              }}
              disabled={loadingMore}
            >
              {loadingMore
                ? 'Loading…'
                : `Load More Reviews (${total - reviews.length} remaining)`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
