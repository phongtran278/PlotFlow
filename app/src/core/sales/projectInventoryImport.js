import { googleSheetSelection } from "./googleSheetTabs.js";
import { findSalesHeader, normalizeProjectSalesRow } from "./overviewRow.js";
import { assertUniqueUnitCodes, parseCSV } from "./unitImport.js";
import { normalizeUnitCode } from "../../floorplan/unitCode.js";

const scopeColumns = [
  ["projectId", "Mã dự án", "id"],
  ["projectName", "Tên dự án", "name"],
  ["zoneId", "Mã vịnh", "zoneId"],
  ["inventoryId", "Mã giỏ", "inventoryId"],
];

function scopeValue(value) {
  return String(value ?? "").trim().normalize("NFC").toLowerCase();
}

export async function importProjectInventory(csv, project, zoneId, inventoryId) {
  const scope = { id: project.id, name: project.name, zoneId, inventoryId };
  const rows = await parseCSV(csv, row => {
    if (Object.values(row).every(value => !String(value ?? "").trim())) return {};
    for (const [column, label, key] of scopeColumns) {
      for (const input of [row[column], row[label]]) {
        if (scopeValue(input) && scopeValue(input) !== scopeValue(scope[key])) {
          throw new Error(`Cột ${label} không khớp với phạm vi đang mở (${scope[key]}).`);
        }
      }
    }
    const data = normalizeProjectSalesRow(row);
    const { type, landArea, constructionArea, floors, roadWidth, houseModel, architectureCode, handover } = data;
    const unitCode = normalizeUnitCode(data.unitCode);
    if (!/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(unitCode) || unitCode.length > 80) {
      throw new Error("Có dòng thiếu mã căn hoặc mã căn sai định dạng.");
    }
    const prices = Object.fromEntries(project.profile.inventoryWorkspace.priceFields.map(({ field, label }) => {
      const value = String(data[field] ?? "").trim();
      if (value && !/^\d{1,24}$/.test(value)) throw new Error(`${unitCode} · ${label}: nhập số nguyên VND.`);
      return [field, value];
    }));
    return {
      unitCode,
      unit: { unitCode, type, landArea, constructionArea, floors, roadWidth, houseModel, architectureCode },
      offer: { handover, prices, policyReference: String(row.policyReference ?? row["Mã chính sách"] ?? "").trim() },
    };
  }, { findHeader: findSalesHeader, raw: true });
  if (!rows.length) throw new Error("Google Sheet chưa có căn nào.");
  return assertUniqueUnitCodes(rows).map(({ unit, offer }) => ({ unit, offer }));
}

export async function fetchInventorySheet(input, project, zoneId, inventoryId, signal) {
  const selection = googleSheetSelection(input);
  if (!selection) throw new Error("Dán link Google Sheet của tab cần nạp.");
  const path = `https://docs.google.com/spreadsheets/d/${selection.id}`;
  const query = `gid=${selection.gid ?? "0"}`;
  let response;
  try {
    response = await fetch(`${path}/export?format=csv&${query}`, { cache: "no-store", signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error("Không tải được Google Sheet. Kiểm tra kết nối và quyền xem của link.");
  }
  if (!response.ok || response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("Không đọc được Google Sheet. Kiểm tra quyền xem và tab đang chọn.");
  }
  return {
    sheetUrl: `${path}/edit?${query}`,
    rows: await importProjectInventory(await response.text(), project, zoneId, inventoryId),
  };
}
