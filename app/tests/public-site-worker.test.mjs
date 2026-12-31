import test from "node:test";
import assert from "node:assert/strict";
import worker from "../workers/staging.mjs";

const origin = "https://plotflow-ui-staging.phongtran7076.workers.dev";
const env = {
  ASSETS: { fetch: request => new Response(new URL(request.url).pathname) },
  STATE_API: { fetch: () => new Response(null, { status: 401 }) },
};

test("staging routes Product, Pricing and access notices to the public bundle", async () => {
  for (const path of ["/", "/pricing", "/pricing/", "/access-denied", "/session-expired", "/du-an/vinhomes-saigon-park/detail"]) {
    const response = await worker.fetch(new Request(origin + path), env);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), "/site/index.html");
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("retired login paths redirect home and workspace authorization stays on the existing service", async () => {
  for (const path of ["/login", "/login/", "/login.html"]) {
    const response = await worker.fetch(new Request(origin + path + "?return=https://example.test"), env);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), origin + "/");
  }
  assert.equal((await worker.fetch(new Request(origin + "/v1/projects/vinhomes-saigon-park/state"), env)).status, 401);
});
