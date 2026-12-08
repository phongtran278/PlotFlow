import assert from "node:assert/strict";
import test from "node:test";
import { getProjectById } from "../src/product/projectCatalog.js";
import { canMountLegacyWorkspace, canOpenInventoryPreview } from "../src/project/ProjectWorkspacePolicy.js";
import { importProjectInventory } from "../src/core/sales/projectInventoryImport.js";
import { isProjectCloudKey } from "../src/project/ProjectCloudScope.js";
import { projectOverviewPreviewUrl } from "../src/project/ProjectMedia.js";
import { projectStorageKey } from "../src/project/ProjectStorage.js";
import { parseCSV } from "../src/core/sales/unitImport.js";

const vgp = getProjectById("vinhomes-green-paradise");
const vsp = getProjectById("vinhomes-saigon-park");
const columns = "projectId,unitCode,zone,handover,priceStandard";
const csv = (...rows) => [columns, ...rows].join("\n");

test("project preview and legacy workspace have separate project and storage boundaries", () => {
  assert.equal(canOpenInventoryPreview(vgp), true);
  assert.equal(canMountLegacyWorkspace(vgp, "project"), false);
  assert.equal(canMountLegacyWorkspace(vsp, "project"), true);
  assert.equal(canOpenInventoryPreview({ ...vsp, profile: vgp.profile }), false);
  assert.equal(canOpenInventoryPreview(null), false);
  const key = projectStorageKey(vgp.id, "inventory-preview");
  assert.equal(isProjectCloudKey(vsp.id, key), false);
  assert.notEqual(key, projectStorageKey(vsp.id, "inventory-preview"));
});

test("project inventory retains code zeros and exact source values for Overview and Detail", async () => {
  const [unit] = await importProjectInventory(csv(`${vgp.id},001,Khu mẫu,Hoàn thiện,1234567000`), vgp);
  assert.equal(unit.unitCode, "001");
  assert.equal(unit.overview.code, "001");
  assert.equal(unit.priceStandard, "1234567000");
  assert.equal(unit.zone, "Khu mẫu");
  assert.equal(unit.overview.handover, "Hoàn thiện");
});

test("import keeps a project's code and column mapping independent", async () => {
  const project = {
    ...vgp,
    profile: { ...vgp.profile, sales: { fieldMap: { unitCode: "Mã riêng", zone: "Khu riêng" } } },
  };
  const [unit] = await importProjectInventory(`projectId,Mã riêng,Khu riêng\n${vgp.id},TL6-23,Khu mẫu`, project);
  assert.equal(unit.unitCode, "TL6-23");
  assert.equal(unit.zone, "Khu mẫu");
});

test("project inventory rejects a mixed project, missing code or duplicated normalized code", async () => {
  const accepted = `${vgp.id},TL6-23,Khu mẫu,Thô,0`;
  await assert.rejects(importProjectInventory(csv(accepted, `${vsp.id},TL6-23,Khu mẫu,Thô,0`), vgp), /projectId/);
  await assert.rejects(importProjectInventory(csv(`${vgp.id},,Khu mẫu,Thô,0`), vgp), /thiếu mã căn/);
  await assert.rejects(importProjectInventory(csv(accepted, `${vgp.id},tl6–23,Khu mẫu,Thô,0`), vgp), /trùng/);
  await assert.rejects(importProjectInventory(columns, vgp), /chưa có căn/);
  await assert.rejects(importProjectInventory(csv(`${vgp.id},A-03,Khu mẫu,Thô,5.5`), vgp), /số nguyên VND/);
});

test("legacy CSV parser retains the existing cell typing", async () => {
  const [unit] = await parseCSV("unitCode,floors\nTL6-23,4");
  assert.equal(unit.floors, 4);
});

test("approved image resolves under the current project's revision, never a supplied URL", () => {
  const withImage = (overviewPreview, previewRevision = "v01") => ({
    ...vgp,
    profile: { ...vgp.profile, assets: { previewRevision, overviewPreview } },
  });
  assert.equal(projectOverviewPreviewUrl(vgp), null);
  assert.equal(projectOverviewPreviewUrl(withImage("overview.webp")), `/project-media/${vgp.id}/v01/overview.webp`);
  assert.equal(projectOverviewPreviewUrl(withImage("../vinhomes-saigon-park/overview.webp")), null);
  assert.equal(projectOverviewPreviewUrl(withImage("overview.webp", "../v01")), null);
});
