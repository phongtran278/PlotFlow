import test from "node:test";
import assert from "node:assert/strict";
import {
  overviewCameraScope,
  readOverviewCamera,
  rememberOverviewCamera,
} from "../src/product/overviewCameraSession.js";

function stage(project, inventory, group) {
  return {
    clientWidth: 1000,
    clientHeight: 500,
    dataset: {
      overviewProjectId: project,
      overviewInventory: inventory,
      overviewGroup: group,
    },
  };
}

test("remembering an Overview view uses the map point at the screen center and scopes by project, inventory and group", () => {
  const source = stage("saigon-park", "exclusive", "Giãn xây");
  const scope = overviewCameraScope(source);
  rememberOverviewCamera(scope, source, { scale: 10, tx: -750, ty: -1000, focusedCode: "AS83-26" });
  const restored = readOverviewCamera(overviewCameraScope(stage("saigon-park", "exclusive", "Giãn xây")));
  assert.deepEqual(restored, { scale: 10, centerX: 0.125, centerY: 0.25, focusedCode: "AS83-26" });

  for (const other of [
    stage("another-project", "exclusive", "Giãn xây"),
    stage("saigon-park", "common", "Giãn xây"),
    stage("saigon-park", "exclusive", "Hoàn thiện"),
  ]) assert.equal(readOverviewCamera(overviewCameraScope(other)), null);

  rememberOverviewCamera(scope, { ...source, clientWidth: 0 }, { scale: 1, tx: 0, ty: 0, focusedCode: "" });
  assert.deepEqual(readOverviewCamera(scope), restored);
  rememberOverviewCamera(scope, source, { scale: 1, tx: 0, ty: 0, focusedCode: "" });
  assert.deepEqual(readOverviewCamera(scope), { scale: 1, centerX: 0.5, centerY: 0.5, focusedCode: "" });
});
