import assert from "node:assert/strict";
import test from "node:test";
import { recoverMissingProjectDraft } from "../src/project/ProjectCloudScope.js";

test("recovery fills missing units and policies while keeping cloud edits and complete map groups", () => {
  const pin = "plotflow-unit-pin-layouts-v1";
  const crop = "plotflow-floorplan-overrides-v6";
  const shape = "plotflow-lot-overlays-r1-v9";
  const policy = "plotflow-policy-images-r2";
  const retained = {
    [pin]: JSON.stringify({ "TL6-23": { x: 25 }, "TL12-131": { x: 80 } }),
    [crop]: JSON.stringify({ "TL6-23": { zoom: 2 }, "TL12-131": { zoom: 4 } }),
    [shape]: JSON.stringify({ "TL6-23": { points: [1] }, "TL12-131": { points: [2] } }),
    [policy]: JSON.stringify({ THO: { dataUrl: "data:image/png;base64,AAAA" }, ALL: { dataUrl: "data:image/png;base64,BBBB", enabled: true } }),
  };
  const saved = {
    [pin]: JSON.stringify({ "TL6-23": { x: 50 } }),
    [crop]: JSON.stringify({ "TL6-23": { zoom: 3 } }),
    [policy]: JSON.stringify({ GIAN_XAY: { dataUrl: "data:image/png;base64,CCCC" } }),
    untouched: "value",
  };
  const result = recoverMissingProjectDraft(retained, saved);
  assert.deepEqual(JSON.parse(result.storage[pin]), { "TL6-23": { x: 50 }, "TL12-131": { x: 80 } });
  assert.deepEqual(JSON.parse(result.storage[crop]), { "TL6-23": { zoom: 3 }, "TL12-131": { zoom: 4 } });
  assert.deepEqual(JSON.parse(result.storage[shape]), { "TL12-131": { points: [2] } });
  assert.equal(JSON.parse(result.storage[policy]).ALL.enabled, false);
  assert.equal(JSON.parse(result.storage[policy]).THO.dataUrl, "data:image/png;base64,AAAA");
  assert.equal(result.restored.length, 4);
  assert.equal(result.conflicts.length, 2);
  assert.equal(result.storage.untouched, "value");
});
