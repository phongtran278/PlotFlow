import { calculateCropRect } from "./floorplanGeometry.js";

function containsPoint(polygon, point) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const a = polygon[previous];
    const b = polygon[index];
    const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
    const onEdge = Math.abs(cross) < 1e-9
      && point.x >= Math.min(a.x, b.x) && point.x <= Math.max(a.x, b.x)
      && point.y >= Math.min(a.y, b.y) && point.y <= Math.max(a.y, b.y);
    if (onEdge) return true;
    if ((a.y > point.y) !== (b.y > point.y)
      && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function locateAnchor(page, crop) {
  return { x: (page.anchorX - crop.x) / crop.w, y: (page.anchorY - crop.y) / crop.h };
}

export function needsLegacyHighlightReview(overlay, current, historical, view) {
  const polygon = overlay?.shape?.points;
  if (overlay?.stale || overlay?.cropSignature || !Array.isArray(polygon) || polygon.length < 3
    || polygon.some(point => !Number.isFinite(point?.x) || !Number.isFinite(point?.y))) return false;

  const anchor = locateAnchor(current, calculateCropRect(current, view));
  if (!(anchor.x >= 0 && anchor.x <= 1 && anchor.y >= 0 && anchor.y <= 1)
    || containsPoint(polygon, anchor)) return false;

  // Only flag a legacy polygon that contains the same label under the old crop.
  // This gives an operator a review task without reinterpreting their drawing.
  const oldCrop = calculateCropRect(historical, view);
  return containsPoint(polygon, locateAnchor(current, oldCrop));
}
