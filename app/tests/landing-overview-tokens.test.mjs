import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const readSrc = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const tokensCss = readSrc("styles/plotflow-tokens.css");
const buttonCss = readSrc("components/Button.css");
const overviewCss = readSrc("product/OverviewWorkspace.css");
const landingCss = readSrc("product/ProjectLanding.css");

function declaredTokens(css) {
  return new Set([...css.matchAll(/(--pf-[a-z0-9-]+)\s*:/g)].map(match => match[1]));
}

function referencedPfTokens(css) {
  return [...css.matchAll(/var\(\s*(--pf-[a-z0-9-]+)/g)].map(match => match[1]);
}

const knownTokens = new Set([
  ...declaredTokens(tokensCss),
  "--pf-surface-muted",
  "--pf-line-strong",
  "--pf-button-height",
  "--pf-button-pad",
  "--pf-button-state",
  "--pf-m3-control-height",
  "--pf-m3-label",
  "--pf-m3-state-duration",
  "--pf-m3-hover",
  "--pf-m3-pressed",
]);

test("Button.css and OverviewWorkspace.css consume canonical tokens with zero raw hex colors", () => {
  for (const [name, css] of [
    ["Button.css", buttonCss],
    ["OverviewWorkspace.css", overviewCss],
  ]) {
    const hexColors = css.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
    assert.deepEqual(hexColors, [], `${name} must use canonical tokens instead of raw hex colors`);
    for (const token of referencedPfTokens(css)) {
      assert.ok(knownTokens.has(token), `${name} references unknown token ${token}`);
    }
  }
  assert.match(buttonCss, /var\(--pf-brand-accent-hover\)/);
  assert.match(overviewCss, /var\(--pf-warning-soft\)/);
  assert.match(overviewCss, /var\(--pf-warning\)/);
  assert.match(overviewCss, /\.pf-overview-coverage-actions button:focus-visible[\s\S]*?var\(--pf-state-focus\)/);
});

test("ProjectLanding.css keeps raw hex colors scoped strictly to its data-tone palette declarations", () => {
  const nonToneLines = landingCss
    .split("\n")
    .filter(line => !line.includes("--pf-project-tone"))
    .join("\n");
  const hexColors = nonToneLines.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexColors, [], "ProjectLanding.css must not use raw hex outside scoped --pf-project-tone declarations");
});
