import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import { setLanguage, t as uiText } from "../src/i18n/language.js";

const hook = readFileSync(new URL("../src/components/UnitPresence.jsx", import.meta.url), "utf8")
  .split("const avatarColors")[0].replace(/^import .*\n/gm, "").replaceAll("export function", "function");

test("presence keeps the stationary cursor and avatar through heartbeats and keeps its last position in a hidden tab", async () => {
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
  const cursor = { surface: "amenity2", x: 0.42, y: 0.81 };
  const pointerRef = { current: cursor };
  const participants = [{ id: "example", displayName: "Phong", activity: "amenity", detail: "amenity2" }];
  const results = [];
  let failPoll = false;
  const context = {
    AbortController, crypto, document, window, pointerRef,
    location: new URL("https://plotflow-ui-staging.phongtran7076.workers.dev"),
    useState: initial => [initial, value => results.push(value)],
    useRef: current => ({ current }),
    useEffect: callback => callback(),
    clearTimeout: id => scheduled.delete(id),
    setTimeout: (callback, ms) => { const id = ++next; scheduled.set(id, { callback, ms }); return id; },
    fetch: async (_url, request) => {
      calls.push(request);
      return { ok: !failPoll, json: async () => ({ participants }) };
    },
  };
  vm.runInNewContext(hook + 'useUnitPresence("vinhomes-saigon-park", "TL6-23", "amenity", pointerRef, "amenity2");', context);
  await flush();
  const heartbeat = () => [...scheduled.values()].find(({ ms }) => ms === 1000).callback();
  assert.deepEqual(JSON.parse(calls[0].headers["X-PlotFlow-Cursor"]), cursor);
  heartbeat();
  await flush();
  assert.deepEqual(JSON.parse(calls[1].headers["X-PlotFlow-Cursor"]), cursor);
  failPoll = true;
  heartbeat();
  await flush();
  assert.deepEqual(results.at(-1).participants, participants);
  failPoll = false;
  document.hidden = true;
  document.dispatch("visibilitychange");
  assert.deepEqual(calls.map(call => call.method), ["POST", "POST", "POST"]);
  heartbeat();
  await flush();
  assert.deepEqual(calls.map(call => call.method), ["POST", "POST", "POST", "POST"]);
  assert.deepEqual(JSON.parse(calls[3].headers["X-PlotFlow-Cursor"]), { ...cursor, paused: true });
  assert.equal(calls[0].headers["X-PlotFlow-Visit"], calls[1].headers["X-PlotFlow-Visit"]);
  assert.equal(calls[0].headers["X-PlotFlow-Activity"], "amenity");
  assert.equal(calls[0].headers["X-PlotFlow-Activity-Detail"], "amenity2");
  window.dispatch("pagehide");
  assert.equal(calls[4].method, "DELETE");
  assert.equal(calls[4].headers["X-PlotFlow-Visit"], calls[0].headers["X-PlotFlow-Visit"]);
});

test("known controls have distinct labels with an activity fallback", () => {
  const getLabel = vm.runInNewContext(hook + "\ngetPresenceLabel;", { uiText });
  assert.equal(getLabel("lot", "lot-pin"), "Moving the map pin");
  setLanguage("vi");
  assert.notEqual(getLabel("amenity", "amenity1"), getLabel("amenity", "amenity2"));
  assert.equal(getLabel("lot", "lot-pin"), "Đang chỉnh ghim trên bản đồ");
  assert.equal(getLabel("lot", "lot-draw"), "Đang vẽ vùng tô lô");
  assert.equal(getLabel("lot", "unknown"), "Đang chỉnh bản đồ lô");
  setLanguage("en");
});
