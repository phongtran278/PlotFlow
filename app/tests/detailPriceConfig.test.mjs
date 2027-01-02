import test from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultPriceConfig,
  resolveConfiguredPriceRows,
} from "../src/core/sales/detailPriceConfig.js";

const SAMPLE_UNIT = {
  unitCode: "AS56-01",
  priceOriginal: "7358000000",
  priceStandard: "7328000000",
  priceEarly: "6874000000",
  price18: "7539000000",
  price24: "7872000000",
  price30: "8120000000",
};

test("resolveConfiguredPriceRows preserves default Sheet order when not customized", () => {
  const rows = resolveConfiguredPriceRows(SAMPLE_UNIT, createDefaultPriceConfig());
  assert.deepEqual(
    rows.map((r) => r.key),
    ["priceOriginal", "priceStandard", "priceEarly", "price18", "price24"]
  );
});

test("resolveConfiguredPriceRows supports custom ordering (e.g. Early payment first) and toggling 1 price only", () => {
  const earlyFirst = {
    customized: true,
    items: [
      { id: "priceEarly", source: "sheet", field: "priceEarly", label: "GIÁ TT SỚM", enabled: true },
      { id: "priceOriginal", source: "sheet", field: "priceOriginal", label: "GIÁ CHƯA VAT", enabled: true },
      { id: "priceStandard", source: "sheet", field: "priceStandard", label: "GIÁ TT CHUẨN", enabled: false },
    ],
  };
  const rows = resolveConfiguredPriceRows(SAMPLE_UNIT, earlyFirst);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].key, "priceEarly");
  assert.equal(rows[0].value, "6874000000");
  assert.equal(rows[1].label, "GIÁ CHƯA VAT");

  const singleVat = {
    customized: true,
    items: [
      { id: "priceOriginal", source: "sheet", field: "priceOriginal", label: "GIÁ ALL-IN", enabled: true },
      { id: "priceEarly", source: "sheet", field: "priceEarly", label: "GIÁ TT SỚM", enabled: false },
    ],
  };
  const oneRow = resolveConfiguredPriceRows(SAMPLE_UNIT, singleVat);
  assert.equal(oneRow.length, 1);
  assert.equal(oneRow[0].label, "GIÁ ALL-IN");
  assert.equal(oneRow[0].value, "7358000000");
});

test("resolveConfiguredPriceRows supports custom manual prices and caps at 6 rows", () => {
  const config = {
    customized: true,
    items: [
      { id: "m1", source: "manual", label: "GIÁ ĐẶC BIỆT", manualValue: "6.500", enabled: true },
      { id: "priceOriginal", source: "sheet", field: "priceOriginal", label: "GỐC", enabled: true },
      { id: "priceStandard", source: "sheet", field: "priceStandard", label: "CHUẨN", enabled: true },
      { id: "priceEarly", source: "sheet", field: "priceEarly", label: "SỚM", enabled: true },
      { id: "price18", source: "sheet", field: "price18", label: "18T", enabled: true },
      { id: "price24", source: "sheet", field: "price24", label: "24T", enabled: true },
      { id: "price30", source: "sheet", field: "price30", label: "30T", enabled: true },
    ],
  };
  const rows = resolveConfiguredPriceRows(SAMPLE_UNIT, config);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].key, "m1");
  assert.equal(rows[0].label, "GIÁ ĐẶC BIỆT");
  assert.equal(rows[0].value, "6.500");
  assert.equal(rows[5].key, "price24");
});
