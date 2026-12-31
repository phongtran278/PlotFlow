import test from "node:test";
import assert from "node:assert/strict";
import {
  lookupAutoPin3dTarget,
  pinTipOffsetInBox,
  resolveAutoUnitPin,
  scalePinAroundTip,
} from "../src/data/pin3dAutoLookup.js";

test("lookupAutoPin3dTarget resolves Global Park, Ivy Park AS, and ĐLCV3 units", () => {
  const g = lookupAutoPin3dTarget("TL1-02");
  assert.ok(g, "TL1-02 should resolve");
  assert.equal(g.matchedCode, "TL1-02");
  assert.ok(g.x > 700 && g.x < 900 && g.y > 1000 && g.y < 1200);

  const ivy = lookupAutoPin3dTarget("AS52A-36");
  assert.ok(ivy, "AS52A-36 should resolve");
  assert.equal(ivy.matchedCode, "AS52A-36");

  const dlcv3 = lookupAutoPin3dTarget("ĐLCV3-100");
  assert.ok(dlcv3, "ĐLCV3-100 should resolve");
  assert.equal(dlcv3.matchedCode, "ĐLCV3-100");
});

test("lookupAutoPin3dTarget normalizes inventory prefixes, diacritics, and leading zeros", () => {
  const a = lookupAutoPin3dTarget("PFCO-DLCV3-100");
  const b = lookupAutoPin3dTarget("ĐLCV3-100");
  assert.deepEqual([a.x, a.y], [b.x, b.y]);

  const c = lookupAutoPin3dTarget("PFEX-TL1-2");
  const d = lookupAutoPin3dTarget("TL1-02");
  assert.deepEqual([c.x, c.y], [d.x, d.y]);

  const e = lookupAutoPin3dTarget("as86-1");
  const f = lookupAutoPin3dTarget("AS86-01");
  assert.deepEqual([e.x, e.y], [f.x, f.y]);
});

test("resolveAutoUnitPin places the 3D pin tip directly on the target rooftop", () => {
  const base = { x: 518, y: 1120, w: 62, h: 86 };
  const target = lookupAutoPin3dTarget("AS52A-36");
  const rect = resolveAutoUnitPin("AS52A-36", base);
  const { dx, dy } = pinTipOffsetInBox(rect.w, rect.h, target.tipAnchor);

  assert.ok(Math.abs((rect.x + dx) - target.x) <= 1, "tip X should be within 1px of target X");
  assert.ok(Math.abs((rect.y + dy) - target.y) <= 1, "tip Y should be within 1px of target Y");
});

test("scalePinAroundTip keeps the red pin pixel tip stationary across 40% to 300% scales", () => {
  const base = { x: 518, y: 1120, w: 62, h: 86 };
  const target = lookupAutoPin3dTarget("AS52A-36");
  const initial = resolveAutoUnitPin("AS52A-36", base);
  assert.equal(initial.source, "auto");

  for (const pct of [40, 80, 120, 200, 300]) {
    const nextW = Math.round(base.w * pct / 100);
    const nextH = Math.round(base.h * pct / 100);
    const scaled = scalePinAroundTip(initial, nextW, nextH);
    assert.equal(scaled.source, "auto");
    const { dx, dy } = pinTipOffsetInBox(scaled.w, scaled.h, target.tipAnchor);
    assert.ok(Math.abs((scaled.x + dx) - target.x) <= 1, `tip X drift at ${pct}%`);
    assert.ok(Math.abs((scaled.y + dy) - target.y) <= 1, `tip Y drift at ${pct}%`);
  }
});

test("lookupAutoPin3dTarget returns null for unknown projects or unmapped units", () => {
  assert.equal(lookupAutoPin3dTarget("AS52A-36", "other-project"), null);
  assert.equal(lookupAutoPin3dTarget("UNKNOWN-999"), null);
});
