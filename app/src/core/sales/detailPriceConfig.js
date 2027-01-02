import { getActiveProjectStorage } from "../../project/ProjectStorage.js";
import { detailPriceRows } from "./detailPriceRows.js";

export const DETAIL_PRICE_CONFIG_DOMAIN = "detail-price-config";
export const DETAIL_PRICE_CONFIG_EVENT = "plotflow-price-config-updated";

export const DEFAULT_SHEET_PRICE_ITEMS = [
  { id: "priceOriginal", source: "sheet", field: "priceOriginal", label: "GIÁ CHƯA VAT VÀ KPBT", enabled: true },
  { id: "priceStandard", source: "sheet", field: "priceStandard", label: "GIÁ TT CHUẨN", enabled: true },
  { id: "priceEarly", source: "sheet", field: "priceEarly", label: "GIÁ TT SỚM", enabled: true },
  { id: "price18", source: "sheet", field: "price18", label: "GIÁ HTLS 70% - 18TH", enabled: true },
  { id: "price24", source: "sheet", field: "price24", label: "GIÁ HTLS 70% - 24TH", enabled: true },
  { id: "price30", source: "sheet", field: "price30", label: "GIÁ HTLS 70% - 30TH", enabled: false },
];

export function createDefaultPriceConfig() {
  return {
    customized: false,
    items: DEFAULT_SHEET_PRICE_ITEMS.map((item) => ({ ...item })),
  };
}

export function normalizePriceConfig(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.items) || !raw.items.length) {
    return createDefaultPriceConfig();
  }
  const items = raw.items
    .filter((item) => item && typeof item === "object" && (item.source === "sheet" || item.source === "manual"))
    .map((item, idx) => ({
      id: String(item.id || `${item.source}-${idx}`),
      source: item.source === "manual" ? "manual" : "sheet",
      ...(item.source === "sheet" ? { field: String(item.field || item.id || "") } : {}),
      label: String(item.label ?? "").trim() || (item.source === "manual" ? `GIÁ THỦ CÔNG ${idx + 1}` : "GIÁ"),
      enabled: Boolean(item.enabled),
      ...(item.source === "manual" ? { manualValue: String(item.manualValue ?? "") } : {}),
    }));
  if (!items.length) return createDefaultPriceConfig();
  return {
    customized: Boolean(raw.customized),
    items,
  };
}

export function readDetailPriceConfig(storage = getActiveProjectStorage()) {
  try {
    const saved = storage?.readJson?.(DETAIL_PRICE_CONFIG_DOMAIN, { fallback: null });
    return normalizePriceConfig(saved);
  } catch {
    return createDefaultPriceConfig();
  }
}

export function writeDetailPriceConfig(config, storage = getActiveProjectStorage()) {
  const normalized = normalizePriceConfig(config);
  try {
    storage?.writeJson?.(DETAIL_PRICE_CONFIG_DOMAIN, normalized);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DETAIL_PRICE_CONFIG_EVENT, { detail: normalized }));
    }
  } catch {
    // Keep live state responsive even when browser storage is restricted.
  }
  return normalized;
}

export function resetDetailPriceConfig(storage = getActiveProjectStorage()) {
  const fresh = createDefaultPriceConfig();
  return writeDetailPriceConfig(fresh, storage);
}

export function readSheetFieldValue(unit, field) {
  if (!unit || !field) return "";
  if (field === "priceOriginal") {
    const direct = unit.priceOriginal;
    if (String(direct ?? "").trim()) return direct;
    return unit.overview?.priceBeforeVat ?? "";
  }
  if (field === "price30") {
    const direct = unit.price30;
    if (String(direct ?? "").trim()) return direct;
    return unit.price36 ?? "";
  }
  return unit[field] ?? "";
}

/**
 * Resolve final price rows (up to 6) for both Preview and PNG/ZIP Export.
 * When `config.customized` is false, preserves exact legacy `detailPriceRows(unit)` behavior.
 */
export function resolveConfiguredPriceRows(unit, config) {
  if (!unit) return [];
  const normalized = normalizePriceConfig(config);
  if (!normalized.customized) {
    return detailPriceRows(unit);
  }
  const rows = [];
  for (const item of normalized.items) {
    if (!item.enabled) continue;
    if (rows.length >= 6) break;
    if (item.source === "manual") {
      rows.push({
        key: item.id,
        label: item.label,
        value: item.manualValue ?? "",
      });
    } else {
      rows.push({
        key: item.field || item.id,
        label: item.label,
        value: readSheetFieldValue(unit, item.field),
      });
    }
  }
  return rows;
}
