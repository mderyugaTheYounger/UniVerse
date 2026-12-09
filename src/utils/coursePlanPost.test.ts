import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPlanDataFromEntries,
  countPlanCourses,
  formatPlanTermLabel,
  getVisiblePlanError,
  isPlanUnavailableError,
  sortPlanTerms,
} from './coursePlanPost.ts';

test('buildPlanDataFromEntries groups, deduplicates, and sorts entries chronologically', () => {
  const entries = [
    { course_id: 'c-2', plan_year: 2, plan_semester: 'spring' },
    { course_id: 'c-1', plan_year: 1, plan_semester: 'fall' },
    { course_id: 'c-1', plan_year: 1, plan_semester: 'fall' },
    { course_id: 'c-0', plan_year: 0, plan_semester: 'unassigned' },
    { course_id: 'c-3', plan_year: 1, plan_semester: 'spring' },
  ];

  assert.deepEqual(buildPlanDataFromEntries(entries), [
    { year: 0, semester: 'unassigned', courses: ['c-0'] },
    { year: 1, semester: 'fall', courses: ['c-1'] },
    { year: 1, semester: 'spring', courses: ['c-3'] },
    { year: 2, semester: 'spring', courses: ['c-2'] },
  ]);
  assert.equal(countPlanCourses(buildPlanDataFromEntries(entries)), 4);
  assert.equal(formatPlanTermLabel(0, 'unassigned'), 'Unassigned Courses');
  assert.equal(formatPlanTermLabel(2, 'fall'), 'Year 2 — Fall');
  assert.equal(sortPlanTerms(null).length, 0);
});

test('getVisiblePlanError hides passive 503 unavailability while browsing non-plan tabs', () => {
  const err503 = Object.assign(new Error('Course plan database is not configured.'), { status: 503 });
  assert.equal(isPlanUnavailableError(err503), true);
  assert.equal(isPlanUnavailableError(new Error('Network error')), false);

  assert.equal(
    getVisiblePlanError({ activeTab: 'courses', planError: null, planUnavailableError: err503.message }),
    null
  );
  assert.equal(
    getVisiblePlanError({ activeTab: 'majors', planError: null, planUnavailableError: err503.message }),
    null
  );
  assert.equal(
    getVisiblePlanError({ activeTab: 'plans', planError: null, planUnavailableError: err503.message }),
    'Course plan database is not configured.'
  );
  assert.equal(
    getVisiblePlanError({
      activeTab: 'courses',
      planError: 'Course plan database is not configured.',
      planUnavailableError: err503.message,
    }),
    'Course plan database is not configured.'
  );
});
