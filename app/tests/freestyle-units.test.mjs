import test from "node:test";
import assert from "node:assert/strict";
import { mergeFreestyleUnits } from "../src/core/sales/freestyleUnits.js";
import { overviewSalesUnits } from "../src/core/sales/projectSalesSource.js";

test("freestyle rows override only the matching code in the preview and leave source rows intact", () => {
  const imported = { unitCode: "TL11-07", landArea: "124", priceOriginal: "8.45", overview: { code: "TL11-07" } };
  const unchanged = { unitCode: "TL11-08", overview: { code: "TL11-08" } };
  const draft = { unitCode: "tl11–07", landArea: "126", freestyle: true, overview: { code: "TL11-07", freestyle: true } };
  const units = [imported, unchanged];
  assert.deepEqual(mergeFreestyleUnits(units, [draft]), [draft, unchanged]);
  assert.equal(imported.priceOriginal, "8.45");
  assert.deepEqual(overviewSalesUnits({ active: "sheet", sheet: { units } }, {}, [draft]), [draft.overview, unchanged.overview]);
});
