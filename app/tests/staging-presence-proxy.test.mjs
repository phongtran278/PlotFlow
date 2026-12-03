import assert from "node:assert/strict";
import { test } from "node:test";
import staging from "../workers/staging.mjs";

test("staging forwards unit presence and state to the authenticated State API only", async () => {
  const stage = "https://plotflow-ui-staging.phongtran7076.workers.dev";
  const project = "/v1/projects/vinhomes-saigon-park";
  const path = `${project}/units/TL6-23/presence`;
  const env = {
    STATE_API: { fetch: request => new Response(request.headers.get("X-PlotFlow-Visit"), { status: 202 }) },
    ASSETS: { fetch: () => new Response("static") },
  };
  const request = new Request(stage + path, { method: "POST", headers: { "X-PlotFlow-Visit": "visit" } });
  assert.equal(await (await staging.fetch(request, env)).text(), "visit");
  assert.equal((await staging.fetch(new Request(`${stage}${project}/state`), env)).status, 202);
  for (const url of [
    stage + path + "/other",
    path.replace(project, "/v1/projects/other-project"),
    "https://preview.example" + path,
  ]) {
    assert.equal((await staging.fetch(new Request(new URL(url, stage)), env)).status, 404);
  }
  assert.equal(await (await staging.fetch(new Request(stage), env)).text(), "static");
});
