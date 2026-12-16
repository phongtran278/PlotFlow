import test from "node:test";
import assert from "node:assert/strict";
import { resolveFeatureFlags, parseFeatureFlags, featureFlagsResponse, connectorEditorAvailable, readFeatureFlags, releaseMetadataResponse } from "../src/product/featureFlags.js";

test("safe environment defaults retain staging behavior", () => {
  assert.equal(resolveFeatureFlags("staging").connectorEditor, true);
  assert.equal(resolveFeatureFlags("production").connectorEditor, false);
  assert.equal(resolveFeatureFlags("production", {PLOTFLOW_FEATURE_CONNECTOR_EDITOR:"true"}).connectorEditor, true);
  assert.equal(resolveFeatureFlags("staging", {PLOTFLOW_FEATURE_CONNECTOR_EDITOR:"0"}).connectorEditor, false);
  assert.equal(resolveFeatureFlags("production", {PLOTFLOW_FEATURE_CONNECTOR_EDITOR:"invalid"}).connectorEditor, false);
});
test("only declared booleans are exposed or parsed", async () => {
  const defaults = {connectorEditor:false,dailyInsight:false};
  assert.deepEqual(parseFeatureFlags({connectorEditor:"true", admin:true}, defaults), defaults);
  const response = featureFlagsResponse(new Request("https://test.example/site/feature-flags.json"), "production", {PLOTFLOW_FEATURE_CONNECTOR_EDITOR:"1", SECRET:"private"});
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.deepEqual(await response.json(), {connectorEditor:true,dailyInsight:false});
  assert.equal(featureFlagsResponse(new Request("https://test.example/site/feature-flags.json",{method:"POST"}), "staging", {}).status,405);
});
test("toggle off does not strand manual or locked connectors", () => {
  const flags = {connectorEditor:false};
  assert.equal(connectorEditorAvailable(flags,{}),false);
  assert.equal(connectorEditorAvailable(flags,{X:{mode:"manual",locked:true}}),true);
  assert.equal(connectorEditorAvailable(flags,{X:{mode:"straight"}}),false);
});
test("invalid response, SPA fallback and network failure use embedded defaults", async () => {
  const defaults = {connectorEditor:false,dailyInsight:false};
  assert.deepEqual(await readFeatureFlags(async () => new Response('{"connectorEditor":true}',{headers:{"content-type":"application/json"}}),defaults),{connectorEditor:true,dailyInsight:false});
  assert.deepEqual(await readFeatureFlags(async () => new Response("<html>"),defaults),defaults);
  assert.deepEqual(await readFeatureFlags(async () => {throw Error("offline")},defaults),defaults);
});
test("release marker is read-only and rejects accidental HTML", async () => {
  const request = new Request("https://test.example/site/plotflow-release.json");
  assert.equal((await releaseMetadataResponse(request,{fetch:async()=>new Response("<html>")})).status,404);
  const response = await releaseMetadataResponse(request,{fetch:async()=>new Response('{"commit":"abcd"}',{headers:{"content-type":"application/json"}})});
  assert.equal(response.headers.get("cache-control"),"no-store");
  assert.deepEqual(await response.json(),{commit:"abcd"});
});

test("Daily Insight is opt-in in production, on in staging and independently reversible", () => {
  assert.equal(resolveFeatureFlags("production").dailyInsight, false);
  assert.equal(resolveFeatureFlags("staging").dailyInsight, true);
  assert.equal(resolveFeatureFlags("staging", {PLOTFLOW_FEATURE_DAILY_INSIGHT:"0"}).dailyInsight, false);
  assert.equal(resolveFeatureFlags("production", {PLOTFLOW_FEATURE_DAILY_INSIGHT:"1"}).dailyInsight, true);
  assert.equal(parseFeatureFlags({dailyInsight:"false"}, {connectorEditor:true,dailyInsight:true}).dailyInsight,true);
  assert.equal(parseFeatureFlags({dailyInsight:false}, {connectorEditor:true,dailyInsight:true}).dailyInsight,false);
});
