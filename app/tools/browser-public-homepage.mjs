import assert from "node:assert/strict";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href);
const dist = resolve("dist");
const mime = { ".html":"text/html; charset=utf-8", ".js":"text/javascript", ".css":"text/css", ".svg":"image/svg+xml", ".json":"application/json", ".png":"image/png", ".jpg":"image/jpeg", ".webp":"image/webp", ".woff2":"font/woff2" };
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  if (path === "/site/session") { res.writeHead(401); return res.end(); }
  const file = resolve(dist, "." + (path === "/" || path === "/pricing" || path === "/du-an" ? "/site/index.html" : path));
  if (!file.startsWith(dist + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(file);
    res.writeHead(200, {"content-type":mime[extname(file)] || "application/octet-stream", "X-Content-Type-Options":"nosniff"});
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({headless:true});
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("response", r => { if (r.url().startsWith(base + "/site/assets/") && r.status() >= 400) errors.push(r.status() + " " + r.url()); });
  await page.route("**/*", route => route.request().url().startsWith(base + "/") ? route.continue() : route.abort());
  await page.goto(base + "/", {waitUntil:"domcontentloaded"});
  try {
    await page.locator(".pf-home .pf-home-hero-title").waitFor({state:"visible",timeout:20000});
  } catch (e) {
    throw new Error("Built site did not mount: " + errors.join("; ") + "\n" + (await page.locator("body").innerText()).slice(0,500), {cause:e});
  }
  assert.equal(await page.locator("#pf-site-fallback, #pf-site-error").count(), 0);
  assert.deepEqual(errors, []);
  const noScript = await browser.newContext({javaScriptEnabled:false});
  const fallback = await noScript.newPage();
  await fallback.goto(base + "/");
  assert.equal(await fallback.locator("#pf-site-fallback a").getAttribute("href"), "/projects");
  await noScript.close();
  console.log("Built staging homepage mounted; no browser or bundle errors; fallback workspace link verified.");
} finally {
  await browser?.close();
  await new Promise(r => server.close(r));
}
