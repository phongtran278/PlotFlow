import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { messages } from "../src/i18n/messages.js";

const railCss = readFileSync(new URL("../src/product/OverviewControlRailTwoRows.css", import.meta.url), "utf8");
const workspaceCss = readFileSync(new URL("../src/product/OverviewWorkspace.css", import.meta.url), "utf8");
const calloutsCss = readFileSync(new URL("../src/product/OverviewCallouts.css", import.meta.url), "utf8");

test("Overview rail prevents Unit focus button clipping and Connector hex overflow", () => {
  assert.match(railCss, /\.pf-overview-function-unit \[data-nav="focus"\]\{[^}]*grid-column:span 6!important;[^}]*height:auto!important;[^}]*min-height:34px!important/);
  assert.match(railCss, /\.pf-overview-function-connector \.pf-connector-style-control\{[^}]*grid-column:1\/-1!important;/);
  assert.match(railCss, /\.pf-overview-function-connector \.pf-connector-style-control output/);
});

test("Overview Artwork check labels never break mid-word and empty-state CTA button is styled with tokens", () => {
  assert.match(workspaceCss, /\.pf-overview-coverage-metric dt \{[^}]*white-space:\s*nowrap;/);
  assert.doesNotMatch(workspaceCss, /\.pf-overview-coverage-metric dt \{[^}]*overflow-wrap:\s*anywhere/);
  assert.match(calloutsCss, /\.pf-overview-coming button\{[^}]*background:var\(--pf-brand-accent\)/);
  assert.match(calloutsCss, /\.pf-overview-coming button:focus-visible\{/);
});

test("Detail & Overview labels have complete EN/VI translations", () => {
  for (const key of [
    "Nhập căn",
    "Phân khu / Vịnh",
    "Riêng / Chung / VIP",
    "Đóng chỉnh dây",
    "Chỉnh dây",
    "Nền phối cảnh 3D",
    "Vị trí và kích thước mẫu nhà",
    "Chưa gán chính sách cho căn này",
  ]) {
    assert.ok(messages[key]?.en && messages[key]?.vi, `Missing EN/VI translation for "${key}"`);
    assert.notEqual(messages[key].en, messages[key].vi, `Expected distinct EN translation for "${key}"`);
  }
});
