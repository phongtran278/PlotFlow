import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { openVectorPdf, buildFloorplanIndex, renderPdfPageBase, attachMatchToPageRender } from "../src/floorplan/pdfLocatorFacade.js";
import { simplifyGreenParadiseBoundary } from "../src/floorplan/automaticLotOverlay.js";

test("Vịnh Tiên Detail follows the actual printed SX5 lot labels", async t => {
  const manifest = JSON.parse(await readFile(new URL("../public/masterplan/vinhomes-green-paradise/vinh-tien/manifest.json", import.meta.url)));
  t.mock.method(globalThis, "fetch", async () => Response.json(manifest));
  const doc = await openVectorPdf({ manifestUrl: "/vinh-tien/manifest.json" });
  const index = await buildFloorplanIndex(doc);
  const page = await renderPdfPageBase(doc, 1);
  for (const code of ["SX5-02", "SX5-04", "SX5-06", "SX5-08"]) {
    const match = index[code][0];
    const placed = attachMatchToPageRender(page, match);
    assert.ok(Math.abs(placed.anchorX - (match.x + match.width / 2)) < 1e-6, code);
    assert.ok(Math.abs(placed.anchorY - (manifest.pages[1].height - match.y - match.height / 2)) < 1e-6, code);
    assert.ok(match.bbox, "corrected crops must have their own signature");
  }
});

test("a four-sided neighbouring parcel cannot move the pin away from its label", () => {
  const points = [{ x: 0, y: 0 }, { x: .4, y: 0 }, { x: .4, y: .4 }, { x: 0, y: .4 }];
  const result = simplifyGreenParadiseBoundary({ accepted: true, shape: { points } }, { x: .5, y: .5 });
  assert.equal(result.accepted, false);
});
