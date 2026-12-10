import assert from "node:assert/strict";
import test from "node:test";
import { reconcileProjectStorage, recoverMissingProjectDraft } from "../src/project/ProjectCloudScope.js";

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

test("using the cloud keeps other units' work and nonconflicting profile fields", () => {
  const pin = "plotflow-unit-pin-layouts-v1";
  const profiles = "plotflow:vinhomes-saigon-park:unit-profiles:v1";
  const policy = "plotflow-policy-images-r2";
  const base = {
    [pin]: '{"TL1-01":{"x":1}}',
    [profiles]: '{"TL1-01":{"floors":"4","roadWidth":"13","architectureCode":"CH-08","architectureLabel":"Cổ điển"}}',
    [policy]: '{"THO":{"dataUrl":"old"},"GIAN_XAY":{"dataUrl":"old"}}',
  };
  const local = {
    [pin]: '{"TL1-01":{"x":2},"TL2-02":{"x":5}}',
    [profiles]: '{"TL1-01":{"floors":"3","roadWidth":"15","architectureCode":"CH-15","architectureLabel":"Hàn Quốc"}}',
    [policy]: '{"THO":{"dataUrl":"local"},"GIAN_XAY":{"dataUrl":"old"}}',
  };
  const cloud = {
    [pin]: '{"TL1-01":{"x":3}}',
    [profiles]: '{"TL1-01":{"floors":"5","roadWidth":"13","architectureCode":"CH-53","architectureLabel":"Tân cổ điển"}}',
    [policy]: '{"THO":{"dataUrl":"old"},"GIAN_XAY":{"dataUrl":"cloud"}}',
  };
  const result = reconcileProjectStorage(base, local, cloud, { archiveConflicts: true });
  assert.equal(result.archiveDraft, true);
  assert.equal(result.conflicts.length, 2);
  assert.deepEqual(JSON.parse(result.storage[pin]), { "TL1-01": { x: 3 }, "TL2-02": { x: 5 } });
  assert.deepEqual(JSON.parse(result.storage[policy]), { THO: { dataUrl: "local" }, GIAN_XAY: { dataUrl: "cloud" } });
  assert.deepEqual(JSON.parse(result.storage[profiles])["TL1-01"], {
    floors: "5", roadWidth: "15", architectureCode: "CH-53", architectureLabel: "Tân cổ điển",
  });
});

test("updates to different units and different policy groups merge without a reset", () => {
  const profiles = "plotflow:vinhomes-saigon-park:unit-profiles:v1";
  const policy = "plotflow-policy-images-r2";
  const base = { [profiles]: '{"TL1-01":{"floors":"4"}}', [policy]: '{"THO":{"dataUrl":"old"}}' };
  const local = { [profiles]: '{"TL1-01":{"floors":"3"}}', [policy]: '{"THO":{"dataUrl":"local"}}' };
  const cloud = { [profiles]: '{"TL1-01":{"floors":"4"},"TL2-02":{"roadWidth":"13"}}', [policy]: '{"THO":{"dataUrl":"old"},"GIAN_XAY":{"dataUrl":"cloud"}}' };
  const result = reconcileProjectStorage(base, local, cloud);
  assert.equal(result.archiveDraft, false);
  assert.deepEqual(JSON.parse(result.storage[profiles]), { "TL1-01": { floors: "3" }, "TL2-02": { roadWidth: "13" } });
  assert.deepEqual(JSON.parse(result.storage[policy]), { THO: { dataUrl: "local" }, GIAN_XAY: { dataUrl: "cloud" } });
});
