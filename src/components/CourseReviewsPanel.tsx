import { useState, useEffect, useCallback, useRef } from 'react';
import './CourseReviewsPanel.css';
import { apiFetch } from '../api/http';
import { StarDisplay, ReviewForm } from './shared/ReviewWidgets';
import { formatDate, extractErrorMessage } from './shared/reviewUtils';
import type { Review, ReviewSummary } from '../types/review';
import type { AppUser } from '../types/user';

/** The course fields this panel reads. */
export interface ReviewedCourse {
  course_id: string;
  alpha_code: string;
  numeric_code: string;
  title?: string;
}

export interface CourseReviewsPanelProps {
  course?: ReviewedCourse | null;
  currentUser?: AppUser | null;
  onNavigateToSignIn?: () => void;
  /** Called with the course's new summary after reviews change. */
  onSummaryChange?: (courseId: string, summary: ReviewSummary | null) => void;
}

// ============================================================================
// Constants
// ============================================================================
const REVIEWS_API = '/api/reviews';
const REVIEWS_SUMMARY_API = '/api/reviews/summary';
const PAGE_SIZE = 5;

// ============================================================================
// Main Component: CourseReviewsPanel
// ============================================================================
export default function CourseReviewsPanel({
  course,
  currentUser,
  onNavigateToSignIn,
  onSummaryChange,
}: CourseReviewsPanelProps) {
  const courseId = course?.course_id;
  const courseCode = course ? `${course.alpha_code} ${course.numeric_code}` : '';

  const [reviews, setReviews] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [loading, setLoading] = useState(Boolean(courseId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const activeCourseRef = useRef(courseId);

  const hasAuthToken = Boolean(currentUser);
  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? null;

  const fetchReviewsPage = useCallback(
    async (cid: string | undefined, offset = 0, append = false) => {
      if (!cid) return;
      const listUrl = `${REVIEWS_API}?target_type=course&target_id=${encodeURIComponent(
        cid
      )}&limit=${PAGE_SIZE}&offset=${offset}`;
      const summaryUrl = `${REVIEWS_SUMMARY_API}?target_type=course&target_id=${encodeURIComponent(
        cid
      )}`;

      try {
        const [listRes, summaryRes] = await Promise.all([
          apiFetch(listUrl),
          append ? Promise.resolve(null) : apiFetch(summaryUrl),
        ]);

        if (activeCourseRef.current !== cid) return;

        if (!listRes.ok) {
          setFetchError(`Unable to load course reviews (${listRes.status}).`);
          return;
        }

        const listData = await listRes.json();
        if (activeCourseRef.current !== cid) return;

        setFetchError('');
        setReviews((prev) =>
          append ? [...prev, ...(listData.reviews ?? [])] : (listData.reviews ?? [])
        );
        setTotal(listData.total ?? 0);

        let nextSummary = listData.summary ?? null;
        if (summaryRes && summaryRes.ok) {
          nextSummary = await summaryRes.json();
        }
        if (activeCourseRef.current !== cid) return;
        if (nextSummary) {
          setSummary(nextSummary);
          onSummaryChange?.(cid, nextSummary);
        }
      } catch {
        if (activeCourseRef.current === cid) {
          setFetchError('Unable to connect to the review service.');
        }
      } finally {
        if (activeCourseRef.current === cid) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [onSummaryChange]
  );

  useEffect(() => {
    if (!courseId) return;
    activeCourseRef.current = courseId;
    let cancelled = false;

    Promise.resolve().then(() => {
      if (cancelled || activeCourseRef.current !== courseId) return;
      setLoading(true);
      setReviews([]);
      setTotal(0);
      setSummary(null);
      setShowForm(false);
      setEditingReview(null);
      setConfirmDeleteId(null);
      setActionError('');
      setActionSuccess('');
      setFetchError('');
      fetchReviewsPage(courseId, 0, false);
    });

    return () => {
      cancelled = true;
    };
  }, [courseId, fetchReviewsPage]);

  function handleFormSuccess(msg: string) {
    setShowForm(false);
    setEditingReview(null);
    setActionError('');
    setActionSuccess(msg);
    setLoading(true);
    fetchReviewsPage(courseId, 0, false);
    setTimeout(() => setActionSuccess(''), 4000);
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
      fetchReviewsPage(courseId, 0, false);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch {
      setActionError('Network error. Unable to delete review.');
    } finally {
      setDeletingId(null);
    }
  }

  if (!course) return null;

  const userOwnReview =
    hasAuthToken && currentUserId !== null
      ? reviews.find((r) => r.user_id === currentUserId)
      : null;

  return (
    <section className="crp-root" aria-label={`Student reviews for ${courseCode}`}>
      <div className="crp-header">
        <div className="crp-header-title-group">
          <h4 className="crp-heading">Student Reviews</h4>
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

        {hasAuthToken && !showForm && !editingReview && !userOwnReview && (
          <button
            type="button"
            className="btn-primary crp-write-btn"
            onClick={() => {
              setShowForm(true);
              setActionError('');
            }}
          >
            Write a Review
          </button>
        )}
      </div>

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

      {!hasAuthToken && (
        <div className="crp-auth-notice">
          <span>
            {currentUser
              ? 'Google campus authentication is required to submit, edit, or delete course reviews.'
              : 'Sign in with your UNC Charlotte Google account to write a review for this course.'}
          </span>
          {onNavigateToSignIn && (
            <button
              type="button"
              className="btn-primary"
              onClick={onNavigateToSignIn}
            >
              Sign In
            </button>
          )}
        </div>
      )}

      {hasAuthToken && showForm && (
        <ReviewForm
          apiBase={REVIEWS_API}
          createTarget={() => ({ target_type: 'course', target_id: course.course_id })}
          initialValues={null}
          submitLabel={`Review ${courseCode}`}
          onSuccess={() => handleFormSuccess('Review submitted.')}
          onCancel={() => setShowForm(false)}
        />
      )}

      {loading && (
        <p className="crp-loading" role="status">
          Loading student reviews...
        </p>
      )}

      {fetchError && (
        <p className="crp-alert crp-alert--error" role="alert">
          {fetchError}
        </p>
      )}

      {!loading && !fetchError && reviews.length === 0 && (
        <p className="crp-empty-state">
          No student reviews have been posted for {courseCode} yet.
        </p>
      )}

      {!loading && reviews.length > 0 && (
        <ul className="crp-list">
          {reviews.map((review) => {
            const isOwn =
              hasAuthToken &&
              (Boolean(review.is_own) ||
                (currentUserId !== null && review.user_id === currentUserId));
            const isDeleting = deletingId === review.review_id;
            const isConfirmingDelete = confirmDeleteId === review.review_id;
            const wasEdited =
              review.updated_at &&
              review.created_at &&
              new Date(review.updated_at).getTime() -
                new Date(review.created_at).getTime() >
                1000;

            if (editingReview?.review_id === review.review_id) {
              return (
                <li key={review.review_id} className="crp-item crp-item--editing">
                  <ReviewForm
                    apiBase={REVIEWS_API}
                    createTarget={() => ({ target_type: 'course', target_id: course.course_id })}
                    initialValues={editingReview}
                    submitLabel="Save Changes"
                    onSuccess={() => handleFormSuccess('Review updated.')}
                    onCancel={() => setEditingReview(null)}
                  />
                </li>
              );
            }

            return (
              <li
                key={review.review_id}
                className={`crp-item${isOwn ? ' crp-item--own' : ''}`}
              >
                <div className="crp-item-top">
                  <div className="crp-item-meta">
                    <StarDisplay rating={review.rating} size={13} />
                    <span className="crp-item-author">
                      {review.is_anonymous ? 'Student' : (review.reviewerName || 'Student')}
                    </span>
                    {isOwn && <span className="crp-own-badge">Your Review</span>}
                  </div>
                  <span className="crp-item-date">
                    {formatDate(review.created_at)}
                    {wasEdited ? ' (edited)' : ''}
                  </span>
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
                        <span className="crp-delete-confirm-text">
                          Delete this review?
                        </span>
                        <button
                          type="button"
                          className="crp-action-btn crp-action-btn--danger"
                          disabled={isDeleting}
                          onClick={() => handleConfirmDelete(review)}
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm Delete'}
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
          className="btn-secondary crp-load-more"
          onClick={() => {
            setLoadingMore(true);
            fetchReviewsPage(courseId, reviews.length, true);
          }}
          disabled={loadingMore}
        >
          {loadingMore
            ? 'Loading...'
            : `Load More Reviews (${total - reviews.length} remaining)`}
        </button>
      )}
    </section>
  );
}
