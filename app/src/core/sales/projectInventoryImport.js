import { normalizeUnitCode } from "../../floorplan/unitCode.js";
import { normalizeProjectSalesRow } from "./overviewRow.js";
import { resolveInventoryScope } from "./projectInventory.js";
import { parseCSV } from "./unitImport.js";

export async function importProjectInventory(csv, project, zoneId, inventoryId) {
  const scope = resolveInventoryScope(project, zoneId, inventoryId);
  if (!scope) throw new Error("Giỏ hàng chưa được cấu hình cho vịnh này.");

  const seen = new Set();
  const { fieldMap } = project.profile.sales;
  const rows = await parseCSV(csv, (row) => {
    if (String(row.projectId ?? "").trim() !== project.id) {
      throw new Error(`Cột projectId phải là "${project.id}" trên mọi dòng dữ liệu.`);
    }
    const fields = Object.fromEntries(Object.entries(fieldMap).map(([field, column]) => [field, row[column]]));
    const source = { ...row, ...fields };
    if (String(source.zoneId ?? "").trim() !== zoneId || String(source.inventoryId ?? "").trim() !== inventoryId) {
      throw new Error(`CSV phải thuộc ${scope.zone.label} · Giỏ ${scope.inventory.label} (${zoneId}/${inventoryId}).`);
    }

    const normalized = normalizeProjectSalesRow(source);
    const { unitCode, type, landArea, constructionArea, floors, roadWidth, houseModel, architectureCode, handover } = normalized;
    const code = normalizeUnitCode(unitCode);
    if (!code) throw new Error("Có dòng thiếu mã căn.");
    if (seen.has(code)) throw new Error(`Mã căn bị trùng trong giỏ hàng: ${code}.`);
    seen.add(code);

    const prices = Object.fromEntries(project.profile.inventoryPreview.priceFields.map(({ field, label }) => {
      const value = String(source[field] ?? normalized[field] ?? "").trim();
      if (value && !/^\d+$/.test(value)) {
        throw new Error(`${code} · ${label}: nhập số nguyên VND, bỏ dấu phân cách.`);
      }
      return [field, value];
    }));
    // parseCSV keeps rows only when the mapper exposes unitCode.
    return {
      unitCode: code,
      unit: { unitCode: code, type, landArea, constructionArea, floors, roadWidth, houseModel, architectureCode },
      offer: { handover, prices, policyReference: String(source.policyReference ?? "").trim() },
    };
  }, { raw: true });
  if (!rows.length) throw new Error("File CSV chưa có căn nào.");
  return rows;
}
