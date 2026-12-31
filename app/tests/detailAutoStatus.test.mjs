import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDetailAutoStatus } from "../src/data/detailAutoStatus.js";

test("evaluateDetailAutoStatus reports 7/7 Auto when a mapped VSP unit has no manual overrides", () => {
  const status = evaluateDetailAutoStatus({
    unit: {
      unitCode: "AS52A-36",
      posterCode: "PFCO-AS52A-36",
      roadWidthState: { mode: "auto", roads: [13], manual: "", value: "13", needsReview: false },
    },
    posterCode: "PFCO-AS52A-36",
    projectId: "vinhomes-saigon-park",
  });
  assert.equal(status.total, 7);
  assert.equal(status.autoCount, 7);
  assert.equal(status.manualCount, 0);
  assert.equal(status.allAuto, true);
  assert.equal(status.resettableCount, 0);
  const roadLayer = status.layers.find((l) => l.id === "roadWidth");
  assert.equal(roadLayer.mode, "auto");
  assert.equal(roadLayer.source, "Từ Masterplan · 13M");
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
  assert.equal(byId.roadWidth.mode, "manual");
  assert.equal(byId.roadWidth.canReset, true);
  assert.equal(byId.house.mode, "manual");
  assert.equal(byId.lot2d.mode, "manual");
  assert.equal(byId.pin3d.mode, "auto");
  assert.equal(byId.amenities.mode, "auto");
  assert.equal(byId.badges.mode, "manual");
  assert.equal(status.autoCount, 2);
  assert.equal(status.manualCount, 5);
  assert.equal(status.resettableCount, 5);
  assert.equal(status.allAuto, false);
});
