import test from "node:test";
import assert from "node:assert/strict";
import { automaticLotOverlay, automaticLotPin, simplifyGreenParadiseBoundary } from "../src/floorplan/automaticLotOverlay.js";
import { calculateCropRect } from "../src/floorplan/floorplanGeometry.js";

test("the 1000% view projects its boundary and centers the pin on the parcel", () => {
  const page = { width: 2000, height: 1600, scale: 1, anchorX: 1000, anchorY: 800 };
  const crop = calculateCropRect(page, { zoom: 1000 });
  const detected = automaticLotOverlay(page, crop, {
    crop: { x: 995, y: 795, w: 10, h: 10 },
    result: { accepted: true, shape: { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] } },
  });
  assert.ok(Math.abs(detected.pin.x - (995 + 10 / 3 - crop.x) / crop.w) < 1e-9);
  assert.ok(Math.abs(detected.pin.y - (795 + 10 / 3 - crop.y) / crop.h) < 1e-9);
  assert.equal(detected.pin.anchor, "tip");
  assert.equal(detected.pin.scale, 1.7);
  assert.ok(detected.shape.points[0].x < detected.pin.x);
  assert.ok(detected.shape.points[1].x > detected.pin.x);
});

test("an unverified outline stays hidden and a locatable crop still has a pin", () => {
  const page = { anchorX: 100, anchorY: 100 };
  const crop = { x: 0, y: 0, w: 200, h: 200 };
  const overlay = automaticLotOverlay(page, crop, { result: { accepted: false } });
  assert.equal(overlay.shape, null);
  assert.equal(overlay.pin.visible, true);
  assert.equal(overlay.pin.scale, 1.4);
  assert.equal(automaticLotOverlay(page, { ...crop, x: 110 }), null);
});

test("pin size follows the parcel within bounds, retaining an interior anchor for concave lots", () => {
  const anchor = { x: 0.2, y: 0.2 };
  const tiny = [{ x: 0.19, y: 0.19 }, { x: 0.21, y: 0.19 }, { x: 0.19, y: 0.21 }];
  assert.equal(automaticLotPin(tiny, anchor).scale, 0.9);
  const concave = [{ x: 0.1, y: 0.1 }, { x: 0.8, y: 0.1 }, { x: 0.8, y: 0.3 },
    { x: 0.3, y: 0.3 }, { x: 0.3, y: 0.8 }, { x: 0.1, y: 0.8 }];
  const pin = automaticLotPin(concave, anchor);
  assert.equal(pin.x, anchor.x);
  assert.equal(pin.y, anchor.y);
});

test("Green Paradise removes a small kink while keeping the four parcel corners", () => {
  const corners = [{ x: 0.2, y: 0.2 }, { x: 0.8, y: 0.2 }, { x: 0.8, y: 0.8 }, { x: 0.2, y: 0.8 }];
  const points = [corners[0], { x: 0.5, y: 0.197 }, ...corners.slice(1)];
  const result = simplifyGreenParadiseBoundary({ accepted: true, shape: { points } }, { x: 0.5, y: 0.5 });
  assert.deepEqual(result.shape.points, corners);
  assert.equal(result.vertices, 4);
});

test("Green Paradise leaves complex uncertain boundaries for manual tracing", () => {
  const points = Array.from({ length: 8 }, (_, i) => ({
    x: 0.5 + 0.2 * Math.cos(i * Math.PI / 4),
    y: 0.5 + 0.2 * Math.sin(i * Math.PI / 4),
  }));
  const result = simplifyGreenParadiseBoundary({ accepted: true, shape: { points } }, { x: 0.5, y: 0.5 });
  assert.equal(result.accepted, false);
  assert.equal(result.reason, "complex-boundary");
});
