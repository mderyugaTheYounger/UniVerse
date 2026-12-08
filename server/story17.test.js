import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';
import { createCourseRouter } from './courseRoutes.js';
import { createMapTacksRouter } from './routes/mapTacks.js';
import { buildGraph } from '../src/components/prereqGraph.js';
import { deterministicUuid } from '../src/database/seed.ts';

const TEST_JWT_SECRET = 'story-17-test-secret';

function createMockKysely(executeQuery) {
  return new Kysely({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => ({
        init: async () => {},
        acquireConnection: async () => ({
          executeQuery,
          streamQuery: async function* () {},
        }),
        beginTransaction: async () => {},
        commitTransaction: async () => {},
        rollbackTransaction: async () => {},
        releaseConnection: async () => {},
        destroy: async () => {},
      }),
      createIntrospector: (db) => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
}

function createJwtAuthMiddleware() {
  return (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided.' });
    }
    jwt.verify(token, TEST_JWT_SECRET, (err, user) => {
      if (err) return res.status(403).json({ error: 'Invalid token.' });
      req.user = user;
      next();
    });
  };
}

async function startServer(routerMount) {
  const app = express();
  app.use(express.json());
  routerMount(app);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

test('GET /api/courses/prerequisites returns edges in mock and DB modes and 500 on DB error', async (t) => {
  const uuidA = deterministicUuid('course', 'c-102');
  const uuidB = deterministicUuid('course', 'c-101');

  const courseDb = createMockKysely(async ({ sql }) => {
    if (sql.includes('from "prerequisites"')) {
      return { rows: [{ course_id: uuidA, required_course_id: uuidB }] };
    }
    return { rows: [] };
  });

  const srv = await startServer((app) =>
    app.use(
      createCourseRouter({
        courseDb,
        authenticateToken: createJwtAuthMiddleware(),
        allowMemoryFallback: true,
      })
    )
  );
  t.after(() => srv.close());

  const res = await fetch(`${srv.baseUrl}/api/courses/prerequisites`);
  assert.equal(res.status, 200);
  const edges = await res.json();
  assert.deepEqual(edges, [{ course_id: uuidA, required_course_id: uuidB }]);

  const badCourseRes = await fetch(`${srv.baseUrl}/api/courses/not-a-uuid/prerequisites`);
  assert.equal(badCourseRes.status, 400);

  const failingDb = createMockKysely(async () => {
    throw new Error('simulated course_db outage');
  });
  const failSrv = await startServer((app) =>
    app.use(
      createCourseRouter({
        courseDb: failingDb,
        authenticateToken: createJwtAuthMiddleware(),
        allowMemoryFallback: true,
      })
    )
  );
  t.after(() => failSrv.close());

  const errRes = await fetch(`${failSrv.baseUrl}/api/courses/prerequisites`);
  assert.equal(errRes.status, 500);
});

test('/api/plan persists via coursePlanDb and never falls back to memory on DB error', async (t) => {
  const stored = [];
  let seq = 1;
  const courseUuid = deterministicUuid('course', 'c-101');

  const coursePlanDb = createMockKysely(async ({ sql, parameters }) => {
    if (sql.startsWith('select') && sql.includes('"user_id" = $1') && sql.includes('"course_id" = $2')) {
      const [userId, courseId] = parameters;
      return { rows: stored.filter((r) => r.user_id === userId && r.course_id === courseId) };
    }
    if (sql.startsWith('select') && sql.includes('"user_id" = $1')) {
      const [userId] = parameters;
      return { rows: stored.filter((r) => r.user_id === userId) };
    }
    if (sql.startsWith('select') && sql.includes('"entry_id" = $1')) {
      const [entryId] = parameters;
      return { rows: stored.filter((r) => r.entry_id === entryId) };
    }
    if (sql.startsWith('insert into "course_plan_entries"')) {
      const [user_id, course_id, plan_year, plan_semester, notes] = parameters;
      const row = {
        entry_id: seq++,
        user_id,
        course_id,
        plan_year,
        plan_semester,
        notes,
        created_at: new Date().toISOString(),
      };
      stored.push(row);
      return { rows: [row] };
    }
    if (sql.startsWith('update "course_plan_entries"')) {
      const entryId = parameters[parameters.length - 1];
      const idx = stored.findIndex((r) => r.entry_id === entryId);
      if (idx === -1) return { rows: [] };
      stored[idx] = { ...stored[idx], plan_year: parameters[0], plan_semester: parameters[1] };
      return { rows: [stored[idx]] };
    }
    if (sql.startsWith('delete from "course_plan_entries"')) {
      const [entryId] = parameters;
      const idx = stored.findIndex((r) => r.entry_id === entryId);
      if (idx === -1) return { rows: [], numAffectedRows: BigInt(0) };
      stored.splice(idx, 1);
      return { rows: [], numAffectedRows: BigInt(1) };
    }
    return { rows: [] };
  });

  const srv = await startServer((app) =>
    app.use(
      createCourseRouter({
        courseDb: {},
        coursePlanDb,
        authenticateToken: createJwtAuthMiddleware(),
        allowMemoryFallback: true,
      })
    )
  );
  t.after(() => srv.close());

  const token = jwt.sign({ userId: 7 }, TEST_JWT_SECRET);
  const otherToken = jwt.sign({ userId: 8 }, TEST_JWT_SECRET);

  const badUuidRes = await fetch(`${srv.baseUrl}/api/plan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ course_id: 'c-101' }),
  });
  assert.equal(badUuidRes.status, 400);

  const createRes = await fetch(`${srv.baseUrl}/api/plan`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ course_id: courseUuid, plan_year: 1, plan_semester: 'fall' }),
  });
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.equal(created.course_id, courseUuid);

  const forbiddenRes = await fetch(`${srv.baseUrl}/api/plan/${created.entry_id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert.equal(forbiddenRes.status, 403);

  const updateRes = await fetch(`${srv.baseUrl}/api/plan/${created.entry_id}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan_year: 2, plan_semester: 'spring' }),
  });
  assert.equal(updateRes.status, 200);
  const updated = await updateRes.json();
  assert.equal(updated.plan_year, 2);

  const deleteRes = await fetch(`${srv.baseUrl}/api/plan/${created.entry_id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(deleteRes.status, 200);

  const failingPlanDb = createMockKysely(async () => {
    throw new Error('simulated course_plan_db outage');
  });
  const failSrv = await startServer((app) =>
    app.use(
      createCourseRouter({
        coursePlanDb: failingPlanDb,
        authenticateToken: createJwtAuthMiddleware(),
        allowMemoryFallback: true,
      })
    )
  );
  t.after(() => failSrv.close());

  const errGet = await fetch(`${failSrv.baseUrl}/api/plan`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(errGet.status, 500);
});

test('/api/map-tacks queries mapTackDb, supports fallback when null, and returns 500 on DB error', async (t) => {
  const mockDb = createMockKysely(async () => ({
    rows: [
      {
        tack_id: 1,
        tack_housing_id: 10,
        tack_food_place_id: null,
        latitude: 35.3117,
        longitude: -80.7381,
        distance_miles: 0.35,
        h_external_id: 'h-gold-1',
        h_name: 'University Crossings',
        h_address: '9010 University City Blvd',
        h_monthly_rent: 950,
        h_tier: 'Gold Standard',
        h_walkable: true,
        h_summary: 'Walkable housing',
        h_property_type: 'High-Rise',
        h_floor_plans: 'Studio, 1BR',
        h_estimated_rent: '$950 – $1,450 / mo',
        h_commute_info: '7 min walk',
        h_lease_type: 'Individual',
        h_amenities: ['Fitness Center'],
        f_external_id: null,
        f_name: null,
        f_category: null,
        f_type: null,
        f_address: null,
        f_price: null,
        f_description: null,
        f_tenants: null,
      },
    ],
  }));

  const dbSrv = await startServer((app) =>
    app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb: mockDb, allowMemoryFallback: true }))
  );
  t.after(() => dbSrv.close());

  const dbRes = await fetch(`${dbSrv.baseUrl}/api/map-tacks`);
  assert.equal(dbRes.status, 200);
  const dbJson = await dbRes.json();
  assert.equal(dbJson.places.length, 1);
  assert.equal(dbJson.places[0].id, 'h-gold-1');
  assert.equal(dbJson.places[0].tier, 'Gold Standard');

  const fallbackSrv = await startServer((app) =>
    app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb: null, allowMemoryFallback: true }))
  );
  t.after(() => fallbackSrv.close());

  const goldRes = await fetch(`${fallbackSrv.baseUrl}/api/map-tacks?category=gold&maxDistance=1`);
  assert.equal(goldRes.status, 200);
  const goldJson = await goldRes.json();
  assert.ok(goldJson.places.length > 0);
  assert.ok(goldJson.places.every((p) => p.tier === 'Gold Standard' && p.distanceMiles <= 1));

  const strictSrv = await startServer((app) =>
    app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb: null, allowMemoryFallback: false }))
  );
  t.after(() => strictSrv.close());
  const strictRes = await fetch(`${strictSrv.baseUrl}/api/map-tacks`);
  assert.equal(strictRes.status, 503);

  const failingDb = createMockKysely(async () => {
    throw new Error('simulated map_tack_db outage');
  });
  const failSrv = await startServer((app) =>
    app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb: failingDb, allowMemoryFallback: true }))
  );
  t.after(() => failSrv.close());

  const errRes = await fetch(`${failSrv.baseUrl}/api/map-tacks`);
  assert.equal(errRes.status, 500);
});

