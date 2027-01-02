import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDetailAutoStatus, resetAllUnitsToAuto, resetDetailLayerToAuto } from "../src/data/detailAutoStatus.js";
import { listAutoPin3dTargets } from "../src/data/pin3dAutoLookup.js";
import { getAutoUnitSpecsSummary, lookupAutoUnitSpecs } from "../src/data/unitSpecsAutoLookup.js";

test("evaluateDetailAutoStatus reports 8/8 Auto when a mapped VSP unit has no manual overrides", () => {
  const status = evaluateDetailAutoStatus({
    unit: {
      unitCode: "AS52A-36",
      posterCode: "PFCO-AS52A-36",
      roadWidthState: { mode: "auto", roads: [13], manual: "", value: "13", needsReview: false },
    },
    posterCode: "PFCO-AS52A-36",
    projectId: "vinhomes-saigon-park",
  });
  assert.equal(status.total, 8);
  assert.equal(status.autoCount, 8);
  assert.equal(status.manualCount, 0);
  assert.equal(status.allAuto, true);
  assert.equal(status.resettableCount, 0);
  const roadLayer = status.layers.find((l) => l.id === "roadWidth");
  assert.equal(roadLayer.mode, "auto");
  assert.equal(roadLayer.source, "Từ Masterplan · 13M");
  const floorsLayer = status.layers.find((l) => l.id === "floors");
  assert.equal(floorsLayer.mode, "auto");
  assert.match(floorsLayer.source, /4 tầng/);
});

test("lookupAutoUnitSpecs covers all 5,351 VSP units with verified planning floors and orientations", () => {
  const summary = getAutoUnitSpecsSummary("vinhomes-saigon-park");
  assert.equal(summary.unitCount, 5351);

  const lk = lookupAutoUnitSpecs("PFCO-AS56-01", "vinhomes-saigon-park");
  assert.equal(lk.floors, "4");
  assert.equal(lk.directionCode, "SW");
  assert.equal(lk.direction, "Tây Nam");

  const villaUnicode = lookupAutoUnitSpecs("ĐLCV1-45", "vinhomes-saigon-park");
  const villaAscii = lookupAutoUnitSpecs("DLCV1-45", "vinhomes-saigon-park");
  assert.equal(villaUnicode.floors, "3");
  assert.equal(villaUnicode.direction, "Đông Bắc");
  assert.deepEqual(villaAscii, villaUnicode);

  assert.equal(lookupAutoUnitSpecs("AS56-01", "vinhomes-green-paradise"), null);
});

test("evaluateDetailAutoStatus detects manual overrides per layer including independent roadWidth", () => {
  const status = evaluateDetailAutoStatus({
    unit: {
      unitCode: "AS52A-36",
      posterCode: "PFCO-AS52A-36",
      roadWidthState: { mode: "manual", roads: [13], manual: "20", value: "20", needsReview: false },
    },
    posterCode: "PFCO-AS52A-36",
    projectId: "vinhomes-saigon-park",
    quickTextOverrides: { "PFCO-AS52A-36": { floors: "5 tầng" } },
    designAssignments: { "PFCO-AS52A-36": { houseId: "HOUSE_CH59_LK" } },
    lotOverlays: { "PFCO-AS52A-36": { status: "manual" } },
    unitPins: { "PFCO-AS52A-36": { x: 760, y: 1160, w: 74, h: 103, source: "auto" } },
    campaignBadges: { "PFCO-AS52A-36": { badges: [{ id: "hotdeal", visibilityOverride: true }] } },
  });

  const byId = Object.fromEntries(status.layers.map((l) => [l.id, l]));
  assert.equal(byId.info.mode, "manual");
  assert.equal(byId.floors.mode, "auto");
  assert.equal(byId.roadWidth.mode, "manual");
  assert.equal(byId.roadWidth.canReset, true);
  assert.equal(byId.house.mode, "manual");
  assert.equal(byId.lot2d.mode, "manual");
  assert.equal(byId.pin3d.mode, "auto");
  assert.equal(byId.amenities.mode, "auto");
  assert.equal(byId.badges.mode, "manual");
  assert.equal(status.autoCount, 3);
  assert.equal(status.manualCount, 5);
  assert.equal(status.resettableCount, 5);
  assert.equal(status.allAuto, false);
});

