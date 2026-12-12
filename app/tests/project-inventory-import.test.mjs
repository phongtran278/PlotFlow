import assert from "node:assert/strict";
import test from "node:test";
import { getProjectById } from "../src/product/projectCatalog.js";
import { importProjectInventory } from "../src/core/sales/projectInventoryImport.js";
import { parseProjectSalesCSV } from "../src/core/sales/overviewRow.js";

const project = getProjectById("vinhomes-green-paradise");
const importSheet = csv => importProjectInventory(csv, project, "vinh-ngoc", "common");

test("a Sheet uses the current project scope and preserves leading zeroes", async () => {
  const [row] = await importSheet("Bảng hàng\nMã căn,Giá thanh toán chuẩn\n001,1000000000");
  assert.equal(row.unit.unitCode, "001");
  assert.equal(row.offer.prices.priceStandard, "1000000000");
});

test("a conflicting project, zone or inventory column blocks the complete import", async () => {
  await assert.rejects(importSheet("Mã căn,Mã dự án\n001,vinhomes-saigon-park"), /Mã dự án/);
  await assert.rejects(importSheet("Mã căn,Tên dự án\n001,Vinhomes Saigon Park"), /Tên dự án/);
  await assert.rejects(importSheet("unitCode,zoneId\n001,vinh-tien"), /Mã vịnh/);
  await assert.rejects(importSheet("unitCode,inventoryId\n001,vip"), /Mã giỏ/);
});

test("both Sheet import paths reject codes duplicated after normalization", async () => {
  const csv = "Mã căn,Loại hình\n A1-01 ,Liền kề\na1–01,Liền kề";
  await assert.rejects(importSheet(csv), /trùng.*A1-01/);
  await assert.rejects(parseProjectSalesCSV(csv), /trùng.*A1-01/);
});
