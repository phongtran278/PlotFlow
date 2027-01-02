#!/usr/bin/env node
// Non-destructive browser smoke + memory baseline. Never point at a live Azure URL.
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const base = "http://127.0.0.1:4187";
const routes = ["/", "/pricing", "/projects", "/projects/vinhomes-saigon-park",
  "/projects/vinhomes-saigon-park/overview", "/projects/vinhomes-saigon-park/detail"];
const outputDir = resolve(app, "browser-check-output");
const sampleCount = 3;
const results = { createdAt: new Date().toISOString(), mode: "local-mock-data", routes: [], memory: [],
  notes: ["Local preview only. No production credentials or remote state are used.",
    "Browser heap measurements are diagnostic trends, not proof of a leak or a safe memory limit."] };
const viteCli = resolve(app, "node_modules/vite/bin/vite.js");
let server;
let browser;
let stderr = "";

function checkSafety() {
  for (const key of ["VITE_PROJECT_STATE_URL", "VITE_STATE_API_BASE_URL", "AZURE_STORAGE_CONNECTION_STRING"]) {
    if (process.env[key]) throw new Error(`Refusing browser test because ${key} is set. Run without cloud credentials.`);
  }
  if (process.env.PLOTFLOW_BROWSER_BASE_URL) throw new Error("External browser base URLs are prohibited.");
}
async function awaitPreview() {
  for (let i = 0; i < 70; i++) {
    if (server.exitCode !== null) throw new Error(`Vite preview exited: ${stderr.slice(-500)}`);
    try {
      const response = await fetch(base, { signal: AbortSignal.timeout(1200) });
      if (response.ok) return;
    } catch { /* waiting for local server */ }
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Vite preview timeout: ${stderr.slice(-500)}`);
}
async function snapshot(page, session, label) {
  // CDP provides the same counters on Chromium; they are intentionally not hard thresholds.
  const metrics = await session.send("Performance.getMetrics");
  const values = Object.fromEntries(metrics.metrics.map(m => [m.name, m.value]));
  const dom = await page.evaluate(() => ({
    nodes: document.getElementsByTagName("*").length,
    images: document.images.length,
    canvases: document.querySelectorAll("canvas").length,
    tiles: document.querySelectorAll(".pf-overview-raster-tile").length,
  }));
  results.memory.push({
    label, route: new URL(page.url()).pathname,
    heapUsedMb: Number(((values.JSHeapUsedSize || 0) / 1048576).toFixed(1)),
    heapTotalMb: Number(((values.JSHeapTotalSize || 0) / 1048576).toFixed(1)), ...dom,
  });
}
async function checkRoute(page, route) {
  const exceptions = [];
  const capture = error => exceptions.push(String(error.message || error).slice(0, 300));
  page.on("pageerror", capture);
  try {
    const response = await page.goto(base + route, { waitUntil: "domcontentloaded", timeout: 45000 });
    if (response?.status() !== 200) throw new Error(`HTTP ${response?.status()} for ${route}`);
    await page.locator("#root").waitFor({ state: "attached", timeout: 15000 });
    await page.waitForFunction(() => (document.querySelector("#root")?.textContent || "").trim().length > 20,
      null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const text = (await page.locator("#root").innerText()).trim();
    if (exceptions.length) throw new Error(`Uncaught browser errors: ${exceptions.join(" | ")}`);
    const record = { route, ok: true, title: await page.title(), renderedTextLength: text.length };
    results.routes.push(record);
    return record;
  } catch (error) {
    results.routes.push({ route, ok: false, error: String(error.message || error).slice(0, 650) });
    throw error;
  } finally {
    page.off("pageerror", capture);
  }
}
checkSafety();
try {
  const { chromium } = await import(process.env.PLOTFLOW_PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href : "playwright");
  server = spawn(process.execPath, [viteCli, "preview", "--host", "127.0.0.1", "--port", "4187", "--strictPort"],
    { cwd: app, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env,
      VITE_PROJECT_STATE_URL: "", VITE_STATE_API_BASE_URL: "" } });
  server.stderr.on("data", data => { stderr += String(data).slice(-500); });
  await awaitPreview();
  browser = await chromium.launch({ headless: true, args: ["--enable-precise-memory-info"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  // Never allow a browser request to a remote service, including a stale baked URL.
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === base && ["GET","HEAD"].includes(route.request().method()) ? route.continue() : route.abort();
  });
  await context.routeWebSocket("**/*", ws => ws.close());
  const page = await context.newPage();
  const session = await context.newCDPSession(page);
  await session.send("Performance.enable");
  await context.addCookies([{ name: "plotflow_language", value: "vi", url: base }]);
  for (const route of routes) await checkRoute(page, route);
  await snapshot(page, session, "after-route-smoke");
  await checkRoute(page, "/projects/vinhomes-saigon-park/overview");
  const routeTabs = page.locator(".pf-overview-handover-tabs");
  const finished = routeTabs.getByRole("button", { name: /^Hoàn thiện/ });
  const shell = routeTabs.getByRole("button", { name: /^Xây thô/ });
  const waitForGroup = (tab) => tab.and(routeTabs.locator('[aria-pressed="true"]')).waitFor();
  await finished.click();
  await shell.click();
  const overviewUrl = page.url();
  await page.reload();
  await waitForGroup(shell);
  if (page.url() !== overviewUrl) throw Error("Overview reload changed the current URL");
  await page.goBack();
  await waitForGroup(finished);
  await page.goForward();
  await waitForGroup(shell);
  await page.getByRole("navigation", { name: "Điều hướng dự án" }).getByRole("button", { name: "Chi tiết", exact: true }).click();
  await page.reload();
  await page.locator("body.pf-product-detail .component-stage").waitFor({ state: "visible" });
  if (new URL(page.url()).pathname !== "/projects/vinhomes-saigon-park/detail") throw Error("Detail reload lost the project route");
  await page.goBack();
  await waitForGroup(shell);
  const rasterStage=page.locator('[data-overview-render-mode="raster"]').first();
  await rasterStage.waitFor({state:"visible",timeout:20000});
  await page.waitForFunction(()=>{const s=window.__plotflowOverviewRuntime;return s?.activeTiles>0&&s.pendingTiles===0;},null,{timeout:20000});
  const autoShapeTool = page.getByRole("button", { name: "Tự tô lô", exact: true });
  await autoShapeTool.waitFor({ state:"visible", timeout:15000 });
  await page.getByRole("button", { name: "English", exact: true }).click();
  await page.getByRole("button", { name: "Auto Shape", exact: true }).waitFor();
  await page.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  await autoShapeTool.waitFor();
  if (await autoShapeTool.count() !== 1) throw Error("Duplicate Auto Shape toolbar controls");
  if (!(await autoShapeTool.evaluate(el => el.previousElementSibling?.classList.contains("pf-pen-tool-button") && !el.closest(".pf-unit-navigator")))) throw Error("Auto Shape must be beside manual Highlight");
  if (await page.locator('.pf-unit-navigator [data-nav="auto-shape"]').count()) throw Error("Obsolete Focus Auto Shape control");
  const presetControl = page.locator(".pf-pen-preset-select");
  await presetControl.waitFor({state:"visible"});
  if (await presetControl.count() !== 1) throw Error("Duplicate highlight preset tool");
  const presetValues = await presetControl.locator("option").evaluateAll(options=>options.map(option=>option.value));
  if (presetValues.join(",") !== "pen,rectangle,triangle,pentagon,hexagon,octagon") throw Error("Missing highlight shape presets");
  results.autoShapeToolbar = "visible beside manual Highlight";
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 844 });
    const viewportControls = page.locator(".pf-overview-header-view");
    await viewportControls.getByRole("button", { name: "Vừa khung" }).click({ trial: true });
    const zoomTool = page.locator(".pf-overview-header-actions [data-tool='zoom']");
    if (await zoomTool.getAttribute("title") !== "Kéo để thu phóng (Z)") throw Error("Overview zoom tool needs a Vietnamese tooltip");
    const toolbar = await page.locator(".pf-overview-header-commandbar").boundingBox();
    const artboard = await rasterStage.boundingBox();
    if (!toolbar || !artboard || toolbar.y + toolbar.height > artboard.y + 1) {
      throw Error(`Overview toolbar covers the map at ${width}px`);
    }
    const guides = page.locator(".pf-overview-header-guides > summary");
    await guides.click();
    const toggle = page.locator(".pf-overview-header-guides [data-guide-toggle]");
    await toggle.click({ trial: true });
    const fullyVisible = await toggle.evaluate(element => {
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= document.documentElement.clientWidth;
    });
    if (!fullyVisible) throw Error(`Guide toggle is clipped at ${width}px`);
    await toggle.press("Escape");
    if (!await guides.evaluate(element => document.activeElement === element && !element.parentElement.open)) {
      throw Error("Escape must close the Guides menu and return focus");
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const paper = page.locator(".pf-overview-artboard-paper");
  await paper.waitFor();
  const fitWidth = await paper.evaluate(node => node.getBoundingClientRect().width);
  await page.locator('[data-header-view="out"]').click();
  await page.waitForFunction(expected => {
    const paper = document.querySelector(".pf-overview-artboard-paper");
    return Math.abs(paper.getBoundingClientRect().width - expected) < 1;
  }, fitWidth * 2 / 3);
  await page.locator('[data-header-view="fit"]').click();
  await page.waitForFunction(expected => {
    const paper = document.querySelector(".pf-overview-artboard-paper");
    return Math.abs(paper.getBoundingClientRect().width - expected) < 1;
  }, fitWidth);
  // Test the actual DOM image and backing, not merely the geometry helper.
  const headerGroups = [
    { group: "Giãn xây", asset: "GIAN_XAY" },
    { group: "Xây thô", asset: "XAY_THO" },
    { group: "Hoàn thiện", asset: "HOAN_THIEN" },
  ];
  results.headerOverlay = [];
  async function verifyHeader(expected, camera) {
    await page.waitForFunction(({ expected, camera }) => {
      const stage = document.querySelector('.pf-masterplan-stage[data-overview-render-mode="raster"]');
      const layer = stage?.querySelector(':scope > .pf-overview-masterplan-header');
      const img = layer?.querySelector('img');
      const backing = layer?.querySelector('.pf-overview-masterplan-header-backing');
      if (!stage || !layer || !img || !backing || !img.complete
        || stage.dataset.overviewProjectId !== "vinhomes-saigon-park"
        || stage.dataset.overviewGroup !== expected.group
        || !img.getAttribute("src")?.includes("VSP_HEADER_" + expected.asset + "_")
        || img.naturalWidth !== 16544 || img.naturalHeight !== 1838) return false;
      const fit = Number(stage.dataset.pfPdfWidth) / 42000;
      const x = camera.tx + Number(stage.dataset.pfPdfX) * camera.scale;
      const y = camera.ty + Number(stage.dataset.pfPdfY) * camera.scale;
      const width = 42000 * fit * camera.scale;
      const near = (actual, target) => Math.abs(actual - target) < 1;
      const style = getComputedStyle(img);
      const bs = getComputedStyle(backing);
      const ls = getComputedStyle(layer);
      return fit > 0 && near(parseFloat(style.left), x) && near(parseFloat(style.top), y)
        && near(parseFloat(style.width), width)
        && near(parseFloat(style.height), width * 1838 / 16544)
        && near(parseFloat(bs.left), x) && near(parseFloat(bs.top), y)
        && near(parseFloat(bs.width), width) && near(parseFloat(bs.height), 4420 * fit * camera.scale)
        && bs.backgroundColor === "rgb(255, 255, 255)"
        && ls.zIndex === "2" && ls.pointerEvents === "none";
    }, { expected, camera }, { timeout: 15000 });
    if (await page.locator(".pf-overview-masterplan-header").count() !== 1) throw Error("Duplicate header overlay");
    results.headerOverlay.push({ group: expected.group, camera, originalDimensions: true, aligned: true });
  }
  const fitCamera = { scale: 1, tx: 0, ty: 0 };
  async function selectHeader(expected) {
    await page.locator(".pf-overview-handover-tabs button").filter({ hasText: expected.group }).click();
    await verifyHeader(expected, fitCamera);
  }
  for (const expected of headerGroups) await selectHeader(expected);
  await selectHeader(headerGroups[0]);
  await page.setViewportSize({ width: 1200, height: 800 });
  await verifyHeader(headerGroups[0], fitCamera);
  await page.setViewportSize({ width: 1440, height: 900 });
  await verifyHeader(headerGroups[0], fitCamera);
  results.raster=[];
  for(const camera of [{scale:1,tx:0,ty:0},{scale:4,tx:-250,ty:-100},{scale:4,tx:-450,ty:-250},{scale:1,tx:0,ty:0}]){
    await page.evaluate(c=>window.dispatchEvent(new CustomEvent("pf-overview-camera",{detail:{...c,dragging:false}})),camera);
    await page.waitForTimeout(350);
    await page.waitForFunction(()=>{const s=window.__plotflowOverviewRuntime;return s?.activeTiles>0&&s.pendingTiles===0;},null,{timeout:20000});
    await verifyHeader(headerGroups[0], camera);
    const s=await page.evaluate(()=>({...window.__plotflowOverviewRuntime}));
    results.raster.push({camera,level:s.currentLevel,activeTiles:s.activeTiles,tileCeiling:s.tileCeiling,failedTiles:s.failedTiles,multiLevelOverlap:s.multiLevelOverlap});
    if(s.failedTiles||s.multiLevelOverlap||s.activeTiles>s.tileCeiling)throw Error("Raster runtime failed settled bounds or tile load checks");
    await snapshot(page,session,"raster-camera-"+results.raster.length);
  }
  // A diagnostic loop over non-mutating views; does not click Save, connect Sheets or export.
  for (let cycle = 1; cycle <= sampleCount; cycle++) {
    for (const route of ["/projects/vinhomes-saigon-park/overview", "/projects/vinhomes-saigon-park/detail"]) {
      await checkRoute(page, route);
    }
    await snapshot(page, session, `navigation-cycle-${cycle}`);
  }
  // Test real browser routes with synthetic legacy state; never use an actual backup.
  const synthetic = {
    "plotflow-design-assignments-r1": JSON.stringify({"QA-ONLY":{houseId:"QA-HOUSE",badges:[]}}),
    "phongflow-overview-anchor-layout-v2": JSON.stringify({"QA-ONLY":{x:1,y:2}}),
    "plotflow-overview-sell-units-v1": JSON.stringify([{code:"QA-ONLY",handover:"Giãn xây"}])
  };
  await page.evaluate(values => {
    for (const [key,value] of Object.entries(values)) localStorage.setItem(key,value);
    localStorage.removeItem("plotflow-house-catalog-generated-only-v1");
    localStorage.removeItem("phongflow-overview-v2-anchor-migrated-1");
  }, synthetic);
  await page.route("**/v1/projects/vinhomes-green-paradise/inventories/**", async route => {
    if (route.request().method() !== "GET") throw new Error("Expected read-only inventory navigation");
    await route.fulfill({
      status: 200,
      headers: { ETag: '"qa-inventory"' },
      json: { rows: [], sheetUrl: "", canWrite: false },
    });
  });
  results.projectIsolation=[];
  async function verifyForeign(mode) {
    await page.locator('[data-active-project="vinhomes-green-paradise"][data-legacy-workspace="inactive"]').waitFor({state:"visible"});
    if(mode==="overview") {
      await page.locator('.pf-masterplan-stage[data-overview-project-id="vinhomes-green-paradise"][data-overview-render-mode="raster"]').waitFor({state:"visible"});
      await page.locator(".pf-overview-control-rail").waitFor({state:"visible"});
    }
    if(await page.locator(".pf-overview-masterplan-header").count())throw Error("VSP header leaked into another project");
    if(mode==="detail") {
      await page.locator(".pf-product-workspace.is-visible .plotflow-shell").waitFor({state:"visible"});
    }
    const saved=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(synthetic));
    if(JSON.stringify(saved)!==JSON.stringify(synthetic))throw Error("Foreign project changed legacy data");
    results.projectIsolation.push({mode,legacyMounted:false,sharedWorkspaceMounted:true,legacyValuesUnchanged:true});
  }
  await checkRoute(page,"/projects/vinhomes-green-paradise/detail");
  await verifyForeign("detail");
  await page.getByRole("button",{name:"Tổng quan",exact:true}).click();
  await verifyForeign("overview");
  await page.getByRole("button",{name:"Tất cả dự án"}).click();
  await page.locator('[data-active-project=""][data-legacy-workspace="inactive"]').waitFor({state:"visible"});
  await page.locator(".pf-hub-project-card").filter({hasText:"Vinhomes Saigon Park"}).click();
  await page.locator('[data-active-project="vinhomes-saigon-park"]').waitFor({state:"visible"});
  await page.getByRole("button",{name:"Chi tiết",exact:true}).click();
  await page.locator('[data-active-project="vinhomes-saigon-park"][data-legacy-workspace="active"]').waitFor({state:"visible"});
  await page.locator(".pf-product-workspace.is-visible").waitFor({state:"visible"});
  // Detail intentionally hides All Projects; navigate via the visible Project Home tab.
  // A real pointer must reach the nav; never force click or bypass an overlay.
  const projectHome = page.getByRole("button",{name:"Trang dự án",exact:true});
  await projectHome.click({trial:true,timeout:10000});
  const navigationHit = await projectHome.evaluate(button=>{
    const rect=button.getBoundingClientRect();
    const target=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
    return {reachable:target===button||button.contains(target),navZ:getComputedStyle(button.closest(".pf-shell-nav")).zIndex,stageZ:document.querySelector(".stage-header")?getComputedStyle(document.querySelector(".stage-header")).zIndex:null};
  });
  results.detailNavigationHit=navigationHit;
  if(!navigationHit.reachable)throw Error("Detail toolbar intercepts project navigation");
  await projectHome.click();
  await page.waitForURL(base+"/projects/vinhomes-saigon-park");
  await page.getByRole("button",{name:"Tất cả dự án",exact:true}).click();
  await page.locator('[data-active-project=""][data-legacy-workspace="inactive"]').waitFor({state:"visible"});
  await page.locator(".pf-hub-project-card").filter({hasText:"Vinhomes Green Paradise"}).click();
  await page.getByRole("button",{name:"Chi tiết",exact:true}).click();
  await verifyForeign("detail");
  // A mocked CSV retains every row, including units the user doesn't want to export.
  const sheet = "https://docs.google.com/spreadsheets/d/plotflow-synthetic-qa/edit";
  let sheetTabListUnavailable = false;
  await context.route("**/v1/google-sheet-tabs?id=plotflow-synthetic-qa", route => route.fulfill({
    status: sheetTabListUnavailable ? 502 : 200,
    json: { tabs: [{ gid: "41", name: "Kho chung QA" }, { gid: "72", name: "Kho độc quyền QA" }] },
  }));
  const literalUnitCode = 'TQ1-03 &amp; "Góc"';
  const fixtureCsv = [
    "GIỎ HÀNG CHUNG,,,,,,,,",
    ",,,,,,,,",
    "unitCode,handover,landArea,constructionArea,houseModel,priceOriginal,priceBeforeVat,priceAllIn,VOS",
    "TQ1-01,Thô,50,140,HOUSE_CH53_LK,4123456789",
    "TQ1-02,Xây thô,60,150",
    `"${literalUnitCode.replaceAll('"', '""')}",Hoàn thiện,70,160,,,5123456789,6123456789`,
    "AS83-32,Gian xay,80,170,,,,,VOS",
    "TQ1-05,,90,180",
  ].join("\n");
  await context.route("https://docs.google.com/spreadsheets/d/plotflow-synthetic-qa/export?**", route => route.fulfill({
    headers: { "Access-Control-Allow-Origin": "*" },
    contentType: "text/csv; charset=utf-8",
    body: fixtureCsv,
  }));
  const { default: sharp } = await import("sharp");
  const houseColor = { r: 108, g: 55, b: 181 };
  const houseFixture = await sharp({
    create: { width: 120, height: 120, channels: 3, background: houseColor },
  }).png().toBuffer();
  await context.route("**/assets/houses/CH53_LK.jpg*", async (route) => {
    await new Promise(resolve => setTimeout(resolve, 150));
    await route.fulfill({ contentType: "image/png", headers: { "Cache-Control": "no-store" }, body: houseFixture });
  });
  const detail = await context.newPage();
  await detail.setViewportSize({ width: 1100, height: 720 });
  const masterplanRequests = [];
  detail.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/masterplan/")) masterplanRequests.push(request.url());
  });
  await detail.goto(base + "/projects/vinhomes-saigon-park/detail");
  const sheetInput = detail.getByRole("textbox", { name: "Liên kết Google Sheets" });
  await sheetInput.fill(sheet);
  await sheetInput.press("Enter");
  const sheetTabPicker = detail.getByRole("combobox", { name: "Tab cần kết nối" });
  const activeSheetTab = detail.locator(".sheet-active-tab");
  const connectSheet = detail.locator(".sheet-connect-form button[type=submit]");
  await sheetTabPicker.selectOption({ label: "Kho chung QA" });
  await connectSheet.click();
  await activeSheetTab.getByRole("link", { name: "Kho chung QA", exact: true }).waitFor();
  const setup = detail.getByRole("region", { name: "Danh sách căn trong Sheet" });
  const group = setup.getByRole("combobox", { name: "Nhóm bàn giao" });
  await group.waitFor();
  const groups = await group.locator("option").allTextContents();
  if (groups.join("|") !== "Tất cả · 5 căn|Xây thô · 2 căn|Hoàn thiện · 1 căn|Giãn xây · 1 căn|Chưa rõ bàn giao · 1 căn") {
    throw Error("Unexpected handover counts: " + groups.join("|"));
  }
  const search = setup.getByRole("searchbox", { name: "Tìm mã căn" });
  const workspaceRows = detail.locator(".unit-selector .unit-select");
  const poster = detail.locator(".component-stage .poster-canvas");
  if (await workspaceRows.count() || await poster.count() || masterplanRequests.length) {
    throw Error("Only read Sheet rows before opening a workspace");
  }
  if (await detail.getByRole("button", { name: "Mở căn đã chọn", exact: true }).isEnabled()) {
    throw Error("Workspace requires an explicit selection");
  }
  await group.selectOption("Xây thô");
  if (await setup.getByRole("checkbox").count() !== 2) throw Error("Handover filter did not limit the unit list");
  await search.fill("tq1 01");
  if (await setup.getByRole("checkbox").count() !== 1) throw Error("Lot search should ignore case and separators");
  await setup.getByRole("button", { name: "Chọn kết quả", exact: true }).click();
  if (await workspaceRows.count() || await poster.count() || masterplanRequests.length) {
    throw Error("Checking candidates must not load a workspace before confirmation");
  }
  await detail.getByRole("button", { name: "Mở 1 căn", exact: true }).click();
  await poster.waitFor({ state: "attached" });
  const pricePanel = detail.locator(".pf-price-config-details");
  await pricePanel.locator("summary").click();
  const checkboxes = pricePanel.locator('.pf-price-config-check input[type="checkbox"]');
  const card = poster.locator(".unit-info-card");
  // Enable 6th item (price30) -> 6 prices -> grid
  await checkboxes.nth(5).check();
  if (await card.getAttribute("data-price-layout") !== "grid" || await card.locator(".price-box").count() !== 6) {
    throw Error("Unexpected layout for 6 configured prices");
  }
  // Uncheck down to 5 (stack), 4 (stack), 3 (bottom), 2 (bottom), 1 (bottom + single)
  for (const [idx, expectedCount, expectedLayout] of [[5, 5, "stack"], [4, 4, "stack"], [3, 3, "bottom"], [2, 2, "bottom"], [1, 1, "bottom"]]) {
    await checkboxes.nth(idx).uncheck();
    if (await card.getAttribute("data-price-layout") !== expectedLayout || await card.locator(".price-box").count() !== expectedCount) {
      throw Error(`Unexpected layout for ${expectedCount} configured prices`);
    }
  }
  await pricePanel.locator(".pf-price-config-actions button.is-reset").click();
  await pricePanel.locator("summary").click();

  if (await workspaceRows.count() !== 1 || await workspaceRows.locator(".unit-main strong").textContent() !== "TQ1-01") {
    throw Error("Only the confirmed lot may appear in the workspace");
  }
  await detail.evaluate(() => localStorage.removeItem("plotflow-sales-source-v1:vinhomes-saigon-park"));
  await detail.reload();
  await poster.waitFor({ state: "visible" });
  if (await workspaceRows.count() !== 1 || await workspaceRows.locator(".unit-main strong").textContent() !== "TQ1-01") {
    throw Error("Detail must reopen the same lot after a reload without cached Sheet rows");
  }
  for (const width of [1920, 1440, 1100]) {
    await detail.setViewportSize({ width, height: 720 });
    const componentsClearNav = await detail.evaluate(() => {
      window.scrollTo(0, 200);
      const navBottom = document.querySelector(".pf-shell-nav").getBoundingClientRect().bottom;
      return window.scrollY === 0 &&
        [".stage-header", ".unit-sidebar"].every(selector => document.querySelector(selector).getBoundingClientRect().top >= navBottom);
    });
    if (!componentsClearNav) throw Error(`Detail overflow places workspace controls under navigation at ${width}px`);
  }
  for (const width of [390, 768]) {
    await detail.setViewportSize({ width, height: 844 });
    const toolbarBelowNav = await detail.evaluate(() => {
      const toolbar = document.querySelector(".stage-header");
      const workspace = document.querySelector(".pf-product-workspace.is-visible");
      const navBottom = document.querySelector(".pf-shell-nav").getBoundingClientRect().bottom;
      workspace.scrollTop += toolbar.getBoundingClientRect().top - navBottom + 160;
      const toolbarTop = toolbar.getBoundingClientRect().top;
      return toolbarTop >= navBottom && toolbarTop <= navBottom + 10;
    });
    if (!toolbarBelowNav) throw Error(`Detail toolbar scrolls behind navigation at ${width}px`);
  }
  await detail.setViewportSize({ width: 1100, height: 720 });
  const assetTrigger = detail.locator(".poster-amenity-2 .poster-change-asset");
  await assetTrigger.click();
  const assetPicker = detail.locator(".asset-picker-panel");
  if (!await assetPicker.evaluate(panel => panel.getBoundingClientRect().top >=
      document.querySelector(".stage-header").getBoundingClientRect().bottom)) {
    throw Error("Asset picker must open below the Detail toolbar");
  }
  await detail.keyboard.press("Escape");
  await assetPicker.waitFor({ state: "hidden" });
  if (!await assetTrigger.evaluate(button => document.activeElement === button)) {
    throw Error("Closing the asset picker must return focus to its trigger");
  }
  const houseTrigger = poster.locator(".poster-house-trigger");
  await houseTrigger.click();
  await detail.getByRole("dialog", { name: "Chọn mẫu nhà" }).waitFor();
  await detail.getByRole("button", { name: "Vừa khung", exact: true }).click();
  await assetPicker.waitFor({ state: "hidden" });
  if (await houseTrigger.getAttribute("aria-expanded") !== "false") throw Error("Clicking outside must close the house picker");
  await houseTrigger.click();
  await assetPicker.waitFor();
  await houseTrigger.click();
  await assetPicker.waitFor({ state: "hidden" });
  const detailArtwork = poster.locator(".unit-info-card");
  const vietnameseDetailArtwork = await detailArtwork.innerText();
  await detail.getByRole("button", { name: "English", exact: true }).click();
  if (!/4\.123\s*tỷ/.test(vietnameseDetailArtwork) ||
      !vietnameseDetailArtwork.includes("LOẠI HÌNH") ||
      await detailArtwork.innerText() !== vietnameseDetailArtwork) {
    throw Error("Detail artwork must keep Vietnamese labels and tỷ in both languages");
  }
  await detail.getByRole("button", { name: "Tiếng Việt", exact: true }).click();
  const navigatorButton = detail.getByRole("button", { name: "Sơ đồ poster", exact: true });
  const navigator = detail.getByRole("region", { name: "Điều hướng poster" });
  const zoomField = detail.getByRole("spinbutton", { name: "Thu phóng poster (%)" });
  await zoomField.fill("180");
  for (const width of [1920, 1100, 960]) {
    await detail.setViewportSize({ width, height: 720 });
    await detail.evaluate(() => window.scrollTo(0, 126));
    const toolbar = await navigatorButton.evaluate(button => {
      const rect = button.getBoundingClientRect();
      const nav = document.querySelector(".pf-shell-nav").getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return { belowNav: rect.top >= nav.bottom - 1, reachable: button.contains(target) };
    });
    if (!toolbar.belowNav || !toolbar.reachable) throw Error(`Detail actions are covered at ${width}px`);
    await navigatorButton.click();
    const map = navigator.locator(".workspace-navigator-map");
    await map.click({ position: { x: 5, y: 5 } });
    const scroll = detail.locator(".studio-canvas-scroll");
    const beforePan = await scroll.evaluate(element => element.scrollTop);
    const mapBox = await map.boundingBox();
    await map.click({ position: { x: mapBox.width - 5, y: mapBox.height - 5 } });
    await detail.waitForFunction(previous =>
      document.querySelector(".studio-canvas-scroll").scrollTop > previous, beforePan);
    await detail.keyboard.press("Escape");
    await navigator.waitFor({ state: "hidden" });
    if (await navigatorButton.getAttribute("aria-expanded") !== "false" ||
        !await navigatorButton.evaluate(element => document.activeElement === element)) {
      throw Error("Escape must close the poster navigator and return focus to its button");
    }
  }
  await detail.setViewportSize({ width: 1100, height: 720 });
  // View switching is not an instruction to Fit either canvas.
  const projectNav = detail.getByRole("navigation", { name: "Điều hướng dự án" });
  await zoomField.fill("160");
  await detail.waitForFunction(() => document.querySelector(".studio-poster-viewport")?.dataset.workspaceZoom === "160");
  // Zoom applies its center-preserving scroll in an animation frame.
  // Establish the deliberate pan only once that gesture has settled.
  await detail.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await detail.locator(".studio-canvas-scroll").evaluate(el => {
    el.scrollLeft = 130;
    el.scrollTop = 220;
  });
  await detail.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const detailPosition = await detail.locator(".studio-canvas-scroll").evaluate(el => ({ left: el.scrollLeft, top: el.scrollTop }));
  if (!detailPosition.top) throw Error("Detail QA needs a pannable poster");
  await projectNav.getByRole("button", { name: "Tổng quan", exact: true }).click();
  const switchStage = detail.locator(".pf-masterplan-stage[data-overview-render-mode='raster']");
  await switchStage.waitFor({ state: "visible" });
  await detail.waitForFunction(() => document.querySelector(".pf-masterplan-stage")?.dataset.pfOverviewZoomReady === "1");
  const beforeOverview = await switchStage.evaluate(el => {
    const rect = el.getBoundingClientRect();
    el.dispatchEvent(new WheelEvent("wheel", {
      deltaY: -300, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2,
      bubbles: true, cancelable: true,
    }));
    return el.dataset.overviewGroup;
  });
  await detail.waitForFunction(() => Number(document.querySelector(".pf-masterplan-stage")?.style.getPropertyValue("--pf-overview-zoom")) > 1);
  const overviewZoom = await switchStage.evaluate(el => Number(el.style.getPropertyValue("--pf-overview-zoom")));
  await projectNav.getByRole("button", { name: "Chi tiết", exact: true }).click();
  await zoomField.waitFor({ state: "visible" });
  // Also catch a delayed auto-Fit, not merely the first rendered frame.
  await detail.waitForTimeout(350);
  const restoredDetail = await detail.locator(".studio-canvas-scroll").evaluate(el => ({ left: el.scrollLeft, top: el.scrollTop }));
  const restoredZoom = await zoomField.inputValue();
  if (restoredZoom !== "160" || Math.abs(restoredDetail.left - detailPosition.left) > 3 ||
      Math.abs(restoredDetail.top - detailPosition.top) > 3) throw Error("View switch reset the Detail zoom/pan: " +
        JSON.stringify({ expected: { zoom: "160", ...detailPosition }, actual: { zoom: restoredZoom, ...restoredDetail } }));
  await projectNav.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await switchStage.waitFor({ state: "visible" });
  await detail.waitForFunction(expected => {
    const el = document.querySelector(".pf-masterplan-stage");
    return el?.dataset.overviewGroup === expected.group
      && Math.abs(Number(el.style.getPropertyValue("--pf-overview-zoom")) - expected.zoom) < 0.01;
  }, { group: beforeOverview, zoom: overviewZoom });
  await projectNav.getByRole("button", { name: "Chi tiết", exact: true }).click();
  await detail.getByRole("button", { name: "Vừa khung", exact: true }).click();
  const handTool = detail.locator(".workspace-hand-toggle");
  await handTool.click();
  await detail.keyboard.press("Escape");
  if (await handTool.getAttribute("aria-pressed") !== "false") throw Error("Escape must exit the Detail hand tool");
  await handTool.click();
  await detail.getByRole("button", { name: "Vừa khung", exact: true }).click();
  if (await handTool.getAttribute("aria-pressed") !== "false") throw Error("Clicking outside must exit the Detail hand tool");
  const artworkSettings = await detail.evaluate(() => [
    "plotflow-unit-pin-layouts-v1",
    "plotflow-campaign-badges-by-unit-v2",
    "plotflow-policy-images-r2",
  ].map(key => [key, localStorage.getItem(key)]));
  for (const width of [390, 768, 1100]) {
    await detail.setViewportSize({ width, height: 844 });
    if (await detail.getByRole("button", { name: /Sửa bố cục/ }).count()) throw Error("Edit Layout must remain hidden");
    const pin = detail.locator(".stage-header .pin-scale-trigger");
    await pin.click();
    await poster.locator(".quick-pin-overlay[title]").waitFor();
    if (await detail.locator(".pin-place-hint").count()) throw Error("Pin placement must keep the toolbar compact");
    if (width === 768) {
      const houseImage = poster.locator(".poster-house img");
      await houseImage.scrollIntoViewIfNeeded();
      const houseBounds = await houseImage.boundingBox();
      // Keep the pin away from the house pixel sampled by the later export check.
      await detail.mouse.click(houseBounds.x + houseBounds.width / 4, houseBounds.y + houseBounds.height / 2);
      await detail.waitForFunction(() => Boolean(
        JSON.parse(localStorage.getItem("plotflow-unit-pin-layouts-v1") || "{}")["PFCO-TQ1-01"]
      ));
    } else {
      await detail.keyboard.press("Escape");
    }
    await poster.locator(".quick-pin-overlay[title]").waitFor({ state: "hidden" });
    await detail.locator(".stage-header .pin-size-trigger").click();
    await detail.locator(".pin-scale-menu [popover]:popover-open").waitFor();
    await detail.keyboard.press("Escape");
    await detail.locator(".pin-scale-menu [popover]:popover-open").waitFor({ state: "hidden" });
  }
  await detail.setViewportSize({ width: 1100, height: 720 });
  const campaign = detail.locator(".campaign-control-card");
  for (const button of await campaign.locator(".campaign-toggle-grid button").all()) {
    if (!(await button.getAttribute("class"))?.includes("active")) await button.click();
  }
  await campaign.locator(".campaign-gold-field select").selectOption("gold5");
  await campaign.getByRole("combobox", { name: "Cỡ các nhãn đang bật" }).selectOption("150");
  await poster.locator(".campaign-artwork-item").first().waitFor({ state: "attached" });
  const badgeHeights = await poster.locator(".campaign-artwork-item").evaluateAll(items => items.map(item => item.style.height));
  if (badgeHeights.length !== 3 || new Set(badgeHeights).size !== 1 || badgeHeights[0] !== "234px") {
    throw Error("One size selection must update all three visible campaign badges");
  }
  const policy = detail.getByRole("region", { name: "Chính sách bán hàng" });
  const scope = policy.getByRole("combobox", { name: "Chính sách cần chỉnh" });
  await scope.selectOption("GIAN_XAY");
  await policy.locator('input[type="file"]').setInputFiles({ name: "test-policy.png", mimeType: "image/png", buffer: houseFixture });
  await detail.waitForFunction(() => JSON.parse(localStorage.getItem("plotflow-policy-images-r2") || "{}").GIAN_XAY?.name === "test-policy.png");
  const shared = policy.getByRole("checkbox", { name: "Áp dụng cho cả 3 loại bàn giao" });
  await shared.check();
  await poster.locator(".plotflow-policy-image[src^='data:image/webp']").waitFor();
  await shared.uncheck();
  await poster.locator(".plotflow-policy-image").waitFor({ state: "detached" });
  await policy.getByText("Chưa tải ảnh chính sách", { exact: true }).waitFor();
  const savedPolicy = await detail.evaluate(() => JSON.parse(localStorage.getItem("plotflow-policy-images-r2")));
  if (savedPolicy.GIAN_XAY?.name !== "test-policy.png" || savedPolicy.ALL?.enabled !== false || savedPolicy.THO) {
    throw Error("Switching the shared policy must preserve each separate policy");
  }
  const jpgPolicy = await sharp({
    create: { width: 320, height: 2600, channels: 3, background: "#1a7557" },
  }).jpeg().toBuffer();
  await scope.selectOption("THO");
  await policy.locator('input[type="file"]').setInputFiles({ name: "policy.jpg", mimeType: "image/jpeg", buffer: jpgPolicy });
  await poster.locator(".plotflow-policy-image[src^='data:image/webp']").waitFor();
  await policy.locator("time").filter({ hasText: "Chính sách cập nhật" }).waitFor();
  const compactPolicy = poster.locator(".plotflow-policy-image");
  await detail.waitForFunction(() => {
    const img = document.querySelector(".component-stage .plotflow-policy-image");
    return img?.naturalHeight > 0 && img.naturalHeight <= 1600;
  });
  if (!(await compactPolicy.getAttribute("src")).startsWith("data:image/webp;")) {
    throw Error("Detail should keep a compact WebP policy preview");
  }

  if (await poster.getByText(/Chính sách cập nhật/).count()) {
    throw Error("The sales policy date must stay outside the artwork");
  }
  await policy.locator('input[type="file"]').setInputFiles({ name: "broken.webp", mimeType: "image/webp", buffer: Buffer.from("broken image") });
  await policy.getByRole("status").getByText(/Không đọc được ảnh/).waitFor();
  await poster.locator(".plotflow-policy-image[src^='data:image/webp']").waitFor();
  await scope.selectOption("HOAN_THIEN");
  await policy.locator('input[type="file"]').setInputFiles({ name: "finished-policy.png", mimeType: "image/png", buffer: houseFixture });
  await detail.waitForFunction(() => JSON.parse(localStorage.getItem("plotflow-policy-images-r2")).HOAN_THIEN?.name === "finished-policy.png");
  await scope.selectOption("THO");
  await policy.locator("summary").click();
  const [sizeControl, offsetControl] = await policy.getByRole("slider").all();
  await sizeControl.press("ArrowRight");
  await offsetControl.press("ArrowRight");
  const policyBeforeLayout = await detail.evaluate(() => JSON.parse(localStorage.getItem("plotflow-policy-images-r2")));
  await policy.getByRole("button", { name: "Áp dụng kích thước và vị trí cho tất cả" }).click();
  await policy.getByRole("status").getByText(/Đã áp dụng kích thước và vị trí/).waitFor();
  const policyAfterLayout = await detail.evaluate(() => JSON.parse(localStorage.getItem("plotflow-policy-images-r2")));
  if (policyBeforeLayout.THO.scale !== 101 || policyBeforeLayout.THO.offsetY !== 2) {
    throw Error("The policy geometry controls did not update");
  }
  for (const key of ["THO", "GIAN_XAY", "HOAN_THIEN"]) {
    if (policyAfterLayout[key]?.scale !== 101 || policyAfterLayout[key]?.offsetY !== 2
        || policyAfterLayout[key]?.dataUrl !== policyBeforeLayout[key]?.dataUrl
        || policyAfterLayout[key]?.updatedAt !== policyBeforeLayout[key]?.updatedAt) {
      throw Error("Applying the policy geometry must preserve each handover image and date");
    }
  }
  const reviewBar = detail.locator(".unit-review-shell");
  const reviewToggle = reviewBar.locator(".unit-review-collapse");
  const policyReset = policy.getByRole("button", { name: "Đặt lại vị trí" });
  for (const width of [1440, 1024, 390]) {
    await detail.setViewportSize({ width, height: width === 1440 ? 600 : 844 });
    if (width === 1024) {
      const panelToggle = detail.locator('.workspace-panel-toggle[aria-expanded="false"]');
      await panelToggle.click();
    }
    await policy.waitFor();
    if (!(await policyReset.isVisible())) await policy.locator("summary").click();
    for (const expanded of [false, true]) {
      if ((await reviewToggle.getAttribute("aria-expanded") === "true") !== expanded) await reviewToggle.click();
      await policyReset.click();
      await detail.waitForFunction(() => {
        const bar = document.querySelector(".unit-review-shell");
        const dock = bar.parentElement.querySelector(".design-assignment-dock");
        const panel = dock.getBoundingClientRect();
        const campaign = dock.querySelector(".campaign-control-card").getBoundingClientRect();
        const policy = dock.querySelector(".pf-policy-card").getBoundingClientRect();
        const stacked = campaign.bottom <= policy.top + 1 || policy.bottom <= campaign.top + 1;
        return bar.getBoundingClientRect().top >= panel.bottom - 1 && stacked && panel.width >= 200;
      }, null, { timeout: 4000 }).catch(async cause => {
        const bounds = await reviewBar.evaluate(bar => {
          const dock = bar.parentElement.querySelector(".design-assignment-dock");
          return [bar, dock, ...dock.querySelectorAll(".campaign-control-card, .pf-policy-card")]
            .map(element => element.getBoundingClientRect().toJSON());
        });
        throw Error(`The review bar or policy panel does not fit at ${width}px: ${JSON.stringify(bounds)}`, { cause });
      });
    }
    await reviewToggle.click();
  }
  // Restore the artwork before the dedicated PNG and ZIP export checks.
  await detail.evaluate(settings => {
    for (const [key, value] of settings) {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
    }
  }, artworkSettings);
  await detail.setViewportSize({ width: 1100, height: 720 });
  await detail.getByRole("button", { name: "Đổi căn làm việc" }).click();
  await group.selectOption("Xây thô");
  await setup.getByRole("button", { name: "Chọn cả nhóm" }).click();
  await detail.getByRole("button", { name: "Mở 2 căn", exact: true }).click();
  if (await workspaceRows.count() !== 2) throw Error("Workspace should contain the selected handover group only");
  const picker = detail.getByRole("region", { name: "Chọn căn để xem và xuất" });
  const noSelection = detail.getByRole("button", { name: "Xuất căn đã chọn", exact: true });
  if (await noSelection.isEnabled()) throw Error("An empty selection must not export the workspace");
  const open = picker.getByRole("button", { name: "Mở căn TQ1-02" });
  await open.click();
  if (await open.getAttribute("aria-current") !== "true") throw Error("Unit must open from the filtered list");
  await picker.getByRole("checkbox", { name: "TQ1-01" }).check();
  await detail.locator(".export-scale-picker button").first().click();
  await scope.selectOption("THO");
  await policy.locator('input[type="file"]').setInputFiles({ name: "export-policy.jpg", mimeType: "image/jpeg", buffer: jpgPolicy });
  await detail.waitForFunction(() => {
    const entry = JSON.parse(localStorage.getItem("plotflow-policy-images-r2") || "{}").THO;
    return entry?.name === "export-policy.jpg" && entry.originalId;
  });
  await detail.evaluate(originalBytes => {
    const readData = FileReader.prototype.readAsDataURL;
    window.policyOriginalReads = 0;
    FileReader.prototype.readAsDataURL = function(blob) {
      if (blob.type === "image/jpeg" && blob.size === originalBytes) window.policyOriginalReads++;
      return readData.call(this, blob);
    };
  }, jpgPolicy.length);
  const pngDownload = detail.waitForEvent("download", { timeout: 25000 });
  await detail.getByRole("button", { name: "Xuất PNG · TQ1-01 đã chọn" }).click();
  const png = await pngDownload;
  if (await detail.evaluate(() => window.policyOriginalReads) !== 1) {
    throw Error("Poster PNG must read the original policy image for export");
  }
  if (png.suggestedFilename() !== "TQ1-01.png") throw Error("Exported the displayed unit instead of the selected unit");
  const { readFile } = await import("node:fs/promises");
  const pngSignature = "89504e470d0a1a0a";
  const pngBytes = await readFile(await png.path());
  if (pngBytes.subarray(0, 8).toString("hex") !== pngSignature) throw Error("Expected a PNG");
  const { data: housePixel } = await sharp(pngBytes)
    .extract({ left: 540, top: 150, width: 1, height: 1 }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (!housePixel.equals(Buffer.from([houseColor.r, houseColor.g, houseColor.b]))) {
    throw Error("Expected the selected unit's fully loaded house image in its PNG");
  }
  await picker.getByRole("button", { name: "Chọn toàn bộ" }).click();
  const zipDownload = detail.waitForEvent("download", { timeout: 25000 });
  await detail.getByRole("button", { name: "Xuất ZIP · 2 căn" }).click();
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await readFile(await (await zipDownload).path()));
  if (Object.keys(zip.files).sort().join("|") !== "TQ1-01.png|TQ1-02.png") {
    throw Error("ZIP must contain exactly the selected group");
  }
  await detail.getByRole("button", { name: "Cập nhật từ Sheet" }).click();
  await detail.getByRole("button", { name: "Xuất ZIP · 2 căn" }).click({ trial: true });
  if (await workspaceRows.count() !== 2) throw Error("Refreshing the Sheet must preserve workspace scope");
  await picker.getByRole("button", { name: "Bỏ mọi lựa chọn" }).click();
  if (await noSelection.isEnabled()) throw Error("Clear selection must clear the export scope");
  await detail.getByRole("button", { name: "Đổi căn làm việc" }).click();
  await setup.getByRole("button", { name: "Chọn toàn bộ" }).click();
  await detail.getByRole("button", { name: "Mở 5 căn", exact: true }).click();
  if (await workspaceRows.count() !== 5) throw Error("Opening all Sheet rows must be explicit");
  results.sheetSelection = { viewport: "1100×720", rows: 5, initialWorkspaceRows: 0, firstWorkspaceRows: 1, groupRows: 2, png: png.suggestedFilename(), zip: Object.keys(zip.files) };
  await detail.getByRole("button", { name: "Mở căn AS83-32", exact: true }).click();
  const whiteLogo = poster.locator('.poster-logo img[src*="logo_white"]');
  await whiteLogo.waitFor({ state: "visible" });
  await poster.locator('.campaign-artwork-item img[src$="/hotdeal.png"]').waitFor({ state: "visible" });
  const earlyMoveInBadge = poster.locator('.campaign-artwork-item img[src$="/veosom.png"]');
  await earlyMoveInBadge.waitFor({ state: "visible" });
  await campaign.locator(".campaign-toggle-grid button").filter({ hasText: "Về ở sớm" }).click();
  await earlyMoveInBadge.waitFor({ state: "detached" });
  await campaign.getByRole("button", { name: "Dùng nhãn mặc định", exact: true }).click();
  await earlyMoveInBadge.waitFor({ state: "visible" });
  const easternHouse = poster.locator('img.house-image-ready[src*="/CH13_LK."]');
  await easternHouse.waitFor({ state: "visible" });
  await detail.waitForFunction(() => document.querySelector('img.house-image-ready[src*="/CH13_LK."]')?.naturalWidth > 0);
  await houseTrigger.click();
  const resetHouse = assetPicker.getByRole("button", { name: "Dùng lại mẫu tự động", exact: true });
  if (await resetHouse.count()) throw Error("An automatic house without an override should not offer reset");
  await assetPicker.getByText("HOUSE_CH53_LK", { exact: true }).click();
  await poster.locator('img.house-image-ready[src*="/CH53_LK."]').waitFor({ state: "visible" });
  await houseTrigger.click();
  await resetHouse.click();
  await assetPicker.waitFor({ state: "hidden" });
  await easternHouse.waitFor({ state: "visible" });
  await detail.reload();
  await easternHouse.waitFor({ state: "visible" });
  results.houseAutoReset = { unit: "AS83-32", automatic: "CH13_LK", manual: "CH53_LK", resetSurvivesReload: true };
  const firstAmenity = poster.locator('img[src*="vsp-little-hong-kong.webp"]');
  const secondAmenity = poster.locator('img[src*="vsp-global-village.webp"]');
  await firstAmenity.waitFor({ state: "visible" });
  await secondAmenity.waitFor({ state: "visible" });
  const secondAmenityTrigger = detail.getByRole("button", { name: /^Tiện ích 02/ });
  await secondAmenityTrigger.click();
  const resetAmenity = assetPicker.getByRole("button", { name: "Dùng lại tiện ích tự động", exact: true });
  if (await resetAmenity.count()) throw Error("Automatic second amenity should not offer reset");
  await assetPicker.getByText("AMENITY_VSP_FASHION_TOWN", { exact: true }).click();
  const manualAmenity = poster.locator('img[src*="vsp-fashion-town.webp"]');
  await manualAmenity.waitFor({ state: "visible" });
  await detail.reload();
  await manualAmenity.waitFor({ state: "visible" });
  await secondAmenityTrigger.click();
  await resetAmenity.click();
  await detail.reload();
  await secondAmenity.waitFor({ state: "visible" });
  await firstAmenity.waitFor({ state: "visible" });
  results.amenityAutoReset = { unit: "AS83-32", primary: "Little Hong Kong", secondary: "Global Village", resetSurvivesReload: true };

  // The same real unit code can be imported into two separate poster inventories.
  // AS83-32 has a verified planning floor count (4 floors) auto-resolved without a manual dropdown.
  const posterFloors = poster.locator(".spec-tab-row").filter({ hasText: "SỐ TẦNG" });
  await posterFloors.getByText("4", { exact: true }).waitFor();
  if (await poster.getByRole("combobox", { name: "Số tầng", exact: true }).count()) {
    throw Error("Auto-resolved planning floors should not render a manual dropdown");
  }
  const openLotMap = detail.locator(".plotflow-locator-simple__edit");
  try {
    await openLotMap.click();
  } catch (error) {
    const locatorStatus = await detail.locator(".plotflow-locator-simple__status").innerText().catch(() => "");
    throw new Error(`Could not open the lot map for AS83-32: ${locatorStatus}`, { cause: error });
  }
  const lotMap = detail.locator(".unified-floorplan-v2");
  const roadMode = lotMap.locator(".unified-road-width select");
  await roadMode.waitFor({ state: "visible" });
  await roadMode.selectOption("manual");
  const roadWidth = lotMap.locator(".unified-road-width input");
  const applyLotMap = lotMap.locator(".unified-save");
  try {
    await roadWidth.fill("0");
  } catch (error) {
    const activeSurface = await detail.locator(".component-stage").getAttribute("class");
    const editor = await lotMap.count();
    const emptyEditor = await detail.locator(".unified-floorplan-empty").innerText().catch(() => "");
    throw new Error(`Road width field unavailable in ${activeSurface} (editor: ${editor}). ${emptyEditor}`, { cause: error });
  }
  await applyLotMap.click();
  await lotMap.getByText("Nhập lộ giới bằng số mét lớn hơn 0.", { exact: true }).waitFor();
  await roadWidth.fill("18,5");
  await applyLotMap.click();
  await lotMap.waitFor({ state: "hidden" });

  const posterRoadWidth = poster.locator(".spec-tab-row").filter({ hasText: "LỘ GIỚI" });
  await posterRoadWidth.getByText("18.5M", { exact: true }).waitFor();
  const posterRoadMode = posterRoadWidth.locator(".spec-road-mode select");
  if (await posterRoadMode.inputValue() !== "manual") throw Error("Road width manual mode must be indicated on the poster");
  if (!(await posterRoadWidth.locator(".spec-road-mode").getAttribute("title"))) throw Error("Road width mode explanation must be available on hover");
  if (!(await posterRoadMode.locator("option[value=full]").isDisabled())) throw Error("Full mode must stay disabled for unverified frontage data");
  await detail.reload();
  await posterRoadWidth.getByText("18.5M", { exact: true }).waitFor();
  if (await posterRoadMode.inputValue() !== "manual") throw Error("Road width mode should survive reload");
  await context.route("https://docs.google.com/spreadsheets/d/plotflow-synthetic-qa/export?format=csv&gid=72", route => route.fulfill({
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Expose-Headers": "Content-Disposition",
      "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent("PlotFlow QA.xlsx - Kho độc quyền QA.csv"),
    },
    contentType: "text/csv; charset=utf-8",
    body: "MÃ CĂN,HÌNH THỨC BÀN GIAO,Giá thanh toán chuẩn,Giá thanh toán sớm,Giá thanh toán vay 70% 18T,Giá thanh toán vay 70% 24T\nAS83-32,Giãn xây,9123456789,8823456789,9223456789,9423456789",
  }));
  await detail.getByRole("button", { name: "Giỏ độc quyền", exact: true }).click();
  await detail.getByRole("button", { name: "Dùng file chung", exact: true }).click();
  await sheetTabPicker.selectOption({ label: "Kho độc quyền QA" });
  await connectSheet.click();
  await activeSheetTab.getByRole("link", { name: "Kho độc quyền QA", exact: true }).waitFor();
  await setup.getByRole("checkbox", { name: "AS83-32", exact: true }).check();
  await detail.getByRole("button", { name: "Mở 1 căn", exact: true }).click();
  await poster.getByText("9.123", { exact: true }).waitFor({ state: "visible" });
  await posterFloors.getByText("4", { exact: true }).waitFor();
  await posterRoadWidth.getByText("18.5M", { exact: true }).waitFor();
  await whiteLogo.waitFor({ state: "visible" });
  await poster.locator('.campaign-artwork-item img[src$="/hotdeal.png"]').waitFor({ state: "visible" });
  if (await earlyMoveInBadge.count()) throw Error("VOS in the common Sheet should not turn on the exclusive poster badge");
  await secondAmenityTrigger.click();
  await assetPicker.getByText("AMENITY_VSP_FASHION_TOWN", { exact: true }).click();
  await manualAmenity.waitFor({ state: "visible" });
  await detail.getByRole("button", { name: "Giỏ hàng chung", exact: true }).click();
  await secondAmenity.waitFor({ state: "visible" });
  if (await manualAmenity.count()) throw Error("Exclusive poster change leaked into common inventory");
  await detail.getByRole("button", { name: "Giỏ độc quyền", exact: true }).click();
  await manualAmenity.waitFor({ state: "visible" });
  await detail.getByRole("button", { name: "Giỏ hàng chung", exact: true }).click();
  await secondAmenity.waitFor({ state: "visible" });
  await activeSheetTab.getByRole("link", { name: "Kho chung QA", exact: true }).waitFor();
  await detail.reload();
  await activeSheetTab.getByRole("link", { name: "Kho chung QA", exact: true }).waitFor();
  results.sharedSheetTabs = { common: "41", exclusive: "72", retainedAfterReload: true };
  results.inventoryPosterIsolation = { unit: "AS83-32", common: "Global Village", exclusive: "Fashion Town" };
  // A pre-existing link still shows its exported tab name if Google cannot list the workbook.
  await detail.getByRole("button", { name: "Giỏ độc quyền", exact: true }).click();
  await activeSheetTab.getByRole("link", { name: "Kho độc quyền QA", exact: true }).waitFor();
  await detail.evaluate(() => {
    localStorage.removeItem("plotflow:vinhomes-saigon-park:sheet-tab-directory:v1");
    const key = Object.keys(localStorage).find(key => key.startsWith("plotflow-sales-source-v1:vinhomes-saigon-park-inventory-"));
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.sheet.tabName;
    localStorage.setItem(key, JSON.stringify(saved));
  });
  sheetTabListUnavailable = true;
  await detail.reload();
  await activeSheetTab.getByRole("link", { name: "Kho độc quyền QA", exact: true }).waitFor();
  await detail.getByRole("button", { name: "Chọn tab Google Sheet", exact: true }).click();
  await detail.getByText(/Đang hiện các tab đã dùng/).waitFor();
  await sheetTabPicker.getByRole("option", { name: "Kho độc quyền QA", exact: true }).waitFor({ state: "attached" });
  await sheetTabPicker.getByRole("option", { name: "Kho chung QA", exact: true }).waitFor({ state: "attached" });
  await detail.getByRole("button", { name: "Giỏ hàng chung", exact: true }).click();
  results.legacySheetTabName = { fromExport: true, availableWithFailedTabList: true };



  await detail.getByRole("button", { name: "Tổng quan", exact: true }).click();
  const handoverTabs = detail.getByRole("navigation", { name: "Tiêu chuẩn bàn giao" });
  await handoverTabs.getByRole("button", { name: "Hoàn thiện 1 căn", exact: true }).click();
  const artworkCoverage = detail.locator(".pf-overview-coverage").getByRole("status");
  await artworkCoverage.getByText("Kiểm tra bản vẽ", { exact: true }).waitFor();
  const metrics = artworkCoverage.locator(".pf-overview-coverage-metric");
  if (await metrics.locator("dt").allTextContents().then(labels => labels.join("|")) !== "Thẻ|Vùng tô|Dây nối" ||
      await metrics.first().locator("dd").textContent() !== "1/1") {
    throw Error("Overview coverage must display separate counters for cards, highlights, and connectors");
  }
  const auditUnit = detail.locator(".pf-overview-layer-panel .pf-layer-unit").filter({ hasText: "TQ1-03" });
  await auditUnit.waitFor({ state: "attached" });
  const auditToggle = auditUnit.locator("[data-layer-toggle]");
  if (await auditToggle.locator("span").textContent() !== literalUnitCode ||
      !(await auditToggle.getAttribute("title"))?.endsWith(literalUnitCode) ||
      await auditUnit.locator("[data-unit-badge]").getAttribute("data-unit-badge") !== literalUnitCode) {
    throw Error("Overview must keep a Sheet unit code literal in audit text and attributes");
  }
  const overviewArtwork = detail.locator(".pf-live-overview-callouts:not(.pf-callouts-leaving) .pf-live-sales-callout").filter({ hasText: "TQ1-03" });
  // The lot source is strictly an editor-side audit control, not a card child.
  const sourceBadge = auditUnit.locator(".pf-lot-source-badge");
  await sourceBadge.waitFor({ state: "visible" });
  const validSource = /^(auto|manual|missing|waiting|pending)$/;
  if (!validSource.test(await sourceBadge.getAttribute("data-source") || "") ||
      !(await sourceBadge.getAttribute("aria-label"))) {
    throw Error("Overview lot source badge must expose a readable, valid editor status");
  }
  if (await overviewArtwork.locator(".pf-lot-shape-source,.pf-lot-source-badge").count() !== 0 ||
      await detail.locator(".pf-masterplan-stage .pf-lot-source-badge").count() !== 0) {
    throw Error("Lot source status must not occupy artwork or export space");
  }
  const vietnameseOverviewArtwork = await overviewArtwork.innerText();
  await detail.getByRole("button", { name: "English", exact: true }).click();
  if (!vietnameseOverviewArtwork.includes("5.123 tỷ") ||
      !vietnameseOverviewArtwork.includes("DIỆN TÍCH ĐẤT") ||
      await overviewArtwork.innerText() !== vietnameseOverviewArtwork) {
    throw Error("Overview artwork must keep Vietnamese labels and tỷ in both languages");
  }
  results.lotSourceBadge = { visible: true, outsideArtwork: true, artworkLanguageUnchanged: true };
  // Exercise a real pointer drag on the canvas, not an injected geometry event.
  await detail.getByRole("button",{name:"Tiếng Việt",exact:true}).click();
  await handoverTabs.getByRole("button",{name:/^Giãn xây/}).click();
  const drawAudit = detail.locator('.pf-overview-layer-panel .pf-layer-unit[data-unit-code="AS83-32"]');
  await drawAudit.locator("[data-layer-toggle]").click();
  const before = await detail.locator('.pf-pen-shape[data-unit-code="AS83-32"]').evaluateAll(ps=>ps.map(p=>p.dataset.penShapeId));
  await detail.locator(".pf-pen-preset-select").selectOption("pentagon");
  // Points below are percentages of the *current* raster viewport. Keep the
  // same coordinate frame for exact undo/redo comparisons even if the
  // handover toolbar wraps while the gesture runs. Resize is tested below.
  await detail.locator(".pf-masterplan-stage").evaluate(async stage=>{
    await document.fonts.ready;
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    await frame();
    const rect=stage.getBoundingClientRect();
    for(const axis of ["width","height"]){
      if(!rect[axis])throw Error("Missing raster viewport: "+axis);
      for(const prefix of ["","min-","max-"])stage.style.setProperty(prefix+axis,rect[axis]+"px","important");
    }
    await frame();
    await frame();
  });
  const drawPoint = await detail.evaluate(()=>{
    const stage=document.querySelector(".pf-masterplan-stage");
    if(stage?.dataset.pfActiveAnchor!=="AS83-32") throw Error("Selected lot lost before drawing");
    const r=stage.getBoundingClientRect();
    for(const fx of [.48,.55,.38,.62])for(const fy of [.42,.35,.56,.65]){
      const x=Math.round(r.left+r.width*fx),y=Math.round(r.top+r.height*fy);
      if(x<0||y<0||x+46>=innerWidth||y+36>=innerHeight)continue;
      const hit=document.elementFromPoint(x,y);
      if(hit && stage.contains(hit) && !hit.closest(".pf-live-sales-callout,.pf-live-map-anchor,.pf-pen-screen-anchor-layer,.pf-pen-shape,.pf-overview-guide-line,.pf-overview-control-rail"))return {x,y};
    }
    throw Error("No reachable map point for manual shape QA");
  });
  detail.once("dialog",dialog=>dialog.accept());
  await detail.mouse.move(drawPoint.x,drawPoint.y);
  await detail.mouse.down();
  await detail.mouse.move(drawPoint.x+46,drawPoint.y+36,{steps:6});
  await detail.mouse.up();
  await detail.waitForFunction(()=>{
    const shapes=[...document.querySelectorAll('.pf-pen-shape[data-unit-code="AS83-32"]')];
    return shapes.some(p=>p.dataset.highlightSource==="manual"&&p.getAttribute("points")?.trim().split(/\s+/).length===5);
  },null,{timeout:10000});
  if(before.length===1 && await detail.locator('.pf-pen-shape[data-unit-code="AS83-32"]').count()!==1) throw Error("Preset must replace existing selected lot rather than duplicate it");
  if(before.length===1 && await detail.locator('.pf-pen-shape[data-unit-code="AS83-32"]').getAttribute("data-pen-shape-id")!==before[0]) throw Error("Preset replacement must preserve highlight identity");
    const drawnShape=detail.locator('.pf-pen-shape[data-unit-code="AS83-32"]');
  const drawnId=await drawnShape.getAttribute("data-pen-shape-id");
  const drawnPoints=await drawnShape.getAttribute("points");
  const readFrame=()=>detail.locator(".pf-masterplan-stage").evaluate(s=>[s.clientWidth,s.clientHeight].join("x"));
  const drawnFrame=await readFrame();
  if(!await detail.locator(".pf-auto-reset-tool").isVisible()||!await detail.locator(".pf-auto-reset-tool").isEnabled()) throw Error("Reset to Auto Shape must be accessible from toolbar after manual drawing");
  const aligned=await detail.evaluate(()=>{
    const stage=document.querySelector(".pf-masterplan-stage"),layer=stage.querySelector(".pf-overview-pen-layer");
    const css=getComputedStyle(layer);
    return Math.abs(parseFloat(css.width)-stage.clientWidth)<0.01&&Math.abs(parseFloat(css.height)-stage.clientHeight)<0.01;
  });
  if(!aligned) throw Error("Highlight canvas must use the raster client frame");
  // A real vertex drag must disable Reset only while the pointer is down, and re-enable it immediately on release.
  const vertex = await detail.evaluate(() => {
    for (const handle of document.querySelectorAll('.pf-pen-edit-anchor')) {
      const r = handle.getBoundingClientRect(), x = r.x+r.width/2, y = r.y+r.height/2;
      if (x > 25 && y > 25 && x < innerWidth-25 && y < innerHeight-25 && document.elementFromPoint(x,y) === handle) return {x,y};
    }
    return null;
  });
  if (!vertex) throw Error('No visible editable vertex for Reset-state regression');
  await detail.mouse.move(vertex.x,vertex.y);
  await detail.mouse.down();
  if (await detail.locator('.pf-auto-reset-tool').isEnabled()) throw Error('Reset must be disabled during vertex drag');
  await detail.mouse.move(vertex.x+12,vertex.y-12,{steps:4});
  await detail.mouse.up();
  if (!await detail.locator('.pf-auto-reset-tool').isEnabled()) throw Error('Reset must re-enable immediately after vertex drag');
  if (await drawnShape.getAttribute('points') === drawnPoints) throw Error('Vertex drag did not change polygon');
  await detail.locator('.pf-masterplan-stage').evaluate(stage=>stage.focus({preventScroll:true}));
  await detail.keyboard.press('Control+z');
  await detail.waitForFunction(points=>document.querySelector('.pf-pen-shape[data-unit-code="AS83-32"]')?.getAttribute('points')===points,drawnPoints,{timeout:10000});
  await detail.locator(".pf-masterplan-stage").evaluate(stage=>stage.focus({preventScroll:true}));
  await detail.keyboard.press("Control+z");
  await detail.waitForFunction(points=>!Array.from(document.querySelectorAll('.pf-pen-shape[data-unit-code="AS83-32"]')).some(p=>p.getAttribute("points")===points),drawnPoints,{timeout:10000});
  await detail.keyboard.press("Control+Shift+z");
  try {
  await detail.waitForFunction(({id,points})=>Array.from(document.querySelectorAll('.pf-pen-shape[data-unit-code="AS83-32"]')).some(p=>p.dataset.penShapeId===id&&p.getAttribute("points")===points),{id:drawnId,points:drawnPoints},{timeout:10000});
  } catch(error) {
    console.error("Redo diagnostic",JSON.stringify(await detail.evaluate(({id,points})=>({expected:{id,points},actual:Array.from(document.querySelectorAll('.pf-pen-shape[data-unit-code="AS83-32"]')).map(p=>({id:p.dataset.penShapeId,points:p.getAttribute('points')})),historyOwner:document.querySelector('.pf-masterplan-stage')?.dataset.pfHistoryOwner,activeElement:document.activeElement?.tagName,stageSize:[document.querySelector('.pf-masterplan-stage')?.clientWidth,document.querySelector('.pf-masterplan-stage')?.clientHeight]}),{id:drawnId,points:drawnPoints})));
    throw error;
  }
  if(await readFrame()!==drawnFrame)throw Error("Raster frame changed during exact history comparison");
  // Force Linux/Chromium to reproduce the fractional viewport found on live staging.
  await detail.locator(".pf-masterplan-stage").evaluate(stage => {
    const width = stage.clientWidth - .25, height = stage.clientHeight - .25;
    for (const prop of ['width','min-width','max-width']) stage.style.setProperty(prop,`${width}px`,'important');
    for (const prop of ['height','min-height','max-height']) stage.style.setProperty(prop,`${height}px`,'important');
  });
  try {
    await detail.waitForFunction(() => {
      const stage = document.querySelector('.pf-masterplan-stage'), layer=stage.querySelector('.pf-overview-pen-layer');
      const rect=stage.getBoundingClientRect(), css=getComputedStyle(layer);
      return Math.abs(rect.width-stage.clientWidth)>.2 && Math.abs(rect.height-stage.clientHeight)>.2 &&
        css.maxWidth==='none' && css.maxHeight==='none' &&
        Math.abs(parseFloat(css.width)-stage.clientWidth)<.01 && Math.abs(parseFloat(css.height)-stage.clientHeight)<.01;
    },null,{timeout:10000});
  } catch(error) {
    console.error('Fractional viewport diagnostic',await detail.evaluate(()=>{
      const stage=document.querySelector('.pf-masterplan-stage'),layer=stage?.querySelector('.pf-overview-pen-layer');
      if(!stage||!layer)return {stage:!!stage,layer:!!layer};
      const rect=stage.getBoundingClientRect(),css=getComputedStyle(layer);
      return {rect:[rect.width,rect.height],client:[stage.clientWidth,stage.clientHeight],layer:[css.width,css.height],max:[css.maxWidth,css.maxHeight],inline:[layer.style.width,layer.style.height]};
    }));
    throw error;
  }
  const deepZoomFrame=await detail.evaluate(() => {
    const stage=document.querySelector('.pf-masterplan-stage'), layer=stage.querySelector('.pf-overview-pen-layer');
    const matrix=layer.getScreenCTM(), camera=new DOMMatrixReadOnly(getComputedStyle(layer).transform);
    const errorX=Math.abs(matrix.a/camera.a-stage.clientWidth/100)*100*54;
    const errorY=Math.abs(matrix.d/camera.d-stage.clientHeight/100)*100*54;
    return {errorX,errorY,stageWidth:stage.clientWidth,actualWidth:stage.getBoundingClientRect().width};
  });
  if (deepZoomFrame.errorX>.1 || deepZoomFrame.errorY>.1) throw Error('Highlight SVG diverges from raster coordinate frame at 5400%: '+JSON.stringify(deepZoomFrame));
  results.highlightHistory={undo:true,redo:true,resetInToolbar:true,vertexResetState:true,alignedRasterFrame:true,deepZoomFrame};
results.highlightPresetDrag={lot:"AS83-32",vertices:5,source:"manual",linkedToSelectedLot:true};
  await detail.close();
  console.log("Masterplan header QA passed: "+results.headerOverlay.length+" live DOM alignment checks");
  console.log("Project isolation QA passed: "+results.projectIsolation.length+" foreign-view checks");
  await context.close();
  console.log(`Browser smoke passed: ${results.routes.length} route visits; ${results.memory.length} memory samples`);
} catch (error) {
  results.error = String(error.stack || error).slice(0, 2000);
  console.error(results.error);
  process.exitCode = 1;
} finally {
  await mkdir(outputDir, { recursive: true });
  await writeFile(resolve(outputDir, "browser-smoke-memory.json"), JSON.stringify(results, null, 2));
  await browser?.close().catch(() => {});
  if (server) { server.kill("SIGTERM"); }
}