test("resetDetailLayerToAuto clears both prefixed and bare legacy lot2d entries and floorplan overrides", () => {
  const prevWindow = globalThis.window;
  const prevCustomEvent = globalThis.CustomEvent;
  const events = [];
  globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.window = { dispatchEvent: (e) => events.push(e.type) };
  try {
    const store = {
      "lot-overlays": {
        "PFCO-AS52A-36": { status: "manual", pin: { manual: true } },
        "AS52A-36": { status: "confirmed", pin: { userMoved: true } },
        "OTHER-01": { status: "manual" },
      },
      "floorplan-overrides": {
        "PFCO-AS52A-36": { selectedMatchIndex: 0 },
        "AS52A-36": { selectedMatchIndex: 0 },
      },
    };
    const storage = {
      projectId: "vinhomes-saigon-park",
      readJson: (domain) => structuredClone(store[domain] || {}),
      writeJson: (domain, value) => { store[domain] = structuredClone(value); },
    };
    const ok = resetDetailLayerToAuto({
      layerId: "lot2d",
      posterCode: "PFCO-AS52A-36",
      unit: { unitCode: "AS52A-36", posterCode: "PFCO-AS52A-36" },
      storage,
      projectId: "vinhomes-saigon-park",
    });
    assert.equal(ok, true);
    assert.equal(store["lot-overlays"]["PFCO-AS52A-36"], undefined);
    assert.equal(store["lot-overlays"]["AS52A-36"], undefined);
    assert.deepEqual(store["lot-overlays"]["OTHER-01"], { status: "manual" });
    assert.equal(store["floorplan-overrides"]["PFCO-AS52A-36"], undefined);
    assert.equal(store["floorplan-overrides"]["AS52A-36"], undefined);
    assert.ok(events.includes("plotflow-unit-settings-reconciled"));

    const after = evaluateDetailAutoStatus({
      unit: { unitCode: "AS52A-36", posterCode: "PFCO-AS52A-36" },
      posterCode: "PFCO-AS52A-36",
      projectId: "vinhomes-saigon-park",
      lotOverlays: store["lot-overlays"],
    });
    assert.equal(after.layers.find((l) => l.id === "lot2d").mode, "auto");
  } finally {
    globalThis.window = prevWindow;
    globalThis.CustomEvent = prevCustomEvent;
  }
});

test("resetAllUnitsToAuto backs up and clears all per-unit override domains while listAutoPin3dTargets exposes 5,351 VSP points", () => {
  const prevWindow = globalThis.window;
  const prevCustomEvent = globalThis.CustomEvent;
  const events = [];
  globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.window = { dispatchEvent: (e) => events.push(e.type) };
  try {
    const store = {
      "quick-text-overrides": { "PFCO-AS52A-36": { floors: "5 tầng" } },
      "design-assignments": { "PFCO-AS52A-36": { houseId: "HOUSE_CH59_LK" } },
      "lot-overlays": { "PFCO-AS52A-36": { status: "manual" } },
      "floorplan-overrides": { "PFCO-AS52A-36": { selectedMatchIndex: 0 } },
      "unit-pin-layouts": { "PFCO-AS52A-36": { x: 100, y: 200 } },
      "campaign-badges": { "PFCO-AS52A-36": { badges: [] } },
    };
    const storage = {
      projectId: "vinhomes-saigon-park",
      readJson: (domain) => structuredClone(store[domain] || {}),
      writeJson: (domain, value) => { store[domain] = structuredClone(value); },
    };
    const result = resetAllUnitsToAuto({ storage, projectId: "vinhomes-saigon-park" });
    assert.equal(result.clearedEntries, 6);
    assert.equal(result.backup.domains["lot-overlays"]["PFCO-AS52A-36"].status, "manual");
    for (const domain of Object.keys(store)) assert.deepEqual(store[domain], {});
    assert.ok(events.includes("plotflow-unit-settings-reconciled"));

    const targets = listAutoPin3dTargets("vinhomes-saigon-park");
    assert.equal(targets.length, 5351);
    assert.ok(targets.every((t) => Number.isFinite(t.x) && Number.isFinite(t.y) && t.code && t.street));
  } finally {
    globalThis.window = prevWindow;
    globalThis.CustomEvent = prevCustomEvent;
  }
});

test("runQueuedDesignSave with all=true commits when active unit is clean but other units are dirty", async () => {
  const { runQueuedDesignSave } = await import("../src/project/DesignSaveRequest.js");
  let saveCalls = 0;
  const result = await runQueuedDesignSave({
    all: true,
    getContext: () => ({ scope: "detail:AS56-01", writable: true, dirty: false, allDirty: true }),
    save: async () => { saveCalls += 1; return "saved"; },
    wait: async () => {},
  });
  assert.equal(result, "saved");
  assert.equal(saveCalls, 1);

  const singleResult = await runQueuedDesignSave({
    all: false,
    getContext: () => ({ scope: "detail:AS56-01", writable: true, dirty: false, allDirty: true }),
    save: async () => { saveCalls += 1; return "saved"; },
    wait: async () => {},
  });
  assert.equal(singleResult, "empty");
  assert.equal(saveCalls, 1);
});
