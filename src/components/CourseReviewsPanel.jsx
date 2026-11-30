import { useState, useEffect, useCallback, useRef } from 'react';
import './CourseReviewsPanel.css';

// ============================================================================
// Constants
// ============================================================================
const REVIEWS_API = '/api/reviews';
const REVIEWS_SUMMARY_API = '/api/reviews/summary';
const PAGE_SIZE = 5;
const MAX_TITLE = 150;
const MAX_COMMENT = 2000;

// ============================================================================
// Helpers
// ============================================================================
function getToken() {
  return localStorage.getItem('universe_auth_token') || null;
}

function decodeJwtUserId() {
  try {
    const token = getToken();
    if (!token) return null;
    const payloadB64 = token.split('.')[1];
    if (!payloadB64) return null;
    const json = atob(payloadB64.replace(/-/g, '+').replace(/_/g, '/'));
    const payload = JSON.parse(json);
    return typeof payload.userId === 'number' ? payload.userId : null;
  } catch {
    return null;
  }
}

function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

async function extractErrorMessage(res) {
  try {
    const body = await res.json();
    if (body?.error) return body.error;
  } catch {
    /* ignore parse errors */
  }
  if (res.status === 401) return 'Please sign in with your UNC Charlotte account to continue.';
  if (res.status === 403) return 'You are not authorized to perform that action.';
  if (res.status === 409) {
    return 'You have already reviewed this course. Edit your existing review instead.';
  }
  if (res.status === 400) return 'Invalid input. Please check your entries.';
  return `Server error (${res.status}). Please try again.`;
}

// ============================================================================
// SVG Star Icon (no emojis, crisp across all platforms)
// ============================================================================
function StarIcon({ filled, size = 15 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`crp-star-svg ${filled ? 'crp-star-svg--filled' : 'crp-star-svg--empty'}`}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function StarDisplay({ rating, size = 14 }) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="crp-stars-display" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} filled={n <= clamped} size={size} />
      ))}
    </span>
  );
}

// ============================================================================
// Accessible Star Rating Picker
// ============================================================================
function StarPicker({ value, onChange, disabled }) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;

  return (
    <div
      className="crp-star-picker"
      role="radiogroup"
      aria-label="Course rating"
      onMouseLeave={() => setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={`crp-star-btn${n <= display ? ' is-active' : ''}`}
          disabled={disabled}
          onMouseEnter={() => setHovered(n)}
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' && value < 5) onChange(value + 1);
            if (e.key === 'ArrowLeft' && value > 1) onChange(value - 1);
          }}
        >
          <StarIcon filled={n <= display} size={20} />
        </button>
      ))}
      <span className="crp-rating-readout">
        {value > 0 ? `${value} / 5` : 'Select rating'}
      </span>
    </div>
  );
}

