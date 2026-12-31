import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSrc = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const tokensCss = readSrc("styles/plotflow-tokens.css");
const controlsCss = readSrc("design-system/PlotFlowControls.css");
const shellCss = readSrc("product/ProductShell.css");

function declaredTokens(css) {
  return new Set([...css.matchAll(/(--pf-[a-z0-9-]+)\s*:/g)].map(match => match[1]));
}

function referencedTokens(css) {
  return [...css.matchAll(/var\(\s*(--pf-[a-z0-9-]+)/g)].map(match => match[1]);
}

const knownTokens = new Set([
  ...declaredTokens(tokensCss),
  "--pf-workspace-nav-height",
]);

test("PlotFlowControls.css consumes canonical tokens with zero raw hex colors and full focus-visible coverage", () => {
  const hexColors = controlsCss.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexColors, [], "PlotFlowControls.css must not hardcode raw hex colors");
  for (const token of referencedTokens(controlsCss)) {
    assert.ok(knownTokens.has(token), `PlotFlowControls.css references unknown token ${token}`);
  }
  assert.match(controlsCss, /var\(--pf-brand-accent-hover\)/);
  assert.match(controlsCss, /\.pf-ds-check input:focus-visible\+span,\.pf-ds-switch input:focus-visible\+span\{[^}]*var\(--pf-state-focus\)/);
});

test("ProductShell.css chrome and surface rules consume canonical tokens (excluding .tone-* card swatches)", () => {
  const withoutSwatches = shellCss
    .split("\n")
    .filter(line => !line.trim().startsWith(".tone-"))
    .join("\n");
  const hexColors = withoutSwatches.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexColors, [], "ProductShell.css chrome/surface rules must not hardcode raw hex colors");
  for (const token of referencedTokens(shellCss)) {
    assert.ok(knownTokens.has(token), `ProductShell.css references unknown token ${token}`);
  }
  assert.match(shellCss, /\.pf-hub-filters button:focus-visible\{[^}]*var\(--pf-state-focus\)/);
});
