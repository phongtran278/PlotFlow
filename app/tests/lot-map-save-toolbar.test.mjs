import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");

test("lot map save controls are inside the toolbar, not a floating overlay", () => {
  const editor = source("components/UnifiedFloorplanEditorV2.jsx");
  const actions = editor.match(/<div className="unified-topbar-actions">([\s\S]*?)<\/div>/)?.[1];
  assert.ok(actions);
  assert.match(actions, /<LanguageSwitch\s*\/>/);
  assert.match(actions, /className="unified-save"/);
  assert.match(actions, /<DesignSaveControls\s*\/>/);
  assert.doesNotMatch(source("product/ProductShell.jsx"), /<DesignSaveControls\b/);
  assert.doesNotMatch(source("project/DesignSaveControls.css"), /\.is-exclusive-editor\s*>\s*\.pf-design-save\s*\{[^}]*position:\s*fixed/);
});
