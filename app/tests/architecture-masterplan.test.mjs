import assert from "node:assert/strict";
import test from "node:test";
import generated from "../src/data/masterplanArchitecture.generated.json" with { type: "json" };
import { houseCatalog } from "../src/data/assetCatalog.js";
import { ARCHITECTURE_AUTO_MATCHES, resolveArchitectureHouseAsset, resolveArchitectureMatch } from "../src/data/architectureAutoMatch.js";

test("the generated map agrees with previously verified lot controls", () => {
  const controls = ARCHITECTURE_AUTO_MATCHES.filter((item) => Object.hasOwn(generated.byLot, item.unitCode));
  assert.ok(controls.length >= 25);
  for (const item of controls) {
    assert.equal(generated.legend[generated.byLot[item.unitCode]].architectureCode, item.architectureCode, item.unitCode);
  }
});

test("the masterplan finds architecture and selects the exact house variant", () => {
  const mapLot = resolveArchitectureHouseAsset({ unitCode: " tl6-23 ", type: "Liền kề" }, houseCatalog);
  assert.equal(mapLot.source, "AUTO");
  assert.equal(mapLot.architectureCode, "CH-19");
  assert.equal(mapLot.asset.id, "HOUSE_CH19_LK");

  const addedLot = resolveArchitectureHouseAsset({ unitCode: " as70–18 ", type: "Liền kề" }, houseCatalog);
  assert.equal(addedLot.source, "AUTO");
  assert.equal(addedLot.architectureCode, "CH-08");
  assert.equal(addedLot.asset.id, "HOUSE_CH08_LK");

  const xekhe = resolveArchitectureHouseAsset({ unitCode: "AS85-14", type: "Liền kề", sourceFeature: "LK xẻ khe" }, houseCatalog);
  assert.equal(xekhe.architectureCode, "CH-13");
  assert.equal(xekhe.assetStatus, "MISSING_VARIANT");
  assert.equal(xekhe.asset, null);
});

test("an explicit architecture has priority and unmapped or incompatible lots stay unresolved", () => {
  assert.equal(resolveArchitectureMatch({ unitCode: "TL6-23", architectureCode: "CH-71" }).architectureCode, "CH-71");
  assert.equal(resolveArchitectureMatch({ unitCode: "TL6-23", type: "Song lập" }).unmatchedReason, "TYPE_MISMATCH");
  assert.equal(resolveArchitectureMatch({ unitCode: "ZZ-000" }).unmatchedReason, "LOT_NOT_IN_INDEX");
});
