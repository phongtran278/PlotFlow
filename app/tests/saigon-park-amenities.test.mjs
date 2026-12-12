import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { automaticSaigonParkAmenity, matchSaigonParkAmenities, nearestSaigonParkAmenity, resolveAmenitySlots, saigonParkAmenityAreas } from "../src/data/saigonParkAmenities.js";
import { amenityCatalog } from "../src/data/assetCatalog.js";

const manifest = JSON.parse(readFileSync(new URL("../public/masterplan/generated/manifest.json", import.meta.url)));

test("Saigon Park uses five current catalog photos and locates test lots on the bundled plan", () => {
  const cases = [
    ["AS83–32", "LITTLE_HONG_KONG"],
    ["AS72-02", "GLOBAL_VILLAGE"],
    ["TL15-43", "FASHION_TOWN"],
    ["TL5-42", "CAU_ANH_SAO_BAN_DEM"],
    ["AS50-46", "CONG_VIEN_TRI_THUC"],
  ];
  assert.equal(saigonParkAmenityAreas.length, cases.length);
  for (const [code, suffix] of cases) {
    const id = `AMENITY_VSP_${suffix}`;
    assert.equal(automaticSaigonParkAmenity(code, manifest), id);
    assert.ok(amenityCatalog.some(asset => asset.id === id));
  }
  assert.equal(automaticSaigonParkAmenity("UNKNOWN-999", manifest), null);
  assert.equal(automaticSaigonParkAmenity("AS83-32", { ...manifest, nativeCoordinateSource: {} }), null);
});

test("long amenities are matched from their nearest edge, including the second Galaxy Park site", () => {
  assert.equal(nearestSaigonParkAmenity(2025, 856), "AMENITY_VSP_CAU_ANH_SAO_BAN_DEM");
  assert.equal(nearestSaigonParkAmenity(1955, 1197), "AMENITY_VSP_CONG_VIEN_TRI_THUC");
});

test("the second slot uses the next closest distinct amenity and respects manual picks", () => {
  const rankings = matchSaigonParkAmenities("AS72-02", manifest);
  const globalVillage = "AMENITY_VSP_GLOBAL_VILLAGE";
  const littleHongKong = "AMENITY_VSP_LITTLE_HONG_KONG";
  const resolve = saved => resolveAmenitySlots(rankings, undefined, saved, { amenity1Id: null, amenity2Id: null });

  assert.deepEqual(resolve({}), {
    amenity1Id: globalVillage, amenity2Id: littleHongKong, amenitySuggestions: [globalVillage, littleHongKong],
  });
  assert.equal(resolve({ amenity1Id: "AMENITY_HONGKONG" }).amenity2Id, globalVillage);
  assert.equal(resolve({ amenity2Id: globalVillage }).amenity1Id, littleHongKong);
  assert.equal(resolve({ amenity2Id: globalVillage }).amenity2Id, globalVillage);
  assert.equal(resolve({ amenity2Id: null }).amenity2Id, littleHongKong);
});
