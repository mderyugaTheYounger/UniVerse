/** Semester display order (index 0 = earliest). */
export const SEMESTER_ORDER = ['fall', 'spring', 'summer'];

export const NODE_W    = 160; // node card width
export const NODE_H    = 56;  // node card height
export const COL_GAP   = 104; // horizontal space between columns (gutter width)
export const ROW_GAP   = 36;  // vertical space between rows (horizontal corridor height)
export const GRAPH_PAD = 48;  // outer margin so top/bottom/backward lanes never clip
export const BUMP_R    = 4.5; // radius of semicircular bridge bump over crossings

/** Returns the semKey (e.g. 'sem3') for a plan entry, or 'unassigned'. */
export function getSemKey(entry) {
  if (!entry || entry.plan_year === 0 || entry.plan_semester === 'unassigned') return 'unassigned';
  const yearOffset = (entry.plan_year - 1) * SEMESTER_ORDER.length;
  const semOffset  = SEMESTER_ORDER.indexOf(entry.plan_semester);
  if (semOffset === -1) return 'unassigned';
  return `sem${yearOffset + semOffset + 1}`;
}

/** Sort-weight for a semKey — lower number = earlier in plan. */
export function semOrder(key) {
  if (key === 'unassigned') return Infinity;
  return parseInt(key.replace('sem', ''), 10);
}

/**
 * Builds a topological-layer layout for all courses in planEntries.
 * Guards against prerequisite cycles via an active `visiting` recursion set.
 */
export function buildGraph(planEntries, courseMap, prerequisites = []) {
  const planCourseIds = new Set(planEntries.map((e) => e.course_id));

  // Build a quick prereq lookup: prereqsOf[cid] = Set of required_course_ids
  const prereqsOf = {};
  for (const { course_id, required_course_id } of prerequisites) {
    if (!prereqsOf[course_id]) prereqsOf[course_id] = new Set();
    prereqsOf[course_id].add(required_course_id);
  }

  // Expand to include transitive prerequisites
  const allIds = new Set(planCourseIds);
  const queue  = [...planCourseIds];
  while (queue.length) {
    const id = queue.shift();
    for (const req of (prereqsOf[id] ?? [])) {
      if (!allIds.has(req)) {
        allIds.add(req);
        queue.push(req);
      }
    }
  }

  // Assign topological depth (column) via longest-path from roots, with cycle guard
  const col = {};
  const visited = new Set();
  const visiting = new Set();

  function assignCol(id) {
    if (visited.has(id)) return col[id] ?? 0;
    if (visiting.has(id)) {
      console.warn(`[PrereqTreeViewer] Cycle detected in prerequisites at course ${id}; breaking cycle.`);
      col[id] = col[id] ?? 0;
      return col[id];
    }

    visiting.add(id);
    const prereqIds = [...(prereqsOf[id] ?? [])].filter((r) => allIds.has(r));
    if (prereqIds.length === 0) {
      col[id] = 0;
    } else {
      let maxPrereqCol = -1;
      for (const r of prereqIds) {
        if (visiting.has(r)) {
          console.warn(`[PrereqTreeViewer] Cycle detected between ${id} and ${r}; breaking edge.`);
          continue;
        }
        const prereqCol = assignCol(r);
        if (Number.isFinite(prereqCol) && prereqCol > maxPrereqCol) {
          maxPrereqCol = prereqCol;
        }
      }
      col[id] = maxPrereqCol >= 0 ? maxPrereqCol + 1 : 0;
    }
    visiting.delete(id);
    visited.add(id);
    return col[id];
  }
  for (const id of allIds) assignCol(id);

  // Assign row within each column
  const semKeyOf = {};
  planEntries.forEach((e) => { semKeyOf[e.course_id] = getSemKey(e); });
  for (const id of allIds) {
    if (!semKeyOf[id]) semKeyOf[id] = 'unassigned';
  }

  const colBuckets = {};
  for (const id of allIds) {
    const c = col[id] ?? 0;
    if (!colBuckets[c]) colBuckets[c] = [];
    colBuckets[c].push(id);
  }

  const row = {};
  for (const ids of Object.values(colBuckets)) {
    ids.sort((a, b) => {
      const so = semOrder(semKeyOf[a]) - semOrder(semKeyOf[b]);
      if (so !== 0) return so;
      const ca = courseMap[a];
      const cb = courseMap[b];
      const codeA = ca ? `${ca.alpha_code}${ca.numeric_code}` : String(a);
      const codeB = cb ? `${cb.alpha_code}${cb.numeric_code}` : String(b);
      return codeA.localeCompare(codeB);
    });
    ids.forEach((id, i) => { row[id] = i; });
  }

  const maxCol = Math.max(0, ...Object.values(col));
  const nodes = [];
  for (const id of allIds) {
    const c   = col[id] ?? 0;
    const r   = row[id] ?? 0;
    const x   = c * (NODE_W + COL_GAP);
    const y   = r * (NODE_H + ROW_GAP);
    const course = courseMap[id];
    nodes.push({ id, course, semKey: semKeyOf[id], col: c, row: r, x, y });
  }

  const edges = [];
  for (const id of allIds) {
    for (const req of (prereqsOf[id] ?? [])) {
      if (allIds.has(req)) {
        edges.push({ from: req, to: id, type: 'prereq' });
      }
    }
  }

  const colCount  = maxCol + 1;
  const colSizes  = Object.fromEntries(
    Object.entries(colBuckets).map(([c, ids]) => [c, ids.length])
  );
  const maxRows   = Math.max(1, ...Object.values(colSizes));
  const svgWidth  = colCount  * NODE_W + (colCount  - 1) * COL_GAP + GRAPH_PAD * 2;
  const svgHeight = maxRows   * NODE_H + (maxRows   - 1) * ROW_GAP + GRAPH_PAD * 2;

  return { nodes, edges, svgWidth, svgHeight };
}

