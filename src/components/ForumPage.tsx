/**
 * ForumPage – a single place to read every review left on courses and campus
 * places, instead of finding them inside the catalog and the map.
 *
 * Mirrors: GET /api/reviews/recent (server/routes/reviews.ts)
 * Read-only: writing a review still happens on the course or place it belongs to.
 */

import { useState, useEffect } from 'react';
import { apiJson } from '../api/http';
import type { ApiError } from '../api/http';
import { FORUM_TABS, loadTargetLabels, describeTarget, recentReviewsUrl } from '../api/forumTargets';
import type { TargetLabels } from '../api/forumTargets';
import type { Review } from '../types/review';
import type { AppUser } from '../types/user';
import { StarDisplay } from './shared/ReviewWidgets';
import { formatDate } from './shared/reviewUtils';
import ForumCoursePlansSection from './ForumCoursePlansSection';
import './shared/ReviewWidgets.css';
import './ForumPage.css';

const PAGE_SIZE = 10;

const EMPTY_MESSAGES: Record<string, string> = {
  all: 'No reviews have been posted yet.',
  housing: 'No housing has been reviewed yet.',
  food: 'No food places have been reviewed yet.',
  majors: 'No majors or minors have been reviewed yet.',
  courses: 'No courses have been reviewed yet.',
};

interface ForumPageProps {
  currentUser?: AppUser | null;
  isSeekingRoommate?: boolean;
  onNavigateToLanding?: () => void;
  onNavigateToCatalog?: () => void;
  onNavigateToRoommates?: () => void;
  onNavigateToMap?: () => void;
  onNavigateToProfile?: () => void;
  onNavigateToSignIn?: () => void;
  onLogout?: () => void;
}

