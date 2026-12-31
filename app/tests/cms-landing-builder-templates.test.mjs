import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LANDING_SECTION_CATALOG,
  LANDING_PRESET_TEMPLATES,
  sectionImageLimit,
  buildTemplateSections,
  reorderLandingSections,
} from "../src/design-system/landingTemplates.mjs";
import { sectionTypes, validateLanding } from "../../services/cms-api/src/landing.js";

const studioCss = readFileSync(new URL("../cms-admin/studio.css", import.meta.url), "utf8");
const builderSrc = readFileSync(new URL("../cms-admin/LandingBuilder.jsx", import.meta.url), "utf8");

test("canonical landing section catalog stays in lockstep with CMS API schema v1", () => {
  assert.deepEqual(LANDING_SECTION_CATALOG.map(s => s.type), sectionTypes);
  assert.equal(sectionImageLimit("gallery"), 8);
  assert.equal(sectionImageLimit("hero"), 1);
  assert.equal(sectionImageLimit("masterplan"), 1);
  assert.equal(sectionImageLimit("facts"), 0);
  assert.match(builderSrc, /from '\.\.\/src\/design-system\/landingTemplates\.mjs'/);
});

test("starter templates generate valid CMS landing payloads that pass validateLanding()", () => {
  const projectId = "11111111-1111-4111-8111-111111111111";
  let seq = 0;
  const makeUuid = () => `22222222-2222-4222-8222-${String(++seq).padStart(12, "0")}`;

  for (const preset of LANDING_PRESET_TEMPLATES) {
    for (const locale of ["vi", "en"]) {
      const sections = buildTemplateSections(preset.id, locale, "Saigon Park", "Synthetic summary", makeUuid);
      const validated = validateLanding({
        projectId,
        locale,
        title: "Saigon Park",
        description: "Synthetic summary",
        sections,
      });
      assert.equal(validated.sections.length, preset.sections.length);
      assert.equal(validated.sections[0].type, "hero");
      assert.equal(validated.sections[0].heading, "Saigon Park");
    }
  }
});

test("reorderLandingSections supports drag-and-drop while keeping hero pinned at index 0", () => {
  const base = [
    { id: "h", type: "hero" },
    { id: "a", type: "intro" },
    { id: "b", type: "facts" },
    { id: "c", type: "cta" },
  ];
  assert.deepEqual(reorderLandingSections(base, 3, 1).map(s => s.id), ["h", "c", "a", "b"]);
  assert.deepEqual(reorderLandingSections(base, 1, 3).map(s => s.id), ["h", "b", "c", "a"]);
  assert.equal(reorderLandingSections(base, 0, 2), base, "hero cannot be dragged out of index 0");
  assert.equal(reorderLandingSections(base, 2, 0), base, "sections cannot be dropped ahead of hero");
  assert.equal(reorderLandingSections(base, 2, 2), base, "no-op move returns same array reference");
});

test("CMS studio.css uses canonical plotflow tokens with zero raw hex colors", () => {
  const hexColors = studioCss.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexColors, [], "app/cms-admin/studio.css must use canonical tokens instead of raw hex colors");
  assert.match(studioCss, /\.landing-section\.is-drop-target\{[^}]*var\(--pf-brand-accent\)/);
});
