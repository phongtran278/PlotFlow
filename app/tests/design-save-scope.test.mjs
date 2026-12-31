import test from "node:test";
import assert from "node:assert/strict";
import { createDesignDraft } from "../src/project/DesignDraft.js";
import { captureDesignScope, designSaveNotice, designScopeKey, discardDesignScope, isWorkspaceViewSwitch } from "../src/project/DesignSaveScope.js";

const unitKey = "plotflow-design-assignments-r1";
const profileKey = "plotflow:vinhomes-saigon-park:unit-profiles:v1";
const layoutKey = "phongflow-overview-card-layout-v2:connector-routes";
const styleKey = "plotflow:vinhomes-saigon-park:overview-group-style-inventory-exclusive:v1";
const detail = { mode: "detail", projectId: "vinhomes-saigon-park", poster: "PFCO-TQ1-01" };
const overview = { ...detail, mode: "overview", inventoryId: "exclusive", group: "Giãn xây", inventoryLabel: "Giỏ độc quyền" };
const base = {
  [unitKey]: JSON.stringify({"PFCO-TQ1-01":{houseId:"A"}, "PFCO-TQ1-02":{houseId:"B"}}),
  [profileKey]: JSON.stringify({"TQ1-01":{floors:3}, "TQ1-02":{floors:3}}),
  [layoutKey]: "{}",
  [styleKey]: "{}",
};

function fixture() {
  const draft = createDesignDraft();
  draft.posters.set(unitKey, base[unitKey], JSON.stringify({"PFCO-TQ1-01":{houseId:"C"}, "PFCO-TQ1-02":{houseId:"D"}}));
  draft.posters.set(profileKey, base[profileKey], JSON.stringify({"TQ1-01":{floors:4}, "TQ1-02":{floors:5}}));
  draft.set(layoutKey, base[layoutKey], '{"TQ1-01":{"route":"custom"}}');
  draft.set(styleKey, base[styleKey], '{"Giãn xây":{"scale":120}}');
  return draft;
}
function plan(draft, context) {
  const {shared, batch} = captureDesignScope(draft, context);
  return {shared, batch, changes:{...draft.plan(base, shared).changes, ...draft.posters.plan(base, batch).changes}};
}

test("switching view does not require leaving the design draft", () => {
  assert.ok(isWorkspaceViewSwitch("detail", "overview"));
  assert.ok(isWorkspaceViewSwitch("overview", "detail"));
  assert.equal(isWorkspaceViewSwitch("detail", "landing"), false);
  assert.equal(isWorkspaceViewSwitch("overview", "overview"), false);
});

test("Detail publishes the selected poster/profile only, not another unit or Overview", () => {
  const draft = fixture(), save = plan(draft, detail);
  assert.equal(save.shared.size, 0);
  assert.deepEqual(JSON.parse(save.changes[unitKey]), {"PFCO-TQ1-01":{houseId:"C"}, "PFCO-TQ1-02":{houseId:"B"}});
  assert.deepEqual(JSON.parse(save.changes[profileKey]), {"TQ1-01":{floors:4}, "TQ1-02":{floors:3}});
  assert.equal(save.changes[layoutKey], undefined);
  draft.confirm(save.shared);
  draft.posters.confirm(save.batch);
  assert.equal(plan(draft, detail).batch.size, 0);
  assert.equal(plan(draft, overview).shared.size, 2);
  assert.equal(draft.posters.dirty("PFCO-TQ1-02"), true);
});

test("Overview publishes its design keys without touching the hidden Detail draft", () => {
  const draft = fixture(), save = plan(draft, overview);
  assert.equal(save.batch.size, 0);
  assert.deepEqual(Object.keys(save.changes).sort(), [layoutKey,styleKey].sort());
  draft.confirm(save.shared);
  draft.posters.confirm(save.batch);
  assert.equal(plan(draft, overview).shared.size, 0);
  assert.equal(draft.posters.dirty("PFCO-TQ1-01"), true);
});

test("discarding a group or current unit leaves the other view and other units intact", () => {
  const draft = fixture();
  discardDesignScope(draft, overview);
  assert.equal(plan(draft, overview).shared.size, 0);
  assert.equal(plan(draft, detail).batch.size, 2);
  discardDesignScope(draft, detail);
  assert.equal(plan(draft, detail).batch.size, 0);
  assert.ok(draft.posters.dirty("PFCO-TQ1-02"));
  const second = fixture();
  discardDesignScope(second, detail);
  assert.equal(plan(second, overview).shared.size, 2);
});

test("save conflicts remain in their own scope and notices use the captured request context", () => {
  const draft = fixture();
  const {shared} = captureDesignScope(draft, overview);
  assert.equal(draft.plan({...base,[layoutKey]:'{"remote":true}'}, shared).conflicts.length, 1);
  assert.equal(captureDesignScope(draft, detail).shared.size, 0);
  const captured = {...overview};
  assert.notEqual(designScopeKey(overview), designScopeKey(detail));
  assert.notEqual(designScopeKey(overview), designScopeKey({...overview,group:"Xây thô"}));
  assert.notEqual(designScopeKey(overview), designScopeKey({...overview,inventoryId:"common"}));
  assert.deepEqual(designSaveNotice(captured), {title:"Overview saved", subtitle:"Giãn xây · Giỏ độc quyền"});
  assert.deepEqual(designSaveNotice(detail), {title:"Detail saved", subtitle:"TQ1-01"});
});
