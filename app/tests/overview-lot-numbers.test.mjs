import test from "node:test";
import assert from "node:assert/strict";
import { numberOverviewLots, placeOverviewLotNumbers } from "../src/product/overviewLotNumbers.js";

test("lot numbering is deterministic and retains existing unique numbers", () => {
  const lots = [
    { code: "A", b: { x: 140, y: 100 } },
    { code: "B", b: { x: 101, y: 89 } },
    { code: "C", b: { x: 108, y: 89 } },
  ];
  const saved = { A: { lotNumber: 2 }, C: { lotNumber: 4 } };
  const numbered = numberOverviewLots(lots, saved);
  assert.deepEqual(numbered.map(({ code, number }) => [code, number]), [["B", 1], ["C", 4], ["A", 2]]);
  assert.deepEqual(numberOverviewLots(lots.toReversed(), saved), numbered);
});

test("clustered markers separate without moving lot endpoints or covering a protected area", () => {
  const frame = { x: 0, y: 0, width: 900, height: 600 };
  const lots = numberOverviewLots([
    { code: "A", b: { x: 330, y: 333 } },
    { code: "B", b: { x: 334, y: 332 } },
    { code: "C", b: { x: 339, y: 334 } },
    { code: "D", b: { x: 338, y: 336 } },
  ]);
  const obstacle = { x: 318, y: 306, width: 34, height: 15 };
  const markers = placeOverviewLotNumbers(lots, frame, [obstacle]);
  assert.equal(markers.length, lots.length);
  for (const [index, marker] of markers.entries()) {
    const { x, y, radius } = marker;
    assert.deepEqual(marker.b, lots.find(lot => lot.code === marker.code).b);
    assert.ok(markers.slice(0, index).every(other => Math.hypot(x - other.x, y - other.y) >= radius * 2));
    assert.ok(x + radius <= obstacle.x || x - radius >= obstacle.x + obstacle.width
      || y + radius <= obstacle.y || y - radius >= obstacle.y + obstacle.height);
  }
});
