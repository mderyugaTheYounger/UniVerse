import { Router } from 'express';
import { getCurrentUserId } from './lib/getCurrentUserId.js';
import {
  mockDepartments,
  mockCourses,
  mockMajors,
  mockMinors,
  getPrerequisiteCourses,
  getCoursesForMajor,
  getCoursesForMinor,
} from '../src/data/mockCourseData.js';

const VALID_PLAN_SEMESTERS = new Set(['unassigned', 'fall', 'spring', 'summer']);
const MAX_NOTES_LENGTH = 1000;

/**
 * Validates optional/partial plan entry fields shared by POST and PUT /api/plan.
 * Returns `{ fields }` on success or `{ error }` on validation failure.
 */
function validatePlanFields(body, { requireCourseId = false } = {}) {
  const fields = {};

  if (requireCourseId) {
    if (typeof body.course_id !== 'string' || body.course_id.trim().length === 0) {
      return { error: 'course_id must be a non-empty string.' };
    }
    fields.course_id = body.course_id.trim();
  }

  if (body.plan_year !== undefined) {
    if (
      typeof body.plan_year !== 'number' ||
      !Number.isInteger(body.plan_year) ||
      body.plan_year < 0 ||
      body.plan_year > 10
    ) {
      return { error: 'plan_year must be an integer between 0 and 10.' };
    }
    fields.plan_year = body.plan_year;
  }

  if (body.plan_semester !== undefined) {
    if (typeof body.plan_semester !== 'string' || !VALID_PLAN_SEMESTERS.has(body.plan_semester)) {
      return { error: "plan_semester must be one of 'unassigned', 'fall', 'spring', or 'summer'." };
    }
    fields.plan_semester = body.plan_semester;
  }

  if (body.notes !== undefined) {
    if (body.notes !== null && (typeof body.notes !== 'string' || body.notes.length > MAX_NOTES_LENGTH)) {
      return { error: `notes must be null or a string of at most ${MAX_NOTES_LENGTH} characters.` };
    }
    fields.notes = body.notes;
  }

  return { fields };
}

/**
 * Resolves the authenticated user's ID or responds with 401.
 */
function requireUserId(req, res) {
  const userId = getCurrentUserId(req);
  if (userId === null) {
    res.status(401).json({ error: 'Authentication required.' });
    return null;
  }
  return userId;
}

/**
 * Looks up a plan entry by ID and verifies ownership by `userId`.
 * Sends 404 or 403 and returns null if missing or owned by another user.
 */
function findOwnedEntryIndex(planEntries, entryId, userId, res) {
  const index = planEntries.findIndex((e) => String(e.entry_id) === String(entryId));
  if (index === -1) {
    res.status(404).json({ error: 'Plan entry not found.' });
    return null;
  }
  if (planEntries[index].user_id !== userId) {
    res.status(403).json({ error: 'Forbidden: you do not own this plan entry.' });
    return null;
  }
  return index;
}

/**
 * Course catalog and course plan API.
 *
 * Serves the mock catalog data and keeps plan entries in memory, so plans
 * reset when the server restarts. Swap these handlers for the course and
 * course plan databases (src/database/courseDB.ts, coursePlanDB.ts) once
 * those are deployed.
 */
export function createCourseRouter({ authenticateToken } = {}) {
  if (typeof authenticateToken !== 'function') {
    throw new Error('createCourseRouter requires an authenticateToken middleware.');
  }

  const router = Router();
  let planEntries = [];
  let nextEntryId = 1;

  router.get('/api/departments', (req, res) => {
    res.json(mockDepartments);
  });

  router.get('/api/courses', (req, res) => {
    const { department, level, credits, q } = req.query;
    let results = [...mockCourses];

    if (department && department !== 'ALL') {
      results = results.filter((c) => c.alpha_code === department);
    }
    if (level && level !== 'ALL') {
      results = results.filter((c) => c.numeric_code.charAt(0) === String(level).charAt(0));
    }
    if (credits && credits !== 'ALL') {
      results = results.filter((c) => c.credit_hours === parseInt(credits, 10));
    }
    if (typeof q === 'string' && q.trim() !== '') {
      const term = q.toLowerCase();
      results = results.filter((c) => {
        const code = `${c.alpha_code} ${c.numeric_code}`.toLowerCase();
        return (
          code.includes(term) ||
          c.title.toLowerCase().includes(term) ||
          (c.description || '').toLowerCase().includes(term)
        );
      });
    }
    res.json(results);
  });

  router.get('/api/courses/:courseId/prerequisites', (req, res) => {
    res.json(getPrerequisiteCourses(req.params.courseId));
  });

  router.get('/api/majors', (req, res) => {
    res.json(mockMajors);
  });

  router.get('/api/majors/:majorId/courses', (req, res) => {
    res.json(getCoursesForMajor(req.params.majorId));
  });

  router.get('/api/minors', (req, res) => {
    res.json(mockMinors);
  });

  router.get('/api/minors/:minorId/courses', (req, res) => {
    res.json(getCoursesForMinor(req.params.minorId));
  });

  router.get('/api/plan', authenticateToken, (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const entries = planEntries.filter((e) => e.user_id === userId);
    res.json(entries);
  });

  router.post('/api/plan', authenticateToken, (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { fields, error } = validatePlanFields(body, { requireCourseId: true });
    if (error) {
      return res.status(400).json({ error });
    }

    const existing = planEntries.find(
      (e) => e.user_id === userId && e.course_id === fields.course_id
    );
    if (existing) {
      return res.status(200).json(existing);
    }

    const newEntry = {
      entry_id: nextEntryId++,
      user_id: userId,
      course_id: fields.course_id,
      plan_year: fields.plan_year ?? 0,
      plan_semester: fields.plan_semester ?? 'unassigned',
      notes: fields.notes ?? null,
      created_at: new Date().toISOString(),
    };
    planEntries.push(newEntry);
    return res.status(201).json(newEntry);
  });

  router.put('/api/plan/:entryId', authenticateToken, (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const index = findOwnedEntryIndex(planEntries, req.params.entryId, userId, res);
    if (index === null) return;

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { fields, error } = validatePlanFields(body);
    if (error) {
      return res.status(400).json({ error });
    }

    planEntries[index] = {
      ...planEntries[index],
      ...fields,
    };
    return res.json(planEntries[index]);
  });

  router.delete('/api/plan/:entryId', authenticateToken, (req, res) => {
    const userId = requireUserId(req, res);
    if (userId === null) return;

    const index = findOwnedEntryIndex(planEntries, req.params.entryId, userId, res);
    if (index === null) return;

    planEntries.splice(index, 1);
    return res.json({ success: true });
  });

  return router;
}
