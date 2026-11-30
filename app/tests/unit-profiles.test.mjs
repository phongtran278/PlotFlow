import test from "node:test";
import assert from "node:assert/strict";
import { normalizeProjectSalesRow } from "../src/core/sales/overviewRow.js";
import { overviewSalesUnits } from "../src/core/sales/projectSalesSource.js";
import { readUnitProfiles, saveUnitProfile, unitProfileChanges, unitProfileReview, withUnitProfile } from "../src/core/sales/unitProfiles.js";
import { isProjectCloudKey } from "../src/project/ProjectCloudScope.js";

test("a unit keeps its confirmed profile across price-list changes, on both screens", () => {
  const cache = new Map();
  globalThis.window = { localStorage: {
    getItem: key => cache.get(key) ?? null,
    setItem: (key, value) => cache.set(key, value),
  } };
  try {
    const original = normalizeProjectSalesRow({
      unitCode: "TL6-23",
      constructionArea: 178.6,
      landArea: 60,
      floors: 4,
      architectureCode: "CH-49",
      houseModel: "Hội An",
      amenity1: "Fashion Town",
      priceStandard: 7.151,
    });
    const initial = unitProfileChanges(original, {});
    const saved = saveUnitProfile("project-a", original, initial);
    const [key] = cache.keys();
    assert.ok(isProjectCloudKey("project-a", key));
    assert.deepEqual(readUnitProfiles("project-a"), saved);
    assert.deepEqual(readUnitProfiles("project-b"), {});
    assert.equal(Object.hasOwn(saved["TL6-23"], "priceStandard"), false);
    assert.deepEqual(overviewSalesUnits({ active: "sheet", sheet: { units: [] } }, saved), []);

    const returned = normalizeProjectSalesRow({
      unitCode: " tl6–23 ",
      priceStandard: 7.5,
      priceAllIn: 8,
      showHotDeal: "Y",
    });
    const detail = withUnitProfile(returned, saved);
    assert.equal(detail.landArea, "60");
    assert.equal(detail.constructionArea, "178.6");
    assert.equal(detail.floors, "4");
    assert.equal(detail.houseModel, "Hội An");
    assert.equal(detail.amenity1, "Fashion Town");
    assert.equal(detail.priceStandard, 7.5);
    assert.equal(detail.showHotDeal, "Y");
    assert.deepEqual(overviewSalesUnits({ active: "sheet", sheet: { units: [returned] } }, saved), [detail.overview]);
    assert.equal(detail.overview.land, "60");
    assert.equal(detail.overview.priceAllIn, "8");
    assert.deepEqual(unitProfileChanges(returned, saved), []);
    const review = Object.fromEntries(unitProfileReview(returned, saved).map(field => [field.key, field]));
    assert.equal(review.landArea.value, "60");
    assert.equal(review.landArea.saved, true);
    assert.equal(review.roadWidth.value, "");
    assert.equal(review.roadWidth.saved, false);


    const changed = normalizeProjectSalesRow({ unitCode: "TL6-23", constructionArea: "178,60", landArea: 63 });
    const differences = unitProfileChanges(changed, saved);
    assert.deepEqual(differences.map(({ key, inProfile, fromList }) => [key, inProfile, fromList]), [["landArea", "60", "63"]]);
    assert.equal(withUnitProfile(changed, saved).landArea, "60");
    const confirmed = saveUnitProfile("project-a", changed, differences);
    assert.equal(withUnitProfile(changed, confirmed).landArea, "63");
    assert.equal(confirmed["TL6-23"].floors, "4");
    assert.equal(saveUnitProfile("project-a", changed, differences), null);
  } finally {
    delete globalThis.window;
  }
});
