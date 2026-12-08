import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath, pathToFileURL } from "node:url";

const configuredModule = process.env.PLOTFLOW_PLAYWRIGHT_MODULE;
const { chromium } = await import(configuredModule ? pathToFileURL(configuredModule).href : "playwright");
const vite = fileURLToPath(new URL("../node_modules/vite/bin/vite.js", import.meta.url));
const app = fileURLToPath(new URL("../", import.meta.url));
const origin = "http://127.0.0.1:4191";
const projectId = "vinhomes-green-paradise";
const vspId = "vinhomes-saigon-park";
const previewPath = "/project-preview.html?project=";
const legacyKey = `plotflow:${vspId}:inventory-preview:v1`;
const oldPreviewKey = `plotflow:${projectId}:inventory-preview:v1`;
const zones = [["vinh-ngoc", "Vịnh Ngọc"], ["vinh-tien", "Vịnh Tiên"]];
const inventories = [["private", "Riêng"], ["common", "Chung"], ["vip", "VIP"]];

const server = spawn(process.execPath, [vite, "preview", "--config", "vite.project-preview.config.js",
  "--host", "127.0.0.1", "--port", "4191", "--strictPort"], { cwd: app, stdio: "inherit" });
let browser;

try {
  for (let retry = 0; retry < 40; retry += 1) {
    if (server.exitCode !== null) throw new Error("Preview server exited");
    const ready = await fetch(origin + previewPath + projectId, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (ready?.ok) break;
    if (retry === 39) throw new Error("Preview server failed to start");
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({
    executablePath: process.env.PLOTFLOW_CHROMIUM_PATH || undefined,
    args: ["--disable-dev-shm-usage"],
  });
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, serviceWorkers: "block" });
    page.setDefaultTimeout(8000);
    const errors = [];
    const apiRequests = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith("/v1/")) apiRequests.push(url.href);
      return url.origin === origin ? route.continue() : route.abort();
    });
    await page.goto(origin + previewPath + projectId);
    await page.evaluate(({ legacyKey, oldPreviewKey }) => {
      localStorage.setItem(legacyKey, "saigon-park-sentinel");
      localStorage.setItem(oldPreviewKey, JSON.stringify({ projectId: "vinhomes-green-paradise", units: [{ unitCode: "UNSCOPED" }] }));
    }, { legacyKey, oldPreviewKey });
    await page.reload();
    await page.locator(".pf-shell-nav").waitFor();
    await page.locator(".pf-guest-overview-preview").waitFor();
    assert.equal(await page.getByText("UNSCOPED").count(), 0);
    await page.getByRole("button", { name: "Detail", exact: true }).click();
    await page.locator(".plotflow-shell .unit-sidebar").waitFor();
    await page.locator(".component-stage .pf-empty-detail").waitFor();
    const upload = (zone, inventory, price, area) => page.getByLabel("Chọn CSV").setInputFiles({
      name: "synthetic.csv", mimeType: "text/csv",
      buffer: Buffer.from("projectId,zoneId,inventoryId,unitCode,landArea,priceStandard,policyReference\n"
        + `${projectId},${zone},${inventory},001,${area},${price},Policy-${zone}-${inventory}`),
    });
    for (const [zoneIndex, [zone]] of zones.entries()) {
      await page.locator(".pf-preview-zone").selectOption(zone);
      for (const [index, [inventory, label]] of inventories.entries()) {
        await page.getByRole("button", { name: label, exact: true }).click();
        assert.equal(await page.getByRole("button", { name: /^001(?: |$)/ }).count(), 0);
        await upload(zone, inventory, 100 + 100 * zoneIndex + index, 80 + zoneIndex);
        await page.getByRole("status").getByText(`Đã nạp 1 căn vào Giỏ ${label}.`).waitFor();
        await page.getByRole("button", { name: /^001(?: |$)/ }).click();
        await page.getByRole("heading", { name: "001", exact: true }).waitFor();
        await page.getByText(`Policy-${zone}-${inventory}`, { exact: true }).waitFor();
        assert.equal(await page.getByText(`${100 + 100 * zoneIndex + index} VND`, { exact: true }).count(), 2);
      }
    }

    await upload("vinh-ngoc", "vip", 999, 100);
    await page.getByRole("alert").getByText(/CSV phải thuộc Vịnh Tiên/).waitFor();
    assert.equal(await page.getByText("999 VND").count(), 0);

    await page.reload();
    await page.getByText("202 VND", { exact: true }).waitFor();
    assert.equal(await page.locator(".pf-preview-zone").inputValue(), "vinh-tien");
    await page.locator(".pf-preview-zone").selectOption("vinh-ngoc");
    await page.getByText("100 VND", { exact: true }).waitFor();
    await page.getByRole("button", { name: "VIP", exact: true }).click();
    await page.getByText("102 VND", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Xóa dữ liệu giỏ này" }).click();
    await page.getByRole("status").getByText("Đã xóa các căn khỏi giỏ này.").waitFor();
    await page.locator(".pf-preview-zone").selectOption("vinh-tien");
    await page.getByRole("button", { name: "VIP", exact: true }).click();
    await page.getByText("202 VND", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page.locator(".pf-overview").getByText("Vịnh Tiên · Giỏ VIP", { exact: true }).waitFor();
    await page.reload();
    await page.locator(".pf-guest-overview-preview").waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.equal(await page.evaluate(key => localStorage.getItem(key), legacyKey), "saigon-park-sentinel");
    await page.goto(origin + previewPath + vspId);
    await page.getByText("Dự án này chưa có preview giỏ hàng.").waitFor();
    assert.deepEqual(apiRequests, []);
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: six inventories, scoped import, pricing, reload, clear, no State API or VSP mutation`);
    await page.close();
  }
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
