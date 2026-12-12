import assert from "node:assert/strict";
import test from "node:test";
import { campaignBadgeVisibility, hasVosTag, resolvePosterSalesDefaults } from "../src/data/posterSalesDefaults.js";
import { normalizeRow } from "../src/core/sales/unitImport.js";

test("both Saigon Park inventories default to white and Hot Deal, with VOS opt-in from their source", () => {
  const plain = normalizeRow({ "Mã căn": "AS83-32" });
  const vos = normalizeRow({ "Mã căn": "AS83-32", VOS: "Có" });
  assert.deepEqual(resolvePosterSalesDefaults(plain, {}, null, true), {
    logoId: "LOGO_WHITE", badges: ["BADGE_HOT_DEAL"],
  });
  assert.deepEqual(resolvePosterSalesDefaults(vos, { logoId: null, badges: [] }, null, true), {
    logoId: "LOGO_WHITE", badges: ["BADGE_HOT_DEAL", "BADGE_VE_O_SOM"],
  });
  assert.equal(hasVosTag(normalizeRow({ "Đặc điểm": "Nhà phố (VOS)" })), true);
  assert.equal(hasVosTag(normalizeRow({ "Đặc điểm": "VOSK" })), false);
  assert.equal(hasVosTag(normalizeRow({ VOS: "false" })), false);
  assert.deepEqual(resolvePosterSalesDefaults(plain, {}, null, false), { logoId: null, badges: [] });
});

test("manual logo and badge choices are respected without freezing automatic tags", () => {
  assert.equal(resolvePosterSalesDefaults({}, { logoId: "LOGO_GOLD" }, null, true).logoId, "LOGO_GOLD");
  assert.equal(resolvePosterSalesDefaults({}, { logoId: null, logoOverride: true }, null, true).logoId, null);
  assert.equal(campaignBadgeVisibility({ enabled: false }, true, true), true);
  assert.equal(campaignBadgeVisibility({ enabled: true }, false, true), false);
  assert.equal(campaignBadgeVisibility({ enabled: true, visibilityOverride: false }, true, true), false);
  assert.equal(campaignBadgeVisibility({ enabled: true }, false, false), true);
});
