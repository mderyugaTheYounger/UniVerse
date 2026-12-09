/**
 * src/components/shared/ReviewWidgets.tsx
 *
 * STORY-20: shared review building blocks so the map reviews panel and the
 * course reviews panel render stars, dates, errors, and the create/edit form
 * the same way. Both panels import from here instead of keeping their own
 * near-duplicate copies.
 */

import { useState, useRef } from 'react';
import type { FormEvent } from 'react';
import './ReviewWidgets.css';
import { apiFetch } from '../../api/http';
import { MAX_TITLE, MAX_COMMENT, extractErrorMessage } from './reviewUtils';
import type { ReviewFormValues } from '../../types/review';

/** Renders 1-5 star SVGs for a rating. Pure display. */
export function StarIcon({ filled, size = 15 }: { filled: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`review-star-svg ${filled ? 'review-star-svg--filled' : 'review-star-svg--empty'}`}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

/** Read-only star row. */
export function StarDisplay({ rating, size = 14 }: { rating: number; size?: number }) {
  const clamped = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="review-stars-display" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <StarIcon key={n} filled={n <= clamped} size={size} />
      ))}
    </span>
  );
}

/** Keyboard-accessible star picker. */
export function StarPicker({
  value,
  onChange,
  disabled,
  label = 'Rating',
}: {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
  label?: string;
}) {
  const [hovered, setHovered] = useState(0);
  const display = hovered || value;
  const groupRef = useRef<HTMLDivElement>(null);

  return (
    <div
      className="review-star-picker"
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      onMouseLeave={() => setHovered(0)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          tabIndex={value === n || (value === 0 && n === 1) ? 0 : -1}
          aria-label={`${n} star${n > 1 ? 's' : ''}`}
          className={`review-star-btn${n <= display ? ' is-active' : ''}`}
          disabled={disabled}
          onMouseEnter={() => setHovered(n)}
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            // ARIA radio-group convention: Right/Down advance to the next
            // (higher) star, Left/Up go back to the previous (lower) one.
            const direction = ['ArrowRight', 'ArrowDown'].includes(e.key)
              ? 1
              : ['ArrowLeft', 'ArrowUp'].includes(e.key)
                ? -1
                : 0;
            if (!direction) return;
            e.preventDefault();
            const next = Math.max(1, Math.min(5, n + direction));
            onChange(next);
            groupRef.current?.querySelectorAll<HTMLElement>('[role="radio"]')[next - 1]?.focus();
          }}
        >
          <StarIcon filled={n <= display} size={20} />
        </button>
      ))}
    </div>
  );
}

export interface ReviewFormProps {
  /** Reviews endpoint base (e.g. '/api/reviews'). */
  apiBase: string;
  /** Returns the target fields for the create body. */
  createTarget: () => Record<string, unknown>;
  /** Present when editing an existing review. */
  initialValues?: ReviewFormValues | null;
  onSuccess: () => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/** Shared create/edit review form. */
export function ReviewForm({
  apiBase,
  createTarget,
  initialValues,
  onSuccess,
  onCancel,
  submitLabel = 'Submit Review',
}: ReviewFormProps) {
  const [rating, setRating] = useState(initialValues?.rating ?? 0);
  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [comment, setComment] = useState(initialValues?.comment ?? '');
  const [isAnonymous, setIsAnonymous] = useState(Boolean(initialValues?.is_anonymous));
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const isEdit = Boolean(initialValues?.review_id);
  const commentOver = comment.length > MAX_COMMENT;
  const titleOver = title.length > MAX_TITLE;
  const canSubmit = rating >= 1 && comment.trim().length > 0 && !commentOver && !titleOver && !submitting;

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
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

    setSubmitting(true);
    try {
      const url = isEdit && initialValues
        ? `${apiBase}/${encodeURIComponent(initialValues.review_id)}`
        : apiBase;
      const method = isEdit ? 'PUT' : 'POST';
      const body = isEdit
        ? { rating, title: title.trim() || null, comment: comment.trim(), is_anonymous: isAnonymous }
        : { ...createTarget(), rating, title: title.trim() || null, comment: comment.trim(), is_anonymous: isAnonymous };

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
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
    <form className="review-form-wrapper" onSubmit={handleSubmit} noValidate>
      <p className="review-form-title">{isEdit ? 'Edit Review' : submitLabel}</p>
      {formError && <p className="review-error" role="alert">{formError}</p>}

      <div className="review-field">
        <span className="review-label">Rating {rating > 0 ? `(${rating}/5)` : '(required)'}</span>
        <StarPicker value={rating} onChange={setRating} disabled={submitting} />
      </div>

      <div className="review-field">
        <label className="review-label" htmlFor="review-title">Title (optional)</label>
        <input
          id="review-title"
          className="review-input"
          type="text"
          maxLength={MAX_TITLE + 10}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={submitting}
          placeholder="Short summary…"
        />
        <p className={`review-char-count${titleOver ? ' is-over' : ''}`}>{title.length}/{MAX_TITLE}</p>
      </div>

      <div className="review-field">
        <label className="review-label" htmlFor="review-comment">Comment (required)</label>
        <textarea
          id="review-comment"
          className="review-textarea"
          rows={4}
          maxLength={MAX_COMMENT + 10}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          disabled={submitting}
          placeholder="Share your experience…"
        />
        <p className={`review-char-count${commentOver ? ' is-over' : ''}`}>{comment.length}/{MAX_COMMENT}</p>
      </div>

      <label className="review-checkbox-label">
        <input
          type="checkbox"
          checked={isAnonymous}
          onChange={(e) => setIsAnonymous(e.target.checked)}
          disabled={submitting}
        />
        <span>Post as Anonymous (displays as &ldquo;Student&rdquo;)</span>
      </label>

      <button type="submit" className="review-submit-btn" disabled={!canSubmit}>
        {submitting ? 'Saving…' : submitLabel}
      </button>
      {onCancel && (
        <button type="button" className="review-cancel-btn" onClick={onCancel} disabled={submitting}>
          Cancel
        </button>
      )}
    </form>
  );
}
