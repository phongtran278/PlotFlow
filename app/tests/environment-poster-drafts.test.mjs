import test from "node:test";
import assert from "node:assert/strict";
import { createDesignDraft } from "../src/project/DesignDraft.js";
test("production poster save hotfix keeps unsaved edits to other units", () => {
  const key = "plotflow-design-assignments-r1";
  const base = JSON.stringify({A:{floor:2},B:{floor:2}});
  const draft = createDesignDraft().posters;
  assert.equal(draft.handles(key),true);
  draft.set(key,base,JSON.stringify({A:{floor:3},B:{floor:4}}));
  const batch = draft.capture("A");
  const save = draft.prepare({[key]:base},batch);
  assert.deepEqual(JSON.parse(save[key]),{A:{floor:3},B:{floor:2}});
  draft.confirm(batch);
  assert.equal(draft.dirty("A"),false);
  assert.equal(draft.dirty("B"),true);
  assert.deepEqual(JSON.parse(draft.read(key,save[key])),{A:{floor:3},B:{floor:4}});
});
test("retry rebases chosen unit and retains other confirmed remote records", () => {
  const key = "plotflow-design-assignments-r1";
  const draft = createDesignDraft().posters;
  const base = JSON.stringify({A:1,B:2});
  draft.set(key,base,JSON.stringify({A:3,B:2}));
  const batch = draft.capture("A");
  assert.deepEqual(JSON.parse(draft.prepare({[key]:JSON.stringify({A:1,B:4,C:5})},batch)[key]),{A:3,B:4,C:5});
});
