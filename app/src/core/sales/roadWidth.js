import { normalizeUnitCode } from "../../floorplan/unitCode.js";
import roadWidthData from "../../data/roadWidths.vinhomes-saigon-park.json" with { type: "json" };

export const ROAD_WIDTH_PROJECT = "vinhomes-saigon-park";
export const ROAD_WIDTH_MODES = ["auto", "manual", "full"];

const STREETS = roadWidthData.streets || {};
const UNIT_OVERRIDES = roadWidthData.unitOverrides || {};

// Verified northern 42m boulevard (Đại Lộ Công Viên 1 - 42m) corner lots.
const NORTHERN_42M_STREETS = new Set(["TL10", "TL11", "TL12"]);

function foldRoadCode(value = "") {
  return normalizeUnitCode(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase();
}

export function verifiedRoadWidths(projectId, unitCode) {
  if (projectId !== ROAD_WIDTH_PROJECT) return [];
  const folded = foldRoadCode(unitCode);
  const match = /^([A-Z]+\d*A?)-(\d{1,3})$/.exec(folded);
  if (!match) return [];

  const street = match[1];
  const lotNum = Number(match[2]);
  if (!Number.isFinite(lotNum) || lotNum < 1) return [];

  const padded = `${street}-${String(lotNum).padStart(2, "0")}`;
  const exactWidth = UNIT_OVERRIDES[folded] ?? UNIT_OVERRIDES[padded] ?? STREETS[street];
  if (!Number.isFinite(exactWidth)) return [];

  if (NORTHERN_42M_STREETS.has(street) && lotNum <= 2) {
    return [42, exactWidth];
  }
  return [exactWidth];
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