// ============================================================================
// Orthogonal edge routing + line-hop bumps (no block collisions or overlaps)
// ============================================================================

const PORT_PAD   = 8;  // top/bottom inset for ports along a node's left/right border
const GUTTER_PAD = 14; // left/right inset inside each vertical column gutter
const AISLE_PAD  = 6;  // top/bottom inset inside each horizontal row corridor
const EPS        = 0.5;

/**
 * Assigns non-overlapping lane indices to intervals `[start - margin, end + margin]`.
 * Items sharing the same non-null `groupKey` (e.g. same source node `from`) may share a
 * single merged trunk/lane, while items with distinct `groupKey`s never overlap.
 */
function assignIntervalLanes(items, margin = 6) {
  // Collapse items sharing a groupKey into one combined interval per groupKey+lane check
  const groupBuckets = new Map();
  const units = [];
  for (const item of items) {
    if (item.groupKey != null) {
      if (!groupBuckets.has(item.groupKey)) {
        const u = { start: item.start, end: item.end, order: item.order, items: [item] };
        groupBuckets.set(item.groupKey, u);
        units.push(u);
      } else {
        const u = groupBuckets.get(item.groupKey);
        u.start = Math.min(u.start, item.start);
        u.end = Math.max(u.end, item.end);
        u.order = Math.min(u.order, item.order);
        u.items.push(item);
      }
    } else {
      units.push({ start: item.start, end: item.end, order: item.order, items: [item] });
    }
  }

  const sorted = [...units].sort((a, b) => a.start - b.start || a.end - b.end || a.order - b.order);
  const laneEnds = []; // track rightmost coordinate of occupied intervals per lane
  const lanesByItem = new Map();

  for (const unit of sorted) {
    let placed = -1;
    for (let i = 0; i < laneEnds.length; i++) {
      if (unit.start >= laneEnds[i] + margin) {
        placed = i;
        laneEnds[i] = unit.end;
        break;
      }
    }
    if (placed === -1) {
      placed = laneEnds.length;
      laneEnds.push(unit.end);
    }
    for (const item of unit.items) {
      lanesByItem.set(item, placed);
    }
  }
  return { lanesByItem, laneCount: Math.max(1, laneEnds.length) };
}

