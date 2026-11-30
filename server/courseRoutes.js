import { Router } from 'express';
import {
  mockDepartments,
  mockCourses,
  mockMajors,
  mockMinors,
  getPrerequisiteCourses,
  getCoursesForMajor,
  getCoursesForMinor,
} from '../src/data/mockCourseData.js';

/**
 * Course catalog and course plan API.
 *
 * Serves the mock catalog data and keeps plan entries in memory, so plans
 * reset when the server restarts. Swap these handlers for the course and
 * course plan databases (src/database/courseDB.ts, coursePlanDB.ts) once
 * those are deployed.
 */
export function createCourseRouter() {
  const router = Router();
  let planEntries = [];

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

  router.get('/api/plan', (req, res) => {
    const userId = req.query.user_id;
    const entries =
      userId && userId !== 'undefined' && userId !== 'null'
        ? planEntries.filter((e) => String(e.user_id) === String(userId))
        : planEntries;
    res.json(entries);
  });

  router.post('/api/plan', (req, res) => {
    const body = req.body || {};
    const newEntry = {
      entry_id: Date.now(),
      user_id: Number(body.user_id) || 1,
      course_id: body.course_id,
      plan_year: Number(body.plan_year) || 0,
      plan_semester: body.plan_semester || 'unassigned',
      notes: body.notes || null,
      created_at: new Date().toISOString(),
    };
    const existing = planEntries.find(
      (e) => String(e.user_id) === String(newEntry.user_id) && e.course_id === newEntry.course_id
    );
    if (existing) {
      return res.status(200).json(existing);
    }
    planEntries.push(newEntry);
    return res.status(201).json(newEntry);
  });

  router.put('/api/plan/:entryId', (req, res) => {
    const { entryId } = req.params;
    const body = req.body || {};
    const index = planEntries.findIndex((e) => String(e.entry_id) === String(entryId));

    if (index === -1) {
      const fallback = {
        entry_id: Number(entryId) || entryId,
        user_id: Number(body.user_id) || 1,
        course_id: body.course_id || '',
        plan_year: body.plan_year !== undefined ? Number(body.plan_year) : 0,
        plan_semester: body.plan_semester || 'unassigned',
        notes: body.notes || null,
        created_at: new Date().toISOString(),
      };
      planEntries.push(fallback);
      return res.json(fallback);
    }

    planEntries[index] = {
      ...planEntries[index],
      ...(body.plan_year !== undefined ? { plan_year: Number(body.plan_year) } : {}),
      ...(body.plan_semester !== undefined ? { plan_semester: body.plan_semester } : {}),
      ...(body.notes !== undefined ? { notes: body.notes } : {}),
    };
    return res.json(planEntries[index]);
  });

  router.delete('/api/plan/:entryId', (req, res) => {
    const { entryId } = req.params;
    planEntries = planEntries.filter((e) => String(e.entry_id) !== String(entryId));
    res.json({ success: true });
  });

  return router;
}
