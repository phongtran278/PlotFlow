import vspSpecs from "./unitSpecs.vinhomes-saigon-park.json" with { type: "json" };
import { displayPosterCode } from "../project/InventoryPoster.js";

const SPECS_BY_PROJECT = {
  "vinhomes-saigon-park": vspSpecs,
};

function stripAsciiDiacritics(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D");
}

function normalizeLookupKey(value) {
  return stripAsciiDiacritics(displayPosterCode(value))
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

const INDEX_CACHE = new Map();

function getProjectIndex(projectId) {
  const dataset = SPECS_BY_PROJECT[projectId];
  if (!dataset || !dataset.units) return null;
  if (INDEX_CACHE.has(projectId)) return INDEX_CACHE.get(projectId);

  const map = new Map();
  const legend = dataset.directionLegend || {};
  for (const [rawCode, packed] of Object.entries(dataset.units)) {
    if (typeof packed !== "string" || !packed) continue;
    const match = /^([1-9]\d?)([A-Z]{2})?$/.exec(packed.trim());
    if (!match) continue;
    const entry = {
      code: rawCode,
      floors: match[1],
      directionCode: match[2] || "",
      direction: (match[2] && legend[match[2]]) || "",
      source: dataset.source || "market.vinhomes.vn",
    };
    map.set(rawCode.toUpperCase().replace(/\s+/g, ""), entry);
    map.set(normalizeLookupKey(rawCode), entry);
  }
  INDEX_CACHE.set(projectId, map);
  return map;
}

/**
 * Look up official planning floor count ("Số tầng theo QH") and orientation ("Hướng")
 * for a unit in a supported project (e.g. all 5,351 units of Vinhomes Saigon Park).
 */
export function lookupAutoUnitSpecs(unitCode, projectId = "vinhomes-saigon-park") {
  if (!unitCode) return null;
  const index = getProjectIndex(projectId);
  if (!index) return null;
  const bare = displayPosterCode(unitCode).toUpperCase().replace(/\s+/g, "").trim();
  return index.get(bare) || index.get(normalizeLookupKey(unitCode)) || null;
}

export function resolveAutoFloors(unitCode, projectId = "vinhomes-saigon-park") {
  return lookupAutoUnitSpecs(unitCode, projectId)?.floors || null;
}

export function resolveAutoDirection(unitCode, projectId = "vinhomes-saigon-park") {
  return lookupAutoUnitSpecs(unitCode, projectId)?.direction || null;
}

export function getAutoUnitSpecsSummary(projectId = "vinhomes-saigon-park") {
  const dataset = SPECS_BY_PROJECT[projectId];
  if (!dataset) return null;
  return {
    projectId: dataset.projectId,
    source: dataset.source,
    unitCount: dataset.unitCount,
    zones: dataset.zones,
  };
}