export default function ForumPage({
  currentUser,
  isSeekingRoommate,
  onNavigateToLanding,
  onNavigateToCatalog,
  onNavigateToRoommates,
  onNavigateToMap,
  onNavigateToProfile,
  onNavigateToSignIn,
  onLogout,
}: ForumPageProps) {
  const [activeTab, setActiveTab] = useState('all');
  const [offset, setOffset] = useState(0);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [labels, setLabels] = useState<TargetLabels | null>(null);
  const [plansTotal, setPlansTotal] = useState(0);

  const isPlansTab = activeTab === 'course_plans';
  const tab = FORUM_TABS.find((candidate) => candidate.id === activeTab) ?? FORUM_TABS[0];

  // Target names only change when the underlying catalog does.
  useEffect(() => {
    let cancelled = false;
    loadTargetLabels().then((loaded) => {
      if (!cancelled) setLabels(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isPlansTab) return undefined;
    let cancelled = false;

    apiJson(recentReviewsUrl(tab, { limit: PAGE_SIZE, offset }))
      .then((data) => {
        if (cancelled) return;
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        setTotal(Number(data.total) || 0);
        setErrorNotice(null);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const err = e as Partial<ApiError> | undefined;
        const body = err?.body as { error?: string } | null | undefined;
        setReviews([]);
        setTotal(0);
        setErrorNotice(body?.error || err?.message || 'Could not load reviews.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab, offset, isPlansTab]);

  const selectTab = (id: string) => {
    if (id === activeTab) return;
    if (id !== 'course_plans') setIsLoading(true);
    setActiveTab(id);
    setOffset(0);
  };

  const goToOffset = (next: number) => {
    setIsLoading(true);
    setOffset(Math.max(0, next));
  };

  const rangeStart = total === 0 ? 0 : offset + 1;
  const rangeEnd = Math.min(offset + PAGE_SIZE, total);

  return (
    <div className="forum-page">
      <header className="forum-header">
        <div className="forum-header-left">
          <button
            type="button"
            className="forum-header-brand"
            onClick={onNavigateToLanding}
            title="Go to UniVerse Home"
          >
            UniVerse
          </button>
          <button type="button" className="forum-back-btn" onClick={onNavigateToLanding}>
            &larr; Back to Home
          </button>
        </div>

        <nav className="forum-header-nav" aria-label="Forum Navigation">
          <button type="button" className="forum-nav-link" onClick={onNavigateToCatalog}>
            Course Catalog
          </button>
          {onNavigateToMap && (
            <button type="button" className="forum-nav-link" onClick={onNavigateToMap}>
              Housing Map
            </button>
          )}
          {isSeekingRoommate !== false && onNavigateToRoommates && (
            <button type="button" className="forum-nav-link" onClick={onNavigateToRoommates}>
              Roommate Finder
            </button>
          )}
          <button type="button" className="forum-nav-link active" aria-current="page">
            Forum
          </button>
          {currentUser ? (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button type="button" className="forum-header-profile-btn" onClick={onNavigateToProfile}>
                {currentUser.fullName || currentUser.email}
              </button>
              {onLogout && (
                <button type="button" className="forum-back-btn" onClick={onLogout}>
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            <button type="button" className="forum-header-profile-btn" onClick={onNavigateToSignIn}>
              Sign In
            </button>
          )}
        </nav>
      </header>

      <section className="forum-banner">
        <div className="forum-banner-inner">
          <span className="forum-badge-institution">UNC Charlotte Student Reviews</span>
          <h1 data-page-title tabIndex={-1}>Campus Reviews &amp; Student Feedback</h1>
          <p>
            Read what other 49ers say about courses, majors, minors, housing, and dining, or browse
            and review degree plans shared by students.
          </p>
        </div>
      </section>

      <nav className="forum-tabs-bar" aria-label="Review Categories">
        <div className="forum-tabs-inner">
          {FORUM_TABS.map((candidate) => (
            <button
              key={candidate.id}
              type="button"
              className={`forum-tab-btn ${activeTab === candidate.id ? 'active' : ''}`}
              aria-pressed={activeTab === candidate.id}
              onClick={() => selectTab(candidate.id)}
            >
              {candidate.label}
              {activeTab === candidate.id && total > 0 && (
                <span className="forum-tab-count">{total}</span>
              )}
            </button>
          ))}
          <button
            type="button"
            className={`forum-tab-btn ${isPlansTab ? 'active' : ''}`}
            aria-pressed={isPlansTab}
            onClick={() => selectTab('course_plans')}
          >
            Course Plans
            {isPlansTab && plansTotal > 0 && (
              <span className="forum-tab-count">{plansTotal}</span>
            )}
          </button>
        </div>
      </nav>

      <main className="forum-content">
        {isPlansTab ? (
          <ForumCoursePlansSection
            currentUser={currentUser}
            onNavigateToCatalog={onNavigateToCatalog}
            onNavigateToSignIn={onNavigateToSignIn}
            onTotalChange={setPlansTotal}
          />
        ) : (
          <>
        {errorNotice && (
          <aside className="forum-notice forum-notice-error" role="status">
            <strong>Could not load reviews:</strong> {errorNotice}
          </aside>
        )}

        {!errorNotice && isLoading && (
          <p className="forum-status" role="status">
            Loading reviews…
          </p>
        )}

        {!errorNotice && !isLoading && reviews.length === 0 && (
          <p className="forum-status" role="status">
            {EMPTY_MESSAGES[activeTab]}
          </p>
        )}

        <ul className="forum-review-list">
          {reviews.map((review) => {
            const target = describeTarget(labels, review);
            return (
              <li key={`${review.target_type}-${review.review_id}`}>
                <article className="forum-review-card">
                  <div className="forum-review-target">
                    <span className="forum-target-badge">{target.badge}</span>
                    <h2>{target.label}</h2>
                  </div>

                  <div className="forum-review-meta">
                    <StarDisplay rating={review.rating} />
                    <span className="forum-review-author">
                      {review.reviewerName || 'Student'}
                      {review.created_at ? ` · ${formatDate(review.created_at)}` : ''}
                    </span>
                  </div>

                  {review.title && <h3 className="forum-review-title">{review.title}</h3>}
                  <p className="forum-review-body">{review.comment}</p>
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
              onClick={() => goToOffset(offset - PAGE_SIZE)}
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
              onClick={() => goToOffset(offset + PAGE_SIZE)}
              disabled={rangeEnd >= total}
            >
              Older &rarr;
            </button>
          </div>
        )}
          </>
        )}
      </main>
    </div>
  );
}
