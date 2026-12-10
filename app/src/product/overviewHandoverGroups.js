import { inventoryStorageDomain } from "../core/sales/projectSalesSource.js";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { projectStorageKey } from "../project/ProjectStorage.js";

export const ALL_OVERVIEW_GROUP = "Tất cả";

export function overviewUnitsForGroup(units, group) {
  if (group !== ALL_OVERVIEW_GROUP) {
    return units.filter(unit => canonicalHandoverGroup(unit.handover) === group);
  }
  const seen = new Set();
  return units.filter(unit => {
    const code = normalizeUnitCode(unit.code);
    if (!code || seen.has(code)) return false;
    seen.add(code);
    return true;
  });
}

export function isCardInOverviewGroup(card, group) {
  return !card.closest(".pf-callouts-leaving") &&
    (!group || group === ALL_OVERVIEW_GROUP || !card.dataset.handover || card.dataset.handover === group);
}

function overviewInventoryKey(stage, domain, sharedKey) {
  const scoped = inventoryStorageDomain(domain, stage?.dataset.overviewInventory);
  return scoped === domain && sharedKey
    ? sharedKey
    : projectStorageKey(stage?.dataset.overviewProjectId, scoped);
}

export function overviewCardLayoutKey(stage) {
  const combined = stage?.dataset.overviewGroup === ALL_OVERVIEW_GROUP;
  return overviewInventoryKey(stage, combined ? "overview-combined-card-layout" : "overview-card-layout",
    combined ? null : "phongflow-overview-card-layout-v2");
}

export function overviewGroupStyleKey(stage) {
  return overviewInventoryKey(stage, "overview-group-style", "plotflow-overview-group-style-v1");
}

export function overviewDiagonalLimit(stage) {
  const { overviewProjectId, overviewInventory, overviewGroup } = stage.dataset;
  return overviewProjectId === "vinhomes-saigon-park" && overviewInventory === "exclusive"
    && overviewGroup === "Giãn xây" ? 3 : 0;
}
