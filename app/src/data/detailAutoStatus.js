import { displayPosterCode, readPosterValue } from "../project/InventoryPoster.js";
import { lookupAutoPin3dTarget, resolveAutoUnitPin } from "./pin3dAutoLookup.js";
import { lookupAutoUnitSpecs } from "./unitSpecsAutoLookup.js";
import { formatRoadWidth } from "../core/sales/roadWidth.js";
import { saveUnitMapField } from "../core/sales/unitProfiles.js";

const QUICK_TEXT_KEY = "plotflow-quick-text-overrides-v1";
const DESIGN_ASSIGNMENT_KEY = "plotflow-design-assignments-r1";
const LOT_OVERLAY_KEY = "plotflow-lot-overlays-r1-v9";
const FLOORPLAN_OVERRIDE_KEY = "plotflow-floorplan-overrides-v6";
const UNIT_PIN_KEY = "plotflow-unit-pin-layouts-v1";
const CAMPAIGN_BADGES_KEY = "plotflow-campaign-badges-by-unit-v2";
const DEFAULT_PIN = { x: 518, y: 1120, w: 62, h: 86 };

function normalizeTextKey(value = "") {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

function normalizePinCode(value = "") {
  return String(value || "").toUpperCase().replace(/\s+/g, "").trim();
}

function hasTextOverrides(entry) {
  if (!entry || typeof entry !== "object") return false;
  return Object.keys(entry).length > 0;
}

function hasManualCampaignBadgeOverride(config) {
  if (!config || !Array.isArray(config.badges)) return false;
  return config.badges.some((badge) => {
    if (typeof badge?.visibilityOverride === "boolean") return true;
    if (String(badge?.id || "").startsWith("gold") && badge?.enabled) return true;
    return false;
  });
}

function isManualLotOverlay(overlay) {
  if (!overlay || typeof overlay !== "object") return false;
  const status = String(overlay.status || "").toLowerCase();
  if (status === "manual" || status === "confirmed" || status === "edited") return true;
  if (overlay.pin?.manual || overlay.pin?.userMoved) return true;
  return false;
}

/**
 * Compute the Auto vs Manual status of all 6 Detail poster layers for a unit.
 */
export function evaluateDetailAutoStatus({
  unit,
  posterCode,
  projectId = "vinhomes-saigon-park",
  quickTextOverrides = {},
  designAssignments = {},
  lotOverlays = {},
  unitPins = {},
  campaignBadges = {},
}) {
  const code = posterCode || unit?.posterCode || unit?.unitCode || "";
  const textCode = normalizeTextKey(code);
  const pinCode = normalizePinCode(code);

  const textEntry = textCode ? readPosterValue(quickTextOverrides, textCode) : null;
  const assignment = code ? (readPosterValue(designAssignments, code) || readPosterValue(designAssignments, pinCode)) : null;
  const lotOverlay = code ? (readPosterValue(lotOverlays, code) || readPosterValue(lotOverlays, pinCode)) : null;
  const savedPin = pinCode ? readPosterValue(unitPins, pinCode) : null;
  const badgeConfig = textCode ? readPosterValue(campaignBadges, textCode) : null;

  const infoManual = hasTextOverrides(textEntry);
  const autoSpecs = lookupAutoUnitSpecs(pinCode, projectId);
  const floorsAutoValue = unit?.floorsAuto || autoSpecs?.floors || "";
  const autoDirection = unit?.autoDirection || autoSpecs?.direction || "";
  const floorsSource = floorsAutoValue
    ? (autoDirection
      ? `Theo QH · ${floorsAutoValue} tầng · Hướng ${autoDirection}`
      : `Theo quy hoạch · ${floorsAutoValue} tầng`)
    : "Từ bảng hàng";
  const roadState = unit?.roadWidthState || null;
  const roadHasAuto = Boolean(roadState?.roads?.length);
  const roadManual = roadState
    ? (roadState.mode === "manual" || Boolean(roadState.needsReview))
    : false;
  const roadValueLabel = roadState?.value ? formatRoadWidth(roadState.value) : "";
  const houseManual = Boolean(assignment?.houseId);
  const lotManual = isManualLotOverlay(lotOverlay);
  const hasAutoPin3d = Boolean(lookupAutoPin3dTarget(pinCode, projectId));
  const pin3dManual = savedPin ? !(savedPin.source === "auto" && hasAutoPin3d) : !hasAutoPin3d;
  const amenitiesManual = Boolean(assignment?.amenity1Id || assignment?.amenity2Id);
  const badgesManual = hasManualCampaignBadgeOverride(badgeConfig);

  const layers = [
    {
      id: "info",
      label: "Thông tin căn",
      source: "Từ bảng hàng",
      mode: infoManual ? "manual" : "auto",
      canReset: infoManual,
    },
    {
      id: "floors",
      label: "Số tầng",
      source: floorsSource,
      mode: "auto",
      canReset: false,
    },
    {
      id: "roadWidth",
      label: "Lộ giới",
      source: roadHasAuto
        ? (roadValueLabel && roadValueLabel !== "—" ? `Từ Masterplan · ${roadValueLabel}` : "Từ Masterplan")
        : "Chưa có dữ liệu lộ giới",
      mode: roadManual ? "manual" : "auto",
      canReset: Boolean(roadState && roadState.mode === "manual" && roadHasAuto),
    },
    {
      id: "house",
      label: "Mẫu nhà / Kiến trúc",
      source: "Từ Masterplan",
      mode: houseManual ? "manual" : "auto",
      canReset: houseManual,
    },
    {
      id: "lot2d",
      label: "Bản đồ lô & Pin 2D",
      source: "Từ Masterplan",
      mode: lotManual ? "manual" : "auto",
      canReset: lotManual,
    },
    {
      id: "pin3d",
      label: "Pin 3D",
      source: hasAutoPin3d ? "Tọa độ 3D" : "Chưa có tọa độ 3D",
      mode: pin3dManual ? "manual" : "auto",
      canReset: pin3dManual && hasAutoPin3d,
    },
    {
      id: "amenities",
      label: "Tiện ích (2 ảnh)",
      source: "Gợi ý tự động",
      mode: amenitiesManual ? "manual" : "auto",
      canReset: amenitiesManual,
    },
    {
      id: "badges",
      label: "Nhãn chiến dịch",
      source: "Từ bảng hàng",
      mode: badgesManual ? "manual" : "auto",
      canReset: badgesManual,
    },
  ];

  const autoCount = layers.filter((layer) => layer.mode === "auto").length;
  const manualCount = layers.length - autoCount;
  const resettableCount = layers.filter((layer) => layer.canReset).length;

  return {
    layers,
    total: layers.length,
    autoCount,
    manualCount,
    resettableCount,
    allAuto: manualCount === 0,
  };
}

/**
 * Reset a single Detail layer (or all layers) back to Auto for a given unit.
 */
export function resetDetailLayerToAuto({ layerId, posterCode, unit, storage, projectId }) {
  if (!posterCode || !storage) return false;
  const textCode = normalizeTextKey(posterCode);
  const pinCode = normalizePinCode(posterCode);
  const bareCode = displayPosterCode(posterCode);
  const bareUnit = unit?.unitCode || bareCode;
  const barePin = normalizePinCode(bareUnit);
  const bareText = normalizeTextKey(bareUnit);
  const activeProjectId = projectId || storage.projectId;
  const allCodeKeys = [...new Set([posterCode, pinCode, bareCode, barePin].filter(Boolean))];
  const allTextKeys = [...new Set([textCode, bareText].filter(Boolean))];

  if (layerId === "roadWidth") {
    const unitCode = bareUnit;
    const manual = unit?.roadWidthState?.manual || "";
    saveUnitMapField(activeProjectId, unitCode, "roadWidthSettings", { mode: "auto", manual });
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    return true;
  }

  if (layerId === "info") {
    const all = storage.readJson("quick-text-overrides", { legacyKey: QUICK_TEXT_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    for (const k of allTextKeys) all[k] = {};
    storage.writeJson("quick-text-overrides", all, { legacyKey: QUICK_TEXT_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-quick-text-updated", { detail: { unitCode: textCode, override: {} } }));
    return true;
  }

  if (layerId === "house") {
    const all = storage.readJson("design-assignments", { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    for (const k of allCodeKeys) {
      if (all[k] && typeof all[k] === "object") {
        const next = { ...all[k] };
        delete next.houseId;
        all[k] = next;
      }
    }
    storage.writeJson("design-assignments", all, { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    return true;
  }

  if (layerId === "amenities") {
    const all = storage.readJson("design-assignments", { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    for (const k of allCodeKeys) {
      if (all[k] && typeof all[k] === "object") {
        const next = { ...all[k] };
        delete next.amenity1Id;
        delete next.amenity2Id;
        all[k] = next;
      }
    }
    storage.writeJson("design-assignments", all, { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    return true;
  }

  if (layerId === "lot2d") {
    const all = storage.readJson("lot-overlays", { version: 9, legacyKey: LOT_OVERLAY_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    for (const k of allCodeKeys) delete all[k];
    storage.writeJson("lot-overlays", all, { version: 9, legacyKey: LOT_OVERLAY_KEY, preserveLegacyKey: true });
    const overrides = storage.readJson("floorplan-overrides", { version: 6, legacyKey: FLOORPLAN_OVERRIDE_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    let clearedOverride = false;
    for (const k of allCodeKeys) {
      if (Object.hasOwn(overrides, k)) {
        delete overrides[k];
        clearedOverride = true;
      }
    }
    if (clearedOverride) {
      storage.writeJson("floorplan-overrides", overrides, { version: 6, legacyKey: FLOORPLAN_OVERRIDE_KEY, preserveLegacyKey: true });
    }
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    return true;
  }

  if (layerId === "pin3d") {
    const all = storage.readJson("unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    const current = readPosterValue(all, pinCode) || DEFAULT_PIN;
    const autoPin = resolveAutoUnitPin(
      pinCode,
      { ...DEFAULT_PIN, w: Number(current.w) || DEFAULT_PIN.w, h: Number(current.h) || DEFAULT_PIN.h },
      activeProjectId
    );
    if (!autoPin) return false;
    all[pinCode] = autoPin;
    if (barePin && barePin !== pinCode && Object.hasOwn(all, barePin)) delete all[barePin];
    storage.writeJson("unit-pin-layouts", all, { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { unitCode: pinCode, pin: autoPin } }));
    return true;
  }

  if (layerId === "badges") {
    const all = storage.readJson("campaign-badges", { version: 2, legacyKey: CAMPAIGN_BADGES_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    for (const k of allTextKeys) delete all[k];
    storage.writeJson("campaign-badges", all, { version: 2, legacyKey: CAMPAIGN_BADGES_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-campaign-badges-updated", { detail: { unitCode: textCode } }));
    return true;
  }

  return false;
}

/**
 * Reset ALL per-unit manual design overrides across the entire project back to Auto 100%,
 * returning a full JSON backup snapshot before clearing.
 * Never touches sales inventory, prices, or sales policy images.
 */
export function resetAllUnitsToAuto({ storage, projectId }) {
  if (!storage) return null;
  const activeProjectId = projectId || storage.projectId || "vinhomes-saigon-park";
  const domains = [
    ["quick-text-overrides", { legacyKey: QUICK_TEXT_KEY, preserveLegacyKey: true }],
    ["design-assignments", { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true }],
    ["lot-overlays", { version: 9, legacyKey: LOT_OVERLAY_KEY, preserveLegacyKey: true }],
    ["floorplan-overrides", { version: 6, legacyKey: FLOORPLAN_OVERRIDE_KEY, preserveLegacyKey: true }],
    ["unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true }],
    ["campaign-badges", { version: 2, legacyKey: CAMPAIGN_BADGES_KEY, preserveLegacyKey: true }],
  ];
  const backup = {
    exportedAt: new Date().toISOString(),
    projectId: activeProjectId,
    domains: {},
  };
  let clearedEntries = 0;
  for (const [domain, spec] of domains) {
    const current = storage.readJson(domain, { ...spec, fallback: {} }) || {};
    backup.domains[domain] = current;
    clearedEntries += Object.keys(current).length;
    storage.writeJson(domain, {}, spec);
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("plotflow-unit-settings-reconciled"));
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { resetAll: true } }));
    window.dispatchEvent(new CustomEvent("plotflow-quick-text-updated", { detail: { resetAll: true } }));
    window.dispatchEvent(new CustomEvent("plotflow-campaign-badges-updated", { detail: { resetAll: true } }));
  }
  return { backup, clearedEntries };
}
