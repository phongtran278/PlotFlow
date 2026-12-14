import assert from "node:assert/strict";
import test from "node:test";
import { posterUnitCode, posterRecordCode, displayPosterCode, posterInventory, readPosterValue, readInventoryPosterMap } from "../src/project/InventoryPoster.js";
import { collectVspUnitChanges } from "../src/project/ProjectCloudScope.js";

test("poster overrides remain isolated and old design data is a read-only fallback", () => {
  const common = posterUnitCode("common", "AS83–32");
  const exclusive = posterUnitCode("exclusive", "AS83-32");
  const code = "AS83-32";
  const baseline = { [code]: { houseId: "legacy" } };
  const storage = { ...baseline, [common]: { houseId: "common" }, [exclusive]: { houseId: "exclusive" } };
  assert.deepEqual(readInventoryPosterMap(storage, "exclusive"), { [code]: storage[exclusive] });
  assert.deepEqual(readInventoryPosterMap(storage, "common"), { [code]: storage[common] });
  assert.deepEqual(readPosterValue(baseline, exclusive), baseline[code]);
  assert.deepEqual(readPosterValue({ ...baseline, [exclusive]: {} }, exclusive), {});
  const key = "plotflow-design-assignments-r1";
  assert.deepEqual(collectVspUnitChanges(
    { [key]: JSON.stringify(baseline) }, { [key]: JSON.stringify(storage) }, { [code]: "original" },
  ), [
    { code: common, revision: null, data: { [key]: storage[common] } },
    { code: exclusive, revision: null, data: { [key]: storage[exclusive] } },
  ]);
});

test("legacy common poster links keep their original identifier and exclusive versions use a distinct record", () => {
  const code = "AS83-32";
  assert.equal(posterRecordCode("common", code), code);
  const exclusive = posterRecordCode("exclusive", code);
  assert.notEqual(exclusive, code);
  assert.equal(displayPosterCode(exclusive), code);
  assert.equal(posterInventory(exclusive), "exclusive");
  assert.equal(posterInventory(code), "common");
});
