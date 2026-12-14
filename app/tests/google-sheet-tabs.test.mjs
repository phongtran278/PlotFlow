import test from "node:test";
import assert from "node:assert/strict";
import { googleSheetSelection, googleSheetTabUrl, knownSheetTabs, matchingSheetTab, sheetTabNameFromExport } from "../src/core/sales/googleSheetTabs.js";
import { parseSheetTabs, sheetTabsResponse } from "../workers/sheet-tabs.mjs";

const id = "fixture-sheet";
const editUrl = `https://docs.google.com/spreadsheets/d/${id}/edit`;
const viewer = "https://docs.google.com/spreadsheets/d/fixture-sheet/htmlview/sheet";
const html = String.raw`<script>
var items = [];
items.push({name: "Giỏ chung", pageUrl: "${viewer}?headers\x3dtrue&gid=0", gid: "0", initialSheet: true});
items.push({name: "Giỏ độc quyền \x26 VOS", pageUrl: "${viewer}?gid=72", gid: "72", initialSheet: false});
items.push({name: "Mismatched gid", pageUrl: "${viewer}?gid=76", gid: "75", initialSheet: false});
items.push({name: "Another file", pageUrl: "${viewer.replace(id, "another")}?gid=92", gid: "92", initialSheet: false});
</script><td>Private cell</td>`;
const tabs = [{ gid: "0", name: "Giỏ chung" }, { gid: "72", name: "Giỏ độc quyền & VOS" }];

test("identifies a workbook and selects each tab by gid", () => {
  assert.deepEqual(googleSheetSelection(editUrl), { id, gid: null });
  assert.deepEqual(googleSheetSelection(googleSheetTabUrl(id, "72")), { id, gid: "72" });
  assert.deepEqual(googleSheetSelection(editUrl + "?gid=0"), { id, gid: "0" });
  assert.equal(googleSheetSelection(editUrl.replace("docs.google.com", "sheets.example.org")), null);
  assert.deepEqual(matchingSheetTab({ id, tabs }, editUrl), tabs[0]);
  assert.deepEqual(matchingSheetTab({ id, tabs }, editUrl + "#gid=72"), tabs[1]);
});

test("reads only tab names and gids belonging to the requested workbook", () => {
  assert.deepEqual(parseSheetTabs(html, id), tabs);
});

test("serves viewer metadata only to signed-in users without following Google redirects", async () => {
  const endpoint = "https://plotflow.example/v1/google-sheet-tabs?id=";
  const request = new Request(endpoint + id);
  const mockFetch = async (url, options) => {
    assert.equal(url.href, viewer.replace(/\/sheet$/, ""));
    assert.equal(options.redirect, "manual");
    assert.equal(options.headers, undefined);
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  };

  const response = await sheetTabsResponse(request, { email: "test@example.org" }, mockFetch);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control"), /no-store/);
  assert.deepEqual(await response.json(), { tabs });

  const rejectFetch = async () => assert.fail("Invalid requests must not reach Google");
  assert.equal((await sheetTabsResponse(request, null, rejectFetch)).status, 401);
  assert.equal((await sheetTabsResponse(new Request(endpoint + "%2Fother"), true, rejectFetch)).status, 400);
  assert.equal((await sheetTabsResponse(request, true, async () => Response.redirect("https://accounts.google.com"))).status, 502);
});

test("recovers names for existing Office workbook connections when the tab list is unavailable", () => {
  const label = "MKT - GIỎ HÀNG SAIGON PARK IH.xlsx - GIỎ HÀNG ĐQ - 02";
  assert.equal(sheetTabNameFromExport(label), "GIỎ HÀNG ĐQ - 02");
  assert.equal(sheetTabNameFromExport("Workbook - Some tab"), "");
  assert.deepEqual(knownSheetTabs(id, [
    null,
    { url: editUrl + "#gid=72", label },
    { url: editUrl + "#gid=41", tabName: "Giỏ chung" },
    { url: editUrl.replace(id, "other") + "#gid=16", tabName: "Other workbook" },
  ]), [{ gid: "72", name: "GIỎ HÀNG ĐQ - 02" }, { gid: "41", name: "Giỏ chung" }]);
});
