import test from "node:test";
import assert from "node:assert/strict";
import { evaluateDetailAutoStatus } from "../src/data/detailAutoStatus.js";

test("evaluateDetailAutoStatus reports 6/6 Auto when a mapped VSP unit has no manual overrides", () => {
  const status = evaluateDetailAutoStatus({
    unit: { unitCode: "AS52A-36", posterCode: "PFCO-AS52A-36" },
    posterCode: "PFCO-AS52A-36",
    projectId: "vinhomes-saigon-park",
  });
  assert.equal(status.total, 6);
  assert.equal(status.autoCount, 6);
  assert.equal(status.manualCount, 0);
  assert.equal(status.allAuto, true);
  assert.equal(status.resettableCount, 0);
});

test("evaluateDetailAutoStatus detects manual overrides per layer and keeps Auto pins Auto after scaling", () => {
  const status = evaluateDetailAutoStatus({
    unit: { unitCode: "AS52A-36", posterCode: "PFCO-AS52A-36" },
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
  assert.equal(byId.house.mode, "manual");
  assert.equal(byId.lot2d.mode, "manual");
  assert.equal(byId.pin3d.mode, "auto");
  assert.equal(byId.amenities.mode, "auto");
  assert.equal(byId.badges.mode, "manual");
  assert.equal(status.autoCount, 2);
  assert.equal(status.manualCount, 4);
  assert.equal(status.resettableCount, 4);
  assert.equal(status.allAuto, false);
});
