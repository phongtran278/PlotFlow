import { readPosterValue } from "../project/InventoryPoster.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import "./QuickTextOverride.css";

const STORAGE_KEY = "plotflow-quick-text-overrides-v1";

const FIELD_DEFS = [
  { key: "unitCode", get label() { return uiText("Mã căn"); }, group: "Identity" },
  { key: "architectureLabel", get label() { return uiText("Kiến trúc / phong cách"); }, group: "Identity" },
  { key: "type", get label() { return uiText("Loại hình"); }, group: "Identity" },
  { key: "houseModel", get label() { return uiText("Tên mẫu nhà"); }, group: "Identity" },
  { key: "floors", get label() { return uiText("Số tầng"); }, get group() { return uiText("Thông tin"); } },
  { key: "handover", label: "Bàn giao", get group() { return uiText("Thông tin"); } },
  { key: "landArea", get label() { return uiText("Diện tích đất"); }, get group() { return uiText("Thông tin"); } },
  { key: "constructionArea", get label() { return uiText("Diện tích xây dựng"); }, get group() { return uiText("Thông tin"); } },
  { key: "roadWidth", get label() { return uiText("Lộ giới / đường"); }, get group() { return uiText("Thông tin"); } },
  { key: "priceOriginal", get label() { return uiText("Giá chưa VAT và KPBT"); }, group: "Giá" },
  { key: "priceStandard", get label() { return uiText("Giá TT chuẩn"); }, group: "Giá" },
  { key: "priceEarly", get label() { return uiText("Giá TT sớm"); }, group: "Giá" },
  { key: "price18", label: "Giá HTLS 70% - 18TH", group: "Giá" },
  { key: "price24", label: "Giá HTLS 70% - 24TH", group: "Giá" },
];

function editableFields(unit) {
  return FIELD_DEFS.filter(field => !(unit?.overview && field.group === "Giá") && !unit?.profileFields?.includes(field.key));
}

function normalizeCode(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

export function readQuickTextOverrides() {
  const value = getActiveProjectStorage().readJson("quick-text-overrides", { legacyKey: STORAGE_KEY, preserveLegacyKey: true, fallback: {} });
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

export function readQuickTextOverride(unitCode, overrides = readQuickTextOverrides()) {
  const code = normalizeCode(unitCode);
  return code ? (readPosterValue(overrides, code) || {}) : {};
}

function saveQuickTextOverride(unitCode, patch) {
  const code = normalizeCode(unitCode);
  if (!code) return;
  const all = readQuickTextOverrides();
  all[code] = { ...(readPosterValue(all, code) || {}), ...patch };
  getActiveProjectStorage().writeJson("quick-text-overrides", all, { legacyKey: STORAGE_KEY, preserveLegacyKey: true });
  window.dispatchEvent(new CustomEvent("plotflow-quick-text-updated", { detail: { unitCode: code, override: all[code] } }));
}

function resetQuickTextOverride(unitCode) {
  const code = normalizeCode(unitCode);
  if (!code) return;
  const all = readQuickTextOverrides();
  all[code] = {};
  getActiveProjectStorage().writeJson("quick-text-overrides", all, { legacyKey: STORAGE_KEY, preserveLegacyKey: true });
  window.dispatchEvent(new CustomEvent("plotflow-quick-text-updated", { detail: { unitCode: code, override: {} } }));
}

export function applyQuickTextOverride(unit, override) {
  if (!unit) return unit;
  const next = { ...unit };
  for (const { key } of editableFields(unit)) {
    if (Object.prototype.hasOwnProperty.call(override || {}, key)) next[key] = override[key];
  }
  return next;
}

function valueFor(field, override, resolvedUnit) {
  return Object.prototype.hasOwnProperty.call(override || {}, field.key)
    ? String(override[field.key] ?? "")
    : String(resolvedUnit?.[field.key] ?? "");
}

export default function QuickTextOverride({ unit, resolvedUnit, target, isEditing = false }) {
  const [override, setOverride] = useState(() => readQuickTextOverride(unit?.posterCode || unit?.unitCode));
  const [drafts, setDrafts] = useState({});

  const groups = useMemo(() => {
    const map = new Map();
    for (const field of editableFields(unit)) {
      if (!map.has(field.group)) map.set(field.group, []);
      map.get(field.group).push(field);
    }
    return [...map.entries()];
  }, [unit]);

  useEffect(() => {
    const next = readQuickTextOverride(unit?.posterCode || unit?.unitCode);
    setOverride(next);
    const nextDrafts = {};
    for (const field of editableFields(unit)) nextDrafts[field.key] = valueFor(field, next, resolvedUnit);
    setDrafts(nextDrafts);
  }, [unit?.unitCode, resolvedUnit]);

  if (!target || isEditing || !unit) return null;

  function commitField(key) {
    const value = String(drafts[key] ?? "");
    const next = { ...override, [key]: value };
    setOverride(next);
    saveQuickTextOverride(unit.posterCode || unit.unitCode, { [key]: value });
  }

  function reset() {
    resetQuickTextOverride(unit.posterCode || unit.unitCode);
    setOverride({});
    const nextDrafts = {};
    for (const field of editableFields(unit)) nextDrafts[field.key] = String(resolvedUnit?.[field.key] ?? "");
    setDrafts(nextDrafts);
  }

  const overrideCount = editableFields(unit).filter(field => Object.hasOwn(override || {}, field.key)).length;

  return createPortal(
    <details className="quick-text-card">
      <summary>
        <span>{uiText("EDIT TEXT")}</span>
        <strong>{overrideCount ? `${overrideCount} override${overrideCount > 1 ? "s" : ""}` : "Manual control"}</strong>
      </summary>

      <div className="quick-text-intro">{uiText("Chỉnh chữ hiển thị cho căn này. Giá lấy từ bảng giỏ hàng. Thông số đã chốt dùng hồ sơ căn.") + " "}</div>

      <div className="quick-text-scroll">
        {groups.map(([group, fields]) => (
          <section className="quick-text-group" key={group}>
            <div className="quick-text-group-title">{group}</div>
            <div className="quick-text-fields">
              {fields.map((field) => (
                <label key={field.key}>
                  <span>{field.label}</span>
                  <input
                    value={drafts[field.key] ?? ""}
                    onChange={(event) => setDrafts((current) => ({ ...current, [field.key]: event.target.value }))}
                    onBlur={() => commitField(field.key)}
                    onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
                  />
                </label>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="quick-text-actions">
        <small>{uiText("Fallback manual · chỉ áp dụng cho căn hiện tại.")}</small>
        <button type="button" onClick={reset}>{uiText("Reset to Data")}</button>
      </div>
    </details>,
    target
  );
}
