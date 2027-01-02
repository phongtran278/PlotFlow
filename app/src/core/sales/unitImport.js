import { normalizeUnitCode } from "../../floorplan/unitCode.js";

export function normalizeRow(row) {
  row = Object.fromEntries(Object.entries(row).map(([header, value]) => [header.trim(), value]));
  return {
    unitCode: String(row.unitCode ?? row.MA_CAN ?? row["MÃ CĂN"] ?? row["Mã căn"] ?? "").trim(),
    type: String(row.type ?? row.LOAI_HINH_SAN_PHAM ?? row["LOẠI HÌNH SẢN PHẨM"] ?? row["Loại hình sản phẩm"] ?? row["LOẠI CĂN"] ?? "").trim(),
    sourceFeature: String(row.sourceFeature || row["ĐẶC ĐIỂM"] || row["Đặc điểm"] || row.DAC_DIEM || "").trim(),
    vos: String(row.vos ?? row.VOS ?? "").trim(),
    floors: row.floors ?? row.SO_TANG ?? row["SỐ TẦNG"] ?? row["Số tầng"] ?? "",
    handover: String(row.handover ?? row.TIEU_CHUAN_BAN_GIAO ?? row["TIÊU CHUẨN BÀN GIAO"] ?? row["HÌNH THỨC\nBÀN GIAO"] ?? row["HÌNH THỨC BÀN GIAO"] ?? "").trim(),
    landArea: row.landArea ?? row.DT_DAT_M2 ?? row["DT ĐẤT M2"] ?? row["DIỆN TÍCH"] ?? "",
    constructionArea: row.constructionArea ?? row.DTXD_M2 ?? row["DTXD M2"] ?? row.DTXD ?? "",
    roadWidth: row.roadWidth ?? row.LO_GIOI ?? row["LỘ GIỚI"] ?? row["Lộ giới"] ?? "",
    priceOriginal: row.priceOriginal ?? row["GIÁ GỐC (CHƯA VAT & KPBT)"] ?? "",
    priceStandard: row.priceStandard ?? row.TIEN_DO_CHUAN ?? row["TIẾN ĐỘ CHUẨN"] ?? row["Giá TT chuẩn"] ?? row["GIÁ TT CHUẨN"] ?? row["GIÁ TIẾN ĐỘ CHUẨN"] ?? "",
    priceEarly: row.priceEarly ?? row.TIEN_DO_SOM ?? row["TIẾN ĐỘ SỚM"] ?? row["Giá TT sớm"] ?? row["GIÁ TT SỚM"] ?? row["GIÁ TIẾN ĐỘ SỚM"] ?? "",
    price18: row.price18 ?? row.VAY_70_18T ?? row["GIÁ VAY 70% - 18T"] ?? "",
    price24: row.price24 ?? row.VAY_70_24T ?? row["GIÁ VAY 70% - 24T"] ?? "",
    price30: row.price30 ?? row.VAY_70_30T ?? row.price36 ?? row.VAY_70_36T ?? row["Giá 36TH"] ?? row["GIÁ 36TH"] ?? "",
    price36: row.price36 ?? row.VAY_70_36T ?? row.price30 ?? row.VAY_70_30T ?? row["Giá 36TH"] ?? row["GIÁ 36TH"] ?? "",
    houseModel: String(row.houseModel ?? row.houseName ?? row["Mẫu nhà"] ?? row["MÃ MẪU NHÀ"] ?? row["Mã mẫu nhà"] ?? "").trim(),
    floorplan: String(row.floorplan ?? "").trim(),
    amenity1: String(row.amenity1 ?? "").trim(),
    amenity2: String(row.amenity2 ?? "").trim(),
    architectureCode: String(
      row.architectureCode ??
      row.archCode ??
      row["Mã kiến trúc"] ??
      row["MÃ KIẾN TRÚC"] ??
      row["Mã mẫu nhà"] ??
      row["MÃ MẪU NHÀ"] ??
      ""
    ).trim(),
    architectureLabel: String(
      row.architectureLabel ??
      row.architectureName ??
      row.houseLabel ??
      row.tenKienTruc ??
      row["Kiến trúc"] ??
      row["KIẾN TRÚC"] ??
      row["Tên kiến trúc"] ??
      row["TÊN KIẾN TRÚC"] ??
      row.tenMauNha ??
      row["Tên mẫu nhà"] ??
      row["TÊN MẪU NHÀ"] ??
      row.architecture ??
      ""
    ).trim(),
    logoVariant: String(row.logoVariant ?? row.logo ?? "").trim(),
    showHotDeal: String(row.showHotDeal ?? row.hotDeal ?? "").trim(),
    showEarlyMoveIn: String(row.showEarlyMoveIn ?? row.earlyMoveIn ?? row.veOSom ?? "").trim(),
  };
}

