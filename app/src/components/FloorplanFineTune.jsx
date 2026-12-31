import { readPosterValue } from "../project/InventoryPoster.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { useCallback, useRef, useState } from "react";
import UnifiedFloorplanEditor, { DEFAULT_FLOORPLAN_VIEW } from "./UnifiedFloorplanEditorV2.jsx";
import "./UnifiedFloorplanEntry.css";
import { assetLibrary } from "../data/assetLibrary";
import {
  amenityCatalog,
  badgeCatalog,
  findCatalogAsset,
  houseCatalog,
  logoCatalog,
  pinAssets,
} from "../data/assetCatalog";
import { resolveArchitectureHouseAsset } from "../data/architectureAutoMatch.js";
import { normalizeUnitCode } from "../floorplan/pdfLocator";
import { getProjectById } from "../product/projectCatalog.js";
import { VGP_RED_PIN_SRC } from "./vgpDetailCatalog.js";

export { DEFAULT_FLOORPLAN_VIEW };

const DESIGN_ASSIGNMENT_KEY = "plotflow-design-assignments-r1";

function loadJson(key, fallback = {}) {
  if (key === DESIGN_ASSIGNMENT_KEY) {
    return getActiveProjectStorage().readJson("design-assignments", { legacyKey: key, preserveLegacyKey: true, fallback });
  }
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function truthy(value) {
  return ["1", "TRUE", "YES", "Y", "X", "ON"].includes(String(value || "").trim().toUpperCase());
}

function resolvePosterAssets(unit) {
  if (!unit) return { badges: [], pin2D: pinAssets.pin2D };
  const code = normalizeUnitCode(unit.unitCode);
  const saved = readPosterValue(loadJson(DESIGN_ASSIGNMENT_KEY, {}), unit?.posterCode || code) || {};

  const explicitHouse = findCatalogAsset(houseCatalog, unit.houseModel);
  const autoHouse = resolveArchitectureHouseAsset(unit, houseCatalog).asset;
  const house = explicitHouse || autoHouse || null;
  const amenity1 = amenityCatalog.find((item) => item.id === saved.amenity1Id)
    || findCatalogAsset(amenityCatalog, unit.amenity1)
    || amenityCatalog[0];
  const amenity2 = amenityCatalog.find((item) => item.id === saved.amenity2Id)
    || findCatalogAsset(amenityCatalog, unit.amenity2)
    || amenityCatalog[1]
    || amenityCatalog[0];
  const logo = Object.prototype.hasOwnProperty.call(saved, "logoId")
    ? logoCatalog.find((item) => item.id === saved.logoId)
    : (findCatalogAsset(logoCatalog, unit.logoVariant) || logoCatalog.find((item) => item.id === "LOGO_WHITE"));

  const badgeIds = Object.prototype.hasOwnProperty.call(saved, "badges")
    ? saved.badges
    : [
        truthy(unit.showHotDeal) ? "BADGE_HOT_DEAL" : null,
        truthy(unit.showEarlyMoveIn) ? "BADGE_VE_O_SOM" : null,
      ].filter(Boolean);

  return {
    houseImage: house?.src ?? assetLibrary.houses[unit.houseModel] ?? null,
    floorplanImage: assetLibrary.floorplans[unit.floorplan] ?? null,
    amenity1Image: amenity1?.src ?? assetLibrary.amenities[unit.amenity1] ?? null,
    amenity2Image: amenity2?.src ?? assetLibrary.amenities[unit.amenity2] ?? null,
    logoImage: logo?.src ?? null,
    badges: (badgeIds || []).map((id) => badgeCatalog.find((item) => item.id === id)).filter(Boolean),
    pin3D: saved.pin3DVisible ? pinAssets.pin3D : null,
    pin2D: pinAssets.pin2D,
  };
}

export default function FloorplanFineTune({
  unit,
  locatorResult,
  pageRender,
  initialView,
  onCancel,
  onSave,
  canEditRoadWidth,
  onCandidateChange,
  onRenderVectorPreview,
  initialOverlay,
  onBoundaryResult,
  startManual,
  presence,
  onPresenceDetail,
  posterBranding,
  projectId,
  vgpSettings = null,
}) {
  const renderPreviewRef = useRef(onRenderVectorPreview);
  renderPreviewRef.current = onRenderVectorPreview;
  const stableRenderPreview = useCallback((view) => renderPreviewRef.current?.(view), []);
  const posterAssets = resolvePosterAssets(unit);
  if (posterBranding) {
    posterAssets.logoImage = posterBranding.logoImage;
    posterAssets.badges = posterBranding.badges;
  }
  const isVgpBlue = getProjectById(projectId)?.profile?.detail?.template === "vgp-blue";
  const [autoDraftRevision, setAutoDraftRevision] = useState(0);
  const previewingAuto = autoDraftRevision > 0;

  return (
    <UnifiedFloorplanEditor
      key={autoDraftRevision}
      projectId={projectId}
      vgpSettings={vgpSettings}
      unit={unit}
      locatorResult={locatorResult}
      pageRender={pageRender}
      initialView={previewingAuto ? DEFAULT_FLOORPLAN_VIEW : initialView}
      initialOverlay={previewingAuto ? null : initialOverlay}
      previewingAuto={previewingAuto}
      onPreviewAuto={() => setAutoDraftRevision(revision => revision + 1)}
      posterAssets={posterAssets}
      pinSrc={isVgpBlue ? VGP_RED_PIN_SRC : pinAssets.pin2D}
      onCancel={onCancel}
      onSave={onSave}
      canEditRoadWidth={canEditRoadWidth}
      onCandidateChange={onCandidateChange}
      onBoundaryResult={previewingAuto ? undefined : onBoundaryResult}
      startManual={!previewingAuto && startManual}
      presence={presence}
      onPresenceDetail={onPresenceDetail}
      onRenderVectorPreview={stableRenderPreview}
    />
  );
}
