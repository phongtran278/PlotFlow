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
