import { normalizeUnitCode } from "../../floorplan/unitCode.js";

function storageKey(projectId, inventoryId) {
  return `plotflow-freestyle-v1:${projectId}:${inventoryId}`;
}

export function readFreestyleUnits(projectId, inventoryId) {
  try {
    const units = JSON.parse(localStorage.getItem(storageKey(projectId, inventoryId)) || "[]");
    return Array.isArray(units) ? units.filter(unit => unit?.unitCode && unit.freestyle) : [];
  } catch {
    return [];
  }
}

export function writeFreestyleUnits(projectId, inventoryId, units) {
  localStorage.setItem(storageKey(projectId, inventoryId), JSON.stringify(units));
}

export function mergeFreestyleUnits(source, drafts) {
  if (!drafts.length) return source;
  const rows = new Map(source.map(unit => [normalizeUnitCode(unit.unitCode), unit]));
  for (const draft of drafts) rows.set(normalizeUnitCode(draft.unitCode), draft);
  return [...rows.values()];
}

export function readFreestyleAnchor(projectId, code) {
  try { return JSON.parse(localStorage.getItem(storageKey(projectId, "common") + ":anchor:" + code) || "null"); }
  catch { return null; }
}

export function writeFreestyleAnchor(projectId, code, value) {
  const key = storageKey(projectId, "common") + ":anchor:" + code;
  if (value) localStorage.setItem(key, JSON.stringify(value));
  else localStorage.removeItem(key);
}
