import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href);
const root = resolve("dist/site");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml" };
const server = createServer(async (request, response) => {
  const pathname = new URL(request.url, "http://127.0.0.1").pathname;
  const path = pathname === "/" ? resolve(root, "index.html") : resolve(root, pathname.replace(/^\/site\//, ""));
  if (!path.startsWith(root + sep)) return response.writeHead(404).end();
  try {
    const bytes = await readFile(path);
    response.writeHead(200, { "Content-Type": types[extname(path)] || "application/octet-stream" }).end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});

await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let browser;
try {
  browser = await chromium.launch();
  const url = `http://127.0.0.1:${server.address().port}`;
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion: "reduce" });
    await page.route("**/*", route => route.request().url().startsWith(url + "/") ? route.continue() : route.abort());
    await page.goto(url);
    const stage = page.locator(".pf-home-story-stage");
    await stage.waitFor();
    await page.waitForFunction(() => document.querySelector(".pf-home-story-map")?.naturalWidth > 0);
    assert.equal(await stage.getAttribute("data-phase"), "0");
    for (const [label, phase] of [["Open Detail", "1"], ["Export poster", "2"], ["Locate a lot", "0"]]) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await page.waitForFunction(value => document.querySelector(".pf-home-story-stage")?.dataset.phase === value, phase);
      assert.equal(await page.getByRole("button", { name: label, exact: true }).getAttribute("aria-current"), "step");
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true);
    assert.equal(await page.getByRole("button", { name: "Sign in", exact: true }).first().isVisible(), true);
    await page.close();
  }
  console.log("Staging homepage workflow passed at 1440px and 390px");
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
