import { detectLotShape } from "./autoLotShape.js";
import { detectNativeLotShape } from "./detectNativeLotShape.js";

export const AUTO_LOT_PIN_SCALE = 0.7;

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
    pin: { x, y, visible: true, scale: AUTO_LOT_PIN_SCALE, rotation: 0, anchor: "tip" },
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
