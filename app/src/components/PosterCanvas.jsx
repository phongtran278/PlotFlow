import { readPosterValue } from "../project/InventoryPoster.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import PosterCanvasBase from "./PosterCanvasBase.jsx";
import VspPin3dGridOverlay from "./VspPin3dGridOverlay.jsx";
import VgpDetailPoster from "./VgpDetailPoster.jsx";
import { VGP_PIN_TIP_RATIO, VGP_RED_PIN_SRC, VGP_TOP_IMAGE_HEIGHT } from "./vgpDetailCatalog.js";
import { getProjectById } from "../product/projectCatalog.js";
import PolicyImageOverlay from "./PolicyImageOverlay.jsx";
import CampaignBadgeStrip from "./CampaignBadgeStrip.jsx";
import "./CampaignBadgeStrip.css";
import ArchitectureAutoMatchCard from "./ArchitectureAutoMatchCard.jsx";
import QuickPinOverlay from "./QuickPinOverlay.jsx";
import { applyQuickTextOverride, readQuickTextOverride } from "./QuickTextOverride.jsx";
import ManualFloorplanLocator from "./ManualFloorplanLocator.jsx";
import "./ManualFloorplanLocator.css";
import { findCatalogAsset, houseCatalog, pinAssets } from "../data/assetCatalog.js";
import { resolveArchitectureHouseAsset, withResolvedArchitecture } from "../data/architectureAutoMatch.js";
import { renderPdfPageBase, renderPdfRegion } from "../floorplan/pdfLocator.js";

const MANUAL_FLOORPLAN_KEY = "plotflow-manual-floorplans-v1";
const DESIGN_ASSIGNMENT_KEY = "plotflow-design-assignments-r1";

