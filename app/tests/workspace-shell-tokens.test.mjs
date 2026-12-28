import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSrc = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const tokensCss = readSrc("styles/plotflow-tokens.css");
const navCss = readSrc("product/WorkspaceNav.css");
const tabsCss = readSrc("product/InventoryTabs.css");
const pickerCss = readSrc("design-system/PlotFlowWorkspaceControls.css");

function declaredTokens(css) {
  return new Set([...css.matchAll(/(--pf-[a-z0-9-]+)\s*:/g)].map(match => match[1]));
}

function referencedTokens(css) {
  return [...css.matchAll(/var\(\s*(--pf-[a-z0-9-]+)/g)].map(match => match[1]);
}

const knownTokens = new Set([
  ...declaredTokens(tokensCss),
  ...declaredTokens(navCss),
  ...declaredTokens(pickerCss),
]);

test("shared workspace shell, inventory tabs, and picker consume canonical design tokens with no raw hex colors", () => {
  for (const [name, css] of [
    ["WorkspaceNav.css", navCss],
    ["InventoryTabs.css", tabsCss],
    ["PlotFlowWorkspaceControls.css", pickerCss],
  ]) {
    const hexColors = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    assert.deepEqual(hexColors, [], `${name} must use canonical tokens instead of raw hex colors`);
    for (const token of referencedTokens(css)) {
      assert.ok(knownTokens.has(token), `${name} references unknown token ${token}`);
    }
  }
  assert.match(navCss, /var\(--pf-brand-accent\)/);
  assert.match(navCss, /var\(--pf-font-sans\)/);
  assert.match(tabsCss, /var\(--pf-state-selected\)/);
  assert.match(tabsCss, /var\(--pf-brand-accent\)/);
  assert.match(pickerCss, /var\(--pf-state-selected\)/);
  assert.match(pickerCss, /var\(--pf-shadow-popover\)/);
});

test("shared workspace shell and inventory tabs provide keyboard focus-visible and reduced-motion/transparency guards", () => {
  assert.match(navCss, /:focus-visible\{[^}]*var\(--pf-state-focus\)/);
  assert.match(navCss, /prefers-reduced-transparency:\s*reduce/);
  assert.match(navCss, /prefers-reduced-motion:\s*reduce/);
  assert.match(tabsCss, /\.pf-inventory-tabs button:focus-visible[\s\S]*?var\(--pf-state-focus\)/);
  assert.match(tabsCss, /\.pf-inventory-tabs button:hover:not\(:disabled\)[\s\S]*?var\(--pf-state-hover\)/);
  assert.match(tabsCss, /prefers-reduced-motion:\s*reduce/);
});