// ============================================================================
// Review Form (Create / Edit)
// ============================================================================
function CourseReviewForm({
  course,
  initialValues,
  onSuccess,
  onCancel,
  submitLabel,
}) {
  const [rating, setRating] = useState(initialValues?.rating ?? 0);
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [comment, setComment] = useState(initialValues?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isEdit = Boolean(initialValues?.review_id);
  const commentOver = comment.length > MAX_COMMENT;
  const titleOver = title.length > MAX_TITLE;
  const canSubmit =
    rating >= 1 &&
    comment.trim().length > 0 &&
    !commentOver &&
    !titleOver &&
    !submitting;

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    if (rating < 1) {
      setFormError('Please select a rating between 1 and 5.');
      return;
    }
    if (!comment.trim()) {
      setFormError('Please enter your review comments.');
      return;
    }

    const token = getToken();
    if (!token) {
      setFormError('Please sign in with your campus Google account to submit a review.');
      return;
    }

    setSubmitting(true);
    try {
      const url = isEdit
        ? `${REVIEWS_API}/${encodeURIComponent(initialValues.review_id)}`
        : REVIEWS_API;
      const method = isEdit ? 'PUT' : 'POST';

      const payload = isEdit
        ? {
            rating,
            title: title.trim() || null,
            comment: comment.trim(),
          }
        : {
            target_type: 'course',
            target_id: course.course_id,
            rating,
            title: title.trim() || null,
            comment: comment.trim(),
          };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        setFormError(await extractErrorMessage(res));
        return;
      }

      onSuccess();
    } catch {
      setFormError('Network error. Unable to reach the review service.');
    } finally {
      setSubmitting(false);
    }
  }

  const courseCode = `${course.alpha_code} ${course.numeric_code}`;
  const titleId = `crp-title-${course.course_id}${isEdit ? '-edit' : ''}`;
  const commentId = `crp-comment-${course.course_id}${isEdit ? '-edit' : ''}`;

  return (
    <form className="crp-form" onSubmit={handleSubmit} noValidate>
      <div className="crp-form-header">
        <span className="crp-form-title">
          {isEdit ? `Edit Review for ${courseCode}` : `Review ${courseCode}`}
        </span>
      </div>

      {formError && (
        <p className="crp-alert crp-alert--error" role="alert">
          {formError}
        </p>
      )}

      <div className="crp-field">
        <span className="crp-label">Overall Rating (required)</span>
        <StarPicker value={rating} onChange={setRating} disabled={submitting} />
      </div>

      <div className="crp-field">
        <label className="crp-label" htmlFor={titleId}>
          Headline (optional)
        </label>
        <input
          id={titleId}
          className="crp-input"
          type="text"
          maxLength={MAX_TITLE + 10}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={submitting}
          placeholder="Concise summary of your experience"
        />
        <span className={`crp-char-count${titleOver ? ' is-over' : ''}`}>
          {title.length}/{MAX_TITLE}
        </span>
      </div>

      <div className="crp-field">
        <label className="crp-label" htmlFor={commentId}>
          Review Details (required)
        </label>
        <textarea
          id={commentId}
          className="crp-textarea"
          rows={4}
          maxLength={MAX_COMMENT + 10}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          disabled={submitting}
          placeholder="Discuss workload, difficulty, prerequisites helpfulness, or tips for future students."
        />
        <span className={`crp-char-count${commentOver ? ' is-over' : ''}`}>
          {comment.length}/{MAX_COMMENT}
        </span>
      </div>

      <div className="crp-form-actions">
        {onCancel && (
          <button
            type="button"
            className="btn-secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button type="submit" className="btn-primary" disabled={!canSubmit}>
          {submitting ? 'Saving...' : (submitLabel ?? 'Submit Review')}
        </button>
      </div>
    </form>
  );
}

// ============================================================================
// Main Component: CourseReviewsPanel
// ============================================================================
export default function CourseReviewsPanel({
  course,
  currentUser,
  onNavigateToSignIn,
  onSummaryChange,
}) {
  const courseId = course?.course_id;
  const courseCode = course ? `${course.alpha_code} ${course.numeric_code}` : '';

  const [reviews, setReviews] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(Boolean(courseId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');

  const activeCourseRef = useRef(courseId);

  const token = getToken();
  const hasAuthToken = Boolean(token);
  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? decodeJwtUserId();

  const fetchReviewsPage = useCallback(
    async (cid, offset = 0, append = false) => {
      if (!cid) return;
      const listUrl = `${REVIEWS_API}?target_type=course&target_id=${encodeURIComponent(
        cid
      )}&limit=${PAGE_SIZE}&offset=${offset}`;
      const summaryUrl = `${REVIEWS_SUMMARY_API}?target_type=course&target_id=${encodeURIComponent(
        cid
      )}`;

      try {
        const [listRes, summaryRes] = await Promise.all([
          fetch(listUrl),
          append ? Promise.resolve(null) : fetch(summaryUrl),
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

  function handleFormSuccess(msg) {
    setShowForm(false);
    setEditingReview(null);
    setActionError('');
    setActionSuccess(msg);
    setLoading(true);
    fetchReviewsPage(courseId, 0, false);
    setTimeout(() => setActionSuccess(''), 4000);
  }

  async function handleConfirmDelete(review) {
    setActionError('');
    setDeletingId(review.review_id);

    try {
      const res = await fetch(`${REVIEWS_API}/${encodeURIComponent(review.review_id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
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
        <CourseReviewForm
          course={course}
          initialValues={null}
          submitLabel="Submit Review"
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
              currentUserId !== null &&
              review.user_id === currentUserId;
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
                  <CourseReviewForm
                    course={course}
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
                      {review.reviewerName || 'Student'}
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
