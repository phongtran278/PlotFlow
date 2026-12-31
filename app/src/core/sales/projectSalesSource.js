import { mergeFreestyleUnits } from "./freestyleUnits.js";
import { withUnitProfile } from "./unitProfiles.js";

// A browser cache of imported rows. Sheet history continues to use project
// storage for recovery on a new device. Sales rows never enter cloud design state.
const CACHE_PREFIX = "plotflow-sales-source-v1:";
export function inventoryStorageDomain(domain, inventoryId) {
  return inventoryId && inventoryId !== "common" ? `${domain}-inventory-${inventoryId}` : domain;
}

function salesCacheKey(projectId, inventoryId) {
  return CACHE_PREFIX + inventoryStorageDomain(projectId, inventoryId);
}

export const SALES_EVENT = "plotflow-overview-sell-units";

const empty = () => ({ active: null, sheet: null, excel: null });

export function readSalesSource(projectId, inventoryId) {
  try {
    const saved = JSON.parse(localStorage.getItem(salesCacheKey(projectId, inventoryId)) || "null");
    if (saved && [null, "sheet", "excel"].includes(saved.active)) return saved;
  } catch { /* a corrupt or unavailable cache can be reconnected */ }
  return empty();
}

export function isSalesSourceInitialized(projectId, inventoryId) {
  try { return localStorage.getItem(salesCacheKey(projectId, inventoryId)) !== null; }
  catch { return false; }
}

export function writeSalesSource(projectId, source, inventoryId) {
  try { localStorage.setItem(salesCacheKey(projectId, inventoryId), JSON.stringify(source)); }
  catch { return false; }
  return true;
}

export function activeSalesDataset(source) {
  return source[source.active] || null;
}

export function disconnectSalesSheet(source) {
  return { ...source, sheet: null, active: source.excel ? "excel" : null };
}

export function overviewSalesUnits(source, profiles = {}, freestyleUnits = []) {
  return mergeFreestyleUnits(activeSalesDataset(source)?.units || [], freestyleUnits)
    .map(unit => unit.freestyle ? unit.overview : withUnitProfile(unit, profiles).overview).filter(Boolean);
}
