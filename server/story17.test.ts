import test from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import express from 'express';
import type { Express, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import {
  Kysely,
  PostgresAdapter,
  PostgresIntrospector,
  PostgresQueryCompiler,
} from 'kysely';
import type { DatabaseConnection } from 'kysely';
import type { CourseDatabase } from '../src/database/courseDB.ts';
import type { CoursePlanDatabase } from '../src/database/coursePlanDB.ts';
import type { MapTackDatabase } from '../src/database/mapTackDB.ts';
import type { SessionUser } from './express.d.ts';
import { createCourseRouter } from './courseRoutes.ts';
import { createMapTacksRouter } from './routes/mapTacks.ts';
import { buildGraph, routeEdges, NODE_W, NODE_H } from '../src/components/prereqGraph.ts';
import {
  mockCourses,
  mockMajors,
  mockMinors,
  mockPrerequisites,
  mockMajorRequirements,
} from '../src/data/mockCourseData.ts';
import { deterministicUuid, seedCourseCatalog } from '../src/database/seed.ts';

const TEST_JWT_SECRET = 'story-17-test-secret';

type Row = Record<string, unknown>;
interface MockQuery {
  sql: string;
  parameters: readonly unknown[];
}
type MockExecute = (query: MockQuery) => Promise<{ rows: Row[]; numAffectedRows?: bigint }>;

/** A Kysely instance whose queries are answered by `executeQuery` instead of Postgres. */
function createMockKysely<DB>(executeQuery: MockExecute): Kysely<DB> {
  return new Kysely<DB>({
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => ({
        init: async () => {},
        acquireConnection: async () => ({
          // The mock answers every query with plain rows; Kysely's generic row type is irrelevant here.
          executeQuery: executeQuery as unknown as DatabaseConnection['executeQuery'],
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

function createJwtAuthMiddleware(): RequestHandler {
  return (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) {
      return res.status(401).json({ error: 'No authorization token provided.' });
    }
    jwt.verify(token, TEST_JWT_SECRET, (err, user) => {
      if (err) return res.status(403).json({ error: 'Invalid token.' });
      req.user = user as SessionUser;
      next();
    });
  };
}

async function startServer(routerMount: (app: Express) => void) {
  const app = express();
  app.use(express.json());
  routerMount(app);

  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve()))),
  };
}

test('GET /api/courses/prerequisites returns edges in mock and DB modes and 500 on DB error', async (t) => {
  const uuidA = deterministicUuid('course', 'c-102');
  const uuidB = deterministicUuid('course', 'c-101');

  const courseDb = createMockKysely<CourseDatabase>(async ({ sql }) => {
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

  const failingDb = createMockKysely<CourseDatabase>(async () => {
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
  const stored: Row[] = [];
  let seq = 1;
  const courseUuid = deterministicUuid('course', 'c-101');

  const coursePlanDb = createMockKysely<CoursePlanDatabase>(async ({ sql, parameters }) => {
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
        // Any non-null handle: this test only exercises /api/plan.
        courseDb: {} as unknown as Kysely<CourseDatabase>,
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

  const failingPlanDb = createMockKysely<CoursePlanDatabase>(async () => {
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
  const mockDb = createMockKysely<MapTackDatabase>(async () => ({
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
  assert.ok(goldJson.places.every((p: { tier?: string; distanceMiles: number }) => p.tier === 'Gold Standard' && p.distanceMiles <= 1));

  const strictSrv = await startServer((app) =>
    app.use('/api/map-tacks', createMapTacksRouter({ mapTackDb: null, allowMemoryFallback: false }))
  );
  t.after(() => strictSrv.close());
  const strictRes = await fetch(`${strictSrv.baseUrl}/api/map-tacks`);
  assert.equal(strictRes.status, 503);

  const failingDb = createMockKysely<MapTackDatabase>(async () => {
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

test('routeEdges avoids node blocks, avoids overlapping parallel segments, and adds jump bumps at crossings', () => {
  const courseMap: Record<string, { course_id: string; alpha_code: string; numeric_code: string; title: string }> = {};
  const ids = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2'];
  for (const id of ids) {
    courseMap[id] = { course_id: id, alpha_code: 'ITSC', numeric_code: id.toUpperCase(), title: id };
  }
  // b1 depends on a1 & a2; b2 depends on a1; c1 depends on a1 & b2 (skips col 1, crosses verticals); c2 depends on b1 & a2
  const prereqs = [
    { course_id: 'b1', required_course_id: 'a1' },
    { course_id: 'b1', required_course_id: 'a2' },
    { course_id: 'b2', required_course_id: 'a1' },
    { course_id: 'c1', required_course_id: 'a1' },
    { course_id: 'c1', required_course_id: 'b2' },
    { course_id: 'c2', required_course_id: 'b1' },
    { course_id: 'c2', required_course_id: 'a2' },
  ];
  const planEntries = ids.map((id, i) => ({
    course_id: id,
    plan_year: Math.floor(i / 2) + 1,
    plan_semester: 'fall',
  }));

  const graph = buildGraph(planEntries, courseMap, prereqs);
  const routes = routeEdges(graph.nodes, graph.edges);
  assert.equal(routes.length, graph.edges.length);

  const horizSegs: { key: string; from: string; y: number; minX: number; maxX: number }[] = [];
  const vertSegs: { key: string; from: string; x: number; minY: number; maxY: number }[] = [];

  for (const r of routes) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const p = r.points[i];
      const q = r.points[i + 1];
      const isH = Math.abs(p.y - q.y) < 0.01;
      const isV = Math.abs(p.x - q.x) < 0.01;
      assert.ok(isH || isV, `Segment in ${r.key} must be orthogonal`);

      // Must never cut under ANY node block interior
      for (const n of graph.nodes) {
        if (isH) {
          const minX = Math.min(p.x, q.x);
          const maxX = Math.max(p.x, q.x);
          const insideY = p.y > n.y + 0.5 && p.y < n.y + NODE_H - 0.5;
          const crossesInteriorX = maxX > n.x + 0.5 && minX < n.x + NODE_W - 0.5;
          assert.ok(!(insideY && crossesInteriorX), `Horizontal seg of ${r.key} hits node ${n.id}`);
        } else {
          const minY = Math.min(p.y, q.y);
          const maxY = Math.max(p.y, q.y);
          const insideX = p.x > n.x + 0.5 && p.x < n.x + NODE_W - 0.5;
          const crossesInteriorY = maxY > n.y + 0.5 && minY < n.y + NODE_H - 0.5;
          assert.ok(!(insideX && crossesInteriorY), `Vertical seg of ${r.key} hits node ${n.id}`);
        }
      }

      if (isH && Math.abs(p.x - q.x) > 0.5) {
        horizSegs.push({ key: r.key, from: r.from, y: p.y, minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x) });
      }
      if (isV && Math.abs(p.y - q.y) > 0.5) {
        vertSegs.push({ key: r.key, from: r.from, x: p.x, minY: Math.min(p.y, q.y), maxY: Math.max(p.y, q.y) });
      }
    }
  }

  // Edges from DIFFERENT root nodes must never overlap horizontally or vertically
  for (let i = 0; i < horizSegs.length; i++) {
    for (let j = i + 1; j < horizSegs.length; j++) {
      const a = horizSegs[i];
      const b = horizSegs[j];
      if (a.from === b.from) continue;
      if (Math.abs(a.y - b.y) < 1) {
        const overlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
        assert.ok(overlap <= 0.5, `Overlapping H segs from different roots ${a.key} and ${b.key} at y=${a.y}`);
      }
    }
  }
  for (let i = 0; i < vertSegs.length; i++) {
    for (let j = i + 1; j < vertSegs.length; j++) {
      const a = vertSegs[i];
      const b = vertSegs[j];
      if (a.from === b.from) continue;
      if (Math.abs(a.x - b.x) < 1) {
        const overlap = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
        assert.ok(overlap <= 0.5, `Overlapping V segs from different roots ${a.key} and ${b.key} at x=${a.x}`);
      }
    }
  }

  // Edges sharing the same root node (`a1`) share their outgoing exit point/stub
  const fromA1 = routes.filter((r) => r.from === 'a1');
  assert.ok(fromA1.length >= 2);
  const firstYs = new Set(fromA1.map((r) => r.points[0].y));
  assert.equal(firstYs.size, 1, 'Expected same-root edges to share exit trunk Y');

  // Edges entering the same target from different roots (`a1->b1`, `a2->b1`) must NOT overlap at entry
  const intoB1 = routes.filter((r) => r.to === 'b1');
  assert.equal(intoB1.length, 2);
  assert.notEqual(
    intoB1[0].points[intoB1[0].points.length - 1].y,
    intoB1[1].points[intoB1[1].points.length - 1].y,
    'Expected distinct-root edges entering same node to have separated entry ports'
  );

  // Should contain at least one semicircular bump arc (" A ") for crossings
  assert.ok(routes.some((r) => / A /.test(r.d ?? '')), 'Expected bump arc (" A ") at crossing');
});

test('routeEdges handles full CS Major Core prerequisites cleanly without block or edge overlaps', () => {
  const courseMap = Object.fromEntries(mockCourses.map((c) => [c.course_id, c]));
  const coreIds = mockMajorRequirements
    .filter((r) => r.major_id === 'm-cs-bs' || r.major_id === 'm-cs-bs-cyber')
    .map((r) => r.course_id);
  const planEntries = coreIds.map((id, i) => ({
    course_id: id,
    plan_year: Math.floor(i / 4) + 1,
    plan_semester: i % 2 === 0 ? 'fall' : 'spring',
  }));
  const graph = buildGraph(planEntries, courseMap, mockPrerequisites);
  const routes = routeEdges(graph.nodes, graph.edges);
  assert.equal(routes.length, graph.edges.length);

  for (const r of routes) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const p = r.points[i];
      const q = r.points[i + 1];
      const isH = Math.abs(p.y - q.y) < 0.01;
      for (const n of graph.nodes) {
        if (isH) {
          const insideY = p.y > n.y + 0.5 && p.y < n.y + NODE_H - 0.5;
          const hitX = Math.max(p.x, q.x) > n.x + 0.5 && Math.min(p.x, q.x) < n.x + NODE_W - 0.5;
          assert.ok(!(insideY && hitX), `Edge ${r.key} hits node ${n.id}`);
        } else {
          const insideX = p.x > n.x + 0.5 && p.x < n.x + NODE_W - 0.5;
          const hitY = Math.max(p.y, q.y) > n.y + 0.5 && Math.min(p.y, q.y) < n.y + NODE_H - 0.5;
          assert.ok(!(insideX && hitY), `Edge ${r.key} hits node ${n.id}`);
        }
      }
    }
  }
});

test('seedCourseCatalog deletes retired majors and minors not in mock data', async () => {
  const executed: MockQuery[] = [];
  const db = createMockKysely<CourseDatabase>(async ({ sql, parameters }) => {
    executed.push({ sql, parameters });
    if (/insert into "courses"/i.test(sql)) {
      return { rows: [{ course_id: parameters[0] }] };
    }
    return { rows: [] };
  });

  await seedCourseCatalog(db);

  const majorDel = executed.find((q) => /delete from "majors"/i.test(q.sql));
  assert.ok(majorDel, 'Expected seedCourseCatalog to delete retired majors');
  assert.match(majorDel.sql, /"major_id" not in/i);
  assert.equal(majorDel.parameters.length, mockMajors.length);

  const minorDel = executed.find((q) => /delete from "minors"/i.test(q.sql));
  assert.ok(minorDel, 'Expected seedCourseCatalog to delete retired minors');
  assert.match(minorDel.sql, /"minor_id" not in/i);
  assert.equal(minorDel.parameters.length, mockMinors.length);
});
