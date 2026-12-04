/** Semester display order (index 0 = earliest). */
export const SEMESTER_ORDER = ['fall', 'spring', 'summer'];

export const NODE_W  = 160;  // node card width
export const NODE_H  = 56;   // node card height
export const COL_GAP = 80;   // horizontal space between columns
export const ROW_GAP = 24;   // vertical space between rows in the same column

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
  const svgWidth  = colCount  * NODE_W + (colCount  - 1) * COL_GAP + 40;
  const svgHeight = maxRows   * NODE_H + (maxRows   - 1) * ROW_GAP + 40;

  return { nodes, edges, svgWidth, svgHeight };
}
