import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { renderOverviewRectMarkup, isRetiredOverviewLine } from "../src/product/overviewLegacyMarkup.js";

test("two stored legacy lines never reappear when artwork is rebuilt", () => {
  const saved = [
    { type: "line", x1: 40, y1: 465, x2: 110, y2: 495, stroke: 3 },
    { type: "line", x1: 145, y1: 470, x2: 180, y2: 645, stroke: 3 },
    { type: "rect", x1: 200, y1: 300, x2: 210, y2: 320, stroke: 1 },
  ];
  const original = JSON.stringify(saved);
  const html = renderOverviewRectMarkup(saved);
  assert.doesNotMatch(html, /<line/);
  assert.match(html, /<rect x="200" y="300" width="10" height="20"/);
  assert.equal(renderOverviewRectMarkup(saved.slice(0, 2)), "");
  assert.equal(JSON.stringify(saved), original);
  assert.equal(renderOverviewRectMarkup(JSON.parse(original)), html);
});

test("export excludes only retired freehand lines, preserving real connectors and lot marks", () => {
  const node = (matches) => ({ closest: (selector) => selector === ".pf-overview-markup-layer line" && matches ? {} : null });
  assert.equal(isRetiredOverviewLine(node(true)), true);
  assert.equal(isRetiredOverviewLine(node(false)), false);
  assert.equal(isRetiredOverviewLine(null), false);
  assert.equal(isRetiredOverviewLine({}), false);
});

test("raster, fallback PNG, and vector PDF use the legacy-line exclusion", async () => {
  const read = name => readFile(new URL("../src/product/" + name, import.meta.url), "utf8");
  const [exporter, zoom] = await Promise.all([read("OverviewExportRuntime.jsx"), read("OverviewZoomRuntime.jsx")]);
  assert.match(zoom, /markupLayer\.innerHTML=renderOverviewRectMarkup\(items\)/);
  assert.match(zoom, /filter:node=>!isRetiredOverviewLine\(node\)/);
  assert.match(exporter, /if \(isRetiredOverviewLine\(element\)\) return true/);
  assert.match(exporter, /filter: \(node\) => !isBackgroundNode\(node\)/);
  const selector = exporter.match(/const shapes = \[\.\.\.stage\.querySelectorAll\("([^"]+)"\)/)?.[1];
  assert.ok(selector);
  assert.ok(!selector.includes(".pf-overview-markup-layer > line"));
  assert.ok(selector.includes(".pf-overview-markup-layer > rect"));
  assert.ok(selector.includes(".pf-numbered-lot > line"));
  assert.ok(selector.includes(".pf-pen-shape"));
});
