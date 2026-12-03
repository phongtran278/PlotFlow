import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const hook = readFileSync(new URL("../src/components/UnitPresence.jsx", import.meta.url), "utf8")
  .split("const avatarColors")[0].replace(/^import .*\n/gm, "").replaceAll("export function", "function");

test("switching to another tab keeps presence alive until navigating away", async () => {
  const calls = [];
  const scheduled = new Map();
  const flush = () => new Promise(resolve => setImmediate(resolve));
  let next = 0;
  const makeEventTarget = () => {
    const events = new Map();
    return {
      addEventListener: (name, callback) => events.set(name, callback),
      dispatch: name => events.get(name)?.(),
    };
  };
  const document = { ...makeEventTarget(), hidden: false };
  const window = makeEventTarget();
  const context = {
    AbortController, crypto, document, window,
    location: new URL("https://plotflow-ui-staging.phongtran7076.workers.dev"),
    useState: initial => [initial, () => {}],
    useRef: current => ({ current }),
    useEffect: callback => callback(),
    clearTimeout: id => scheduled.delete(id),
    setTimeout: (callback, ms) => { const id = ++next; scheduled.set(id, { callback, ms }); return id; },
    fetch: async (_url, request) => {
      calls.push(request);
      return { ok: true, json: async () => ({ participants: [] }) };
    },
  };
  vm.runInNewContext(hook + 'useUnitPresence("vinhomes-saigon-park", "TL6-23", "amenity", undefined, "amenity2");', context);
  await flush();
  document.hidden = true;
  document.dispatch("visibilitychange");
  assert.deepEqual(calls.map(call => call.method), ["POST"]);
  [...scheduled.values()].find(({ ms }) => ms === 4000).callback();
  await flush();
  assert.deepEqual(calls.map(call => call.method), ["POST", "POST"]);
  assert.equal(calls[0].headers["X-PlotFlow-Visit"], calls[1].headers["X-PlotFlow-Visit"]);
  assert.equal(calls[0].headers["X-PlotFlow-Activity"], "amenity");
  assert.equal(calls[0].headers["X-PlotFlow-Activity-Detail"], "amenity2");
  window.dispatch("pagehide");
  assert.equal(calls[2].method, "DELETE");
  assert.equal(calls[2].headers["X-PlotFlow-Visit"], calls[0].headers["X-PlotFlow-Visit"]);
});

test("known controls have distinct labels with an activity fallback", () => {
  const getLabel = vm.runInNewContext(hook + "\ngetPresenceLabel;");
  assert.notEqual(getLabel("amenity", "amenity1"), getLabel("amenity", "amenity2"));
  assert.equal(getLabel("lot", "lot-pin"), "Đang chỉnh ghim trên bản đồ");
  assert.equal(getLabel("lot", "lot-draw"), "Đang vẽ vùng tô lô");
  assert.equal(getLabel("lot", "unknown"), "Đang chỉnh bản đồ lô");
});
