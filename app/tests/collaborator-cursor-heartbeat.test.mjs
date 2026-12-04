import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const hook = readFileSync(new URL("../src/components/CollaboratorCursors.jsx", import.meta.url), "utf8")
  .split("export default function")[0]
  .replace(/^import .*\n/gm, "")
  .replace("export function", "function");

test("the room republishes a stationary cursor without replaying clicks and parks it until the artwork closes", () => {
  const listeners = new Map();
  const scheduled = new Map();
  const windowListeners = new Map();
  const connections = [];
  const sent = [];
  const cursorRef = { current: null };

  class WebSocket {
    static OPEN = 1;
    readyState = 1;
    bufferedAmount = 0;
    events = new Map();

    constructor() {
      connections.push(this);
    }

    addEventListener(name, callback) {
      this.events.set(name, callback);
    }

    send(frame) {
      sent.push(JSON.parse(frame));
    }

    close() {}
  }

  const document = {
    visibilityState: "visible",
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
  };
  const context = {
    URL, WebSocket, document, cursorRef,
    location: new URL("https://plotflow-ui-staging.phongtran7076.workers.dev"),
    useRef: current => ({ current }),
    useState: initial => [initial, () => {}],
    useEffect: callback => { context.cleanup = callback(); },
    window: {
      setInterval: (callback, ms) => { scheduled.set(ms, callback); return ms; },
      clearInterval: ms => scheduled.delete(ms),
      clearTimeout() {},
      addEventListener: (name, callback) => windowListeners.set(name, callback),
      removeEventListener: name => windowListeners.delete(name),
    },
  };

  vm.runInNewContext(hook + 'useCollaboratorCursors("vinhomes-saigon-park", "TL6-23", cursorRef);', context);
  const pointer = { surface: "amenity2", x: 0.3, y: 0.4, viewportX: 0.8, viewportY: 0.3 };
  cursorRef.current = pointer;
  connections[0].events.get("open")();
  const heartbeat = scheduled.get(1500);
  heartbeat();
  heartbeat();
  assert.deepEqual(sent, [pointer, pointer, pointer]);

  document.visibilityState = "hidden";
  listeners.get("visibilitychange")();
  heartbeat();
  const parked = { ...pointer, paused: true };
  assert.deepEqual(JSON.parse(JSON.stringify(cursorRef.current)), parked);
  assert.deepEqual(sent, [pointer, pointer, pointer, parked]);

  windowListeners.get("pagehide")();
  assert.equal(cursorRef.current, null);
  assert.equal(sent.at(-1), null);
  context.cleanup();
  assert.equal(scheduled.size, 0);
  assert.equal(listeners.size, 0);
  assert.equal(windowListeners.size, 0);
});
