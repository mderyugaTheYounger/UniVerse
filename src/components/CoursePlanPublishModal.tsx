import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { apiJson } from '../api/http';
import useAccessibleDialog from '../hooks/useAccessibleDialog';
import { buildPlanDataFromEntries, countPlanCourses } from '../utils/coursePlanPost';
import type { PlanEntryLike } from '../utils/coursePlanPost';
import type { MajorSummary, PostedPlan } from '../types/coursePlan';
import './CoursePlanPublishModal.css';

interface CoursePlanPublishModalProps {
  planEntries: PlanEntryLike[];
  majors?: MajorSummary[];
  onPublished?: (plan: PostedPlan) => void;
  onNavigateToForum?: () => void;
  onDismiss: () => void;
}

export default function CoursePlanPublishModal({
  planEntries,
  majors = [],
  onPublished,
  onNavigateToForum,
  onDismiss,
}: CoursePlanPublishModalProps) {
  const dialogRef = useAccessibleDialog(true, onDismiss);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [majorId, setMajorId] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [fetchedMajors, setFetchedMajors] = useState<MajorSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [publishedPlan, setPublishedPlan] = useState<PostedPlan | null>(null);

  useEffect(() => {
    if (majors.length > 0) return undefined;
    let active = true;
    apiJson('/api/majors')
      .then((data) => {
        if (active && Array.isArray(data)) setFetchedMajors(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [majors.length]);

  const availableMajors = majors.length > 0 ? majors : fetchedMajors;

  const planData = buildPlanDataFromEntries(planEntries);
  const courseCount = countPlanCourses(planData);
  const termCount = planData.length;

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a title for your course plan.');
      return;
    }
    if (courseCount === 0) {
      setError('Add at least one course to your plan before sharing.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: cleanTitle,
        description: description.trim() || null,
        major_id: majorId || null,
        is_public: isPublic,
        plan_data: planData,
      };
      const result = await apiJson('/api/course-plans/posts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setPublishedPlan(result.plan);
      onPublished?.(result.plan);
    } catch (err) {
      setError((err instanceof Error && err.message) || 'Could not publish your course plan.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="catalog-modal-overlay"
      role="dialog"
      ref={dialogRef}
      tabIndex={-1}
      aria-modal="true"
      aria-labelledby="publish-plan-modal-title"
      onClick={onDismiss}
    >
      <div className="catalog-modal" onClick={(e) => e.stopPropagation()}>
        <div className="catalog-modal-header">
          <h3 id="publish-plan-modal-title" style={{ margin: 0, fontSize: '18px' }}>
            Share Course Plan
          </h3>
          <button
            type="button"
            className="catalog-modal-close-btn"
            onClick={onDismiss}
            aria-label="Close"
          >
            &times;
          </button>
        </div>

        {publishedPlan ? (
          <div>
            <div className="publish-plan-success" role="status">
              <strong>{publishedPlan.title}</strong> has been{' '}
              {publishedPlan.is_public ? 'published to the Community Course Plans forum.' : 'saved privately.'}
            </div>
            <div className="publish-plan-actions">
              <button type="button" className="btn-secondary" onClick={onDismiss}>
                Close
              </button>
              {publishedPlan.is_public && onNavigateToForum && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    onDismiss();
                    onNavigateToForum();
                  }}
                >
                  View in Forum
                </button>
              )}
            </div>
          </div>
        ) : (
          <form className="publish-plan-form" onSubmit={handleSubmit} noValidate>
            {error && (
              <p className="publish-plan-error" role="alert">
                {error}
              </p>
            )}

            <div className="publish-plan-summary">
              Sharing <strong>{courseCount}</strong> course{courseCount !== 1 ? 's' : ''} across{' '}
              <strong>{termCount}</strong> term{termCount !== 1 ? 's' : ''}.
            </div>

            <div className="publish-plan-field">
              <label htmlFor="publish-plan-title">Plan Title (required)</label>
              <input
                id="publish-plan-title"
                type="text"
                maxLength={150}
                placeholder="e.g. CS BS 4-Year Track with AI Concentration"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={submitting}
                required
              />
            </div>

            <div className="publish-plan-field">
              <label htmlFor="publish-plan-major">Major (optional)</label>
              <select
                id="publish-plan-major"
                value={majorId}
                onChange={(e) => setMajorId(e.target.value)}
                disabled={submitting}
              >
                <option value="">No specific major</option>
                {availableMajors.map((major) => (
                  <option key={major.major_id} value={major.major_id}>
                    {major.alpha_code} — {major.title} ({major.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="publish-plan-field">
              <label htmlFor="publish-plan-desc">Notes &amp; Strategy (optional)</label>
              <textarea
                id="publish-plan-desc"
                rows={4}
                maxLength={5000}
                placeholder="Share workload tips, internship semesters, or prerequisite notes for peers reviewing your plan…"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={submitting}
              />
            </div>

            <label className="publish-plan-checkbox">
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                disabled={submitting}
              />
              <span>
                Make this plan public in Community Plans so other UNC Charlotte students can view and
                review it
              </span>
            </label>

            <div className="publish-plan-actions">
              <button type="button" className="btn-secondary" onClick={onDismiss} disabled={submitting}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting || courseCount === 0}>
                {submitting ? 'Sharing…' : 'Share Course Plan'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
