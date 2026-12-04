import test from "node:test";
import assert from "node:assert/strict";
import { needsLegacyHighlightReview } from "../src/floorplan/legacyHighlightReview.js";

const native = { width: 3371, height: 2385, scale: 1, anchorX: 1213.83, anchorY: 1540.15 };
const old = { ...native, anchorX: native.anchorX + 5.709, anchorY: native.anchorY - 6.591 };
const view = { zoom: 910, offsetX: 5, offsetY: 16 };
const polygon = (pairs) => ({ shape: { points: pairs.map(([x, y]) => ({ x, y })) } });
const legacy = polygon([[0.266, 0.322], [0.356, 0.245], [0.383, 0.284], [0.296, 0.372]]);

test("recognizes a polygon that contains the lot label only under the historical crop", () => {
  assert.equal(needsLegacyHighlightReview(legacy, native, old, view), true);
  assert.equal(needsLegacyHighlightReview(legacy, native, native, view), false);
});

test("preserves confirmed overlays, valid current polygons, and ambiguous drawings", () => {
  const valid = polygon([[0.39, 0.15], [0.46, 0.15], [0.46, 0.24], [0.39, 0.24]]);
  const unrelated = polygon([[0.75, 0.75], [0.82, 0.75], [0.78, 0.88]]);
  assert.equal(needsLegacyHighlightReview(valid, native, old, view), false);
  assert.equal(needsLegacyHighlightReview(unrelated, native, old, view), false);
  assert.equal(needsLegacyHighlightReview({ ...legacy, cropSignature: "verified" }, native, old, view), false);
  assert.equal(needsLegacyHighlightReview(legacy, native, old, { ...view, offsetY: 300 }), false);
});
