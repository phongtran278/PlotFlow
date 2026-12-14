import assert from "node:assert/strict";
import test from "node:test";
import { overlayForFloorplanPreview } from "../src/floorplan/floorplanPreview.js";

test("a collaborator's new crop and pin appear together after the raster arrives", () => {
  const oldPin = { cropSignature: "before", pin: { x: 0.3, y: 0.7 } };
  const remotePin = { cropSignature: "after", pin: { x: 0.5, y: 0.5 } };
  const oldRaster = { signature: "before", dataUrl: "blob:before", overlay: oldPin };
  const newRaster = { signature: "after", dataUrl: "blob:after", overlay: remotePin };
  assert.equal(overlayForFloorplanPreview(oldRaster, "after", remotePin), oldPin);
  assert.equal(overlayForFloorplanPreview(newRaster, "after", remotePin), remotePin);
  assert.equal(overlayForFloorplanPreview(null, "after", remotePin), null);
});

test("overlay-only edits update the matching crop and old crop overlays stay hidden", () => {
  const automatic = { pin: { x: 0.5, y: 0.5 } };
  const saved = { cropSignature: "current", pin: { x: 0.7, y: 0.8 } };
  const raster = { signature: "current", dataUrl: "blob:current", overlay: automatic, automaticOverlay: automatic };
  assert.equal(overlayForFloorplanPreview(raster, "current", saved), saved);
  assert.equal(overlayForFloorplanPreview(raster, "current", { ...saved, cropSignature: "other" }), null);
  assert.equal(overlayForFloorplanPreview(raster, "current", { ...saved, stale: true }), null);
  assert.equal(overlayForFloorplanPreview(raster, "current", null), automatic);
});