/** Computes an evenly distributed coordinate inside `[bandStart, bandEnd]`, centered when sparse. */
function laneCoord(bandStart, bandEnd, laneIdx, laneCount, maxStep) {
  const center = (bandStart + bandEnd) / 2;
  if (laneCount <= 1) return Math.round(center * 10) / 10;
  const span = bandEnd - bandStart;
  const step = Math.min(maxStep, span / (laneCount - 1));
  const total = step * (laneCount - 1);
  return Math.round((center - total / 2 + laneIdx * step) * 10) / 10;
}

/** Simplifies collinear consecutive orthogonal vertices in place. */
function simplifyOrthogonal(pts) {
  const out = [];
  for (const p of pts) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.x - p.x) < 1e-6 && Math.abs(prev.y - p.y) < 1e-6) continue;
    out.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    if (out.length >= 3) {
      const a = out[out.length - 3];
      const b = out[out.length - 2];
      const c = out[out.length - 1];
      const sameX = Math.abs(a.x - b.x) < 1e-6 && Math.abs(b.x - c.x) < 1e-6;
      const sameY = Math.abs(a.y - b.y) < 1e-6 && Math.abs(b.y - c.y) < 1e-6;
      if (sameX || sameY) {
        out.splice(out.length - 2, 1);
      }
    }
  }
  return out;
}

/**
 * Routes all edges on orthogonal channels strictly outside node blocks,
 * separating parallel stubs/segments into distinct lanes and adding small
 * semicircular bridge bumps wherever a horizontal segment crosses a vertical one.
 *
 * Returns `{ key, from, to, points, d }[]` aligned 1:1 with `edges`.
 */
