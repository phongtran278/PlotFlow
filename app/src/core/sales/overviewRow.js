import { hasVosTag } from "../../data/posterSalesDefaults.js";
import { assertUniqueUnitCodes, normalizeRow as normalizeSalesRow, parseCSV } from "./unitImport.js";
import { normalizeUnitCode } from "../../floorplan/unitCode.js";

function normKey(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

function pick(row, aliases = []) {
  const columns = Object.keys(row || {}).map(key => ({ key, normalized: normKey(key) }));
  for (const alias of aliases) {
    const name = normKey(alias);
    const column = columns.find(item => item.normalized === name);
    if (column) return row[column.key];
  }
  return "";
}

const unitCodeAliases = ["unitCode", "Mã lô", "Mã căn", "Mã sản phẩm", "Mã SP", "Mã"];
const unitCodeHeaderKeys = new Set(unitCodeAliases.map(normKey));

export function findSalesHeader(rows) {
  return rows.findIndex(row => row.some(value => unitCodeHeaderKeys.has(normKey(value))));
}

function text(value) {
  return String(value ?? "").trim();
}

export function canonicalHandoverGroup(value = "") {
  const raw = String(value ?? "").trim();
  const normalized = normKey(raw);
  if (normalized === "HT" || normalized === "TCBGHT" || normalized.includes("HOANTHIEN")) return "Hoàn thiện";
  if (normalized === "GIAN" || normalized === "TCBGGIAN" || normalized.includes("GIANXAY")) return "Giãn xây";
  if (normalized === "THO" || normalized === "TCBGTHO" || normalized.includes("XAYTHO") || normalized.includes("BANGIAOTHO")) return "Xây thô";
  return raw;
}

export function normalizeOverviewRow(row) {
  const sales = normalizeSalesRow(row);
  const code = sales.unitCode || text(pick(row, unitCodeAliases));
  if (!code) return null;
  return {
    code,
    handover: sales.handover || text(pick(row, ["handover", "TCBG", "Tiêu chuẩn bàn giao", "Tiêu chuẩn giao nhà", "TC bàn giao", "Tiêu chuẩn BG"])),
    land: text(sales.landArea) || text(pick(row, ["landArea", "Diện tích đất", "DT đất", "DTĐ", "DTD"])),
    floor: text(sales.constructionArea) || text(pick(row, ["constructionArea", "Diện tích sàn", "DT sàn", "DTS", "Diện tích xây dựng", "DTXD"])),
    type: sales.type || text(pick(row, ["type", "Loại hình", "Loại sản phẩm", "Loại nhà"])),
    sourceFeature: sales.sourceFeature,
    priceBeforeVat: text(pick(row, ["priceBeforeVat", "Giá trước VAT", "Giá chưa VAT"])),
    priceLandVat: text(pick(row, [
      "priceLandVat",
      "Giá đất & GT TM (đã VAT)",
      "Giá đất & GT TM đã VAT",
      "Giá đất và GT TM đã VAT",
      "Giá đất & GT TM",
      "Giá đất + GT TM",
      "Giá đất",
    ])),
    priceAllIn: text(pick(row, [
      "priceAllIn",
      "Giá All-in",
      "Giá All In",
      "GIÁ ALL-IN",
      "ALL-IN",
      "All in",
    ])),
  };
}

const paymentPriceColumns = [
  ["priceStandard", "Giá thanh toán chuẩn"],
  ["priceEarly", "Giá thanh toán sớm"],
  ["price18", "Giá thanh toán vay 70% 18T"],
  ["price24", "Giá thanh toán vay 70% 24T"],
];

// Both screens project the same accepted source row. Keep explicit Overview
// prices alongside the Detail fields rather than inferring one from the other.
export function normalizeProjectSalesRow(row) {
  const detail = normalizeSalesRow(row);
  const overview = normalizeOverviewRow(row);
  if (!overview) return detail;
  const paymentPrices = Object.fromEntries(paymentPriceColumns.map(([key, header]) => [
    key, text(detail[key]) ? detail[key] : pick(row, [header]),
  ]));
  return {
    ...detail,
    ...paymentPrices,
    unitCode: overview.code,
    landArea: detail.landArea === "" ? overview.land : detail.landArea,
    constructionArea: detail.constructionArea === "" ? overview.floor : detail.constructionArea,
    type: overview.type,
    handover: overview.handover,
    overview,
  };
}

function findExclusiveHeader(rows) {
  return rows.findIndex(row => {
    const keys = new Set(row.map(normKey));
    return keys.has(normKey("MÃ CĂN")) && keys.has(normKey("HÌNH THỨC BÀN GIAO"))
      && paymentPriceColumns.every(([, label]) => keys.has(normKey(label)));
  });
}

export async function parseProjectSalesCSV(text, sheetFormat) {
  if (sheetFormat !== "vsp-exclusive") return assertUniqueUnitCodes(await parseCSV(text, normalizeProjectSalesRow, { findHeader: findSalesHeader }));

  let exclusiveHeader = false;
  const seen = new Set();
  return parseCSV(text, row => {
    if (!exclusiveHeader) return normalizeProjectSalesRow(row);
    const unitCode = normalizeUnitCode(pick(row, ["MÃ CĂN"]));
    if (!/^[A-Z]+[0-9]+[A-Z]*-[0-9]+[A-Z]*$/.test(unitCode)) return {};
    if (seen.has(unitCode)) throw new Error(`Mã căn trùng trong Google Sheet: ${unitCode}.`);
    seen.add(unitCode);
    const prices = Object.fromEntries(paymentPriceColumns.map(([key, label]) => [key, pick(row, [label])]));
    const unit = normalizeProjectSalesRow({ ...row, ...prices, unitCode });
    const isVos = hasVosTag(unit);
    return {
      ...unit,
      overview: { ...unit.overview, isVos },
      logoVariant: "LOGO_WHITE",
      showHotDeal: "true",
      showEarlyMoveIn: isVos ? "true" : "",
      sheetPriceFields: paymentPriceColumns.map(([key]) => key),
    };
  }, {
    findHeader(rows) {
      const index = findExclusiveHeader(rows);
      exclusiveHeader = index >= 0;
      return index;
    },
  });
}