test('buildGraph handles synthetic prerequisite cycles without infinite recursion or NaN positions', () => {
  const courseMap = {
    a: { course_id: 'a', alpha_code: 'ITSC', numeric_code: '1212', title: 'Course A' },
    b: { course_id: 'b', alpha_code: 'ITSC', numeric_code: '1213', title: 'Course B' },
    c: { course_id: 'c', alpha_code: 'ITSC', numeric_code: '2175', title: 'Course C' },
  };
  const planEntries = [
    { course_id: 'a', plan_year: 1, plan_semester: 'fall' },
    { course_id: 'c', plan_year: 1, plan_semester: 'spring' },
  ];
  const cyclicPrereqs = [
    { course_id: 'a', required_course_id: 'b' },
    { course_id: 'b', required_course_id: 'a' },
    { course_id: 'c', required_course_id: 'c' },
  ];

  const graph = buildGraph(planEntries, courseMap, cyclicPrereqs);
  assert.equal(graph.nodes.length, 3);
  assert.ok(Number.isFinite(graph.svgWidth));
  assert.ok(Number.isFinite(graph.svgHeight));
  for (const node of graph.nodes) {
    assert.ok(Number.isFinite(node.col), `col should be finite for ${node.id}`);
    assert.ok(Number.isFinite(node.row), `row should be finite for ${node.id}`);
    assert.ok(Number.isFinite(node.x), `x should be finite for ${node.id}`);
    assert.ok(Number.isFinite(node.y), `y should be finite for ${node.id}`);
  }
});
