import { normalizeUnitCode } from "../../floorplan/unitCode.js";
import { createProjectStorage } from "../../project/ProjectStorage.js";

const DOMAIN = "unit-profiles";

const FIELDS = [
  ["type", "Loại hình"],
  ["landArea", "Diện tích đất"],
  ["constructionArea", "Diện tích xây dựng"],
  ["floors", "Số tầng"],
  ["roadWidth", "Lộ giới"],
  ["houseModel", "Mẫu nhà"],
  ["architectureCode", "Mã kiến trúc"],
  ["architectureLabel", "Kiến trúc"],
  ["amenity1", "Tiện ích 1"],
  ["amenity2", "Tiện ích 2"],
];

function fieldValue(value) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim() : "";
}

function comparableValue(key, value) {
  if (["landArea", "constructionArea", "floors", "roadWidth"].includes(key)
      && /^\d+(?:[.,]\d+)?$/.test(value)) return String(Number(value.replace(",", ".")));
  return value.normalize("NFC");
}

export function readUnitProfiles(projectId) {
  const profiles = createProjectStorage(projectId).readJson(DOMAIN);
  return profiles && typeof profiles === "object" && !Array.isArray(profiles) ? profiles : {};
}

export function unitProfileChanges(unit, profiles) {
  const saved = profiles[normalizeUnitCode(unit?.unitCode)];
  return FIELDS.flatMap(([key, label]) => {
    const fromList = fieldValue(unit?.[key]);
    const inProfile = fieldValue(saved?.[key]);
    if (!fromList || comparableValue(key, fromList) === comparableValue(key, inProfile)) return [];
    return [{ key, label, fromList, inProfile }];
  });
}

export function withUnitProfile(unit, profiles) {
  const saved = profiles[normalizeUnitCode(unit?.unitCode)];
  if (!saved) return unit;

  const next = { ...unit, profileFields: [] };
  for (const [key] of FIELDS) {
    const value = fieldValue(saved[key]);
    if (!value) continue;
    next[key] = value;
    next.profileFields.push(key);
  }

  if (next.overview) {
    next.overview = {
      ...next.overview,
      type: next.type,
      land: fieldValue(next.landArea),
      floor: fieldValue(next.constructionArea),
    };
  }
  return next;
}

export function unitProfileReview(unit, profiles) {
  const saved = profiles[normalizeUnitCode(unit?.unitCode)];
  return FIELDS.map(([key, label]) => {
    const value = fieldValue(saved?.[key]);
    return { key, label, value: value || fieldValue(unit?.[key]), saved: Boolean(value) };
  });
}

export function saveUnitProfile(projectId, unit, changes) {
  const profiles = readUnitProfiles(projectId);
  const code = normalizeUnitCode(unit?.unitCode);
  if (!code) return null;

  const current = unitProfileChanges(unit, profiles);
  // Recheck the values against storage in case another tab changed the profile.
  if (!current.length || JSON.stringify(current) !== JSON.stringify(changes)) return null;

  const profile = { ...profiles[code] };
  for (const { key, fromList } of current) profile[key] = fromList;
  const next = { ...profiles, [code]: profile };
  window.localStorage.setItem(createProjectStorage(projectId).key(DOMAIN), JSON.stringify(next));
  return next;
}

export function parseUnitRoadWidth(value) {
  const text = fieldValue(value);
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return null;
  const width = Number(text.replace(",", "."));
  return Number.isFinite(width) && width > 0 ? String(width) : null;
}

export function saveUnitArchitecture(projectId, unitCode, { code: architectureCode, label: architectureLabel }) {
  const code = normalizeUnitCode(unitCode);
  if (!code || !architectureCode || !architectureLabel) return null;
  const profiles = readUnitProfiles(projectId);
  const next = { ...profiles, [code]: { ...profiles[code], architectureCode, architectureLabel } };
  window.localStorage.setItem(createProjectStorage(projectId).key(DOMAIN), JSON.stringify(next));
  return next;
}

export function saveUnitMapField(projectId, unitCode, key, value) {
  const code = normalizeUnitCode(unitCode);
  const parsed = key === "roadWidth" ? parseUnitRoadWidth(value)
    : key === "floors" && /^[1-9]\d?$/.test(fieldValue(value)) ? fieldValue(value) : null;
  if (!code || !parsed) return null;
  const profiles = readUnitProfiles(projectId);
  const next = { ...profiles, [code]: { ...profiles[code], [key]: parsed } };
  window.localStorage.setItem(createProjectStorage(projectId).key(DOMAIN), JSON.stringify(next));
  return next;
}
