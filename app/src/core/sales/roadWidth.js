import { normalizeUnitCode } from "../../floorplan/unitCode.js";

export const ROAD_WIDTH_PROJECT = "vinhomes-saigon-park";
export const ROAD_WIDTH_MODES = ["auto", "manual", "full"];

// Verified pilot only. Source: VSP_MASTERPLAN_BASE_20261127_v01.pdf,
// page 1, crop (1430,890)-(1530,970) PDF points. Explicit road labels:
// Tương Lai 12 = 13m, Tương Lai 11 = 19m, Tương Lai 10 = 13m,
// Tương Lai 9 = 13m, northern road = 42m. No extrapolation outside visible lots.
// Odd/even sides of each block were visually verified. First two lots touch
// the northern road. The rear boundary beyond lot 22 was not audited.
const PILOT = { TL10: [13, 13], TL11: [19, 13], TL12: [13, 19] };
export function verifiedRoadWidths(projectId, unitCode) {
  if (projectId !== ROAD_WIDTH_PROJECT) return [];
  const match = /^(TL10|TL11|TL12)-(\d{2})$/.exec(normalizeUnitCode(unitCode));
  if (!match) return [];
  const n = Number(match[2]);
  if (n < 1 || n > 22) return [];
  const side = PILOT[match[1]][(n + 1) % 2];
  return n <= 2 ? [42, side] : [side];
}

export function parseRoadMetres(value) {
  const raw = String(value ?? "").trim().replace(/\s*m$/i, "");
  if (!/^\d+(?:[.,]\d+)?$/.test(raw)) return null;
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) && n > 0 ? String(n) : null;
}

export function resolveRoadWidth(projectId, source, saved = {}, legacy = "") {
  if (projectId !== ROAD_WIDTH_PROJECT || source?.freestyle) return null;
  const roads = verifiedRoadWidths(projectId, source?.unitCode);
  const storedManual = parseRoadMetres(saved.roadWidth ?? legacy);
  const sheet = parseRoadMetres(source?.roadWidth);
  const manual = storedManual || sheet || "";
  // Preserve previously entered numbers; never silently overwrite a legacy profile.
  const requested = ROAD_WIDTH_MODES.includes(saved.roadWidthMode) ? saved.roadWidthMode
    : storedManual || (sheet && (!roads.length || Number(sheet) !== Math.max(...roads))) ? "manual" : "auto";
  const mode = requested === "full" && roads.length < 2 ? "auto" : requested;
  return {
    mode, roads, manual,
    value: mode === "manual" ? manual : mode === "full" ? roads.map(String).join(" & ")
      : roads.length ? String(Math.max(...roads)) : "",
    needsReview: mode !== "manual" && !roads.length,
  };
}

export function formatRoadWidth(value) {
  const parts = String(value ?? "").split(" & ").map(parseRoadMetres);
  return parts.length && parts.every(Boolean) ? parts.map(n => n + "M").join(" & ") : "—";
}
