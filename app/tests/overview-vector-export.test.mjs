import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { composeOverviewVectorPdf } from "../src/product/overviewVectorPdf.js";
import { connectorsConflict, connectorStartPoint } from "../src/product/overviewConnectorGeometry.js";

test("Auto Arrange detects crossings and overlap along the whole connector", () => {
  const line = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
  const base = line(0, 0, 100, 0);
  assert.equal(connectorsConflict(base, line(93, -4, 97, 4)), true);
  assert.equal(connectorsConflict(base, line(80, 0, 100, 0)), true);
  assert.equal(connectorsConflict(base, line(80, 10, 95, 0)), true);
  assert.equal(connectorsConflict(base, line(80, 10, 100, 0)), false);
  assert.equal(connectorsConflict(base, line(80, 8, 95, 8)), false);
  assert.deepEqual(connectorStartPoint(0, 0, 40, 20, 100, 10), { x: 32, y: 10 });
});

test("Overview PDF retains source drawing commands and adds vector label outlines and connectors", async () => {
  const source = await PDFDocument.create();
  source.addPage([600, 400]).drawLine({ start: { x: 17, y: 19 }, end: { x: 25, y: 28 } });
  const font = await readFile(new URL("../public/assets/font/SVN-Gilroy-Regular.otf", import.meta.url));
  const output = await composeOverviewVectorPdf(await source.save(), {
    shapes: [],
    connectors: [{ start: [.25, .5], end: [.5, .6], width: .001, stroke: "#c2112c", opacity: 1 }],
    cards: [{
      boxes: [{ x: .1, y: .2, width: .25, height: .14, radius: .005, fill: "#0a4842" }],
      text: [{ x: .11, y: .22, width: .23, height: .06, size: .028, value: "XÂY THÔ · 80 m²", color: "#ffffff" }],
    }],
  }, { regular: font, bold: font });
  const copy = await PDFDocument.load(output);
  const [page] = copy.getPages();
  assert.deepEqual(page.getSize(), { width: 600, height: 400 });
  const streams = page.node.Contents().asArray()
    .map(ref => copy.context.lookup(ref, PDFRawStream))
    .map(stream => Buffer.from(decodePDFRawStream(stream).decode()).toString());
  assert.ok(streams.some(stream => /17 19 m/.test(stream)), "source vector survived export");
  assert.ok(streams.some(stream => /150 200 m/.test(stream) && /300 160 l/.test(stream)), "connector is a PDF path");
  assert.ok(streams.some(stream => (stream.match(/ m\n/g) || []).length > 8), "label has vector glyph outlines");
  assert.equal(copy.context.enumerateIndirectObjects().some(([, object]) =>
    String(object?.dict?.get?.(PDFName.of("Subtype"))) === "/Image"), false);
});