export function routeEdges(nodes, edges) {
  if (!edges.length || !nodes.length) return [];

  const STEP_X = NODE_W + COL_GAP;
  const STEP_Y = NODE_H + ROW_GAP;
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const maxRow = nodes.reduce((m, n) => Math.max(m, n.row), 0);

  // Build valid edge descriptors aligned with nodes
  const items = edges
    .map((e, idx) => {
      const fn = nodeById.get(e.from);
      const tn = nodeById.get(e.to);
      if (!fn || !tn) return null;
      return { idx, from: e.from, to: e.to, key: `${e.from}→${e.to}`, fn, tn };
    })
    .filter(Boolean);

  // ---- 1. Port Y offsets ----
  // Outgoing edges from the same root `from` node may share a single center exit port
  // and fanout trunk; incoming edges into `to` (always from distinct `from` nodes) get
  // separate entry ports along the target's left edge.
  const exitY = new Map();
  const entryY = new Map();

  const inGroups = new Map();
  for (const it of items) {
    exitY.set(it.idx, Math.round((it.fn.y + NODE_H / 2) * 10) / 10);
    if (!inGroups.has(it.to)) inGroups.set(it.to, []);
    inGroups.get(it.to).push(it);
  }
  for (const [nodeId, list] of inGroups) {
    const n = nodeById.get(nodeId);
    list.sort((a, b) => a.fn.y - b.fn.y || b.fn.col - a.fn.col || String(a.from).localeCompare(String(b.from)));
    list.forEach((it, i) => {
      entryY.set(it.idx, laneCoord(n.y + PORT_PAD, n.y + NODE_H - PORT_PAD, i, list.length, 10));
    });
  }

  // ---- 2. Choose corridor aisles for non-adjacent edges & separate distinct-root stubs ----
  // Track how many edges already use each horizontal corridor so we balance traffic cleanly.
  const aisleLoad = new Array(maxRow + 2).fill(0);
  const sharedAisleForFrom = new Map();
  const edgePlans = items.map((it) => {
    const { fn, tn } = it;
    const x1 = fn.x + NODE_W;
    const y1 = exitY.get(it.idx);
    const x2 = tn.x;
    const y2 = entryY.get(it.idx);
    const isAdjacent = tn.col === fn.col + 1;

    if (isAdjacent) {
      return { ...it, x1, y1, x2, y2, mode: 'adjacent', gOut: fn.col };
    }

    // Non-adjacent (skipping >= 1 columns, same column, or backward cycle):
    // Route via vertical gutter gOut -> horizontal corridor aisle -> vertical gutter gIn.
    const rMin = Math.min(fn.row, tn.row);
    const rMax = Math.max(fn.row, tn.row);
    let candidates;
    if (rMin < rMax) {
      candidates = [];
      for (let k = rMin + 1; k <= rMax; k++) candidates.push(k);
    } else {
      // Same row (or self-loop): pick corridor directly above (rMin) or below (rMin + 1).
      candidates = [rMin, rMin + 1];
    }

    const midAisle = (fn.row + tn.row + 1) / 2;
    const usedByRoot = sharedAisleForFrom.get(it.from);
    candidates.sort((a, b) => {
      // Slightly prefer reusing an existing corridor for the same root if valid
      const reuseA = usedByRoot?.has(a) ? 0 : 1;
      const reuseB = usedByRoot?.has(b) ? 0 : 1;
      if (reuseA !== reuseB) return reuseA - reuseB;
      const loadDiff = aisleLoad[a] - aisleLoad[b];
      if (loadDiff !== 0) return loadDiff;
      const interiorA = a >= 1 && a <= maxRow ? 0 : 1;
      const interiorB = b >= 1 && b <= maxRow ? 0 : 1;
      if (interiorA !== interiorB) return interiorA - interiorB;
      return Math.abs(a - midAisle) - Math.abs(b - midAisle);
    });
    const aisle = candidates[0];
    if (!usedByRoot || !usedByRoot.has(aisle)) {
      aisleLoad[aisle]++;
      if (!sharedAisleForFrom.has(it.from)) sharedAisleForFrom.set(it.from, new Set());
      sharedAisleForFrom.get(it.from).add(aisle);
    }

    return {
      ...it,
      x1,
      y1,
      x2,
      y2,
      mode: 'corridor',
      gOut: fn.col,
      gIn: tn.col - 1,
      aisle,
    };
  });

  // Ensure no two horizontal stubs from DIFFERENT source nodes sit at the exact same Y
  // inside the same gutter (never shift shared outgoing trunks; adjust incoming `y2` if needed).
  const gutterPairs = new Map();
  for (const p of edgePlans) {
    const pushStub = (gutter, end) => {
      if (!gutterPairs.has(gutter)) gutterPairs.set(gutter, []);
      gutterPairs.get(gutter).push({ plan: p, end });
    };
    pushStub(p.gOut, 'out');
    pushStub(p.mode === 'corridor' ? p.gIn : p.gOut, 'in');
  }
  for (const stubs of gutterPairs.values()) {
    for (let i = 0; i < stubs.length; i++) {
      for (let j = i + 1; j < stubs.length; j++) {
        const a = stubs[i];
        const b = stubs[j];
        if (a.plan.from === b.plan.from) continue; // same root may overlap
        const ya = a.end === 'out' ? a.plan.y1 : a.plan.y2;
        const yb = b.end === 'out' ? b.plan.y1 : b.plan.y2;
        if (Math.abs(ya - yb) < 3) {
          // Prefer adjusting an `'in'` port rather than disturbing a shared `'out'` trunk
          const targetStub = b.end === 'in' ? b : a.end === 'in' ? a : null;
          if (!targetStub) continue;
          const tn = targetStub.plan.tn;
          const peerYs = edgePlans
            .filter((o) => o !== targetStub.plan && o.to === tn.id)
            .map((o) => o.y2);
          const candidateOffsets = [4, -4, 8, -8, 12, -12];
          for (const d of candidateOffsets) {
            const ny = Math.round((targetStub.plan.y2 + d) * 10) / 10;
            if (ny < tn.y + PORT_PAD || ny > tn.y + NODE_H - PORT_PAD) continue;
            if (peerYs.some((py) => Math.abs(py - ny) < 3)) continue;
            targetStub.plan.y2 = ny;
            break;
          }
        }
      }
    }
  }

  // Compute approximate aisle Y before finalizing vertical X spans
  const approxAisleY = (k) => (k === 0 ? -ROW_GAP / 2 : (k - 1) * STEP_Y + NODE_H + ROW_GAP / 2);

  // ---- 3. Assign vertical gutter X tracks (shared per `from`, separate across distinct `from`) ----
  const verticalByGutter = new Map();
  const addVert = (gutter, plan, role, yA, yB) => {
    if (Math.abs(yA - yB) < 0.25) return; // strictly horizontal pass-through
    if (!verticalByGutter.has(gutter)) verticalByGutter.set(gutter, []);
    verticalByGutter.get(gutter).push({
      plan,
      role,
      groupKey: String(plan.from),
      start: Math.min(yA, yB),
      end: Math.max(yA, yB),
      order: plan.idx,
    });
  };

  for (const p of edgePlans) {
    if (p.mode === 'adjacent') {
      addVert(p.gOut, p, 'adj', p.y1, p.y2);
    } else {
      const ay = approxAisleY(p.aisle);
      const halfAisleBand = ROW_GAP / 2 - AISLE_PAD;
      addVert(p.gOut, p, 'out', p.y1, p.y1 < ay ? ay + halfAisleBand : ay - halfAisleBand);
      addVert(p.gIn, p, 'in', p.y2 < ay ? ay + halfAisleBand : ay - halfAisleBand, p.y2);
    }
  }

  for (const [gutter, vList] of verticalByGutter) {
    const { lanesByItem, laneCount } = assignIntervalLanes(vList, 6);
    const bandStart = gutter === -1 ? -GRAPH_PAD + 10 : gutter * STEP_X + NODE_W + GUTTER_PAD;
    const bandEnd = gutter === -1 ? -10 : (gutter + 1) * STEP_X - GUTTER_PAD;
    for (const v of vList) {
      const laneIdx = lanesByItem.get(v);
      const xCoord = laneCoord(bandStart, bandEnd, laneIdx, laneCount, 14);
      if (v.role === 'adj' || v.role === 'out') v.plan.xOut = xCoord;
      if (v.role === 'in') v.plan.xIn = xCoord;
    }
  }

  // Ensure outgoing edges sharing the same `from` node also get identical xOut
  // even when one is a horizontal straight pass-through and another branches vertically.
  const xOutByFrom = new Map();
  for (const p of edgePlans) {
    if (p.xOut != null && !xOutByFrom.has(p.from)) {
      xOutByFrom.set(p.from, p.xOut);
    }
  }
  for (const p of edgePlans) {
    if (p.xOut == null) {
      p.xOut = xOutByFrom.get(p.from) ?? p.x1 + COL_GAP / 2;
    }
    if (p.mode === 'corridor' && p.xIn == null) {
      p.xIn = p.gIn === -1 ? -GRAPH_PAD / 2 : p.gIn * STEP_X + NODE_W + COL_GAP / 2;
    }
  }

  // ---- 4. Assign horizontal corridor Y lanes (shared per `from`, separate across distinct `from`) ----
  const horizByAisle = new Map();
  for (const p of edgePlans) {
    if (p.mode !== 'corridor') continue;
    if (!horizByAisle.has(p.aisle)) horizByAisle.set(p.aisle, []);
    horizByAisle.get(p.aisle).push({
      plan: p,
      groupKey: String(p.from),
      start: Math.min(p.xOut, p.xIn),
      end: Math.max(p.xOut, p.xIn),
      order: p.idx,
    });
  }

  for (const [aisle, hList] of horizByAisle) {
    const { lanesByItem, laneCount } = assignIntervalLanes(hList, 6);
    const aisleTop = aisle === 0 ? -ROW_GAP : (aisle - 1) * STEP_Y + NODE_H;
    const aisleBottom = aisleTop + ROW_GAP;
    for (const h of hList) {
      const laneIdx = lanesByItem.get(h);
      h.plan.yAisle = laneCoord(aisleTop + AISLE_PAD, aisleBottom - AISLE_PAD, laneIdx, laneCount, 8);
    }
  }

  // ---- 5. Build orthogonal polylines ----
  const routes = edgePlans.map((p) => {
    let rawPts;
    if (p.mode === 'adjacent') {
      rawPts =
        Math.abs(p.y1 - p.y2) < 0.25
          ? [
              { x: p.x1, y: p.y1 },
              { x: p.x2, y: p.y2 },
            ]
          : [
              { x: p.x1, y: p.y1 },
              { x: p.xOut, y: p.y1 },
              { x: p.xOut, y: p.y2 },
              { x: p.x2, y: p.y2 },
            ];
    } else {
      rawPts = [
        { x: p.x1, y: p.y1 },
        { x: p.xOut, y: p.y1 },
        { x: p.xOut, y: p.yAisle },
        { x: p.xIn, y: p.yAisle },
        { x: p.xIn, y: p.y2 },
        { x: p.x2, y: p.y2 },
      ];
    }
    return {
      key: p.key,
      from: p.from,
      to: p.to,
      points: simplifyOrthogonal(rawPts),
    };
  });

  // ---- 6. Collect all vertical segments across routes and render jump bumps ----
  const allVertSegs = [];
  for (const r of routes) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i];
      const b = r.points[i + 1];
      if (Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) >= EPS) {
        allVertSegs.push({
          routeKey: r.key,
          x: a.x,
          yMin: Math.min(a.y, b.y),
          yMax: Math.max(a.y, b.y),
        });
      }
    }
  }

  for (const r of routes) {
    r.d = buildPathWithBumps(r.points, allVertSegs, r.key);
  }

  return routes;
}

