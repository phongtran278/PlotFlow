import { connectorStartPoint, countConnectorObstacleHits } from "./overviewConnectorGeometry.js";
import { overviewRightLabelBoxes, overlapsOverviewArea } from "./overviewProtectedMapAreas.js";

export const PERIMETER_LAYOUT = "perimeter";

// Center of each card and the corresponding approach on the map, expressed
// as fractions of the poster. The approach orders nearby lots without IDs.
const SLOTS = [
  [0.058, 0.243, 0.440, 0.571], [0.058, 0.381, 0.415, 0.631],
  [0.058, 0.518, 0.373, 0.670], [0.058, 0.656, 0.344, 0.675],
  [0.058, 0.793, 0.341, 0.693], [0.058, 0.931, 0.345, 0.704],
  [0.207, 0.243, 0.528, 0.496], [0.953, 0.348, 0.524, 0.508],
  [0.953, 0.494, 0.488, 0.525], [0.953, 0.638, 0.450, 0.563],
  [0.953, 0.785, 0.428, 0.613], [0.953, 0.931, 0.347, 0.676],
  [0.839, 0.934, 0.363, 0.682], [0.727, 0.938, 0.348, 0.678],
];

export function overviewPerimeterLayout(items) {
  if (items.length !== SLOTS.length || items.some(item => !item.anchor.resolved)) return null;
  const costs = items.map(({ anchor }) => SLOTS.map(([, , x, y]) => (anchor.x - x) ** 2 + (anchor.y - y) ** 2));
  const seen = new Float64Array(1 << SLOTS.length).fill(-1);
  const slots = new Int8Array(seen.length);
  function match(index, mask) {
    if (index === items.length) return 0;
    if (seen[mask] >= 0) return seen[mask];
    let best = Infinity;
    for (const [slot, cost] of costs[index].entries()) {
      const bit = 1 << slot;
      if (mask & bit) continue;
      const total = cost + match(index + 1, mask | bit);
      if (total < best) {
        best = total;
        slots[mask] = slot;
      }
    }
    return (seen[mask] = best);
  }
  match(0, 0);
  let mask = 0;
  return Object.fromEntries(items.map(({ code }) => {
    const slot = slots[mask];
    const [x, y] = SLOTS[slot];
    mask |= 1 << slot;
    return [code, { x, y }];
  }));
}

export function overviewPerimeterObstacles({ x = 0, y = 0, width, height }) {
  return [...overviewRightLabelBoxes({ x, y, width, height }),
    { x: x + width * 0.182, y: y + height * 0.330, width: width * 0.052, height: height * 0.081 },
    { x: x + width * 0.190, y: y + height * 0.803, width: width * 0.083, height: height * 0.037 }];
}


// Four-edge search for arbitrary inventory sizes. Slots are derived from card
// dimensions, the usable frame, and protected areas, never from unit codes.
export const MIXED_PERIMETER_LAYOUT = "adaptive-perimeter";
export const DENSE_GRID_LAYOUT = "dense-grid";

function minimumAssignment(cost) {
  const n = cost.length, m = cost[0]?.length ?? 0;
  if (!n || m < n) return null;
  const u = Array(n + 1).fill(0), v = Array(m + 1).fill(0);
  const p = Array(m + 1).fill(0), way = Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(m + 1).fill(Infinity), used = Array(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
        else minv[j] -= delta;
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  return p.slice(1).flatMap((i,j) => i ? [[i-1,j]] : []);
}

export function assignOverviewSlots(items, slots, { width, height }) {
  const costs = items.map(({ anchor }) => slots.map(slot =>
    Math.hypot(slot.x - anchor.x * width, slot.y - anchor.y * height)));
  const match = minimumAssignment(costs);
  return match && Object.fromEntries(match.map(([i, j]) => [items[i].code,
    { x: slots[j].x / width, y: slots[j].y / height }]));
}

export function adaptivePerimeterLayout(items, bounds, safeTop, protectedAreas, sized, gap, inset, routePenalty = 0, avoid = []) {
  if (!items.length || items.some(item => !item.anchor.resolved)) return null;
  const width = Math.max(...items.map(item => sized(item).width));
  const height = Math.max(...items.map(item => sized(item).height));
  const l = inset + width/2, r = bounds.width-inset-width/2;
  const t = safeTop+inset+height/2, b = bounds.height-inset-height/2;
  if (r < l || b < t) return null;
  const axis = (lo, hi, step) => {
    const count = Math.floor((hi-lo)/step)+1;
    return Array.from({length:count}, (_,i) => count===1 ? (lo+hi)/2 : lo+(hi-lo)*i/(count-1));
  };
  const slots = [];
  for (const x of axis(l,r,width+gap)) for (const y of [t,b]) slots.push({x,y});
  for (const y of axis(t,b,height+gap).slice(1,-1)) for (const x of [l,r]) slots.push({x,y});
  const unique = [...new Map(slots.map(s=>[`${s.x},${s.y}`,s])).values()];
  const available = unique.filter(s => !protectedAreas.some(a =>
    overlapsOverviewArea({x:s.x-width/2,y:s.y-height/2,width,height},a))
    && !items.some(item => Math.abs(item.anchor.x*bounds.width-s.x) <= width/2+3
      && Math.abs(item.anchor.y*bounds.height-s.y) <= height/2+3));
  if (available.length < items.length) return null;
  const costs = items.map(item => available.map(slot => {
    const b = { x:item.anchor.x*bounds.width, y:item.anchor.y*bounds.height };
    const size = sized(item);
    const a = connectorStartPoint(slot.x-size.width/2,slot.y-size.height/2,size.width,size.height,b.x,b.y,0);
    const hits = routePenalty ? countConnectorObstacleHits([{segments:[{a,b}]}],avoid) : 0;
    return Math.hypot(a.x-b.x,a.y-b.y) + hits*routePenalty*bounds.width;
  }));
  const match = minimumAssignment(costs);
  return match && Object.fromEntries(match.map(([i,j]) => [items[i].code,
    {x:available[j].x/bounds.width,y:available[j].y/bounds.height}]));
}