export function assertUniqueUnitCodes(units) {
  const seen = new Set();
  for (const unit of units) {
    const code = normalizeUnitCode(unit.unitCode);
    if (seen.has(code)) throw new Error(`Mã căn bị trùng trong dữ liệu: ${code}.`);
    seen.add(code);
  }
  return units;
}

function isExplicitlyHiddenRow(row) {
  if (!row || typeof row !== "object") return false;
  for (const [rawKey, rawVal] of Object.entries(row)) {
    const key = String(rawKey || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[Đđ]/g, "D").toUpperCase().trim();
    if (key === "HIEN THI" || key === "HIENTHI" || key === "TRANG THAI" || key === "STATUS") {
      const val = String(rawVal || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[Đđ]/g, "D").toUpperCase().trim();
      if (val === "AN" || val === "HIDE" || val === "HIDDEN" || val === "FALSE" || val === "0") return true;
    }
  }
  return false;
}

function sheetToVisibleRows(worksheet, XLSX, { range, raw } = {}) {
  const rowMeta = Array.isArray(worksheet?.["!rows"]) ? worksheet["!rows"] : null;
  const decodedRange = range || (worksheet?.["!ref"] ? XLSX.utils.decode_range(worksheet["!ref"]) : null);
  const options = { defval: "", ...(decodedRange ? { range: decodedRange } : {}) };
  if (raw !== undefined) options.raw = raw;
  const rows = XLSX.utils.sheet_to_json(worksheet, options);
  return rows.filter((row) => {
    if (rowMeta && typeof row?.__rowNum__ === "number" && rowMeta[row.__rowNum__]?.hidden) return false;
    if (isExplicitlyHiddenRow(row)) return false;
    return true;
  });
}

export async function parseCSV(text, mapRow = normalizeRow, { findHeader, raw = false } = {}) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(text, { type: "string", raw });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!worksheet?.["!ref"]) return [];
  const range = XLSX.utils.decode_range(worksheet["!ref"]);
  const firstRow = findHeader?.(XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    range: { ...range, e: { ...range.e, r: Math.min(range.e.r, range.s.r + 9) } },
  }));
  if (firstRow >= 0) range.s.r += firstRow;
  return sheetToVisibleRows(worksheet, XLSX, { range }).map(mapRow).filter((unit) => unit.unitCode);
}

export function parseWorkbookUnits(workbook, XLSX, mapRow = normalizeRow) {
  const normalizedName = (name) => String(name).trim().toUpperCase();
  const preferred = ["PLOTFLOW", "UNITS"];
  const orderedNames = [
    ...preferred.flatMap((name) => workbook.SheetNames.filter((sheetName) => normalizedName(sheetName) === name)),
    ...workbook.SheetNames.filter((name) => !preferred.includes(normalizedName(name))),
  ];
  let best = { units: [], sheetName: "" };
  for (const sheetName of orderedNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;
    const rows = sheetToVisibleRows(worksheet, XLSX, { raw: false });
    const units = rows.map(mapRow).filter((unit) => unit.unitCode);
    if (units.length > best.units.length) best = { units, sheetName };
    if (preferred.includes(normalizedName(sheetName)) && units.length) return { units: assertUniqueUnitCodes(units), sheetName };
  }
  return { ...best, units: assertUniqueUnitCodes(best.units) };
}

export function getGoogleSheetCSVUrl(input) {
  const trimmed = input.trim();
  if (!trimmed) throw new Error("Bạn chưa nhập link Google Sheet.");
  if (trimmed.includes("output=csv") || trimmed.includes("format=csv")) return trimmed;
  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!idMatch) throw new Error("Link Google Sheet không hợp lệ.");
  const gidMatch = trimmed.match(/[?&#]gid=(\d+)/);
  return `https://docs.google.com/spreadsheets/d/${idMatch[1]}/export?format=csv&gid=${gidMatch ? gidMatch[1] : "0"}`;
}

