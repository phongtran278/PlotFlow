import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSrc = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const tokensCss = readSrc("styles/plotflow-tokens.css");
const detailCss = readSrc("product/DetailHomeLanguage.css");
const buttonToneCss = readSrc("styles/buttonToneRefinement.css");

function declaredTokens(css) {
  return new Set([...css.matchAll(/(--pf-[a-z0-9-]+)\s*:/g)].map(match => match[1]));
}

function referencedTokens(css) {
  return [...css.matchAll(/var\(\s*(--pf-[a-z0-9-]+)/g)].map(match => match[1]);
}

const knownTokens = new Set([
  ...declaredTokens(tokensCss),
  ...declaredTokens(detailCss),
]);

test("Detail sidebar, toolbar, and primary action buttons bind to canonical design tokens without raw hex values", () => {
  for (const [name, css] of [
    ["DetailHomeLanguage.css", detailCss],
    ["buttonToneRefinement.css", buttonToneCss],
  ]) {
    const hexColors = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    assert.deepEqual(hexColors, [], `${name} must not hardcode raw hex colors`);
    for (const token of referencedTokens(css)) {
      assert.ok(knownTokens.has(token), `${name} references unknown token ${token}`);
    }
  }
  assert.match(detailCss, /--pf-detail-bg:\s*var\(--pf-bg-canvas\)/);
  assert.match(detailCss, /--pf-detail-accent:\s*var\(--pf-brand-accent\)/);
  assert.match(detailCss, /--pf-detail-ink:\s*var\(--pf-ink\)/);
  assert.match(buttonToneCss, /var\(--pf-brand-accent\)/);
  assert.match(buttonToneCss, /var\(--pf-brand-accent-hover\)/);
});

test("Detail sidebar and action controls preserve keyboard focus-visible and reduced-motion accessibility", () => {
  assert.match(detailCss, /\.unit-select:focus-visible\{[^}]*var\(--pf-state-focus\)/);
  assert.match(detailCss, /prefers-reduced-motion:\s*reduce/);
});
