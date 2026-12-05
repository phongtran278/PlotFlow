export function connectorStartPoint(left, top, width, height, anchorX, anchorY) {
  const centerX = left + width / 2;
  const centerY = top + height / 2;
  const dx = anchorX - centerX;
  const dy = anchorY - centerY;
  const denominator = Math.max(
    Math.abs(dx) / Math.max(width / 2, 0.0001),
    Math.abs(dy) / Math.max(height / 2, 0.0001),
    0.0001,
  );
  const edgeX = centerX + dx / denominator;
  const edgeY = centerY + dy / denominator;
  const distance = Math.hypot(edgeX - centerX, edgeY - centerY);
  const inset = distance > 0.0001 ? Math.min(8 / distance, 0.75) : 0;
  return { x: edgeX + (centerX - edgeX) * inset, y: edgeY + (centerY - edgeY) * inset };
}

const EPSILON = 1e-7;
const samePoint = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= EPSILON;
const orientation = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function containsPoint(a, b, point, orientationValue) {
  return Math.abs(orientationValue) <= EPSILON
    && point.x >= Math.min(a.x, b.x) - EPSILON && point.x <= Math.max(a.x, b.x) + EPSILON
    && point.y >= Math.min(a.y, b.y) - EPSILON && point.y <= Math.max(a.y, b.y) + EPSILON;
}

export function connectorsConflict(first, second) {
  const { a, b } = first;
  const { a: c, b: d } = second;
  const ac = orientation(a, b, c);
  const ad = orientation(a, b, d);
  const ca = orientation(c, d, a);
  const cb = orientation(c, d, b);
  const opposite = (x, y) => (x < -EPSILON && y > EPSILON) || (x > EPSILON && y < -EPSILON);
  if (opposite(ac, ad) && opposite(ca, cb)) return true;
  if (containsPoint(a, b, c, ac) || containsPoint(c, d, a, ca)) return true;
  // Two connectors can end at the same lot point without sharing a segment.
  return !samePoint(b, d) && (containsPoint(a, b, d, ad) || containsPoint(c, d, b, cb));
}

export function connectorPathSegments(points) {
  return points.slice(1).flatMap((b, index) => {
    const a = points[index];
    return samePoint(a, b) ? [] : [{ a, b }];
  });
}

function distanceToSegment(point, { a, b }) {
  const x = b.x - a.x, y = b.y - a.y;
  const length = x * x + y * y;
  if (!length) return Math.hypot(point.x - a.x, point.y - a.y);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * x + (point.y - a.y) * y) / length));
  return Math.hypot(point.x - a.x - t * x, point.y - a.y - t * y);
}

function tooClose(first, second, clearance) {
  if (connectorsConflict(first, second)) return true;
  return Math.min(distanceToSegment(first.a, second), distanceToSegment(first.b, second),
    distanceToSegment(second.a, first), distanceToSegment(second.b, first)) < clearance;
}

export function routeOverviewConnectors(connectors, clearance = 2, budget = 480, frame = null) {
  const clearances = connectors.map((first, index) => connectors.slice(0, index)
    .map(second => Math.min(clearance, Math.hypot(first.b.x - second.b.x, first.b.y - second.b.y) * 0.8)));
  if (clearances.some(row => row.some(distance => distance <= EPSILON))) return null;
  const straight = connectors.map(({ code, a, b }) => ({ code, points: [a, b], segments: [{ a, b }] }));
  function conflicts(first, second, aIndex, bIndex) {
    // Nearby lots still require separate paths. Reduce only their pair's spacing
    // to fit the gap between their fixed endpoints at the current artboard size.
    const spacing = clearances[Math.max(aIndex, bIndex)][Math.min(aIndex, bIndex)];
    return first.segments.some(a => second.segments.some(b => tooClose(a, b, spacing)));
  }
  const straightIsClear = straight.every((path, index) =>
    straight.slice(0, index).every((other, otherIndex) => !conflicts(path, other, index, otherIndex)));

  const choices = connectors.map(({ code, a, b }, index) => {
    const points = [[a, { x: b.x, y: a.y }, b], [a, { x: a.x, y: b.y }, b]];
    for (const fraction of [0.5, 0.35, 0.65, 0.2, 0.8]) {
      const x = a.x + (b.x - a.x) * fraction;
      const y = a.y + (b.y - a.y) * fraction;
      points.push([a, { x, y: a.y }, { x, y: b.y }, b], [a, { x: a.x, y }, { x: b.x, y }, b]);
    }
    if (frame) {
      for (const margin of [6, 18, 36]) {
        for (const x of [Math.min(a.x, b.x) - margin, Math.max(a.x, b.x) + margin]) {
          if (x >= frame.x && x <= frame.x + frame.width) points.push([a, { x, y: a.y }, { x, y: b.y }, b]);
        }
        for (const y of [Math.min(a.y, b.y) - margin, Math.max(a.y, b.y) + margin]) {
          if (y >= frame.y && y <= frame.y + frame.height) points.push([a, { x: a.x, y }, { x: b.x, y }, b]);
        }
      }
    }
    return [...points.map(route => ({ code, points: route, segments: connectorPathSegments(route) })), straight[index]];
  });
  const order = choices.map((_, index) => index).sort((a, b) =>
    Math.hypot(connectors[b].b.x - connectors[b].a.x, connectors[b].b.y - connectors[b].a.y) -
    Math.hypot(connectors[a].b.x - connectors[a].a.x, connectors[a].b.y - connectors[a].a.y));
  const placed = [];
  function search(index) {
    if (index === order.length) return true;
    for (const path of choices[order[index]]) {
      if (--budget < 0) return false;
      if (placed.some((other, otherIndex) => conflicts(path, other, order[index], order[otherIndex]))) continue;
      placed.push(path);
      if (search(index + 1)) return true;
      placed.pop();
    }
    return false;
  }
  return search(0) ? placed : straightIsClear ? straight : null;
}
