import test from "node:test";
import assert from "node:assert/strict";
import { createDesignDraft } from "../src/project/DesignDraft.js";
import { isDesignStorageKey } from "../../services/state-api/src/design-storage.js";

const key = "plotflow-lot-overlays-r1-v9";

test("trial edits stay separate from the confirmed values until acknowledged", () => {
  const confirmed = { [key]: "old" };
  const draft = createDesignDraft();
  draft.set(key, confirmed[key], "new");
  assert.equal(draft.read(key, confirmed[key]), "new");
  assert.equal(confirmed[key], "old");
  const batch = draft.capture();
  assert.deepEqual(draft.plan(confirmed, batch).changes, { [key]: "new" });
  draft.set(key, confirmed[key], "newer");
  draft.confirm(batch);
  assert.deepEqual(draft.plan({ [key]: "new" }, draft.capture()).changes, { [key]: "newer" });
  draft.clear();
  assert.equal(draft.read(key, confirmed[key]), "old");
});

test("a changed remote version blocks publication without clearing the draft", () => {
  const draft = createDesignDraft();
  draft.set(key, "old", "new");
  assert.equal(draft.plan({ [key]: "someone else's edit" }, draft.capture()).conflicts.length, 1);
  assert.equal(draft.read(key, "someone else's edit"), "new");
});

test("sales sources are outside the design publication boundary", () => {
  const project = "vinhomes-saigon-park";
  assert.equal(isDesignStorageKey(project, key), true);
  assert.equal(isDesignStorageKey(project, "phongflow-overview-card-layout-v2:connector-routes"), true);
  assert.equal(isDesignStorageKey(project, `plotflow:${project}:overview-highlight-shapes:v1`), true);
  assert.equal(isDesignStorageKey(project, `plotflow:${project}:sales-source:v1`), false);
  assert.equal(isDesignStorageKey(project, "plotflow-artwork-workflow-v1"), false);
});

