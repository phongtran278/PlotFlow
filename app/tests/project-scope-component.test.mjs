import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const component = source("product/ProjectScopeControls.jsx");
const callers = ["App.jsx", "product/OverviewWorkspace.jsx", "product/ProjectInventoryWorkspace.jsx"];

test("workspace views use one project scope component instead of rebuilding the zone selector", () => {
  for (const path of callers) {
    const content = source(path);
    assert.match(content, /import ProjectScopeControls from/);
    assert.match(content, /<ProjectScopeControls\b/);
    assert.doesNotMatch(content, /<InventoryTabs\b|<PFSelect[^>]+Phân khu \/ Vịnh/);
  }
  assert.match(component, /<PFSelect[^>]+Phân khu \/ Vịnh/);
  assert.match(component, /<InventoryTabs\b/);
});

test("shared project scope controls forward selection and disabled state without owning data", () => {
  assert.match(component, /onChange=\{event => onZone\?\.\(event\.target\.value\)\} disabled=\{disabled\}/);
  assert.match(component, /onInventory=\{onInventory\} disabled=\{disabled\}/);
  assert.match(component, /zones\.length > 0/);
  assert.doesNotMatch(component, /\b(?:useState|useEffect|fetch|localStorage|sessionStorage)\b/);
  assert.match(source("App.jsx"), /disabled=\{sourceClass === "loading" \|\| isExporting \|\| Boolean\(fineTuneUnitCode\)\}/);
  assert.match(source("product/ProjectInventoryWorkspace.jsx"), /inventoryFirst showInventoryLabel/);
});
