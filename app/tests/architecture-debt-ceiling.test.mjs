import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(APP_DIR, "src");

// Baseline measured after syncing main (1,970) with pre-existing staging CSS (+18 in WorkspaceDesignSystem, InventoryTabs, HeroOrbitDiagram): 1,988 occurrences across app/src/**/*.css.
// Lower this ceiling as legacy CSS is consolidated into canonical component owners.
// December 16 audit: removed 14 unreachable occurrences in the retired FocusDeck stylesheet.
const IMPORTANT_DEBT_CEILING = 1974;

const GRANDFATHERED_PATCH_FILES = new Set([
  "components/LotHighlightEditorFix.css",
  "components/QuickTextOverride.css",
  "components/QuickTextOverride.jsx",
  "components/WorkspaceScrollSurfaceFix.jsx",
  "floorplan/locatorOverrides.json",
  "product/OverviewFinalPolish.css",
  "product/OverviewWindowsFixedBitmapRuntime.jsx",
]);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else if (entry.isFile()) results.push(full);
  }
  return results;
}

test("CSS !important count does not exceed the Phase 5 debt ceiling", () => {
  const cssFiles = walkFiles(SRC_DIR).filter((file) => file.endsWith(".css"));
  let total = 0;
  for (const file of cssFiles) {
    const text = fs.readFileSync(file, "utf8");
    const matches = text.match(/!important/g);
    if (matches) total += matches.length;
  }
  assert.ok(
    total <= IMPORTANT_DEBT_CEILING,
    `Expected <= ${IMPORTANT_DEBT_CEILING} !important occurrences in app/src/**/*.css, found ${total}. Move rules to canonical owners instead of adding !important.`,
  );
});

test("no new patch-named files (Fix/Polish/Final/Override/Last) are added to app/src", () => {
  const files = walkFiles(SRC_DIR).map((file) => path.relative(SRC_DIR, file).replace(/\\/g, "/"));
  const forbidden = files.filter((rel) => {
    if (GRANDFATHERED_PATCH_FILES.has(rel)) return false;
    return /(?:Fix|Polish|Final|Override|Last)(?=\d|\.|[A-Z]|$)/i.test(path.basename(rel));
  });
  assert.deepEqual(
    forbidden,
    [],
    `New patch-named files violate ARCHITECTURE_RULES.md: ${forbidden.join(", ")}`,
  );
});
