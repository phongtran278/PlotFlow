import { normalizeUnitCode } from "../floorplan/unitCode.js";

const prefixes = { common: "PFCO-", exclusive: "PFEX-" };

export function posterUnitCode(inventory, value) {
  const code = normalizeUnitCode(value);
  return code && prefixes[inventory] ? prefixes[inventory] + code : code;
}

export function posterRecordCode(inventory, value) {
  return posterUnitCode(inventory === "exclusive" ? inventory : "", value);
}

export function posterInventory(code) {
  return code.startsWith(prefixes.exclusive) ? "exclusive" : "common";
}

export function displayPosterCode(code) {
  return code.replace(/^(?:PFCO|PFEX)-/, "");
}

export function readPosterValue(map, code) {
  return Object.hasOwn(map || {}, code) ? map[code] : map?.[displayPosterCode(code)];
}

// Legacy entries are a baseline. Only inventory-qualified entries are written
// by the new Detail workspace, so changes never update that shared baseline.
export function readInventoryPosterMap(map, inventory) {
  const prefix = prefixes[inventory];
  if (!prefix) return map;
  return Object.fromEntries([
    ...Object.entries(map).filter(([code]) => code === displayPosterCode(code)),
    ...Object.entries(map).filter(([code]) => code.startsWith(prefix)).map(([code, value]) => [displayPosterCode(code), value]),
  ]);
}
