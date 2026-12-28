import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const detailExperience = readFileSync(new URL("../src/product/DetailExperience.css", import.meta.url), "utf8");
const detailModeRecovery = readFileSync(new URL("../src/product/DetailModeRecovery.css", import.meta.url), "utf8");
const emptyEnhancer = readFileSync(new URL("../src/product/EmptyWorkspaceEnhancer.css", import.meta.url), "utf8");
const workspaceDesign = readFileSync(new URL("../src/product/WorkspaceDesignSystem.css", import.meta.url), "utf8");

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

test("DetailExperience.css and DetailModeRecovery.css contain zero raw hex colors", () => {
  const hexPattern = /#[0-9a-f]{3,8}\b/gi;
  assert.deepEqual(stripComments(detailExperience).match(hexPattern) ?? [], [], "DetailExperience.css must use canonical plotflow-tokens.css variables");
  assert.deepEqual(stripComments(detailModeRecovery).match(hexPattern) ?? [], [], "DetailModeRecovery.css must use canonical plotflow-tokens.css variables");
  assert.match(detailExperience, /var\(--pf-brand-accent\)/);
  assert.match(detailModeRecovery, /var\(--pf-brand-accent\)/);
  assert.match(emptyEnhancer, /--pf-empty-accent:\s*var\(--pf-brand-accent\)/);
});

test("Detail 12-col/8-col/4-col grid stays locked across preview and setup modes without toolbar vertical bounce", () => {
  const css = stripComments(workspaceDesign);
  assert.match(css, /\.plotflow-shell:has\(> \.detail-workspace-setup-mode\)/);
  assert.match(css, /\.detail-preview-stage > \.round1-canvas,/);
  assert.match(css, /\.detail-preview-stage > \.stage-header\s*\{[^}]*min-height:\s*var\(--pf-toolbar-h\)/);
  assert.match(css, /\.detail-preview-stage > \.stage-header \.stage-actions\s*\{[^}]*animation:\s*pf-detail-toolbar-settle/);
  assert.doesNotMatch(css, /@keyframes pf-detail-toolbar-settle\s*\{[^}]*translate/i);
});
