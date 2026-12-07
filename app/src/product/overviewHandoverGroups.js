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

export function overviewCardLayoutKey(stage) {
  return stage?.dataset.overviewGroup === ALL_OVERVIEW_GROUP
    ? projectStorageKey(stage.dataset.overviewProjectId, "overview-combined-card-layout")
    : "phongflow-overview-card-layout-v2";
}
