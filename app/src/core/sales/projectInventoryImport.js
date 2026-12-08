import { normalizeUnitCode } from "../../floorplan/unitCode.js";
import { normalizeProjectSalesRow } from "./overviewRow.js";
import { parseCSV } from "./unitImport.js";

export async function importProjectInventory(csv, project) {
  const seen = new Set();
  const { fieldMap } = project.profile.sales;
  const units = await parseCSV(csv, (row) => {
    if (String(row.projectId ?? "").trim() !== project.id) {
      throw new Error(`Cột projectId phải là "${project.id}" trên mọi dòng dữ liệu.`);
    }
    const fields = Object.fromEntries(Object.entries(fieldMap).map(([field, column]) => [field, row[column]]));
    const unit = normalizeProjectSalesRow({ ...row, ...fields });
    for (const { field, label } of project.profile.inventoryPreview.priceFields) {
      const value = String(unit[field] ?? "").trim();
      if (value && !/^\d+$/.test(value)) {
        throw new Error(`${unit.unitCode || "Dòng thiếu mã căn"} · ${label}: nhập số nguyên VND, bỏ dấu phân cách.`);
      }
      unit[field] = value;
    }
    const code = normalizeUnitCode(unit.unitCode);
    if (!code) throw new Error("Có dòng thiếu mã căn.");
    if (seen.has(code)) throw new Error(`Mã căn bị trùng trong giỏ hàng: ${code}.`);
    seen.add(code);
    return {
      ...unit,
      unitCode: code,
      overview: { ...unit.overview, code },
      zone: String(fields.zone ?? row.zone ?? "").trim(),
    };
  }, { raw: true });
  if (!units.length) throw new Error("File CSV chưa có căn nào.");
  return units;
}
