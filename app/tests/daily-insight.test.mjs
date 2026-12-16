import test from "node:test";
import assert from "node:assert/strict";
import { DAILY_INSIGHTS, insightForDate } from "../src/product/dailyInsight.js";

test("Vietnam midnight changes the message, while refresh within a day is stable", () => {
  const before = insightForDate(new Date("2026-12-16T16:59:59Z"));
  const after = insightForDate(new Date("2026-12-16T17:00:00Z"));
  assert.equal(before.day, "2026-12-16");
  assert.equal(after.day, "2026-12-17");
  assert.notEqual(before.vi, after.vi);
  assert.notEqual(before.en, after.en);
  assert.deepEqual(after, insightForDate(new Date("2026-12-17T16:59:59Z")));
});
test("every message is bilingual, unique by language, and repeats only after the catalog", () => {
  assert.equal(DAILY_INSIGHTS.length, 30);
  for (const i of [0,1]) {
    assert.equal(new Set(DAILY_INSIGHTS.map(pair => pair[i])).size, DAILY_INSIGHTS.length);
    assert.ok(DAILY_INSIGHTS.every(pair => typeof pair[i] === "string" && pair[i].length > 0));
  }
  const first = insightForDate(new Date("2026-12-16T12:00:00Z"));
  const later = insightForDate(new Date(Date.parse("2026-12-16T12:00:00Z") + 30 * 86400000));
  assert.equal(first.vi, later.vi);
  assert.equal(first.en, later.en);
});
