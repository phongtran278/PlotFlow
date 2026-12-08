import assert from "node:assert/strict";
import test from "node:test";
import { getProjectById } from "../src/product/projectCatalog.js";
import { canMountLegacyWorkspace, canOpenInventoryPreview } from "../src/project/ProjectWorkspacePolicy.js";
import { importProjectInventory } from "../src/core/sales/projectInventoryImport.js";
import { createInventorySnapshot, inventoryUnits, replaceInventory, resolveInventoryScope } from "../src/core/sales/projectInventory.js";
import { isProjectCloudKey } from "../src/project/ProjectCloudScope.js";
import { projectOverviewPreviewUrl } from "../src/project/ProjectMedia.js";
import { projectStorageKey } from "../src/project/ProjectStorage.js";
import { parseCSV } from "../src/core/sales/unitImport.js";

const vgp = getProjectById("vinhomes-green-paradise");
const vsp = getProjectById("vinhomes-saigon-park");
const columns = "projectId,zoneId,inventoryId,unitCode,handover,priceStandard,landArea,policyReference";
const csv = (...rows) => [columns, ...rows].join("\n");
const scope = (zone = "vinh-ngoc", inventory = "common") => resolveInventoryScope(vgp, zone, inventory);
const sample = (zone, inventory, price = "1234567000", area = "90", code = "001") =>
  `${vgp.id},${zone},${inventory},${code},Hoàn thiện,${price},${area},Policy-${zone}-${inventory}`;

test("project preview and legacy workspace have separate project and storage boundaries", () => {
  assert.equal(canOpenInventoryPreview(vgp), true);
  assert.equal(canMountLegacyWorkspace(vgp, "project"), false);
  assert.equal(canMountLegacyWorkspace(vsp, "project"), true);
  assert.equal(canOpenInventoryPreview({ ...vsp, profile: vgp.profile }), false);
  assert.equal(canOpenInventoryPreview(null), false);
  const key = projectStorageKey(vgp.id, "inventory-preview", 2);
  assert.equal(isProjectCloudKey(vsp.id, key), false);
  assert.notEqual(key, projectStorageKey(vsp.id, "inventory-preview", 2));
  assert.notEqual(key, projectStorageKey(vgp.id, "inventory-preview"));
});

test("Green Paradise config declares both zones and all six distinct scopes", () => {
  const zones = vgp.profile.inventoryPreview.zones;
  assert.deepEqual(zones.map(zone => [zone.id, zone.label]), [["vinh-ngoc", "Vịnh Ngọc"], ["vinh-tien", "Vịnh Tiên"]]);
  for (const zone of zones) {
    assert.deepEqual(zone.inventories.map(item => [item.id, item.label]), [["private", "Riêng"], ["common", "Chung"], ["vip", "VIP"]]);
    for (const inventory of zone.inventories) assert.ok(scope(zone.id, inventory.id));
  }
  assert.equal(scope("unknown", "common"), null);
  assert.equal(scope("vinh-ngoc", "unknown"), null);
});

test("inventory rows preserve exact cents-free prices and leading zeros", async () => {
  const [row] = await importProjectInventory(csv(sample("vinh-ngoc", "common")), vgp, "vinh-ngoc", "common");
  assert.equal(row.unit.unitCode, "001");
  assert.equal(row.offer.prices.priceStandard, "1234567000");
  assert.equal(row.offer.handover, "Hoàn thiện");
});

