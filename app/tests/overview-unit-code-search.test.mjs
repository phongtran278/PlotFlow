import assert from "node:assert/strict";
import test from "node:test";
import { matchOverviewUnitCodes } from "../src/product/overviewUnitCodeSearch.js";

const codes = ["AS24-020", "AS24-02", "ĐL-CV-03", "TX7-69"];

test("finds Overview units by partial or normalized code and puts exact matches first", () => {
  assert.deepEqual(matchOverviewUnitCodes(codes, " as24–02 "), ["AS24-02", "AS24-020"]);
  assert.deepEqual(matchOverviewUnitCodes(codes, "dl cv 03"), ["ĐL-CV-03"]);
  assert.deepEqual(matchOverviewUnitCodes(codes, "7 69"), ["TX7-69"]);
  assert.deepEqual(matchOverviewUnitCodes(codes, " "), codes);
  assert.deepEqual(matchOverviewUnitCodes(codes, "not-found"), []);
});

test("keeps separate results when different displayed codes normalize to the same key", () => {
  assert.deepEqual(matchOverviewUnitCodes(["AB-12", "A-B12"], "ab12"), ["AB-12", "A-B12"]);
});
