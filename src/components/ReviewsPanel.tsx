import { useState, useEffect, useCallback, useRef } from 'react';
import './ReviewsPanel.css';
import { apiFetch } from '../api/http';
import { StarDisplay, ReviewForm } from './shared/ReviewWidgets';
import { formatDate, extractErrorMessage } from './shared/reviewUtils';
import type { Review, ReviewSummary } from '../types/review';
import type { AppUser } from '../types/user';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const API_BASE = '/api/map-reviews';
const PAGE_SIZE = 5;

// ---------------------------------------------------------------------------
// Main component: ReviewsPanel
// ---------------------------------------------------------------------------

export interface ReviewsPanelProps {
  /** Place identifier (e.g. 'h-gold-1'). */
  placeId: string;
  /** Human-readable name shown in headings. */
  placeName: string;
  currentUser?: AppUser | null;
  /** Called when the user taps "Sign in". */
  onNavigateToSignIn?: () => void;
}

export default function ReviewsPanel({ placeId, placeName, currentUser, onNavigateToSignIn }: ReviewsPanelProps) {
  // ── Review list state ──────────────────────────────────────────────────
  const [reviews, setReviews] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState<ReviewSummary | null>(null); // { avg_rating, count }
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  // ── UI state ───────────────────────────────────────────────────────────
  const [showForm, setShowForm] = useState(false);
  const [editingReview, setEditingReview] = useState<Review | null>(null); // Review object being edited
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null); // id being deleted

  // Track which place we last fetched for so switching clears stale data
  const fetchedForRef = useRef<string | null>(null);

  // Current user id from app's user object
  const currentUserId = currentUser?.user_id ?? currentUser?.id ?? null;
  const isSignedIn = Boolean(currentUser);

  // ── Fetch reviews ──────────────────────────────────────────────────────
  const fetchReviews = useCallback(async (pid: string, offset = 0, append = false) => {
    if (!pid) return;
    if (append) setLoadingMore(true);
    else setLoading(true);
    setFetchError('');

    try {
      const url = `${API_BASE}?targetType=map_tack&targetId=${encodeURIComponent(pid)}&limit=${PAGE_SIZE}&offset=${offset}`;
      const res = await apiFetch(url);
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
  function handleFormSuccess(message?: string) {
    setShowForm(false);
    setEditingReview(null);
    setActionSuccess(message ?? 'Review saved!');
    fetchReviews(placeId, 0, false);
    setTimeout(() => setActionSuccess(''), 4000);
  }

  // ── Delete ─────────────────────────────────────────────────────────────
  async function handleDelete(review: Review) {
    if (!window.confirm(`Delete your review of "${placeName}"? This cannot be undone.`)) return;
    setActionError('');
    setDeletingId(review.review_id);

    try {
      const res = await apiFetch(`${API_BASE}/${review.review_id}`, {
        method: 'DELETE',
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
  function renderReview(review: Review) {
    // Server-provided is_own also covers the viewer's own anonymous reviews,
    // whose user_id is withheld from the response.
    const isOwn =
      Boolean(review.is_own) || (currentUserId !== null && review.user_id === currentUserId);
    const isDeleting = deletingId === review.review_id;

    if (editingReview?.review_id === review.review_id) {
      return (
        <li key={review.review_id} className="rp-item">
          <ReviewForm
            apiBase={API_BASE}
            createTarget={() => ({ target_type: 'map_tack', target_id: placeId })}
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
            <span className="rp-item-name">
              {review.is_anonymous ? 'Student' : (review.reviewerName ?? 'Student')}
            </span>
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
      <h3 className="rp-heading">Community Reviews</h3>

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
          Write a Review
        </button>
      ) : null}

      {/* New-review form */}
      {isSignedIn && showForm && (
        <ReviewForm
          apiBase={API_BASE}
          createTarget={() => ({ target_type: 'map_tack', target_id: placeId })}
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