test("displays one set of unit facts per zone with independent prices and policies per basket", async () => {
  let state = createInventorySnapshot(vgp.id);
  for (const [zone, inventory, price, area] of [
    ["vinh-ngoc", "common", "100", "90"],
    ["vinh-ngoc", "vip", "200", "92"],
    ["vinh-tien", "common", "300", "102"],
  ]) {
    const rows = await importProjectInventory(csv(sample(zone, inventory, price, area)), vgp, zone, inventory);
    state = replaceInventory(state, scope(zone, inventory), rows);
  }
  const [common] = inventoryUnits(state, scope());
  const [vip] = inventoryUnits(state, scope("vinh-ngoc", "vip"));
  const [otherZone] = inventoryUnits(state, scope("vinh-tien", "common"));
  assert.deepEqual([common.prices.priceStandard, vip.prices.priceStandard, otherZone.prices.priceStandard], ["100", "200", "300"]);
  assert.deepEqual([common.landArea, vip.landArea, otherZone.landArea], ["92", "92", "102"]);
  assert.notEqual(common.policyReference, vip.policyReference);
  state = replaceInventory(state, scope(), []);
  assert.deepEqual(inventoryUnits(state, scope()), []);
  assert.deepEqual(inventoryUnits(state, scope("vinh-ngoc", "vip")), [vip]);
  assert.deepEqual(inventoryUnits(state, scope("vinh-tien", "common")), [otherZone]);
});

test("another project can configure different zones, baskets, headers and pricing without changing the importer", async () => {
  const project = {
    ...vgp,
    id: "other-project",
    profile: {
      ...vgp.profile,
      sales: { fieldMap: { unitCode: "Mã riêng", zoneId: "Khu riêng", inventoryId: "Giỏ mẫu", extraPrice: "Giá ưu tiên" } },
      inventoryPreview: {
        priceFields: [{ field: "extraPrice", label: "Giá ưu tiên" }],
        zones: [{ id: "hill", inventories: [{ id: "release" }] }],
      },
    },
  };
  const [row] = await importProjectInventory("projectId,Mã riêng,Khu riêng,Giỏ mẫu,Giá ưu tiên\nother-project,TL6-23,hill,release,5",
    project, "hill", "release");
  assert.equal(row.unit.unitCode, "TL6-23");
  assert.deepEqual(row.offer.prices, { extraPrice: "5" });
});

test("rejects mixed projects, mixed scopes, unknown scopes, and invalid rows", async () => {
  const accepted = sample("vinh-ngoc", "common");
  const readCommon = (...rows) => importProjectInventory(csv(...rows), vgp, "vinh-ngoc", "common");
  await assert.rejects(readCommon(accepted, accepted.replace(vgp.id, vsp.id)), /projectId/);
  await assert.rejects(readCommon(accepted, sample("vinh-tien", "common")), /CSV phải thuộc/);
  await assert.rejects(readCommon(accepted, sample("vinh-ngoc", "vip")), /CSV phải thuộc/);
  await assert.rejects(importProjectInventory(csv(accepted), vgp, "vinh-ngoc", "missing"), /chưa được cấu hình/);
  await assert.rejects(readCommon(sample("vinh-ngoc", "common", "0", "100", "")), /thiếu mã căn/);
  await assert.rejects(readCommon(accepted, accepted), /trùng/);
  await assert.rejects(readCommon(), /chưa có căn/);
  await assert.rejects(readCommon(sample("vinh-ngoc", "common", "5.5")), /số nguyên VND/);
});

test("legacy CSV parser retains the existing cell typing", async () => {
  const [unit] = await parseCSV("unitCode,floors\nTL6-23,4");
  assert.equal(unit.floors, 4);
});

test("versioned map previews resolve only under their configured project and zone", () => {
  const [zone, otherZone] = vgp.profile.inventoryPreview.zones;
  const withImage = (overviewPreview, previewRevision = "v01") => ({
    ...vgp,
    profile: {
      ...vgp.profile,
      inventoryPreview: {
        ...vgp.profile.inventoryPreview,
        zones: [{ ...zone, assets: { previewRevision, overviewPreview } }, otherZone],
      },
    },
  });
  assert.equal(projectOverviewPreviewUrl(vgp, zone.id), null);
  assert.equal(projectOverviewPreviewUrl(withImage("overview.webp"), zone.id), `/project-media/${vgp.id}/${zone.id}/v01/overview.webp`);
  assert.equal(projectOverviewPreviewUrl(withImage("overview.webp"), otherZone.id), null);
  assert.equal(projectOverviewPreviewUrl(withImage("../vinhomes-saigon-park/overview.webp"), zone.id), null);
  assert.equal(projectOverviewPreviewUrl(withImage("overview.webp", "../v01"), zone.id), null);
});