/**
 * Converts an orthogonal polyline into an SVG path string, inserting small
 * upward semicircular bridge arcs (`A` commands) wherever a horizontal segment
 * strictly crosses a perpendicular vertical segment.
 */
function buildPathWithBumps(points, allVertSegs, selfKey, maxRadius = BUMP_R) {
  if (!points.length) return '';
  const cmds = [`M ${points[0].x} ${points[0].y}`];

  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const isHoriz = Math.abs(a.y - b.y) < EPS && Math.abs(a.x - b.x) >= EPS;
    if (!isHoriz) {
      cmds.push(`L ${b.x} ${b.y}`);
      continue;
    }

    const y = a.y;
    const minX = Math.min(a.x, b.x);
    const maxX = Math.max(a.x, b.x);
    const dir = b.x > a.x ? 1 : -1;

    // Collect vertical crossings strictly inside (minX, maxX) and (vyMin, vyMax)
    const rawCrossXs = [];
    for (const v of allVertSegs) {
      if (v.routeKey === selfKey) continue;
      if (v.x <= minX + 2 || v.x >= maxX - 2) continue;
      if (y <= v.yMin + 2 || y >= v.yMax - 2) continue;
      if (!rawCrossXs.some((cx) => Math.abs(cx - v.x) < 1)) {
        rawCrossXs.push(v.x);
      }
    }

    rawCrossXs.sort((x1, x2) => (dir > 0 ? x1 - x2 : x2 - x1));
    if (rawCrossXs.length === 0) {
      cmds.push(`L ${b.x} ${y}`);
      continue;
    }

    let prevEdgeX = a.x;
    for (let k = 0; k < rawCrossXs.length; k++) {
      const cx = rawCrossXs[k];
      const distPrev = Math.abs(cx - prevEdgeX);
      const nextStop = k + 1 < rawCrossXs.length ? rawCrossXs[k + 1] : b.x;
      const distNext = Math.abs(nextStop - cx);
      // Cap radius so consecutive bumps or segment endpoints never overlap
      const r = Math.min(maxRadius, distPrev - 1, (k + 1 < rawCrossXs.length ? distNext / 2 : distNext) - 1);
      if (r < 2) continue;

      const xEnter = Math.round((cx - dir * r) * 10) / 10;
      const xExit = Math.round((cx + dir * r) * 10) / 10;
      const sweep = dir > 0 ? 1 : 0; // upward semicircle in SVG Y-down coords
      cmds.push(`L ${xEnter} ${y} A ${r} ${r} 0 0 ${sweep} ${xExit} ${y}`);
      prevEdgeX = xExit;
    }
    cmds.push(`L ${b.x} ${y}`);
  }

  return cmds.join(' ');
}
