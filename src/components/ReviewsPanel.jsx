import { useState, useEffect, useCallback, useRef } from 'react';
import './ReviewsPanel.css';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const API_BASE = '/api/map-reviews';
const PAGE_SIZE = 5;
const MAX_TITLE = 150;
const MAX_COMMENT = 2000;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Reads the JWT from localStorage and returns the raw string, or null. */
function getToken() {
  return localStorage.getItem('universe_auth_token') || null;
}

/**
 * Decode the JWT payload (Base64Url) for display-only purposes.
 * Returns null on any parse failure. Never used for server-side auth.
 */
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

/** Renders 1-5 filled/empty star spans. Pure display. */
function StarDisplay({ rating }) {
  return (
    <span className="rp-stars-display" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= rating ? 'rp-star-filled' : 'rp-star-empty'} aria-hidden="true">
          ★
        </span>
      ))}
    </span>
  );
}

/** Formats ISO date string to a readable short date. */
function formatDate(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

/** Returns a user-facing message for HTTP error responses. */
async function extractErrorMessage(res) {
  try {
    const body = await res.json();
    if (body?.error) return body.error;
  } catch { /* ignore */ }
  if (res.status === 401) return 'Please sign in again to continue.';
  if (res.status === 403) return 'You are not authorised to do that.';
  if (res.status === 409) return 'You have already reviewed this place. Edit your existing review instead.';
  if (res.status === 400) return 'Invalid input. Please check your entries.';
  return `Server error (${res.status}). Please try again.`;
}

// ---------------------------------------------------------------------------
// Sub-component: Star picker (keyboard accessible)
// ---------------------------------------------------------------------------
function StarPicker({ value, onChange, disabled }) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;

  return (
    <div
      className="rp-star-picker"
      role="radiogroup"
      aria-label="Rating"
      onMouseLeave={() => setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={`rp-star-btn${n <= display ? ' active' : ''}`}
          disabled={disabled}
          onMouseEnter={() => setHovered(n)}
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight' && value < 5) onChange(value + 1);
            if (e.key === 'ArrowLeft' && value > 1) onChange(value - 1);
          }}
        >
          ★
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-component: Review form (create or edit)
// ---------------------------------------------------------------------------
function ReviewForm({ placeId, initialValues, onSuccess, onCancel, submitLabel }) {
  const [rating, setRating] = useState(initialValues?.rating ?? 0);
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [comment, setComment] = useState(initialValues?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const commentOver = comment.length > MAX_COMMENT;
  const titleOver = title.length > MAX_TITLE;
  const canSubmit = rating >= 1 && comment.trim().length > 0 && !commentOver && !titleOver && !submitting;

  async function handleSubmit(e) {
    e.preventDefault();
    setFormError('');

    if (rating < 1) {
      setFormError('Please select a star rating.');
      return;
    }
    if (!comment.trim()) {
      setFormError('Comment is required.');
      return;
    }

    const token = getToken();
    if (!token) {
      setFormError('Please sign in again to submit a review.');
      return;
    }

    setSubmitting(true);
    try {
      const isEdit = !!initialValues?.review_id;
      const url = isEdit ? `${API_BASE}/${initialValues.review_id}` : API_BASE;
      const method = isEdit ? 'PUT' : 'POST';

      const body = isEdit
        ? { rating, title: title.trim() || null, comment: comment.trim() }
        : { targetType: 'map_tack', targetId: placeId, rating, title: title.trim() || null, comment: comment.trim() };

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        setFormError(await extractErrorMessage(res));
        return;
      }

      onSuccess();
    } catch {
      setFormError('Network error. Please check your connection and try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="rp-form-wrapper" onSubmit={handleSubmit} noValidate>
      <p className="rp-form-title">{submitLabel ?? 'Write a Review'}</p>

      {formError && (
        <p className="rp-error" role="alert">{formError}</p>
      )}

      {/* Star rating */}
      <div className="rp-field">
        <span className="rp-label" id="rp-rating-label">Rating {rating > 0 ? `(${rating}/5)` : '(required)'}</span>
        <StarPicker value={rating} onChange={setRating} disabled={submitting} />
      </div>

      {/* Title */}
      <div className="rp-field">
        <label className="rp-label" htmlFor="rp-title">Title (optional)</label>
        <input
          id="rp-title"
          className="rp-input"
          type="text"
          maxLength={MAX_TITLE + 10}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={submitting}
          placeholder="Short summary…"
        />
        <p className={`rp-char-count${titleOver ? ' rp-over' : ''}`}>
          {title.length}/{MAX_TITLE}
        </p>
      </div>

      {/* Comment */}
      <div className="rp-field">
        <label className="rp-label" htmlFor="rp-comment">Comment (required)</label>
        <textarea
          id="rp-comment"
          className="rp-textarea"
          rows={4}
          maxLength={MAX_COMMENT + 10}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          disabled={submitting}
          placeholder="Share your experience…"
        />
        <p className={`rp-char-count${commentOver ? ' rp-over' : ''}`}>
          {comment.length}/{MAX_COMMENT}
        </p>
      </div>

      <button type="submit" className="rp-submit-btn" disabled={!canSubmit}>
        {submitting ? 'Saving…' : (submitLabel ?? 'Submit Review')}
      </button>
      {onCancel && (
        <button type="button" className="rp-cancel-btn" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
      )}
    </form>
  );
}

// ---------------------------------------------------------------------------
// Main component: ReviewsPanel
// ---------------------------------------------------------------------------

/**
 * ReviewsPanel
 *
 * Props:
 *   placeId        {string}   – place identifier (e.g. 'h-gold-1')
 *   placeName      {string}   – human-readable name shown in headings
 *   currentUser    {object|null} – the app's user object; has .user_id and .id
 *   onNavigateToSignIn {function|undefined} – called when user taps "Sign in"
 */
export default function ReviewsPanel({ placeId, placeName, currentUser, onNavigateToSignIn }) {
  // ── Review list state ──────────────────────────────────────────────────
  const [reviews, setReviews] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null); // { avg_rating, count }
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  // ── UI state ───────────────────────────────────────────────────────────
  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState(null); // Review object being edited
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [deletingId, setDeletingId] = useState(null); // id being deleted

  // Track which place we last fetched for so switching clears stale data
  const fetchedForRef = useRef(null);

  // Current user id: prefer object prop, fall back to JWT decode (display only)
  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? decodeJwtUserId();
  const token = getToken();
  const isSignedIn = Boolean(token);

  // ── Fetch reviews ──────────────────────────────────────────────────────
  const fetchReviews = useCallback(async (pid, offset = 0, append = false) => {
    if (!pid) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setFetchError('');

    try {
      const url = `${API_BASE}?targetType=map_tack&targetId=${encodeURIComponent(pid)}&limit=${PAGE_SIZE}&offset=${offset}`;
      const res = await fetch(url);
      if (!res.ok) {
        setFetchError(`Failed to load reviews (${res.status}).`);
        return;
      }
      const data = await res.json();
      setReviews((prev) => append ? [...prev, ...(data.reviews ?? [])] : (data.reviews ?? []));
      setTotal(data.total ?? 0);
      if (data.summary) setSummary(data.summary);
    } catch {
      setFetchError('Network error – could not load reviews.');
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, []);

  // Reset and re-fetch whenever placeId changes
  useEffect(() => {
    if (placeId === fetchedForRef.current) return;
    fetchedForRef.current = placeId;
    setReviews([]);
    setTotal(0);
    setSummary(null);
    setShowForm(false);
    setEditingReview(null);
    setActionError('');
    setActionSuccess('');
    setFetchError('');
    fetchReviews(placeId, 0, false);
  }, [placeId, fetchReviews]);

  // ── Load more ──────────────────────────────────────────────────────────
  function handleLoadMore() {
    fetchReviews(placeId, reviews.length, true);
  }

  // ── After form success ─────────────────────────────────────────────────
  function handleFormSuccess(message) {
    setShowForm(false);
    setEditingReview(null);
    setActionSuccess(message ?? 'Review saved!');
    fetchReviews(placeId, 0, false);
    setTimeout(() => setActionSuccess(''), 4000);
  }

  // ── Delete ─────────────────────────────────────────────────────────────
  async function handleDelete(review) {
    if (!window.confirm(`Delete your review of "${placeName}"? This cannot be undone.`)) return;
    setActionError('');
    setDeletingId(review.review_id);

    try {
      const res = await fetch(`${API_BASE}/${review.review_id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        setActionError(await extractErrorMessage(res));
        return;
      }
      setActionSuccess('Review deleted.');
      fetchReviews(placeId, 0, false);
      setTimeout(() => setActionSuccess(''), 4000);
    } catch {
      setActionError('Network error. Please try again.');
    } finally {
      setDeletingId(null);
    }
  }

  // ── Render summary bar ─────────────────────────────────────────────────
  function renderSummary() {
    if (!summary || summary.count === 0) {
      return <p className="rp-no-reviews">No reviews yet — be the first!</p>;
    }
    return (
      <div className="rp-summary">
        <span className="rp-avg">{summary.avg_rating.toFixed(1)}</span>
        <StarDisplay rating={Math.round(summary.avg_rating)} />
        <span className="rp-count">({summary.count} review{summary.count !== 1 ? 's' : ''})</span>
      </div>
    );
  }

  // ── Render individual review card ──────────────────────────────────────
  function renderReview(review) {
    const isOwn = currentUserId !== null && review.user_id === currentUserId;
    const isDeleting = deletingId === review.review_id;

    if (editingReview?.review_id === review.review_id) {
      return (
        <li key={review.review_id} className="rp-item">
          <ReviewForm
            placeId={placeId}
            initialValues={editingReview}
            submitLabel="Save Changes"
            onSuccess={() => handleFormSuccess('Review updated!')}
            onCancel={() => setEditingReview(null)}
          />
        </li>
      );
    }

    return (
      <li key={review.review_id} className="rp-item">
        <div className="rp-item-header">
          <div className="rp-item-meta">
            <StarDisplay rating={review.rating} />
            <span className="rp-item-name">{review.reviewerName ?? 'Student'}</span>
            <span className="rp-item-date">{formatDate(review.created_at)}</span>
          </div>
        </div>
        {review.title ? <p className="rp-item-title">{review.title}</p> : null}
        <p className="rp-item-comment">{review.comment}</p>
        {isOwn && (
          <div className="rp-item-actions">
            <button
              type="button"
              className="rp-btn-edit"
              disabled={isDeleting}
              onClick={() => {
                setEditingReview(review);
                setShowForm(false);
              }}
            >
              Edit
            </button>
            <button
              type="button"
              className="rp-btn-delete"
              disabled={isDeleting}
              onClick={() => handleDelete(review)}
            >
              {isDeleting ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        )}
      </li>
    );
  }

  // ── Main render ────────────────────────────────────────────────────────
  return (
    <section className="rp-root" aria-label={`Reviews for ${placeName}`}>
      <h3 className="rp-heading">⭐ Community Reviews</h3>

      {/* Summary */}
      {renderSummary()}

      {/* Global action feedback */}
      {actionSuccess && (
        <p className="rp-success" role="status">{actionSuccess}</p>
      )}
      {actionError && (
        <p className="rp-error" role="alert">{actionError}</p>
      )}

      {/* Auth gate / Write-review controls */}
      {!isSignedIn ? (
        <div className="rp-signin-prompt">
          <span>Sign in with your campus Google account to leave a review.</span>
          {onNavigateToSignIn && (
            <button
              type="button"
              className="rp-signin-btn"
              onClick={onNavigateToSignIn}
            >
              Sign in
            </button>
          )}
        </div>
      ) : !showForm && !editingReview ? (
        <button
          type="button"
          className="rp-write-btn"
          onClick={() => { setShowForm(true); setActionError(''); }}
        >
          ✏️ Write a Review
        </button>
      ) : null}

      {/* New-review form */}
      {isSignedIn && showForm && (
        <ReviewForm
          placeId={placeId}
          initialValues={null}
          submitLabel="Submit Review"
          onSuccess={() => handleFormSuccess('Review submitted!')}
          onCancel={() => setShowForm(false)}
        />
      )}

      {/* Review list */}
      {loading && <p className="rp-loading" role="status">Loading reviews…</p>}
      {fetchError && <p className="rp-error" role="alert">{fetchError}</p>}

      {!loading && reviews.length > 0 && (
        <ul className="rp-list">
          {reviews.map((r) => renderReview(r))}
        </ul>
      )}

      {/* Load more */}
      {reviews.length < total && (
        <button
          type="button"
          className="rp-load-more"
          onClick={handleLoadMore}
          disabled={loadingMore}
        >
          {loadingMore ? 'Loading…' : `Load more (${total - reviews.length} remaining)`}
        </button>
      )}
    </section>
  );
}
