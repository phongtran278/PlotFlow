import test from "node:test";
import assert from "node:assert/strict";
import { automaticLotOverlay } from "../src/floorplan/automaticLotOverlay.js";
import { calculateCropRect } from "../src/floorplan/floorplanGeometry.js";

test("the default 100% view pins the located lot and projects its detected boundary", () => {
  const page = { width: 2000, height: 1600, scale: 1, anchorX: 1000, anchorY: 800 };
  const crop = calculateCropRect(page, { zoom: 100 });
  const detected = automaticLotOverlay(page, crop, {
    crop: { x: 995, y: 795, w: 10, h: 10 },
    result: { accepted: true, shape: { points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] } },
  });
  assert.ok(Math.abs(detected.pin.x - 0.5) < 1e-9);
  assert.ok(Math.abs(detected.pin.y - 0.5) < 1e-9);
  assert.equal(detected.pin.anchor, "tip");
  assert.equal(detected.pin.scale, 0.7);
  assert.ok(detected.shape.points[0].x < detected.pin.x);
  assert.ok(detected.shape.points[1].x > detected.pin.x);
});

test("an unverified outline stays hidden and a locatable crop still has a pin", () => {
  const page = { anchorX: 100, anchorY: 100 };
  const crop = { x: 0, y: 0, w: 200, h: 200 };
  const overlay = automaticLotOverlay(page, crop, { result: { accepted: false } });
  assert.equal(overlay.shape, null);
  assert.equal(overlay.pin.visible, true);
  assert.equal(automaticLotOverlay(page, { ...crop, x: 110 }), null);
});