function normalizeCode(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

function readJson(domain, legacyKey) {
  const value = getActiveProjectStorage().readJson(domain, { legacyKey, preserveLegacyKey: true, fallback: {} });
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function readManualFloorplan(unitCode) {
  const code = normalizeCode(unitCode);
  return code ? (readPosterValue(readJson("manual-floorplans", MANUAL_FLOORPLAN_KEY), code)?.dataUrl || null) : null;
}

function readManualHouse(unitCode) {
  const code = normalizeCode(unitCode);
  if (!code) return null;
  const savedHouseId = readPosterValue(readJson("design-assignments", DESIGN_ASSIGNMENT_KEY), code)?.houseId;
  return findCatalogAsset(houseCatalog, savedHouseId);
}

function saveManualFloorplan(unitCode, payload) {
  const code = normalizeCode(unitCode);
  if (!code || !payload?.dataUrl) return;
  const all = readJson("manual-floorplans", MANUAL_FLOORPLAN_KEY);
  all[code] = payload;
  getActiveProjectStorage().writeJson("manual-floorplans", all, { legacyKey: MANUAL_FLOORPLAN_KEY, preserveLegacyKey: true });
}

function normalizeSidebarPriceText() {
  document.querySelectorAll(".unit-select > span:last-child").forEach((node) => {
    const text = String(node.textContent || "").trim();
    if (!text || text === "—") return;
    const next = text.replace(/,/g, ".");
    if (node.textContent !== next) node.textContent = next;
  });
}

function missingHousePlaceholder(key = "HOUSE ASSET") {
  const safe = String(key || "HOUSE ASSET").replace(/[<>&]/g, "");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="578" viewBox="0 0 1080 578"><rect width="1080" height="578" fill="#f3f5f5"/><rect x="32" y="32" width="1016" height="514" rx="24" fill="none" stroke="#c5cdcb" stroke-width="3" stroke-dasharray="12 10"/><text x="540" y="265" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#67716f">CHƯA CÓ MẪU NHÀ</text><text x="540" y="315" text-anchor="middle" font-family="Arial,sans-serif" font-size="22" fill="#2d3634">${safe}</text><text x="540" y="360" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" fill="#8b9492">Kết nối dữ liệu hoặc chọn mẫu nhà khi cần</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function focusSheetInput() {
  const input = document.getElementById("detail-sheet-url");
  input?.scrollIntoView({ block: "nearest" });
  input?.focus({ preventScroll: true });
}

export default function PosterCanvas({
  lotOverlay,
  previewZoom = 1,
  unit = {},
  assets = {},
  isEditing = false,
  floorplanStatus,
  manualLocateRequest,
  onManualFloorplanLocated,
  onResetHouse,
  floorplanDocument,
  placeholderMode = false,
  automaticBranding,
  ...props
}) {
  const [quickPinMode, setQuickPinMode] = useState(false);
  const [manualLocatorOpen, setManualLocatorOpen] = useState(false);
  const [manualFloorplanImage, setManualFloorplanImage] = useState(() => placeholderMode ? null : readManualFloorplan(unit?.posterCode || unit?.unitCode));
  const [manualLocatorBusy, setManualLocatorBusy] = useState(false);
  const [quickTextOverride, setQuickTextOverride] = useState(() => placeholderMode ? null : readQuickTextOverride(unit?.posterCode || unit?.unitCode));
  const hostRef = useRef(null);
  const [posterTarget, setPosterTarget] = useState(null);
  const [quickControlsTarget, setQuickControlsTarget] = useState(null);
  const [toolbarTarget, setToolbarTarget] = useState(null);

  useEffect(() => {
    if (placeholderMode) {
      setQuickTextOverride(null);
      return undefined;
    }
    const syncQuickText = (event) => {
      const eventCode = normalizeCode(event?.detail?.unitCode);
      if (eventCode && eventCode !== normalizeCode(unit?.unitCode)) return;
      setQuickTextOverride(readQuickTextOverride(unit?.posterCode || unit?.unitCode));
    };
    setQuickTextOverride(readQuickTextOverride(unit?.posterCode || unit?.unitCode));
    window.addEventListener("plotflow-quick-text-updated", syncQuickText);
    window.addEventListener("storage", syncQuickText);
    window.addEventListener("plotflow-unit-settings-reconciled", syncQuickText);
    return () => {
      window.removeEventListener("plotflow-quick-text-updated", syncQuickText);
      window.removeEventListener("storage", syncQuickText);
      window.removeEventListener("plotflow-unit-settings-reconciled", syncQuickText);
    };
  }, [unit?.unitCode, placeholderMode]);

  useEffect(() => {
    setQuickPinMode(false);
    setManualLocatorOpen(false);
    const syncManualFloorplan = () => setManualFloorplanImage(placeholderMode ? null : readManualFloorplan(unit?.posterCode || unit?.unitCode));
    syncManualFloorplan();
    window.addEventListener("plotflow-unit-settings-reconciled", syncManualFloorplan);
    return () => window.removeEventListener("plotflow-unit-settings-reconciled", syncManualFloorplan);
  }, [unit?.unitCode, isEditing, placeholderMode]);

  useEffect(() => {
    if (manualLocateRequest?.code === normalizeCode(unit?.unitCode)) setManualLocatorOpen(true);
  }, [manualLocateRequest, unit?.unitCode]);

  useEffect(() => {
    if (placeholderMode || !hostRef.current?.closest(".round1-canvas")) return;
    function openPinArrange(event) {
      const eventCode = normalizeCode(event?.detail?.unitCode);
      if (eventCode && eventCode !== normalizeCode(unit?.unitCode)) return;
      if (!isEditing) setQuickPinMode(active => event.detail?.toggle ? !active : true);
    }
    function leavePinArrange(event) {
      if (event.key === "Escape") setQuickPinMode(false);
    }
    function dismissOutside(event) {
      if (event.target.closest?.(".poster-canvas, .pin-scale-menu")) return;
      setQuickPinMode(false);
    }
    document.addEventListener("pointerdown", dismissOutside, true);
    window.addEventListener("plotflow-open-pin-arrange", openPinArrange);
    window.addEventListener("keydown", leavePinArrange);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      window.removeEventListener("plotflow-open-pin-arrange", openPinArrange);
      window.removeEventListener("keydown", leavePinArrange);
    };
  }, [isEditing, unit?.unitCode, placeholderMode]);

  useEffect(() => {
    if (!quickPinMode || isEditing) return;
    const unitCode = normalizeCode(unit?.unitCode);
    const publish = (active) => window.dispatchEvent(new CustomEvent("plotflow-pin-arrange-state", { detail: { unitCode, active } }));
    publish(true);
    return () => publish(false);
  }, [quickPinMode, isEditing, unit?.unitCode]);

  useLayoutEffect(() => {
    setPosterTarget(hostRef.current?.querySelector(".poster-canvas") || null);
    setToolbarTarget(hostRef.current?.querySelector(".studio-toolbar") || null);
    setQuickControlsTarget(document.querySelector(".design-assignment-dock") || null);
    normalizeSidebarPriceText();
  });

  const effectiveOverlay = placeholderMode || manualFloorplanImage ? null : lotOverlay;

  const dataResolvedUnit = placeholderMode ? unit : withResolvedArchitecture(unit);
  const resolvedUnit = placeholderMode ? dataResolvedUnit : applyQuickTextOverride(dataResolvedUnit, quickTextOverride);
  const effectivePinSrc = placeholderMode ? null : (assets.pin3D || pinAssets.pin3D);

  const manualHouse = placeholderMode ? null : readManualHouse(unit?.posterCode || unit?.unitCode);
  const sheetHouse = placeholderMode ? null : findCatalogAsset(houseCatalog, unit?.houseModel);
  const houseResolution = placeholderMode ? { asset: null, suggestedHouseModel: "", expectedAssetKey: "" } : resolveArchitectureHouseAsset(resolvedUnit, houseCatalog);
  const resolvedHouse = manualHouse || sheetHouse || houseResolution.asset || null;
  const missingKey = placeholderMode
    ? uiText("Mẫu nhà sẽ hiển thị sau khi có dữ liệu")
    : (resolvedHouse ? "" : (houseResolution.suggestedHouseModel || houseResolution.expectedAssetKey || ""));
  const baseAssets = {
    ...assets,
    badges: placeholderMode ? [] : (assets.badges || []),
    pin3D: effectivePinSrc,
    houseImage: resolvedHouse?.src || (missingKey ? missingHousePlaceholder(missingKey) : null),
    houseMissingKey: missingKey,
    ...(manualFloorplanImage ? { floorplanImage: manualFloorplanImage } : {}),
  };

  function exitLayoutEditing() {
    document.querySelector(".edit-layout-button.active")?.click();
  }

  async function applyManualFloorplan({ pageNumber, x, y, zoom = 180, pdfDoc }) {
    if (!pdfDoc) return;
    try {
      setManualLocatorBusy(true);
      const pageBase = await renderPdfPageBase(pdfDoc, pageNumber, 1.7);
      const pageRender = {
        ...pageBase,
        anchorX: x * pageBase.width,
        anchorY: y * pageBase.height,
        anchorW: 18,
        anchorH: 18,
      };
      const view = { zoom, offsetX: 0, offsetY: 0, highlight: false };
      const crop = await renderPdfRegion(pdfDoc, pageRender, view, {
        outputWidth: 1084,
        includeHighlight: false,
        maxRenderScale: 128,
        independent: true,
        embedForExport: true,
      });
      const payload = { dataUrl: crop.dataUrl, pageNumber, x, y, zoom };
      saveManualFloorplan(unit?.posterCode || unit?.unitCode, payload);
      setManualFloorplanImage(crop.dataUrl);
      setManualLocatorOpen(false);
      onManualFloorplanLocated?.(normalizeCode(unit?.unitCode));
    } finally {
      setManualLocatorBusy(false);
    }
  }

  const manualControl = !placeholderMode && !isEditing && quickControlsTarget && floorplanStatus === "not_found"
    ? createPortal(
        <div className="manual-locator-quick-card">
          <div><span>{uiText("FLOORPLAN")}</span><strong>{uiText("Auto Locate chưa tìm thấy")}</strong></div>
          <button type="button" onClick={() => setManualLocatorOpen(true)}>✎ {uiText("Manual Locate")}</button>
        </div>,
        quickControlsTarget
      )
    : null;

  if (placeholderMode) {
    return (
      <section className="pf-detail-empty-state" aria-label={uiText("Chưa có dữ liệu căn")}>
        <div className="pf-detail-empty-orbit" aria-hidden="true"><i /><i /><i /><b /></div>
        <div className="pf-detail-empty-copy">
          <h3>{uiText("Chưa có dữ liệu căn")}</h3>
          <p>{uiText("Kết nối Google Sheet để xem danh sách căn theo nhóm bàn giao và chọn căn cần xuất.")}</p>
          <div className="pf-detail-empty-actions">
            <button type="button" className="primary" onClick={focusSheetInput}>{uiText("Đi tới ô Google Sheet") + " "}<span aria-hidden="true">→</span></button>
          </div>
        </div>
      </section>
    );
  }

  const activeProject = getProjectById(props.projectId);
  const detailTemplate = activeProject?.profile?.detail?.template || "sales-poster-v1";
  const zoneMasterplan = activeProject?.profile?.sales?.zones?.find(
    (z) => z.masterplan && (!unit?.zone || z.label === unit.zone || z.id === unit.zone)
  )?.masterplan || activeProject?.profile?.sales?.zones?.find((z) => z.masterplan)?.masterplan || null;

  if (detailTemplate === "vgp-blue") {
    return (
      <div ref={hostRef} className="plotflow-poster-host" style={{ display: "contents" }}>
        <VgpDetailPoster
          unit={resolvedUnit}
          assets={{ ...baseAssets, pin2D: VGP_RED_PIN_SRC }}
          previewZoom={previewZoom}
          exportMode={Boolean(props.exportMode)}
          masterplan={zoneMasterplan}
          lotOverlay={effectiveOverlay}
          onEditFloorplan={props.onEditFloorplan}
          vgpSettings={props.vgpSettings}
          legacyPolicyImage={props.policyExportImage}
          onEditAmenity={props.onEditAmenity}
        />
        {posterTarget && createPortal(
          <>
            <QuickPinOverlay
              artboard={posterTarget}
              src={VGP_RED_PIN_SRC}
              placementHeight={VGP_TOP_IMAGE_HEIGHT}
              tipRatio={VGP_PIN_TIP_RATIO}
              active={!props.exportMode && !isEditing && quickPinMode}
              onPlaced={() => setQuickPinMode(false)}
              unitCode={unit?.posterCode || unit?.unitCode}
            />
          </>,
          posterTarget
        )}
      </div>
    );
  }

  return (
    <div ref={hostRef} className="plotflow-poster-host" style={{ display: "contents" }}>
      <PosterCanvasBase
        {...props}
        unit={resolvedUnit}
        assets={baseAssets}
        isEditing={isEditing}
        lotOverlay={effectiveOverlay}
        previewZoom={previewZoom}
      />

      {isEditing && toolbarTarget && createPortal(
        <button type="button" onClick={exitLayoutEditing} style={{ marginLeft: "auto", padding: "8px 12px", borderRadius: 9, fontWeight: 700, cursor: "pointer" }}>
          ✓ {uiText("Exit Edit Layout")}
        </button>,
        toolbarTarget
      )}

      <ArchitectureAutoMatchCard
        unit={unit}
        target={quickControlsTarget}
        isEditing={isEditing}
        manualHouse={manualHouse}
        sheetHouse={sheetHouse}
        onResetHouse={onResetHouse}
      />
      {manualControl}

      {manualLocatorOpen && createPortal(
        <ManualFloorplanLocator
          pdfDoc={floorplanDocument}
          initialPage={1}
          busy={manualLocatorBusy}
          onCancel={() => setManualLocatorOpen(false)}
          onPick={applyManualFloorplan}
        />,
        document.body
      )}

      {posterTarget && createPortal(
        <>
          <CampaignBadgeStrip
            artboard={posterTarget}
            quickControlsTarget={quickControlsTarget}
            isEditing={isEditing}
            unitCode={unit?.posterCode || unit?.unitCode}
            sourceBadges={baseAssets.badges}
            automaticBranding={automaticBranding ?? props.projectId === "vinhomes-saigon-park"}
          />
          {!props.exportMode && !isEditing && props.showPin3dGrid && (
            <VspPin3dGridOverlay
              projectId={props.projectId}
              activeUnitCode={unit?.posterCode || unit?.unitCode}
              visible
              onSelectUnit={props.onSelectPin3dUnit}
            />
          )}
          <QuickPinOverlay artboard={posterTarget} src={effectivePinSrc} active={!isEditing && quickPinMode} onPlaced={() => setQuickPinMode(false)} unitCode={unit?.posterCode || unit?.unitCode} projectId={props.projectId} exportMode={Boolean(props.exportMode)} />
          <PolicyImageOverlay handover={unit?.handover} exportImage={props.policyExportImage} />
        </>,
        posterTarget
      )}
    </div>
  );
}
