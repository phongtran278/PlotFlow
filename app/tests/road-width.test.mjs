import test from "node:test";
import assert from "node:assert/strict";
import { verifiedRoadWidths, resolveRoadWidth, formatRoadWidth } from "../src/core/sales/roadWidth.js";
import { saveUnitMapField, readUnitProfiles } from "../src/core/sales/unitProfiles.js";
const project = "vinhomes-saigon-park";
test("verified Saigon Park full masterplan, normal lot, corner, boulevards, and unknown", () => {
  assert.deepEqual(verifiedRoadWidths(project, "TL11-07"), [19]);
  assert.deepEqual(verifiedRoadWidths(project, "TL11-08"), [19]);
  assert.deepEqual(verifiedRoadWidths(project, "TL11-01"), [42,19]);
  assert.deepEqual(verifiedRoadWidths(project, "TL10-02"), [42,13]);
  assert.deepEqual(verifiedRoadWidths(project, "TL12-23"), [13]);
  assert.deepEqual(verifiedRoadWidths(project, "AS52A-36"), [13]);
  assert.deepEqual(verifiedRoadWidths(project, "AS54-10"), [19]);
  assert.deepEqual(verifiedRoadWidths(project, "ĐLCV1-109"), [32]);
  assert.deepEqual(verifiedRoadWidths(project, "ĐLCV2-86"), [40]);
  assert.deepEqual(verifiedRoadWidths(project, "ĐLCV3-100"), [50]);
  assert.deepEqual(verifiedRoadWidths("vinhomes-green-paradise", "TL11-01"), []);
  assert.equal(resolveRoadWidth(project,{unitCode:"TL11-01"}).value,"42");
  assert.equal(resolveRoadWidth(project,{unitCode:"TL11-01"},{roadWidthMode:"full"}).value,"42 & 19");
  assert.equal(formatRoadWidth("42 & 19"),"42M & 19M");
  assert.equal(resolveRoadWidth(project,{unitCode:"TL11-07"},{roadWidthMode:"full"}).mode,"auto");
  assert.equal(resolveRoadWidth(project,{unitCode:"TL999-01"}).needsReview,true);
  assert.equal(resolveRoadWidth(project,{unitCode:"TL999-01"}).value,"");
});
test("manual overrides persist and switching to auto restores verified source", () => {
  const map = new Map();
  globalThis.window = { localStorage: { getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v) } };
  try {
    const source = {unitCode:"TL11-07"};
    assert.equal(resolveRoadWidth(project,source,{roadWidth:"25"}).mode,"manual");
    assert.equal(resolveRoadWidth(project,source,{roadWidth:"25"}).value,"25");
    assert.equal(resolveRoadWidth(project,source,{roadWidth:"25",roadWidthMode:"auto"}).value,"19");
    assert.ok(saveUnitMapField(project, source.unitCode, "roadWidthSettings",{mode:"manual",manual:"25"}));
    assert.equal(resolveRoadWidth(project,source,readUnitProfiles(project)[source.unitCode]).value,"25");
    assert.ok(saveUnitMapField(project, source.unitCode, "roadWidthSettings",{mode:"auto"}));
    assert.equal(resolveRoadWidth(project,source,readUnitProfiles(project)[source.unitCode]).value,"19");
    assert.equal(readUnitProfiles(project)[source.unitCode].roadWidth,"25");
    assert.equal(saveUnitMapField(project,source.unitCode,"roadWidthSettings",{mode:"manual",manual:"x"}),null);
    assert.deepEqual(readUnitProfiles("vinhomes-green-paradise"),{});
  } finally { delete globalThis.window; }
});
