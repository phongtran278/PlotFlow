import test from "node:test";
import assert from "node:assert/strict";
import { resolveUnitsAgainstIndex } from "../src/floorplan/unitCodeCompat.js";

const label = { pageNumber: 1, x: 300, y: 400, width: 2.58, height: 0.82 };
const duplicate = { ...label, x: 300.017, y: 400.013 };
const unit = { unitCode: "QA-OVERLAP" };
const locate = (...matches) => resolveUnitsAgainstIndex([unit], { [unit.unitCode]: matches })[unit.unitCode];

test("overlapping text labels count as one position while keeping saved indices valid", () => {
  const result = locate(label, duplicate);
  assert.equal(result.status, "ready");
  assert.deepEqual(result.positionGroups, [[0, 1]]);
  assert.equal(result.matches[1].x, duplicate.x);
});

test("separate coordinates and pages still require review", () => {
  const result = locate(label, duplicate, { ...label, x: 301 }, { ...label, pageNumber: 2 });
  assert.equal(result.status, "review");
  assert.deepEqual(result.positionGroups, [[0, 1], [2], [3]]);
});
