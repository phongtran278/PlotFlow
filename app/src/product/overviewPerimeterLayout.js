import { overviewRightLabelBoxes } from "./overviewProtectedMapAreas.js";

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
