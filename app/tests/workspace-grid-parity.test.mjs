import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readWorkspaceGridContract } from "../src/design-system/workspaceGridContract.mjs";

const shared = readFileSync(new URL("../src/product/WorkspaceDesignSystem.css", import.meta.url), "utf8");
const experience = readFileSync(new URL("../src/product/DetailExperience.css", import.meta.url), "utf8");
const tokens = readFileSync(new URL("../src/styles/plotflow-tokens.css", import.meta.url), "utf8");

test("desktop Detail uses twelve equal outer tracks and nine equal inner tracks", () => {
  assert.match(shared, /\.plotflow-shell:has\(> \.detail-preview-stage\)\s*\{[^}]*grid-template-columns:\s*repeat\(var\(--pf-workspace-grid-columns\),\s*minmax\(0,\s*1fr\)\)/);
  assert.match(shared, /\.round1-canvas:has\(> \.design-assignment-dock\)\s*\{[^}]*grid-template-columns:\s*repeat\(var\(--pf-workspace-grid-stage-span\),\s*minmax\(0,\s*1fr\)\)/);
  assert.match(shared, /\.layout-studio\s*\{[^}]*grid-column:\s*span var\(--pf-workspace-grid-poster-span\)/);
  assert.match(shared, /\.round1-canvas > \.design-assignment-dock\s*\{[^}]*grid-column:\s*span var\(--pf-workspace-grid-rail-span\)/);
  assert.match(shared, /column-gap:\s*var\(--pf-workspace-grid-gutter\)/);
  assert.match(tokens, /--pf-workspace-grid-gutter:\s*24px/);
});

test("project-specific Detail styles cannot redefine the shared canvas tracks", () => {
  // The former VGP-only nine-track override shifted the dock by a full gutter.
  // Check rules rather than comments so project-specific poster styling is allowed.
  const css = experience.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (/\.round1-canvas\b/.test(match[1])) {
      assert.doesNotMatch(match[2], /grid-template-columns\s*:|--vgp-(?:grid-gap|dock-track)\s*:/,
        "Detail canvas columns belong to WorkspaceDesignSystem.css");
    }
  }
});

test("the docs and runtime share the same canonical grid token contract", () => {
  const grid = readWorkspaceGridContract(tokens);
  assert.deepEqual([grid.desktop.columns, grid.tablet.columns, grid.mobile.columns], [12, 8, 4]);
  assert.equal(grid.desktop.rail + grid.desktop.stage, grid.desktop.columns);
  assert.equal(grid.desktop.poster + grid.desktop.rail, grid.desktop.stage);
  assert.equal(grid.tablet.rail + grid.tablet.stage, grid.tablet.columns);
  assert.match(shared, /repeat\(var\(--pf-workspace-grid-columns-tablet\),\s*minmax/);
  assert.match(shared, /repeat\(var\(--pf-workspace-grid-columns-mobile\),\s*minmax/);
  assert.match(shared, /@media \(min-width: 861px\) and \(max-width: 1199px\)/);
  assert.match(shared, /@media \(max-width: 860px\)/);
  const specimen = readFileSync(new URL("../src/design-system/PlotFlowControlSpecimens.jsx", import.meta.url), "utf8");
  assert.match(specimen, /readWorkspaceGridContract\(tokensCss\)/);
  assert.match(specimen, /plotflow-tokens\.css\?raw/);
  assert.throws(() => readWorkspaceGridContract(tokens.replace("--pf-workspace-grid-stage-span: 9;", "--pf-workspace-grid-stage-span: 10;")), /spans/);
});
