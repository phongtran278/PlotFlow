import { detectLotShape } from "./autoLotShape.js";
import { detectNativeLotShape } from "./detectNativeLotShape.js";
import { FLOORPLAN_FRAME_HEIGHT, FLOORPLAN_FRAME_WIDTH } from "./floorplanGeometry.js";

const AUTO_LOT_PIN_SIZE_MULTIPLIER = 2;
export const AUTO_LOT_PIN_SCALE = 0.7 * AUTO_LOT_PIN_SIZE_MULTIPLIER;

function isInsidePolygon({ x, y }, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y)) inside = !inside;
  }
  return inside;
}

export function automaticLotPin(points, anchor) {
  const pin = { ...anchor, visible: true, scale: AUTO_LOT_PIN_SCALE, rotation: 0, anchor: "tip" };
  if (!points || points.length < 3) return pin;

  let area = 0;
  let x = 0;
  let y = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const cross = a.x * b.y - b.x * a.y;
    area += cross;
    x += (a.x + b.x) * cross;
    y += (a.y + b.y) * cross;
    minX = Math.min(minX, a.x);
    minY = Math.min(minY, a.y);
    maxX = Math.max(maxX, a.x);
    maxY = Math.max(maxY, a.y);
  }

  const center = { x: x / (3 * area), y: y / (3 * area) };
  const usableCenter = Math.abs(area) > 1e-9
    && [center.x, center.y].every(value => value >= 0 && value <= 1)
    && isInsidePolygon(center, points);
  const relativeSize = Math.min(
    (maxX - minX) * FLOORPLAN_FRAME_WIDTH / 46,
    (maxY - minY) * FLOORPLAN_FRAME_HEIGHT / 60,
  );

  return {
    ...pin,
    ...(usableCenter ? center : anchor),
    scale: AUTO_LOT_PIN_SIZE_MULTIPLIER * Math.max(0.45, Math.min(0.85, relativeSize)),
  };
}

export function automaticLotOverlay(page, crop, detection) {
  const x = (page.anchorX - crop.x) / crop.w;
  const y = (page.anchorY - crop.y) / crop.h;
  if (![x, y].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) return null;

  const sourceCrop = detection?.crop;
  const result = detection?.result;
  const shape = result?.accepted ? {
    ...result.shape,
    points: result.shape.points.map(point => ({
      x: (sourceCrop.x + point.x * sourceCrop.w - crop.x) / crop.w,
      y: (sourceCrop.y + point.y * sourceCrop.h - crop.y) / crop.h,
    })),
  } : null;

  return {
    shape,
    pin: automaticLotPin(shape?.points, { x, y }),
  };
}

export async function detectAutomaticLotOverlay(page, raster, isCurrent) {
  if (!raster?.crop || !isCurrent()) return null;
  const overlay = automaticLotOverlay(page, raster.crop);
  if (!overlay) return null;

  try {
    const detection = page.nativeTextCoordinates
      ? await detectNativeLotShape(page, isCurrent)
      : { crop: raster.crop, result: await detectLotShape(raster.dataUrl, overlay.pin) };
    return isCurrent() ? automaticLotOverlay(page, raster.crop, detection) : null;
  } catch {
    // The located text still anchors the pin when a closed boundary is unavailable.
    return isCurrent() ? overlay : null;
  }
}
