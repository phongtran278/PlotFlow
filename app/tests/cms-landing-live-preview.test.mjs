import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSrc = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const tokensCss = readSrc("src/styles/plotflow-tokens.css");
const previewCss = readSrc("src/design-system/LandingLivePreview.css");
const previewJsx = readSrc("src/design-system/LandingLivePreview.jsx");
const builderJsx = readSrc("cms-admin/LandingBuilder.jsx");

function declaredTokens(css) {
  return new Set([...css.matchAll(/(--pf-[a-z0-9-]+)\s*:/g)].map(match => match[1]));
}

function referencedTokens(css) {
  return [...css.matchAll(/var\(\s*(--pf-[a-z0-9-]+)/g)].map(match => match[1]);
}

const knownTokens = new Set([
  ...declaredTokens(tokensCss),
  ...declaredTokens(previewCss),
]);

test("LandingLivePreview.css consumes canonical plotflow tokens with zero raw hex colors", () => {
  const hexColors = previewCss.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexColors, [], "LandingLivePreview.css must not hardcode raw hex colors");
  for (const token of referencedTokens(previewCss)) {
    assert.ok(knownTokens.has(token), `LandingLivePreview.css references unknown token ${token}`);
  }
  assert.match(previewCss, /\.pf-landing-preview-canvas\.is-mobile[\s\S]*?max-width:\s*390px/);
  assert.match(previewCss, /prefers-reduced-motion:\s*reduce/);
});

test("LandingLivePreview.jsx is purely presentational, XSS-safe, and integrated into LandingBuilder.jsx", () => {
  assert.doesNotMatch(previewJsx, /\b(?:fetch|localStorage|sessionStorage|dangerouslySetInnerHTML)\b/);
  assert.match(previewJsx, /export function safeBrandAccent/);
  assert.match(previewJsx, /setViewport\("desktop"\)/);
  assert.match(previewJsx, /setViewport\("mobile"\)/);
  assert.match(builderJsx, /import LandingLivePreview from '\.\.\/src\/design-system\/LandingLivePreview\.jsx'/);
  assert.match(builderJsx, /<LandingLivePreview\b/);
});
