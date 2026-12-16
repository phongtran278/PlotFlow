import test from "node:test";
import assert from "node:assert/strict";
import { runQueuedDesignSave } from "../src/project/DesignSaveRequest.js";

const makeContext = () => ({ scope: 1, dirty: true, writable: true });
test("busy transport waits and saves automatically, without duplicate successful calls", async () => {
  let calls = 0, waits = 0, waiting = 0;
  const result = await runQueuedDesignSave({ getContext: makeContext,
    save: async () => ++calls === 1 ? "busy" : "saved", wait: async () => { waits++; },
    onWaiting: () => waiting++ });
  assert.deepEqual({ result, calls, waits, waiting }, { result: "saved", calls: 2, waits: 1, waiting: 1 });
});
test("a delayed save cannot save a different active unit", async () => {
  const context = makeContext(); let calls = 0;
  const result = await runQueuedDesignSave({ getContext: () => context,
    save: async () => { calls++; return "busy"; }, wait: async () => { context.scope++; } });
  assert.equal(result, "scope_changed"); assert.equal(calls, 1);
});
test("conflict, failure, and unconfirmed writes never retry", async () => {
  for (const outcome of ["conflict", "failed", "unconfirmed"]) {
    let calls = 0;
    assert.equal(await runQueuedDesignSave({ getContext: makeContext, save: async () => { calls++; return outcome; },
      wait: async () => assert.fail("unexpected retry") }), outcome);
    assert.equal(calls, 1);
  }
});
test("retry is bounded and respects write permissions and cleared drafts", async () => {
  let calls = 0, waits = 0;
  assert.equal(await runQueuedDesignSave({ getContext: makeContext, maxAttempts: 3,
    save: async () => { calls++; return "busy"; }, wait: async () => { waits++; } }), "busy");
  assert.equal(calls, 3); assert.equal(waits, 2);
  for (const [change, expected] of [[{ writable: false }, "unavailable"], [{ dirty: false }, "empty"]]) {
    assert.equal(await runQueuedDesignSave({ getContext: () => ({ ...makeContext(), ...change }),
      save: async () => assert.fail("unexpected write"), wait: async () => {} }), expected);
  }
});
