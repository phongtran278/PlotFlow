import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const shared = readFileSync(new URL("../src/product/WorkspaceDesignSystem.css", import.meta.url), "utf8");
const experience = readFileSync(new URL("../src/product/DetailExperience.css", import.meta.url), "utf8");
const tokens = readFileSync(new URL("../src/styles/plotflow-tokens.css", import.meta.url), "utf8");

test("desktop Detail uses twelve equal outer tracks and nine equal inner tracks", () => {
  assert.match(shared, /\.plotflow-shell:has\(> \.detail-preview-stage\)\s*\{[^}]*grid-template-columns:\s*repeat\(12,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(shared, /\.round1-canvas:has\(> \.design-assignment-dock\)\s*\{[^}]*grid-template-columns:\s*repeat\(9,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(shared, /\.layout-studio\s*\{[^}]*grid-column:\s*span 6/);
  assert.match(shared, /\.round1-canvas > \.design-assignment-dock\s*\{[^}]*grid-column:\s*span 3/);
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
