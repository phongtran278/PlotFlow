import { FreestyleUnitButton, FreestyleUnitDialog } from "./product/FreestyleUnitDialog.jsx";
import { mergeFreestyleUnits, readFreestyleUnits, writeFreestyleUnits } from "./core/sales/freestyleUnits.js";
import { InventorySourceButton, InventorySourceDialog } from "./product/InventorySourceDialog.jsx";
import { workspaceDesignEnabled } from "./design-system/workspaceDesign.js";
import { loadPolicyImageForExport } from "./components/PolicyImageOverlay.jsx";
import { googleSheetSelection, googleSheetTabUrl, knownSheetTabs, matchingSheetTab, sheetTabNameFromExport } from "./core/sales/googleSheetTabs.js";
import { resolvePosterSalesDefaults } from "./data/posterSalesDefaults.js";
import { posterUnitCode, readInventoryPosterMap } from "./project/InventoryPoster.js";
import { detailPriceRows } from "./core/sales/detailPriceRows.js";
import { checkPublishedPrices } from "./project/WorkspaceRecords.js";
import ArtworkVersions from "./project/ArtworkVersions.jsx";
import { t as uiText } from "./i18n/language.js";
import ArtworkProfile, { artworkSnapshot } from "./project/ArtworkProfile.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import "./App.css";
import PosterCanvas from "./components/PosterCanvas";
import { formatPriceBillions, formatUnitPrice } from "./components/UnitInfoCard";
import CollaboratorCursors, { useCollaboratorCursors } from "./components/CollaboratorCursors.jsx";
import UnitPresence, { getPresenceActivity, useUnitPresence } from "./components/UnitPresence.jsx";
import FloorplanFineTune, { DEFAULT_FLOORPLAN_VIEW } from "./components/FloorplanFineTune";
import DetailUnitSelection from "./components/DetailUnitSelection.jsx";
import PriceLayoutPreview from "./components/PriceLayoutPreview.jsx";
import UnitReviewBar from "./components/UnitReviewBar.jsx";
import AssetPicker from "./components/AssetPicker";
import { readSavedUnitPin } from "./components/QuickPinOverlay.jsx";
import { readQuickTextOverride } from "./components/QuickTextOverride.jsx";
import { assetLibrary } from "./data/assetLibrary";
import {
  amenityCatalog,
  badgeCatalog,
  findCatalogAsset,
  houseCatalog,
  logoCatalog,
  pinAssets,
} from "./data/assetCatalog";
import { matchSaigonParkAmenities, resolveAmenitySlots } from "./data/saigonParkAmenities.js";
import { brandFont, buildBrandFontCss } from "./data/brandConfig";
import { getMemoryProfile } from "./runtime/memoryProfile";
import InventoryTabs from "./product/InventoryTabs.jsx";
import { useProjectContext } from "./project/ProjectContext.jsx";
import { canEditUnitProfiles, canEditWorkspaceDrafts, watchCloudProjectState } from "./project/CloudProjectState.js";
import { readUnitProfiles, saveUnitArchitecture, saveUnitMapField, saveUnitProfile, unitProfileChanges, unitProfileReview, withUnitProfile } from "./core/sales/unitProfiles.js";
import { parseProjectSalesCSV } from "./core/sales/overviewRow.js";
import {
  activeSalesDataset, disconnectSalesSheet, inventoryStorageDomain, isSalesSourceInitialized,
  overviewSalesUnits, readSalesSource, SALES_EVENT, writeSalesSource,
} from "./core/sales/projectSalesSource.js";
import { decodeFloorplanPreview, overlayForFloorplanPreview } from "./floorplan/floorplanPreview.js";
import { needsLegacyHighlightReview } from "./floorplan/legacyHighlightReview.js";
import { automaticLotOverlay, detectAutomaticLotOverlay } from "./floorplan/automaticLotOverlay.js";
import { getGoogleSheetCSVUrl } from "./core/sales/unitImport.js";
import {
  attachMatchToPageRender,
  buildFloorplanIndex,
  FLOORPLAN_FRAME_ASPECT,
  loadBundledManifest,
  normalizeUnitCode,
  openVectorPdf,
  renderPdfPageBase,
  renderPdfRegion,
  resolvePdfSourceUrl,
  resolveUnitsAgainstIndex,
} from "./floorplan/pdfLocator";

const MEMORY_PROFILE = getMemoryProfile();
const PREVIEW_CACHE_LIMIT = Math.max(1, Number(MEMORY_PROFILE.previewCacheTarget) || 2);
const PAGE_CACHE_LIMIT = Math.max(1, Number(MEMORY_PROFILE.pageCacheTarget) || (MEMORY_PROFILE.lowMemory ? 2 : 4));
const DEFAULT_MASTER_PDF_URL = "/masterplan/masterplan.pdf";
const DEFAULT_MASTER_PDF_LABEL = "Masterplan mặc định";
const LEGACY_SHEET_HISTORY_KEY = "plotflow-sheet-history-r1";
const SHEET_TAB_DIRECTORY = "sheet-tab-directory";

const ARTWORK_VERSION_MAX_BYTES = 8 * 1024 * 1024;
const NO_SALES_SOURCE_MESSAGE = "Dán link Google Sheet để tải danh sách căn.";

const EMPTY_UNITS = [];
const SHARED_PROFILE = { physicalOnly: true };
const EMPTY_PREVIEW_UNIT = {
  unitCode: "",
  type: "",
  floors: "",
  handover: "",
  landArea: "",
  constructionArea: "",
  roadWidth: "",
  priceStandard: "",
  priceEarly: "",
  price18: "",
  price24: "",
  price30: "",
  price36: "",
  houseModel: "",
  floorplan: "",
  amenity1: "",
  amenity2: "",
  architectureCode: "",
  architectureLabel: "",
  logoVariant: "",
  showHotDeal: "",
  showEarlyMoveIn: "",
};

const EMPTY_ASSIGNMENT = {
  houseId: null,
  amenity1Id: null,
  amenity2Id: null,
  amenitySuggestions: [],
  logoId: null,
  badges: [],
  pin3DVisible: false,
};

function formatTime(date) {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(date);
}

function loadLocalJson(key, fallback = {}) {
  try {
    return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
  } catch {
    return fallback;
  }
}

function resolveDesignAssignment(unit, designAssignments, rankings = [], matchIndex, isSaigonPark = false) {
  if (!unit?.unitCode) return EMPTY_ASSIGNMENT;
  const code = normalizeUnitCode(unit.unitCode);
  const saved = designAssignments[code] || {};
  const amenity1FromSheet = findCatalogAsset(amenityCatalog, unit?.amenity1);
  const amenity2FromSheet = findCatalogAsset(amenityCatalog, unit?.amenity2);
  const logoFromSheet = findCatalogAsset(logoCatalog, unit?.logoVariant);
  return {
    houseId: saved.houseId ?? null,
    ...resolveAmenitySlots(rankings, matchIndex, saved, {
      amenity1Id: amenity1FromSheet?.id ?? null,
      amenity2Id: amenity2FromSheet?.id ?? null,
    }),
    ...resolvePosterSalesDefaults(unit, saved, logoFromSheet?.id ?? null, isSaigonPark),
    pin3DVisible: saved.pin3DVisible ?? false,
  };
}

function getAssetsForUnit(unit, floorplanImages = {}, assignment = EMPTY_ASSIGNMENT) {
  if (!unit?.unitCode) {
    return { houseImage: null, floorplanImage: null, amenity1Image: null, amenity2Image: null, logoImage: null, badges: [], pin3D: null, pin2D: pinAssets.pin2D };
  }
  const code = normalizeUnitCode(unit.unitCode);
  const house = houseCatalog.find((item) => item.id === assignment.houseId);
  const amenity1 = amenityCatalog.find((item) => item.id === assignment.amenity1Id);
  const amenity2 = amenityCatalog.find((item) => item.id === assignment.amenity2Id);
  const logo = logoCatalog.find((item) => item.id === assignment.logoId);
  const badges = (assignment.badges || []).map((id) => badgeCatalog.find((item) => item.id === id)).filter(Boolean);
  return {
    houseImage: house?.src ?? (unit.houseModel ? assetLibrary.houses[unit.houseModel] : null) ?? null,
    floorplanImage: floorplanImages[code] ?? (unit.floorplan ? assetLibrary.floorplans[unit.floorplan] : null) ?? null,
    amenity1Image: amenity1?.src ?? (unit.amenity1 ? assetLibrary.amenities[unit.amenity1] : null) ?? null,
    amenity2Image: amenity2?.src ?? (unit.amenity2 ? assetLibrary.amenities[unit.amenity2] : null) ?? null,
    logoImage: logo?.src ?? null,
    badges,
    pin3D: assignment.pin3DVisible ? pinAssets.pin3D : null,
    pin2D: pinAssets.pin2D,
  };
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function waitTwoFrames() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function waitForImages(container) {
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(images.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }));
}

function encodeDetailPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(uiText("Xuất PNG thất bại."))), "image/png");
  });
}

async function renderUnitToCanvas(projectId, unit, floorplanImages, assignment, lotOverlay, exportScale, reusable) {
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const policyExportImage = await loadPolicyImageForExport(unit.handover);
  reusable.policyPreviewOnly ||= policyExportImage?.previewOnly === true;
  const exportHost = document.createElement("div");
  Object.assign(exportHost.style, {
    position: "fixed", left: "-100000px", top: "0", width: "1080px", height: "1920px",
    overflow: "visible", pointerEvents: "none", opacity: "1", zIndex: "-9999",
  });
  document.body.appendChild(exportHost);
  const root = createRoot(exportHost);

  try {
    root.render(
      <PosterCanvas
        projectId={projectId}
        unit={unit}
        assets={getAssetsForUnit(unit, floorplanImages, assignment)}
        lotOverlay={lotOverlay}
        isEditing={false}
        previewZoom={1}
        exportMode
        policyExportImage={policyExportImage}
      />
    );
    await waitTwoFrames();
    exportHost.querySelectorAll("img[loading=lazy]").forEach(image => { image.loading = "eager"; });
    await Promise.all([waitForImages(exportHost), document.fonts?.ready]);
    await waitTwoFrames();
    const posterNode = exportHost.querySelector(".poster-canvas");
    if (!posterNode) throw new Error(uiText("Không tìm thấy PosterCanvas của {{1}}.", unit.unitCode));
    const scale = Math.max(1, Math.min(5, Number(exportScale) || 1));
    reusable.fontEmbedCSS ??= getFontEmbedCSS(posterNode);
    return await toCanvas(posterNode, {
      width: 1080,
      height: 1920,
      canvasWidth: 1080 * scale,
      canvasHeight: 1920 * scale,
      pixelRatio: 1,
      fontEmbedCSS: await reusable.fontEmbedCSS,
      backgroundColor: "#087665",
      style: { transform: "none", margin: "0", boxShadow: "none", borderRadius: "0" },
    });
  } finally {
    root.unmount();
    exportHost.remove();
  }
}

function statusLabel(status, overridden) {
  if (overridden) return { icon: "✎", text: uiText("Đã định vị"), className: "ready" };
  if (status === "ready") return { icon: "✓", text: uiText("Đã định vị"), className: "ready" };
  if (status === "review") return { icon: "△", text: uiText("Cần kiểm tra"), className: "review" };
  if (status === "not_found") return { icon: "✕", text: uiText("Chưa tìm thấy"), className: "not-found" };
  return { icon: "·", text: uiText("Chưa dò"), className: "unindexed" };
}

function loadOverrides(inventoryId) {
  try {
    return readInventoryPosterMap(loadLocalJson("plotflow-floorplan-overrides-v6", {}), inventoryId);
  } catch {
    return {};
  }
}

function normalizeSheetHistory(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return { url: item, name: "", lastUsed: 0 };
      if (item && typeof item === "object") return item;
      return null;
    })
    .filter((item) => item?.url && /^https?:\/\//i.test(String(item.url)))
    .slice(0, 10);
}

function readProjectSheetHistory(storage, historyDomain) {
  return normalizeSheetHistory(storage.readJson(historyDomain, {
    version: 1,
    legacyKey: historyDomain === "sheet-history" ? LEGACY_SHEET_HISTORY_KEY : null,
    fallback: [],
  }));
}

function extractSheetId(url = "") {
  return String(url).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1] || "";
}

function fallbackSheetName(url = "") {
  const id = extractSheetId(url);
  return id ? `Google Sheet · ${id.slice(-6)}` : "Google Sheet";
}

function extractFilenameFromDisposition(value = "") {
  const utf = value.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const basic = value.match(/filename=\"?([^\";]+)\"?/i)?.[1];
  const raw = utf || basic || "";
  try { return decodeURIComponent(raw).replace(/\.csv$/i, "").trim(); } catch { return raw.replace(/\.csv$/i, "").trim(); }
}

function loadManuallyLocated(inventoryId) {
  return Object.fromEntries(
    Object.entries(readInventoryPosterMap(loadLocalJson("plotflow-manual-floorplans-v1", {}), inventoryId))
      .filter(([, item]) => item?.dataUrl?.startsWith("data:image/"))
      .map(([code]) => [code, true])
  );
}

function readDetailWorkspace(workspaceKey) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(workspaceKey));
    const codes = Array.isArray(saved?.codes) ? saved.codes.filter(code => typeof code === "string") : [];
    return {
      codes,
      selected: codes.includes(saved?.selected) ? saved.selected : "",
      sheetUrl: typeof saved?.sheetUrl === "string" ? saved.sheetUrl : "",
    };
  } catch {
    return { codes: [], selected: "", sheetUrl: "" };
  }
}

function App() {
  const { projectId, inventoryId } = useProjectContext();
  return <InventoryWorkspace key={`${projectId}:${inventoryId}`} />;
}

function InventoryWorkspace() {
  const { projectId, storage, profile, inventoryId, onInventory } = useProjectContext();
  const sheetFormat = profile?.sales?.inventories?.find(({ id }) => id === inventoryId)?.sheetFormat;
  const historyDomain = inventoryStorageDomain("sheet-history", inventoryId);
  const inventoryLinkDomain = inventoryStorageDomain("sheet-link", inventoryId);
  const usesCommonSheetHistory = historyDomain === "sheet-history";
  const workspaceKey = `plotflow-detail-workspace:${inventoryStorageDomain(projectId, inventoryId)}`;
  const [salesSource, setSalesSource] = useState(() => readSalesSource(projectId, inventoryId));
  const activeDataset = activeSalesDataset(salesSource);
  const freestyleAllowed = workspaceDesignEnabled && projectId === "vinhomes-saigon-park" && inventoryId === "common";
  const [freestyleUnits, setFreestyleUnits] = useState(() => freestyleAllowed ? readFreestyleUnits(projectId, inventoryId) : EMPTY_UNITS);
  const importedUnits = activeDataset?.units ?? EMPTY_UNITS;
  const sourceUnits = useMemo(() => mergeFreestyleUnits(importedUnits, freestyleUnits), [importedUnits, freestyleUnits]);
  const [unitProfiles, setUnitProfiles] = useState(() => readUnitProfiles(projectId));
  const [profileWritable, setProfileWritable] = useState(canEditUnitProfiles);
  const [draftWritable, setDraftWritable] = useState(canEditWorkspaceDrafts);
  const [compassControlsTarget, setCompassControlsTarget] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [reviewedProfileCode, setReviewedProfileCode] = useState(null);
  const sheetUnits = useMemo(() => sourceUnits.map(unit => {
    if (unit.freestyle) return { ...unit, posterCode: posterUnitCode(inventoryId, unit.unitCode) };
    const resolved = { ...withUnitProfile(unit, unitProfiles, SHARED_PROFILE), posterCode: posterUnitCode(inventoryId, unit.unitCode) };
    return projectId === "vinhomes-saigon-park" && !String(resolved.floors ?? "").trim()
      ? { ...resolved, floors: "4" } : resolved;
  }), [sourceUnits, unitProfiles, projectId, inventoryId]);
  const connectedSheetUrl = salesSource.active === "sheet" ? salesSource.sheet?.url || "" : "";
  const [restoredWorkspace] = useState(() => readDetailWorkspace(workspaceKey));
  const [selectedUnitCode, setSelectedUnitCode] = useState(restoredWorkspace.selected);
  const [pricePreviewCount, setPricePreviewCount] = useState(0);
  const [sheetUrl, setSheetUrl] = useState(connectedSheetUrl);
  const [sheetDirectory, setSheetDirectory] = useState(() => storage.readJson(SHEET_TAB_DIRECTORY));
  const [tabPickerOpen, setTabPickerOpen] = useState(false);
  const [selectedSheetTab, setSelectedSheetTab] = useState("");
  const [tabLookup, setTabLookup] = useState("");
  const tabRequestRef = useRef(null);
  const sheetInputSelection = googleSheetSelection(sheetUrl);
  const listedTabs = sheetDirectory?.id === sheetInputSelection?.id ? sheetDirectory?.tabs || [] : [];
  const inventories = profile?.sales?.inventories;
  const cachedSheets = useMemo(() => (inventories || []).filter(item => item.id !== inventoryId)
    .map(({ id }) => {
      const source = readSalesSource(projectId, id).sheet;
      return source && { url: source.url, tabName: source.tabName, label: source.label };
    }), [inventories, inventoryId, projectId]);
  const rememberedTabs = sheetInputSelection && tabPickerOpen
    ? knownSheetTabs(sheetInputSelection.id, [...cachedSheets, salesSource.sheet]) : [];
  const pickerTabs = listedTabs.length ? listedTabs : rememberedTabs;
  const connectedSheetSelection = googleSheetSelection(connectedSheetUrl);
  const savedSheetTab = matchingSheetTab(sheetDirectory, connectedSheetUrl);
  const connectedTabLabel = savedSheetTab?.name || salesSource.sheet?.tabName
    || sheetTabNameFromExport(salesSource.sheet?.label);
  const sharedWorkbookId = sheetDirectory?.id || googleSheetSelection(cachedSheets.find(source =>
    googleSheetSelection(source?.url))?.url)?.id;
  const hasSharedWorkbook = Boolean(sharedWorkbookId && sharedWorkbookId !== sheetInputSelection?.id);
  const [workspaceUnitCodes, setWorkspaceUnitCodes] = useState(() => new Set(restoredWorkspace.codes));
  const [draftUnitCodes, setDraftUnitCodes] = useState(null);
  function saveFreestyleUnit(unit) {
    const next = mergeFreestyleUnits(readFreestyleUnits(projectId, inventoryId), [unit]);
    writeFreestyleUnits(projectId, inventoryId, next);
    setFreestyleUnits(next);
    setWorkspaceUnitCodes(codes => new Set([...codes, unit.unitCode]));
    setSelectedUnitCode(unit.unitCode);
    setDraftUnitCodes(null);
    setPricePreviewCount(0);
  }
  function removeFreestyleUnit(code) {
    const next = readFreestyleUnits(projectId, inventoryId).filter(unit => unit.unitCode !== code);
    writeFreestyleUnits(projectId, inventoryId, next);
    setFreestyleUnits(next);
  }
  const [exportUnitCodes, setExportUnitCodes] = useState(() => new Set());
  const selectableUnits = useMemo(() => {
    const seen = new Set();
    return sheetUnits.filter(({ unitCode }) => {
      if (seen.has(unitCode)) return false;
      seen.add(unitCode);
      return true;
    });
  }, [sheetUnits]);
  const units = useMemo(() => workspaceUnitCodes.size
    ? selectableUnits.filter((unit) => workspaceUnitCodes.has(unit.unitCode))
    : EMPTY_UNITS, [selectableUnits, workspaceUnitCodes]);
  const choosingWorkspace = draftUnitCodes !== null || !units.length;
  const draftCodes = useMemo(() => new Set(selectableUnits
    .filter((unit) => draftUnitCodes?.has(unit.unitCode)).map((unit) => unit.unitCode)), [selectableUnits, draftUnitCodes]);
  const exportUnits = useMemo(() => units.filter((unit) => exportUnitCodes.has(unit.unitCode)), [units, exportUnitCodes]);
  const selectedExportCodes = useMemo(() => new Set(exportUnits.map((unit) => unit.unitCode)), [exportUnits]);
  const [sheetHistory, setSheetHistory] = useState(() => readProjectSheetHistory(storage, historyDomain));
  const [connectionState, setConnectionState] = useState("idle");
  const [message, setMessage] = useState("");
  const sourceBusyRef = useRef(false);
  const sheetRequestRef = useRef(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const [isLayoutEditing, setIsLayoutEditing] = useState(false);
  const previewZoomRef = useRef(0.38);
  const previewZoomLabelRef = useRef(null);
  const [exportScale, setExportScale] = useState(3);
  function readPosterMap(key) {
    return readInventoryPosterMap(loadLocalJson(key, {}), inventoryId);
  }

  function writePosterEntry(key, code, value) {
    const saved = loadLocalJson(key, {});
    localStorage.setItem(key, JSON.stringify({ ...saved, [posterUnitCode(inventoryId, code)]: value }));
  }

  const [designAssignments, setDesignAssignments] = useState(() => readPosterMap("plotflow-design-assignments-r1"));
  const [lotOverlays, setLotOverlays] = useState(() => readPosterMap("plotflow-lot-overlays-r1-v9"));
  const [assetPickerType, setAssetPickerType] = useState(null);
  function toggleAssetPicker(type) {
    setAssetPickerType(current => current === type ? null : type);
  }
  const componentCanvasRef = useRef(null);
  const collaborationSurfaceRef = useRef(null);
  const collaborationWorkspaceRef = useRef(null);
  const collaborationCursorRef = useRef(null);
  const sheetInputRef = useRef(null);
  const autoConnectSheetRef = useRef(false);

  const pdfDocRef = useRef(null);
  const pageCacheRef = useRef(new Map());
  const previewCacheRef = useRef(new Map());
  const previewInFlightRef = useRef(new Map());
  const previewGenerationRef = useRef(0);
  const previewRequestByCodeRef = useRef(new Map());
  const [locatorFileName, setLocatorFileName] = useState("");
  const [locatorSourceMode, setLocatorSourceMode] = useState("link");
  const [locatorUrl, setLocatorUrl] = useState("");
  const [connectedLocatorUrl, setConnectedLocatorUrl] = useState("");
  const [locatorState, setLocatorState] = useState("idle");
  const [locatorMessage, setLocatorMessage] = useState(uiText("Chưa kết nối masterplan. Chỉ index PDF khi bạn chủ động chọn."));
  const [locatorProgress, setLocatorProgress] = useState({ current: 0, total: 0, codes: 0 });
  const [floorplanIndex, setFloorplanIndex] = useState({});
  const [locatorResults, setLocatorResults] = useState({});
  const [floorplanPreviews, setFloorplanPreviews] = useState({});
  const floorplanImages = useMemo(() => Object.fromEntries(
    Object.entries(floorplanPreviews).map(([code, preview]) => [code, preview.dataUrl]),
  ), [floorplanPreviews]);
  const [overrides, setOverrides] = useState(() => loadOverrides(inventoryId));
  const [manuallyLocated, setManuallyLocated] = useState(() => loadManuallyLocated(inventoryId));
  useEffect(() => {
    function applyReconciledUnitSettings() {
      setDesignAssignments(readPosterMap("plotflow-design-assignments-r1"));
      setLotOverlays(readPosterMap("plotflow-lot-overlays-r1-v9"));
      setOverrides(loadOverrides(inventoryId));
      setManuallyLocated(loadManuallyLocated(inventoryId));
      setUnitProfiles(readUnitProfiles(projectId));
    }
    window.addEventListener("plotflow-unit-settings-reconciled", applyReconciledUnitSettings);
    return () => window.removeEventListener("plotflow-unit-settings-reconciled", applyReconciledUnitSettings);
  }, [projectId, inventoryId]);
  const [manualLocateRequest, setManualLocateRequest] = useState(null);
  const issuesDialogRef = useRef(null);
  const [boundaryFailures, setBoundaryFailures] = useState({});
  const [legacyHighlightReview, setLegacyHighlightReview] = useState(null);
  const [fineTuneCandidateIndex, setFineTuneCandidateIndex] = useState(0);
  const [fineTuneManual, setFineTuneManual] = useState(false);
  const [floorplanPresence, setFloorplanPresence] = useState("");
  const fineTuneRequestRef = useRef(0);
  const [fineTuneUnitCode, setFineTuneUnitCode] = useState(null);
  const [fineTunePageRender, setFineTunePageRender] = useState(null);
  const [fineTuneLoading, setFineTuneLoading] = useState(false);

  const selectedUnit = useMemo(
    () => units.find((unit) => unit.unitCode === selectedUnitCode) ?? units[0] ?? null,
    [units, selectedUnitCode]
  );
  const selectedCode = normalizeUnitCode(selectedUnit?.unitCode);
  useEffect(() => {
    if (!selectedUnit) return;
    try {
      sessionStorage.setItem(workspaceKey, JSON.stringify({
        codes: [...workspaceUnitCodes], selected: selectedUnit.unitCode, sheetUrl: connectedSheetUrl,
      }));
    } catch { /* Browser session storage can be unavailable. */ }
  }, [workspaceKey, workspaceUnitCodes, selectedUnit, connectedSheetUrl]);
  const watchingCloud = !choosingWorkspace && Boolean(selectedCode);
  useEffect(() => {
    if (watchingCloud) return watchCloudProjectState(projectId);
  }, [projectId, watchingCloud]);
  const profileSource = sourceUnits.find(unit => unit.unitCode === selectedUnit?.unitCode);
  const profileChanges = unitProfileChanges(profileSource, unitProfiles, SHARED_PROFILE);
  const hasProfile = Object.hasOwn(unitProfiles, selectedCode);
  const ambiguousProfile = selectedCode && sourceUnits.filter(unit => normalizeUnitCode(unit.unitCode) === selectedCode).length > 1;

  function confirmUnitProfile() {
    if (!profileSource || ambiguousProfile || !canEditUnitProfiles()) return;
    try {
      const next = saveUnitProfile(projectId, profileSource, profileChanges, SHARED_PROFILE);
      setUnitProfiles(next || readUnitProfiles(projectId));
      setProfileError(next ? "" : uiText("Hồ sơ vừa thay đổi. Hãy xem lại thông số trước khi lưu."));
    } catch {
      setProfileError(uiText("Không lưu được hồ sơ trên trình duyệt. Vui lòng thử lại."));
    }
  }
  function canEditMapFields(code) {
    return profileWritable && sourceUnits.filter(unit => normalizeUnitCode(unit.unitCode) === code).length === 1;
  }

  function saveMapField(code, key, value) {
    if (!canEditMapFields(code) || !canEditUnitProfiles()) {
      throw new Error(uiText("Không thể chỉnh hồ sơ của căn này."));
    }
    const nextProfiles = saveUnitMapField(projectId, code, key, value);
    if (!nextProfiles) throw new Error(uiText("Thông số chưa hợp lệ."));
    setUnitProfiles(nextProfiles);
  }

  function saveSelectedArchitecture(model) {
    if (!canEditMapFields(selectedCode) || !canEditUnitProfiles()) {
      throw new Error(uiText("Không thể chỉnh hồ sơ của căn này."));
    }
    const next = saveUnitArchitecture(projectId, selectedCode, model);
    if (!next) throw new Error(uiText("Thông số chưa hợp lệ."));
    setUnitProfiles(next);
  }

  const [amenityManifest, setAmenityManifest] = useState(null);
  const isSaigonPark = projectId === "vinhomes-saigon-park";

  useEffect(() => {
    if (!isSaigonPark || !selectedCode || amenityManifest) return;
    let active = true;
    loadBundledManifest().then(manifest => {
      if (active) setAmenityManifest(manifest);
    }).catch(error => {
      if (active) console.warn("Saigon Park amenity locations unavailable", error);
    });
    return () => { active = false; };
  }, [isSaigonPark, selectedCode, amenityManifest]);

  const usesBundledLocator = Boolean(pdfDocRef.current?.__plotflowPreparedMasterplan);
  const selectedAmenityRankings = useMemo(
    () => isSaigonPark ? matchSaigonParkAmenities(selectedCode, amenityManifest) : [],
    [isSaigonPark, selectedCode, amenityManifest]
  );
  // Saved crop candidates refer to this index only in bundled masterplan mode.
  const selectedMatchIndex = usesBundledLocator ? overrides[selectedCode]?.selectedMatchIndex : undefined;
  const selectedLocator = selectedCode ? locatorResults[selectedCode] || null : null;
  const selectedAssignment = useMemo(
    () => resolveDesignAssignment(selectedUnit, designAssignments, selectedAmenityRankings, selectedMatchIndex, isSaigonPark),
    [selectedUnit, designAssignments, selectedAmenityRankings, selectedMatchIndex, isSaigonPark]
  );
  const isFirstAmenity = assetPickerType === "amenity1";
  const amenityField = isFirstAmenity ? "amenity1Id" : "amenity2Id";
  const amenitySuggestion = selectedAssignment.amenitySuggestions[isFirstAmenity ? 0 : 1];

  function assignmentForExport(unit, manifest) {
    const code = normalizeUnitCode(unit.unitCode);
    return resolveDesignAssignment(
      unit, designAssignments, matchSaigonParkAmenities(code, manifest),
      usesBundledLocator ? overrides[code]?.selectedMatchIndex : undefined, isSaigonPark,
    );
  }
  const selectedHouse = findCatalogAsset(houseCatalog, selectedAssignment.houseId)
    || findCatalogAsset(houseCatalog, selectedUnit?.houseModel);
  const selectedAssets = useMemo(
    () => selectedUnit ? getAssetsForUnit(selectedUnit, floorplanImages, selectedAssignment) : getAssetsForUnit(null),
    [selectedUnit, floorplanImages, selectedAssignment]
  );
  function lotOverlayForCrop(code) {
    const saved = lotOverlays[code];
    if (!saved || saved.stale) return null;
    if (saved.cropSignature && saved.cropSignature !== floorplanPreviewSignature(code, locatorResults[code])) return null;
    return saved;
  }
  function automaticOverlayForCrop(code) {
    if (lotOverlays[code]) return null;
    const cached = previewCacheRef.current.get(code);
    return cached?.signature === floorplanPreviewSignature(code, locatorResults[code]) ? cached.automaticOverlay : null;
  }
  const selectedLotOverlay = selectedCode ? overlayForFloorplanPreview(
    floorplanPreviews[selectedCode], floorplanPreviewSignature(selectedCode, selectedLocator), lotOverlays[selectedCode],
  ) : null;
  const profileOpen = Boolean(selectedCode && reviewedProfileCode === selectedCode);
  const profileReview = profileOpen ? unitProfileReview(profileSource, unitProfiles, SHARED_PROFILE) : [];
  const posterText = profileOpen ? readQuickTextOverride(selectedUnit?.posterCode) : {};
  const profileAssignment = designAssignments[selectedCode];
  const savedProfilePin = selectedCode ? readSavedUnitPin(selectedUnit.posterCode) : null;
  const profileAssets = [
    [uiText("Ảnh nhà"), houseCatalog, profileAssignment?.houseId],
    [uiText("Ảnh tiện ích 1"), amenityCatalog, profileAssignment?.amenity1Id],
    [uiText("Ảnh tiện ích 2"), amenityCatalog, profileAssignment?.amenity2Id],
  ].flatMap(([label, catalog, id]) => id ? [{ label, name: catalog.find((item) => item.id === id)?.name }] : []);
  const hasSavedDesign = profileAssets.length > 0 || savedProfilePin || lotOverlays[selectedCode];
  const profileStatus = ambiguousProfile ? uiText("Trùng mã trong bảng")
    : hasProfile ? uiText("Đang dùng hồ sơ đã lưu")
    : hasSavedDesign ? uiText("Có thiết lập đã lưu · Hồ sơ chưa chốt") : uiText("Hồ sơ căn chưa chốt");
  const previewUnit = selectedUnit || EMPTY_PREVIEW_UNIT;

  useEffect(() => {
    setSheetHistory(readProjectSheetHistory(storage, historyDomain));
  }, [storage, historyDomain]);

  useEffect(() => {
    function syncProfiles(event) {
      if (event.key === null || event.key === storage.key("unit-profiles")) setUnitProfiles(readUnitProfiles(projectId));
    }
    function refreshPermissions() {
      setProfileWritable(canEditUnitProfiles());
      setDraftWritable(canEditWorkspaceDrafts());
    }
    setUnitProfiles(readUnitProfiles(projectId));
    window.addEventListener("storage", syncProfiles);
    window.addEventListener("plotflow-cloud-state-status", refreshPermissions);
    return () => {
      window.removeEventListener("storage", syncProfiles);
      window.removeEventListener("plotflow-cloud-state-status", refreshPermissions);
    };
  }, [projectId, storage]);

  useEffect(() => { setProfileError(""); }, [selectedCode]);

  useEffect(() => () => {
    sheetRequestRef.current?.abort();
    tabRequestRef.current?.abort();
  }, []);

  useEffect(() => {
    if (autoConnectSheetRef.current) return;
    if (!usesCommonSheetHistory) {
      const assignedUrl = storage.readJson(inventoryLinkDomain);
      const targetUrl = typeof assignedUrl === "string" ? assignedUrl : connectedSheetUrl || restoredWorkspace.sheetUrl;
      if (!targetUrl) return;
      autoConnectSheetRef.current = true;
      void connectGoogleSheet(targetUrl, { restore: true, refresh: targetUrl === connectedSheetUrl });
      return;
    }
    if (connectedSheetUrl) {
      autoConnectSheetRef.current = true;
      void connectGoogleSheet(connectedSheetUrl, { restore: true, refresh: true });
      return;
    }
    if (isSalesSourceInitialized(projectId, inventoryId)) return;
    const targetUrl = restoredWorkspace.sheetUrl || sheetHistory[0]?.url;
    if (!targetUrl) return;
    autoConnectSheetRef.current = true;
    void connectGoogleSheet(targetUrl, { restore: true });
  }, [connectedSheetUrl, restoredWorkspace, sheetHistory, projectId, inventoryId, usesCommonSheetHistory, storage, inventoryLinkDomain]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(SALES_EVENT, {
      detail: { projectId, inventoryId, units: overviewSalesUnits(salesSource, unitProfiles, freestyleUnits), status: connectionState, source: salesSource.active },
    }));
  }, [projectId, inventoryId, salesSource, unitProfiles, connectionState, freestyleUnits]);

  const locatorSummary = useMemo(() => {
    const values = units.map((unit) => locatorResults[normalizeUnitCode(unit.unitCode)]).filter(Boolean);
    return {
      ready: values.filter((item) => item.status === "ready" || overrides[item.unitCode] || manuallyLocated[item.unitCode]).length,
      review: values.filter((item) => item.status === "review" && !overrides[item.unitCode]).length,
      notFound: values.filter((item) => item.status === "not_found" && !manuallyLocated[item.unitCode]).length,
    };
  }, [units, locatorResults, overrides, manuallyLocated]);

  useEffect(() => {
    if (!brandFont.regular && !brandFont.medium && !brandFont.semibold && !brandFont.bold) return;
    const style = document.createElement("style");
    style.dataset.plotflowBrandFont = "true";
    style.textContent = `${buildBrandFontCss()}\n:root{--plotflow-brand-font:'${brandFont.family}',Arial,sans-serif;}`;
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  function setDetailPreviewZoom(nextValue) {
    const current = previewZoomRef.current;
    const requested = typeof nextValue === "function" ? nextValue(current) : nextValue;
    const numeric = Number(requested);
    const next = Number(Math.min(1, Math.max(0.2, Number.isFinite(numeric) ? numeric : current)).toFixed(3));
    previewZoomRef.current = next;

    const host = componentCanvasRef.current;
    if (host) host.style.setProperty("--detail-preview-zoom", String(next));
    if (previewZoomLabelRef.current) previewZoomLabelRef.current.textContent = `${Math.round(next * 100)}%`;
  }

  function fitPreview() {
    const host = componentCanvasRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const availableW = Math.max(360, rect.width - 390);
    const availableH = Math.max(420, window.innerHeight - rect.top - 40);
    const next = Math.min(1, availableW / 1080, availableH / 1920);
    setDetailPreviewZoom(next);
  }

  useEffect(() => {
    if (choosingWorkspace || isLayoutEditing || fineTuneUnitCode) return;
    const timer = setTimeout(fitPreview, 30);
    window.addEventListener("resize", fitPreview);
    return () => { clearTimeout(timer); window.removeEventListener("resize", fitPreview); };
  }, [choosingWorkspace, isLayoutEditing, fineTuneUnitCode]);

  useEffect(() => {
    function keydown(event) {
      if (event.shiftKey && event.key === "1") { event.preventDefault(); fitPreview(); }
      if ((event.metaKey || event.ctrlKey) && event.key === "0") { event.preventDefault(); setDetailPreviewZoom(1); }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);

  function patchSelectedAssignment(patch) {
    if (!selectedUnit) return;
    const code = normalizeUnitCode(selectedUnit.unitCode);
    const assignments = readPosterMap("plotflow-design-assignments-r1");
    const next = { ...assignments[code], ...resolveDesignAssignment(selectedUnit, assignments), ...patch };
    delete next.amenitySuggestions;
    // Preserve explicit choices without saving defaults as manual selections.
    if (isSaigonPark) {
      for (const field of ["amenity1Id", "amenity2Id", "logoId", "badges"]) {
        if (!Object.hasOwn(assignments[code] ?? {}, field) && !Object.hasOwn(patch, field)) delete next[field];
      }
    }
    writePosterEntry("plotflow-design-assignments-r1", code, next);
    setDesignAssignments({ ...assignments, [code]: next });
  }

  function selectHouse(houseId) {
    patchSelectedAssignment({ houseId });
    setAssetPickerType(null);
  }

  function toggleBadge(id) {
    const current = selectedAssignment.badges || [];
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-2);
    patchSelectedAssignment({ badges: next, badgeOverride: true });
  }

  function viewSignature(view) {
    const v = { ...DEFAULT_FLOORPLAN_VIEW, ...(view || {}) };
    return JSON.stringify({ zoom: v.zoom, offsetX: v.offsetX, offsetY: v.offsetY });
  }

  function saveSheetHistoryEntry(url, suggestedName) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl) return;
    const current = readProjectSheetHistory(storage, historyDomain);
    const previous = current.find((item) => item.url === cleanUrl);
    const entry = {
      url: cleanUrl,
      name: previous?.name || suggestedName || fallbackSheetName(cleanUrl),
      lastUsed: Date.now(),
    };
    const next = [entry, ...current.filter((item) => item.url !== cleanUrl)]
      .sort((a, b) => (b.lastUsed || 0) - (a.lastUsed || 0))
      .slice(0, 10);
    setSheetHistory(next);
    storage.writeJson(historyDomain, next, { version: 1 });
  }

  function renameSheetHistory(url) {
    const current = readProjectSheetHistory(storage, historyDomain);
    const item = current.find((entry) => entry.url === url);
    const nextName = window.prompt(uiText("Tên hiển thị của Google Sheet"), item?.name || fallbackSheetName(url));
    if (!nextName?.trim()) return;
    const next = current.map((entry) => entry.url === url ? { ...entry, name: nextName.trim() } : entry);
    setSheetHistory(next);
    storage.writeJson(historyDomain, next, { version: 1 });
  }

  function removeSheetHistory(url) {
    const next = readProjectSheetHistory(storage, historyDomain).filter((entry) => entry.url !== url);
    setSheetHistory(next);
    storage.writeJson(historyDomain, next, { version: 1 });
    window.requestAnimationFrame(() => sheetInputRef.current?.focus({ preventScroll: true }));
  }

  function updateSheetUrl(input) {
    tabRequestRef.current?.abort();
    tabRequestRef.current = null;
    setTabLookup("");
    setTabPickerOpen(false);
    setSelectedSheetTab("");
    setSheetUrl(input);
  }

  async function openSheetTabPicker(input = sheetUrl, { reuse = false } = {}) {
    const selection = googleSheetSelection(input);
    if (!selection) {
      setTabLookup("invalid");
      return;
    }
    tabRequestRef.current?.abort();
    tabRequestRef.current = null;
    if (reuse) setSheetUrl(input);
    setTabPickerOpen(true);
    setSelectedSheetTab(selection.gid ?? "");
    if (reuse && sheetDirectory?.id === selection.id && sheetDirectory.tabs?.length) {
      setTabLookup("");
      return;
    }
    const request = new AbortController();
    tabRequestRef.current = request;
    setTabLookup("loading");
    try {
      const response = await fetch(`/v1/google-sheet-tabs?id=${encodeURIComponent(selection.id)}`, {
        cache: "no-store", signal: request.signal,
      });
      const payload = response.ok ? await response.json() : null;
      if (!Array.isArray(payload?.tabs) || !payload.tabs.length) throw new Error("Tabs unavailable");
      if (request.signal.aborted) return;
      const loaded = { id: selection.id, tabs: payload.tabs };
      setSheetDirectory(loaded);
      setTabLookup("");
    } catch {
      if (!request.signal.aborted) setTabLookup("unavailable");
    } finally {
      if (tabRequestRef.current === request) tabRequestRef.current = null;
    }
  }

  function submitSheetConnection(event) {
    event.preventDefault();
    const selection = googleSheetSelection(sheetUrl);
    const tab = pickerTabs.find(item => item.gid === selectedSheetTab);
    if (selection && tabPickerOpen && tab) {
      const target = googleSheetTabUrl(selection.id, tab.gid);
      void connectGoogleSheet(target, { refresh: target === connectedSheetUrl, tabName: tab.name });
      return;
    }
    if (selection && selection.gid === null) {
      if (!tabPickerOpen) void openSheetTabPicker();
      return;
    }
    void connectGoogleSheet(sheetUrl, { refresh: sheetUrl.trim() === connectedSheetUrl });
  }

  async function fetchSheetData(sourceUrl, signal) {
    let csvUrl;
    try {
      csvUrl = getGoogleSheetCSVUrl(sourceUrl);
    } catch {
      throw new Error(uiText("Invalid Google Sheets link. Copy the link from the Sheet you want to use."));
    }
    let response;
    try {
      response = await fetch(csvUrl, { cache: "no-store", signal });
    } catch {
      throw new Error(uiText("Check your connection and the Google Sheet viewing permissions, then try again."));
    }
    if (response.status === 401 || response.status === 403 || (response.ok && response.headers.get("content-type")?.includes("text/html"))) {
      throw new Error(uiText("PlotFlow cannot read this Sheet. Check that the link grants viewing access or use a different Sheet."));
    }
    if (response.status === 404) throw new Error(uiText("Sheet not found. Copy the link from the correct Google Sheets tab."));
    if (!response.ok) throw new Error(uiText("Không tải được Google Sheet ({{1}}).", response.status));
    const importedUnits = await parseProjectSalesCSV(await response.text(), sheetFormat);
    if (!importedUnits.length) throw new Error(uiText("No units found. Check that the selected Sheet tab has data and a unit code column."));
    const disposition = response.headers?.get?.("content-disposition") || "";
    const displayName = extractFilenameFromDisposition(disposition) || fallbackSheetName(sourceUrl);
    return { units: importedUnits, displayName };
  }

  function commitSalesSource(next) {
    const saved = writeSalesSource(projectId, next, inventoryId);
    setSalesSource(next);
    return saved;
  }

  async function connectGoogleSheet(sourceUrl = sheetUrl, { restore = false, refresh = false, tabName } = {}) {
    const targetUrl = sourceUrl.trim();
    if (!targetUrl || sourceBusyRef.current) return;
    sourceBusyRef.current = true;
    const request = new AbortController();
    sheetRequestRef.current = request;
    autoConnectSheetRef.current = true;
    try {
      setConnectionState("loading");
      setMessage(refresh ? uiText("Đang làm mới Google Sheet…") : uiText("Đang kết nối Google Sheet…"));
      const { units: importedUnits, displayName } = await fetchSheetData(targetUrl, request.signal);
      if (request.signal.aborted) return;
      let releaseCheckFailed = false;
      if (canEditUnitProfiles()) {
        const byCode = new Map(importedUnits.map(row => {
          const unit = row.detail || row;
          const prices = detailPriceRows(unit).map(row => formatPriceBillions(row.value));
          if (prices.length === 4) prices.unshift("—");
          return [normalizeUnitCode(unit.unitCode), prices];
        }));
        try { await checkPublishedPrices(projectId, byCode, inventoryId); }
        catch { releaseCheckFailed = true; }
      }
      if (request.signal.aborted) return;
      const resolvedTab = tabName || matchingSheetTab(sheetDirectory, targetUrl)?.name
        || (salesSource.sheet?.url === targetUrl ? salesSource.sheet.tabName : undefined)
        || sheetTabNameFromExport(displayName);
      const saved = commitSalesSource({
        ...salesSource,
        active: "sheet",
        sheet: { url: targetUrl, label: displayName, tabName: resolvedTab, units: importedUnits, updatedAt: Date.now() },
      });
      if (!restore) {
        saveSheetHistoryEntry(targetUrl, resolvedTab || displayName);
        if (sheetDirectory?.id === googleSheetSelection(targetUrl)?.id && resolvedTab) {
          storage.writeJson(SHEET_TAB_DIRECTORY, sheetDirectory);
        }
        setTabPickerOpen(false);
        setTabLookup("");
        if (!usesCommonSheetHistory) storage.writeJson(inventoryLinkDomain, targetUrl);
      }
      const restoringSelection = restore && (
        !restoredWorkspace.sheetUrl || restoredWorkspace.sheetUrl === targetUrl
      );
      if (!refresh && !restoringSelection) {
        resetWorkspaceSelection();
      } else {
        const importedCodes = new Set([...importedUnits, ...freestyleUnits].map((unit) => unit.unitCode));
        const keepImported = (previous) => previous && new Set([...previous].filter((code) => importedCodes.has(code)));
        setWorkspaceUnitCodes(keepImported);
        setDraftUnitCodes(keepImported);
        setExportUnitCodes(keepImported);
      }
      if (!refresh) setSheetUrl(targetUrl);
      setConnectionState("idle");
      setMessage(releaseCheckFailed ? uiText("Sheet refreshed. Unable to verify prices for Sales artwork.") :
        saved ? "" : uiText("Chỉ dùng dữ liệu trong phiên này vì không lưu được trên trình duyệt."));
    } catch (error) {
      if (request.signal.aborted) return;
      setConnectionState("error");
      setMessage(error.message || uiText("Không tải được Google Sheet."));
    } finally {
      sourceBusyRef.current = false;
      sheetRequestRef.current = null;
    }
  }

  function disconnectGoogleSheet() {
    if (sourceBusyRef.current || !connectedSheetUrl) return;
    const saved = commitSalesSource(disconnectSalesSheet(salesSource));
    setTabPickerOpen(false);
    setTabLookup("");
    if (!usesCommonSheetHistory) storage.writeJson(inventoryLinkDomain, "");
    setSheetUrl("");
    resetWorkspaceSelection();
    setConnectionState("idle");
    setMessage(saved ? uiText("Đã ngắt Google Sheet.") : uiText("Đã ngắt trong phiên này. Trình duyệt không lưu được thay đổi."));
  }

  async function getPageBase(match) {
    const key = `${match.pageNumber}`;
    if (pageCacheRef.current.has(key)) {
      const cached = pageCacheRef.current.get(key);
      pageCacheRef.current.delete(key);
      pageCacheRef.current.set(key, cached);
      return cached;
    }
    while (pageCacheRef.current.size >= PAGE_CACHE_LIMIT) {
      const oldest = pageCacheRef.current.keys().next().value;
      pageCacheRef.current.delete(oldest);
    }
    const task = renderPdfPageBase(pdfDocRef.current, match.pageNumber);
    pageCacheRef.current.set(key, task);
    return task;
  }

  async function getPageRender(match) {
    return attachMatchToPageRender(await getPageBase(match), match);
  }

  function cropSignature(match, index, view) {
    return `${match.pageNumber}:${index}:${match.x}:${match.y}:${JSON.stringify(match.bbox ?? null)}:${viewSignature(view)}`;
  }

  function floorplanPreviewSignature(code, result) {
    if (!result?.matches?.length) return "";
    const override = overrides[code];
    const matchIndex = Math.min(override?.selectedMatchIndex ?? result.selectedMatchIndex ?? 0, result.matches.length - 1);
    const match = result.matches[matchIndex];
    const view = { ...DEFAULT_FLOORPLAN_VIEW, ...(override?.view || {}) };
    return cropSignature(match, matchIndex, view);
  }

  function commitFloorplanPreview(code, signature, dataUrl, overlay, automaticOverlay = null) {
    const cache = previewCacheRef.current;
    cache.delete(code);
    cache.set(code, { signature, dataUrl, overlay, automaticOverlay });
    while (cache.size > PREVIEW_CACHE_LIMIT) {
      const oldest = Array.from(cache.keys()).find((key) => key !== selectedCode) || cache.keys().next().value;
      if (!oldest) break;
      cache.delete(oldest);
    }
    setFloorplanPreviews(Object.fromEntries(cache));
  }

  async function renderFloorplanPreview(code, results = locatorResults) {
    if (!code || !pdfDocRef.current) return null;
    const result = results[code];
    if (!result?.matches?.length) return null;
    const signature = floorplanPreviewSignature(code, result);
    const generation = previewGenerationRef.current;
    const inFlightKey = `${generation}:${code}:${signature}`;
    previewRequestByCodeRef.current.set(code, inFlightKey);
    const cached = previewCacheRef.current.get(code);
    if (cached?.signature === signature) {
      previewCacheRef.current.delete(code);
      previewCacheRef.current.set(code, cached);
      return cached.dataUrl;
    }

    if (previewInFlightRef.current.has(inFlightKey)) return previewInFlightRef.current.get(inFlightKey);

    const task = (async () => {
      const override = overrides[code];
      const matchIndex = Math.min(override?.selectedMatchIndex ?? result.selectedMatchIndex ?? 0, result.matches.length - 1);
      const match = result.matches[matchIndex];
      const pageRender = await getPageRender(match);
      const view = { ...DEFAULT_FLOORPLAN_VIEW, ...(override?.view || {}) };
      const preview = await renderPdfRegion(pdfDocRef.current, pageRender, view, {
        outputWidth: 1084,
        aspect: FLOORPLAN_FRAME_ASPECT,
        includeHighlight: false,
      });
      if (!preview?.dataUrl) return null; // superseded raster request
      const isCurrent = () => generation === previewGenerationRef.current
        && previewRequestByCodeRef.current.get(code) === inFlightKey;
      if (!isCurrent()) return null;
      await decodeFloorplanPreview(preview.dataUrl);
      if (!isCurrent()) return null;

      const auto = !lotOverlays[code] && result.status === "ready" && preview.crop;
      const pinOverlay = auto ? automaticLotOverlay(pageRender, preview.crop) : null;
      const saved = lotOverlayForCrop(code);
      commitFloorplanPreview(code, signature, preview.dataUrl, saved || pinOverlay, pinOverlay);
      if (auto) {
        const overlay = await detectAutomaticLotOverlay(pageRender, preview, isCurrent);
        if (isCurrent() && overlay?.shape) commitFloorplanPreview(code, signature, preview.dataUrl, overlay, overlay);
      }
      return preview.dataUrl;
    })().finally(() => previewInFlightRef.current.delete(inFlightKey));

    previewInFlightRef.current.set(inFlightKey, task);
    return task;
  }

  useEffect(() => {
    if (!pdfDocRef.current || !Object.keys(floorplanIndex).length) return;
    const nextResults = units.length ? resolveUnitsAgainstIndex(units, floorplanIndex) : {};
    previewGenerationRef.current += 1;
    previewCacheRef.current.clear();
    previewInFlightRef.current.clear();
    previewRequestByCodeRef.current.clear();
    setFloorplanPreviews({});
    setLocatorResults(nextResults);
  }, [units, floorplanIndex]);

  useEffect(() => {
    if (!selectedCode || !pdfDocRef.current || !locatorResults[selectedCode]?.matches?.length) return undefined;
    let cancelled = false;
    let idleId = null;
    let timerId = null;

    renderFloorplanPreview(selectedCode, locatorResults)
      .then(() => {
        if (cancelled || !MEMORY_PROFILE.preloadNextUnit) return;
        const selectedIndex = units.findIndex((unit) => normalizeUnitCode(unit.unitCode) === selectedCode);
        if (selectedIndex < 0) return;
        const nextUnit = units[selectedIndex + 1];
        if (!nextUnit) return;
        const preloadCode = normalizeUnitCode(nextUnit.unitCode);
        const preload = async () => {
          if (cancelled) return;
          try { await renderFloorplanPreview(preloadCode, locatorResults); } catch (error) { console.debug("Preview preload skipped", error); }
        };

        if (typeof requestIdleCallback === "function") {
          idleId = requestIdleCallback(() => preload());
        } else {
          timerId = setTimeout(preload, 500);
        }
      })
      .catch((error) => {
        console.error(error);
        if (!cancelled) setLocatorMessage(uiText("Đã index nhưng có lỗi khi render crop preview."));
      });

    return () => {
      cancelled = true;
      if (idleId != null && typeof cancelIdleCallback === "function") cancelIdleCallback(idleId);
      if (timerId != null) clearTimeout(timerId);
    };
  }, [selectedCode, locatorResults, overrides, units]);

  async function indexMasterPdf(source, sourceLabel, sourceType = "upload") {
    try {
      setLocatorState("indexing");
      setBoundaryFailures({});
      setLocatorFileName(sourceLabel);
      setLocatorMessage(sourceType === "link" ? uiText("Đang kết nối PDF từ link...") : sourceType === "local" ? uiText("Đang mở masterplan mặc định...") : uiText("Đang đọc text vector trong PDF..."));
      pageCacheRef.current.clear();
      previewGenerationRef.current += 1;
      previewCacheRef.current.clear();
      previewInFlightRef.current.clear();
      previewRequestByCodeRef.current.clear();
      setFloorplanPreviews({});
      setLocatorResults({});
      setFloorplanIndex({});

      const pdfDoc = await openVectorPdf(source);
      pdfDocRef.current = pdfDoc;
      setLocatorProgress({ current: 0, total: pdfDoc.numPages, codes: 0 });
      setLocatorMessage(uiText("PDF connected · {{1}} pages · đang index text...", pdfDoc.numPages));

      const index = await buildFloorplanIndex(pdfDoc, (progress) => {
        setLocatorProgress({ current: progress.pageNumber, total: progress.totalPages, codes: progress.codes });
        setLocatorMessage(`Indexing page ${progress.pageNumber}/${progress.totalPages} · ${progress.codes.toLocaleString()} mã`);
      });

      setFloorplanIndex(index);
      setLocatorState("ready");
      setLocatorMessage(`Indexed · ${pdfDoc.numPages} pages · ${Object.keys(index).length.toLocaleString()} unit codes found`);
      return true;
    } catch (error) {
      console.error(error);
      pdfDocRef.current = null;
      setLocatorState("error");
      const rawMessage = String(error?.message || "");
      const linkHint = sourceType === "link"
        ? (" " + uiText("Link có thể bị giới hạn quyền truy cập/CORS. Hãy thử link public/direct PDF hoặc Upload PDF."))
        : "";
      setLocatorMessage(`${rawMessage || uiText("Không đọc được PDF vector.")}${linkHint}`);
      return false;
    }
  }

  async function connectBundledMasterplan() {
    if (locatorState === "indexing") return;
    const ok = await indexMasterPdf(DEFAULT_MASTER_PDF_URL, DEFAULT_MASTER_PDF_LABEL, "local");
    if (ok) {
      setConnectedLocatorUrl(DEFAULT_MASTER_PDF_URL);
      setLocatorFileName(DEFAULT_MASTER_PDF_LABEL);
    }
  }

  async function connectMasterPdfLink() {
    if (!locatorUrl.trim() || locatorState === "indexing") return;
    try {
      const resolved = resolvePdfSourceUrl(locatorUrl);
      const label = (() => {
        try {
          const url = new URL(locatorUrl);
          return url.pathname.split("/").filter(Boolean).pop() || url.hostname;
        } catch {
          return "Linked Master PDF";
        }
      })();
      const ok = await indexMasterPdf(resolved, label, "link");
      if (ok) {
        setConnectedLocatorUrl(locatorUrl.trim());
        setLocatorFileName(label);
      }
    } catch (error) {
      setLocatorState("error");
      setLocatorMessage(error.message || uiText("Link PDF không hợp lệ."));
    }
  }

  async function handleMasterPdf(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setConnectedLocatorUrl("");
    await indexMasterPdf(file, file.name, "upload");
    event.target.value = "";
  }

  function closeFineTune() {
    fineTuneRequestRef.current += 1;
    setFineTuneUnitCode(null);
    setFloorplanPresence("");
    setFineTunePageRender(null);
    setFineTuneLoading(false);
  }

  async function loadFineTuneCandidate(code, index, manual = false) {
    const result = locatorResults[code];
    if (!result?.matches[index]) return;
    const request = ++fineTuneRequestRef.current;
    setFineTuneLoading(true);
    setFineTunePageRender(null);
    setIsLayoutEditing(false);
    setFineTuneUnitCode(code);
    setFineTuneCandidateIndex(index);
    setFineTuneManual(manual);
    try {
      const pageRender = await getPageRender(result.matches[index]);
      if (request === fineTuneRequestRef.current) setFineTunePageRender(pageRender);
    } catch (error) {
      if (request === fineTuneRequestRef.current) {
        setLocatorMessage(error.message || uiText("Không mở được bản đồ lô đất."));
        closeFineTune();
      }
    } finally {
      if (request === fineTuneRequestRef.current) setFineTuneLoading(false);
    }
  }

  function openFineTune(code = selectedCode, manual = false) {
    const result = locatorResults[code];
    if (!result?.matches?.length) return;
    const index = Math.min(overrides[code]?.selectedMatchIndex ?? result.selectedMatchIndex ?? 0, result.matches.length - 1);
    return loadFineTuneCandidate(code, index, manual);
  }

  async function saveFineTune(view, overlay, { roadWidth } = {}) {
    const code = fineTuneUnitCode;
    const match = locatorResults[code]?.matches[fineTuneCandidateIndex];
    if (!match || !fineTunePageRender) return;
    const request = fineTuneRequestRef.current;
    const hq = await renderPdfRegion(pdfDocRef.current, fineTunePageRender, view, {
      outputWidth: 1084, aspect: FLOORPLAN_FRAME_ASPECT, includeHighlight: false,
    });
    if (request !== fineTuneRequestRef.current) return;
    if (!hq?.dataUrl) throw new Error(uiText("Khung bản đồ đã đổi. Hãy chờ tải ảnh rồi lưu lại."));
    await decodeFloorplanPreview(hq.dataUrl);
    if (request !== fineTuneRequestRef.current) return;
    const signature = cropSignature(match, fineTuneCandidateIndex, view);
    if (roadWidth) saveMapField(code, "roadWidth", roadWidth);
    const nextOverrides = { ...loadOverrides(inventoryId), [code]: { selectedMatchIndex: fineTuneCandidateIndex, view } };
    const nextLots = { ...readPosterMap("plotflow-lot-overlays-r1-v9"), [code]: { ...overlay, cropSignature: signature, stale: false } };
    previewGenerationRef.current += 1;
    setOverrides(nextOverrides);
    setLotOverlays(nextLots);
    writePosterEntry("plotflow-floorplan-overrides-v6", code, nextOverrides[code]);
    writePosterEntry("plotflow-lot-overlays-r1-v9", code, nextLots[code]);
    commitFloorplanPreview(code, signature, hq.dataUrl, nextLots[code]);
    closeFineTune();
  }

  async function renderFineTuneVectorPreview(view) {
    if (!pdfDocRef.current || !fineTunePageRender) return null;
    return renderPdfRegion(pdfDocRef.current, fineTunePageRender, view, {
      outputWidth: 1640,
      aspect: FLOORPLAN_FRAME_ASPECT,
      includeHighlight: false,
      maxRenderScale: 128,
    });
  }

  useEffect(() => {
    if (!pdfDocRef.current?.__plotflowPreparedMasterplan) return undefined;
    let cancelled = false;
    async function checkLegacyHighlights() {
      const codes = new Set();
      for (const [code, overlay] of Object.entries(lotOverlays)) {
        if (cancelled) return;
        if (overlay?.stale || overlay?.cropSignature || !overlay?.shape?.points?.length) continue;
        const result = locatorResults[code];
        if (!result?.matches?.length || manuallyLocated[code]) continue;
        const override = overrides[code];
        const index = Math.min(override?.selectedMatchIndex ?? result.selectedMatchIndex ?? 0, result.matches.length - 1);
        const match = result.matches[index];
        if (!match || match.bbox) continue;
        try {
          const base = await getPageBase(match);
          if (cancelled) return;
          if (!base.nativeTextCoordinates) continue;
          const native = attachMatchToPageRender(base, match);
          const historical = attachMatchToPageRender({ ...base, nativeTextCoordinates: false }, match);
          const view = { ...DEFAULT_FLOORPLAN_VIEW, ...(override?.view || {}) };
          if (needsLegacyHighlightReview(overlay, native, historical, view)) codes.add(code);
        } catch (error) {
          console.warn(uiText("Không thể kiểm tra tọa độ highlight cũ:"), code, error);
        }
      }
      if (!cancelled) setLegacyHighlightReview({ codes, locatorResults, lotOverlays, overrides });
    }
    void checkLegacyHighlights();
    return () => { cancelled = true; };
  }, [locatorResults, lotOverlays, manuallyLocated, overrides]);

  async function floorplanForExport(unit, scale) {
    const code = normalizeUnitCode(unit?.unitCode);
    const saved = lotOverlayForCrop(code);
    const cached = automaticOverlayForCrop(code);
    const fallback = {
      images: floorplanImages,
      overlay: overlayForFloorplanPreview(
        floorplanPreviews[code], floorplanPreviewSignature(code, locatorResults[code]), lotOverlays[code],
      ),
    };
    if (!pdfDocRef.current) return fallback;
    const result = locatorResults[code];
    if (!result?.matches?.length) return fallback;
    const override = overrides[code];
    const index = Math.min(override?.selectedMatchIndex ?? result.selectedMatchIndex ?? 0, result.matches.length - 1);
    const match = result.matches[index];
    const pageRender = await getPageRender(match);
    const view = { ...DEFAULT_FLOORPLAN_VIEW, ...(override?.view || {}) };
    const vector = await renderPdfRegion(pdfDocRef.current, pageRender, view, {
      outputWidth: Math.max(1084, Math.round(506 * Math.max(1, scale))),
      independent: true,
      embedForExport: true,
      aspect: FLOORPLAN_FRAME_ASPECT,
      includeHighlight: false,
      maxRenderScale: 128,
    });
    if (!vector?.dataUrl) return fallback;
    const useAutomatic = !lotOverlays[code] && result.status === "ready";
    const overlay = useAutomatic
      ? (cached?.shape ? cached : await detectAutomaticLotOverlay(pageRender, vector, () => true))
      : saved;
    return { images: { ...floorplanImages, [code]: vector.dataUrl }, overlay };
  }

  const legacyReviewCodes = legacyHighlightReview?.locatorResults === locatorResults
    && legacyHighlightReview.lotOverlays === lotOverlays && legacyHighlightReview.overrides === overrides
    ? legacyHighlightReview.codes : null;

  const issues = units.flatMap((unit) => {
    const code = normalizeUnitCode(unit.unitCode);
    const result = locatorResults[code];
    if (!result) return [];
    if (result.status === "not_found") {
      return manuallyLocated[code] ? [] : [{ code, unitCode: unit.unitCode, text: uiText("Bản đồ · Không tìm thấy mã lô"), action: uiText("Mở bản đồ và chọn vị trí thủ công"), kind: "missing" }];
    }
    const items = [];
    if (result.status === "review" && !overrides[code]) {
      items.push({ code, unitCode: unit.unitCode, text: uiText("Bản đồ · Có {{1}} vị trí khác nhau có cùng mã", result.positionGroups.length), action: uiText("Mở bản đồ và xác nhận vị trí"), kind: "candidate" });
    }
    if (legacyReviewCodes?.has(code) && !manuallyLocated[code]) {
      items.push({ code, unitCode: unit.unitCode, text: uiText("Highlight · Mã lô nằm ngoài vùng tô cũ"), action: uiText("Mở bản đồ để kiểm tra và dò lại viền"), kind: "legacy-highlight" });
    }
    const index = overrides[code]?.selectedMatchIndex ?? result.selectedMatchIndex;
    if (boundaryFailures[code] === index && !lotOverlayForCrop(code)?.shape?.points?.length) {
      items.push({ code, unitCode: unit.unitCode, text: uiText("Highlight · Chưa xác định được viền lô"), action: uiText("Mở Highlight thủ công"), kind: "boundary" });
    }
    return items;
  });

  function openIssue(issue) {
    issuesDialogRef.current?.close();
    setSelectedUnitCode(issue.unitCode);
    if (issue.kind === "missing") setManualLocateRequest({ code: issue.code });
    else openFineTune(issue.code, issue.kind === "boundary");
  }

  function resetWorkspaceSelection() {
    try { sessionStorage.removeItem(workspaceKey); }
    catch { /* Browser session storage can be unavailable. */ }
    setWorkspaceUnitCodes(new Set());
    setDraftUnitCodes(null);
    setExportUnitCodes(new Set());
    setSelectedUnitCode("");
    setPricePreviewCount(0);
    setExportMessage("");
    setAssetPickerType(null);
    setIsLayoutEditing(false);
    closeFineTune();
  }

  function updateSelection(setSelection, codes, checked) {
    setSelection((previous) => {
      const next = new Set(previous);
      for (const code of codes) {
        if (checked) next.add(code);
        else next.delete(code);
      }
      return next;
    });
  }

  function openWorkspace() {
    if (!draftCodes.size) return;
    setWorkspaceUnitCodes(draftCodes);
    setDraftUnitCodes(null);
    setExportUnitCodes((previous) => new Set([...previous].filter((code) => draftCodes.has(code))));
    setExportMessage("");
    if (!draftCodes.has(selectedUnitCode)) {
      setSelectedUnitCode(selectableUnits.find((unit) => draftCodes.has(unit.unitCode)).unitCode);
    }
  }

  async function renderArtworkVersion(unit) {
    const manifest = amenityManifest ?? (isSaigonPark ? await loadBundledManifest().catch(() => null) : null);
    const assignment = assignmentForExport(unit, manifest);
    const { images, overlay } = await floorplanForExport(unit, 3);
    const canvas = await renderUnitToCanvas(projectId, unit, images, assignment, overlay, 3, {});
    let smaller;
    try {
      let blob = await encodeDetailPng(canvas);
      if (blob.size <= ARTWORK_VERSION_MAX_BYTES) return blob;
      smaller = document.createElement("canvas");
      for (const scale of [2, 1]) {
        smaller.width = 1080 * scale;
        smaller.height = 1920 * scale;
        const context = smaller.getContext("2d");
        context.imageSmoothingQuality = "high";
        context.drawImage(canvas, 0, 0, smaller.width, smaller.height);
        blob = await encodeDetailPng(smaller);
        if (blob.size <= ARTWORK_VERSION_MAX_BYTES) return blob;
      }
      return blob;
    } finally {
      canvas.width = 0;
      if (smaller) smaller.width = 0;
    }
  }

  const readArtworkVersion = () => artworkSnapshot(componentCanvasRef.current?.querySelector(".poster-canvas"));

  async function exportDetailPngs(targets) {
    if (!targets.length || isExporting) return;
    const total = targets.length;
    try {
      setIsExporting(true);
      setIsLayoutEditing(false);
      setExportProgress({ current: 0, total });
      const zip = total > 1 ? new (await import("jszip")).default() : null;
      const reusable = {};
      const manifest = amenityManifest ?? (isSaigonPark ? await loadBundledManifest().catch(() => null) : null);
      for (const [index, unit] of targets.entries()) {
        setExportProgress({ current: index + 1, total });
        setExportMessage(uiText("Đang xuất {{1}}/{{2}} · {{3}}", index + 1, total, unit.unitCode));
        const assignment = assignmentForExport(unit, manifest);
        const { images, overlay } = await floorplanForExport(unit, exportScale);
        const filename = `${unit.unitCode}.png`;
        const canvas = await renderUnitToCanvas(projectId, unit, images, assignment, overlay, exportScale, reusable);
        const blob = await encodeDetailPng(canvas).finally(() => { canvas.width = 0; });
        if (zip) zip.file(filename, blob);
        else {
          downloadBlob(blob, filename);
          setExportMessage(uiText("Đã xuất {{1}}", filename));
        }
      }
      if (zip) {
        setExportMessage(uiText("Đang đóng gói ZIP…"));
        const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
        downloadBlob(blob, `PlotFlow_Export_${total}_Units.zip`);
        setExportMessage(uiText("Đã xuất {{1}} PNG", total));
      }
      if (reusable.policyPreviewOnly) {
        setExportMessage(current => current + " " + uiText("Ảnh chính sách đang dùng bản xem trước. Tải lại ảnh gốc trên trình duyệt này để xuất nét hơn."));
      }
    } catch (error) { setExportMessage(error.message || uiText("Xuất PNG thất bại.")); }
    finally { setIsExporting(false); }
  }

  const presenceActivity = getPresenceActivity({
    floorplan: fineTuneUnitCode, layout: isLayoutEditing, asset: assetPickerType,
  });
  const collaborationUnit = choosingWorkspace ? "" : fineTuneUnitCode || selectedCode;
  const cursorSurface = fineTuneUnitCode ? "lot" : isLayoutEditing ? "layout" : "detail";
  const presenceDetail = presenceActivity === "amenity" ? assetPickerType
    : presenceActivity === "lot" ? floorplanPresence : "";
  const participants = useUnitPresence(projectId, collaborationUnit, presenceActivity, collaborationCursorRef, presenceDetail);
  const cursorConnection = useCollaboratorCursors(projectId, collaborationUnit, collaborationCursorRef);
  const assetCollaboration = { connection: cursorConnection, surface: assetPickerType, participants };
  const unitPresence = <UnitPresence participants={participants} activity={presenceActivity} detail={presenceDetail} />;

  const fineTuneUnit = fineTuneUnitCode ? units.find((unit) => normalizeUnitCode(unit.unitCode) === fineTuneUnitCode) : null;
  const fineTuneLocator = locatorResults[fineTuneUnitCode];
  const fineTuneResult = fineTuneLocator ? { ...fineTuneLocator, selectedMatchIndex: fineTuneCandidateIndex } : null;
  const fineTuneOverride = overrides[fineTuneUnitCode];
  const editingSavedCandidate = fineTuneCandidateIndex === (fineTuneOverride?.selectedMatchIndex ?? fineTuneLocator?.selectedMatchIndex ?? 0);
  const fineTuneInitialView = (editingSavedCandidate && fineTuneOverride?.view) || DEFAULT_FLOORPLAN_VIEW;
  const sourceClass = connectionState !== "idle" ? connectionState
    : salesSource.active === "sheet" ? "connected" : salesSource.active || "idle";
  const connectionLabel = sourceClass === "error" ? (activeDataset ? uiText("Đang xem dữ liệu đã lưu") : uiText("Không tải được dữ liệu"))
    : sourceClass === "connected" ? "Google Sheet" : sourceClass === "excel" ? "Excel"
      : sourceClass === "loading" ? uiText("Đang tải") : uiText("Chưa có nguồn dữ liệu");

  const inventoryLabel = uiText(profile?.sales?.inventories?.find(item => item.id === inventoryId)?.label || "Giỏ hàng");
  const sheetConnection = (
    <div className="sheet-connect">
      <form className="sheet-connect-form" onSubmit={submitSheetConnection}>
        <label htmlFor="detail-sheet-url">{uiText("Link Google Sheet")}</label>
        <div className="sheet-connect-row">
          <input id="detail-sheet-url" ref={sheetInputRef} type="url" value={sheetUrl}
            onChange={(event) => updateSheetUrl(event.target.value)} placeholder={uiText("Dán link Google Sheet")}
            disabled={sourceClass === "loading" || isExporting} required />
          <button type="submit" disabled={!sheetUrl.trim() || sourceClass === "loading" || isExporting
            || tabLookup === "loading" || (sheetInputSelection?.gid === null && tabLookup === "unavailable" && !selectedSheetTab)
            || (tabPickerOpen && sheetInputSelection?.gid === null && !selectedSheetTab)}>{uiText("Kết nối")}</button>
        </div>
        <div className="sheet-connect-actions">
          <button type="button" className="refresh-button" onClick={() => openSheetTabPicker()}
            disabled={!sheetUrl.trim() || sourceClass === "loading" || isExporting || tabLookup === "loading"}>{uiText("Chọn tab Google Sheet")}</button>
          {hasSharedWorkbook && <button type="button" className="refresh-button" disabled={sourceClass === "loading" || isExporting}
            onClick={() => openSheetTabPicker(`https://docs.google.com/spreadsheets/d/${sharedWorkbookId}/edit`, { reuse: true })}>{uiText("Dùng file chung")}</button>}
        </div>
        {tabPickerOpen && pickerTabs.length > 0 && (
          <label className="sheet-tab-picker">
            {uiText("Tab cần kết nối")}
            <select value={selectedSheetTab} onChange={event => setSelectedSheetTab(event.target.value)}
              disabled={sourceClass === "loading" || isExporting}>
              <option value="">{uiText("Chọn một tab")}</option>
              {pickerTabs.map(tab => <option key={tab.gid} value={tab.gid}>{tab.name}</option>)}
            </select>
          </label>
        )}
        {tabLookup === "loading" && <small role="status">{uiText("Đang tải danh sách tab…")}</small>}
        {tabLookup === "invalid" && <small role="alert">{uiText("Invalid Google Sheets link. Copy the link from the Sheet you want to use.")}</small>}
        {tabLookup === "unavailable" && <small role="status">{uiText(pickerTabs.length
          ? "Đang hiện các tab đã dùng. Để thêm tab khác, hãy mở tab đó trong Google Sheets và sao chép link."
          : "Không đọc được danh sách tab. Mở tab cần dùng trong Google Sheets rồi sao chép link.")}</small>}
      </form>
      {connectedSheetUrl && (
        <p className="sheet-active-tab"><span>{uiText(connectedTabLabel ? "Tab đang dùng" : "Nguồn đang dùng")}</span>
          {connectedSheetSelection
            ? <a href={googleSheetTabUrl(connectedSheetSelection.id, connectedSheetSelection.gid ?? "0")}
                target="_blank" rel="noopener noreferrer" title={connectedTabLabel || salesSource.sheet?.label}>{connectedTabLabel || salesSource.sheet?.label}</a>
            : <strong>{connectedTabLabel || salesSource.sheet?.label}</strong>}
        </p>
      )}
      {connectedSheetUrl && (
        <div className="sheet-connect-actions">
          <button type="button" className="refresh-button" onClick={() => connectGoogleSheet(connectedSheetUrl, { refresh: true })} disabled={sourceClass === "loading" || isExporting}>{uiText("Cập nhật từ Sheet")}</button>
          <button type="button" className="refresh-button" onClick={disconnectGoogleSheet} disabled={sourceClass === "loading" || isExporting}>{uiText("Ngắt kết nối")}</button>
        </div>
      )}
      {sheetHistory.length > 0 && (
        <details className="sheet-history">
          <summary>{uiText("Sheet gần đây ·") + " "}{sheetHistory.length}</summary>
          {sheetHistory.slice(0, 10).map((item) => (
            <div className={`sheet-history-row ${connectedSheetUrl === item.url ? "active" : ""}`} key={item.url}>
              <button type="button" className="sheet-history-open" title={item.url} onClick={() => connectGoogleSheet(item.url)} disabled={sourceBusyRef.current || isExporting}>
                <strong>{item.name || fallbackSheetName(item.url)}</strong>
                <small>{extractSheetId(item.url).slice(-8) || uiText("Link đã lưu")}</small>
              </button>
              <button type="button" className="sheet-history-icon" title={uiText("Đổi tên")} onClick={() => renameSheetHistory(item.url)}>✎</button>
              <button type="button" className="sheet-history-icon danger" title={uiText("Xóa khỏi danh sách gần đây")} onMouseDown={(e) => e.preventDefault()} onClick={() => removeSheetHistory(item.url)}>×</button>
            </div>
          ))}
        </details>
      )}
      <div className={`connection-status ${sourceClass}`} role="status">
        <div className="status-line"><span className="status-dot" /><strong>{connectionLabel}</strong></div>
        {activeDataset && <p>{activeDataset.label} · {selectableUnits.length}{" " + uiText("căn")}</p>}
        {!activeDataset && <p>{message || uiText(NO_SALES_SOURCE_MESSAGE)}</p>}
        {message && activeDataset && <small>{message}</small>}
        {activeDataset?.updatedAt && <small>{uiText("Lần tải thành công:") + " "}{formatTime(new Date(activeDataset.updatedAt))}</small>}
      </div>
    </div>
  );

  return (
    <div className="plotflow-shell" data-detail-inventory={inventoryId} ref={collaborationWorkspaceRef}>
      {freestyleAllowed && <FreestyleUnitDialog units={sheetUnits} houses={houseCatalog} amenities={amenityCatalog} onSave={saveFreestyleUnit} onRemove={removeFreestyleUnit} />}
      <CollaboratorCursors connection={cursorConnection} surface="workspace" surfaceRef={collaborationWorkspaceRef}
        localSurfaces={[assetPickerType || cursorSurface]} participants={participants} />
      <dialog ref={issuesDialogRef} className="unit-review-dialog" aria-label={uiText("Vấn đề bản đồ")}>
          <section className="unit-review-modal">
            <header className="unit-review-modal-head">
              <h3>{issues.length}{" " + uiText("vấn đề cần kiểm tra")}</h3>
              <button type="button" autoFocus onClick={() => issuesDialogRef.current?.close()} aria-label={uiText("Đóng vấn đề bản đồ")}>×</button>
            </header>
            <ul className="detail-issue-list">
              {issues.map(issue => (
                <li key={`${issue.code}-${issue.kind}`}>
                  <button type="button" onClick={() => openIssue(issue)}>
                    <strong>{issue.unitCode} · {issue.text}</strong>
                    <span>{issue.action} →</span>
                  </button>
                </li>
              ))}
              {!issues.length && <li>{uiText("Không có vấn đề bản đồ cần kiểm tra.")}</li>}
            </ul>
          </section>
      </dialog>
      <aside className="unit-sidebar">
        <div><h1>PlotFlow</h1><p>{uiText("Đời lắm Phong Trần · Plot smarter.")}</p></div>

        <InventoryTabs inventories={profile?.sales?.inventories || []} inventoryId={inventoryId}
          onInventory={onInventory} disabled={sourceClass === "loading" || isExporting || Boolean(fineTuneUnitCode)} />
        {workspaceDesignEnabled ? <>
          <div className="pf-detail-source-entry">
            <InventorySourceButton disabled={isExporting || Boolean(fineTuneUnitCode)} />
            {freestyleAllowed && <FreestyleUnitButton disabled={isExporting || Boolean(fineTuneUnitCode)} />}
            <small>{connectionLabel}{activeDataset ? " · " + selectableUnits.length + " " + uiText("căn") : ""}</small>
          </div>
          <InventorySourceDialog scope={inventoryLabel}>{sheetConnection}</InventorySourceDialog>
        </> : sheetConnection}

        {!choosingWorkspace && <>
        <div className="export-panel">
          <div className="detail-workspace-summary">
            <strong>{units.length}/{selectableUnits.length}{" " + uiText("căn đang mở")}</strong>
            <button type="button" onClick={() => setDraftUnitCodes(new Set(units.map((unit) => unit.unitCode)))}
              disabled={isExporting || sourceClass === "loading" || isLayoutEditing || Boolean(fineTuneUnitCode)}>{uiText("Đổi căn làm việc")}</button>
          </div>
          <div className="unit-list-header"><span>{uiText("CHỌN CĂN VÀ XUẤT ẢNH")}</span><strong>{1080 * exportScale}×{1920 * exportScale}</strong></div>
          <DetailUnitSelection units={units} currentCode={selectedUnit?.unitCode}
            selectedCodes={selectedExportCodes} onSelectionChange={(codes, checked) => updateSelection(setExportUnitCodes, codes, checked)}
            onOpen={(code) => { setSelectedUnitCode(code); closeFineTune(); }}
            disabled={isExporting || sourceClass === "loading"} />
          <div className="export-scale-picker">
            {[1,2,3,4,5].map((scale) => <button key={scale} type="button" className={exportScale === scale ? "active" : ""} onClick={() => setExportScale(scale)}>{scale}×</button>)}
          </div>
          <small className="export-scale-note">{uiText("3× là preset cân bằng. 5× dùng cho zoom sâu / gửi dạng file.")}</small>
          <button type="button" className="export-current-button" onClick={() => exportDetailPngs(selectedUnit ? [selectedUnit] : [])} disabled={!selectedUnit || isExporting || sourceClass === "loading"}>{uiText("Xuất PNG ·") + " "}{selectedUnit?.unitCode || uiText("căn đang xem")}</button>
          <button type="button" className="export-all-button" onClick={() => exportDetailPngs(exportUnits)} disabled={!exportUnits.length || isExporting || sourceClass === "loading"}>
            {exportUnits.length > 1 ? uiText("Xuất ZIP · {{1}} căn", exportUnits.length) : exportUnits.length === 1 ? uiText("Xuất PNG · {{1}} đã chọn", exportUnits[0].unitCode) : uiText("Xuất căn đã chọn")}</button>
          {exportMessage && <div className="export-status"><span>{exportMessage}</span>{isExporting && exportProgress.total > 0 && <div className="export-progress-track"><div className="export-progress-bar" style={{ width: `${(exportProgress.current / exportProgress.total) * 100}%` }} /></div>}</div>}
        </div>

        </>}
        <div className="locator-card" hidden={choosingWorkspace}>
          <div className="unit-list-header"><span>{uiText("FLOORPLAN LOCATOR")}</span><strong>{uiText("ON DEMAND")}</strong></div>
          <button type="button" className="review-issues-button" onClick={connectBundledMasterplan} disabled={!units.length || locatorState === "indexing"}>{locatorState === "indexing" ? "Indexing..." : "Use Bundled Masterplan"}</button>

          <div className="pdf-source-tabs">
            <button type="button" className={locatorSourceMode === "link" ? "active" : ""} onClick={() => setLocatorSourceMode("link")} disabled={locatorState === "indexing"}>{uiText("Link")}</button>
            <button type="button" className={locatorSourceMode === "upload" ? "active" : ""} onClick={() => setLocatorSourceMode("upload")} disabled={locatorState === "indexing"}>{uiText("Upload")}</button>
          </div>

          {locatorSourceMode === "link" ? (
            <div className="pdf-link-connect">
              <input type="url" value={locatorUrl} onChange={(e) => setLocatorUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") connectMasterPdfLink(); }} placeholder={uiText("Paste direct/public PDF link...")} disabled={locatorState === "indexing"} />
              <button type="button" onClick={connectMasterPdfLink} disabled={!locatorUrl.trim() || locatorState === "indexing"}>{locatorState === "indexing" ? "Indexing..." : connectedLocatorUrl && connectedLocatorUrl !== DEFAULT_MASTER_PDF_URL ? "Reconnect & Index" : "Connect & Index"}</button>
              <small>{uiText("Không tự tải PDF khi mở app để giữ startup nhẹ.")}</small>
            </div>
          ) : (
            <label className={`master-pdf-button ${locatorState === "indexing" ? "disabled" : ""}`}>
              {locatorFileName && !connectedLocatorUrl ? "Replace Master PDF" : "Upload Master PDF"}
              <input type="file" accept="application/pdf,.pdf" onChange={handleMasterPdf} disabled={locatorState === "indexing"} hidden />
            </label>
          )}

          {locatorFileName && (
            <div className="locator-file">
              <div><strong>{locatorFileName}</strong><span>{connectedLocatorUrl === DEFAULT_MASTER_PDF_URL ? "Bundled PDF · On demand" : connectedLocatorUrl ? "Linked PDF · Text Anchor Mode" : "Uploaded PDF · Text Anchor Mode"}</span></div>
              <em>{connectedLocatorUrl === DEFAULT_MASTER_PDF_URL ? "LOCAL" : connectedLocatorUrl ? "LINK" : "FILE"}</em>
            </div>
          )}

          <div className={`locator-status ${locatorState}`}>
            <span>{locatorMessage}</span>
            {locatorState === "indexing" && <div className="locator-progress"><i style={{ width: `${locatorProgress.total ? (locatorProgress.current / locatorProgress.total) * 100 : 0}%` }} /></div>}
          </div>

          {locatorState === "ready" && (
            <div className="locator-summary">
              <div><strong>{locatorSummary.ready}</strong><span>{uiText("Ready")}</span></div>
              <div><strong>{locatorSummary.review}</strong><span>{uiText("Review")}</span></div>
              <div><strong>{locatorSummary.notFound}</strong><span>{uiText("Not Found")}</span></div>
            </div>
          )}
          <button type="button" className="review-issues-button" data-issue-count={issues.length} aria-haspopup="dialog" onClick={() => issuesDialogRef.current?.showModal()} disabled={!issues.length || isExporting}>{uiText("Vấn đề bản đồ")}</button>
        </div>

        <div className="unit-list-header"><span>{uiText("UNITS")}</span><strong>{units.length}</strong></div>
        <div className="unit-selector">
          {units.map((unit) => {
            const code = normalizeUnitCode(unit.unitCode);
            const result = locatorResults[code];
            const badge = statusLabel(result?.status, overrides[code] || manuallyLocated[code]);
            return (
              <button key={unit.unitCode} className={`unit-select ${selectedUnit?.unitCode === unit.unitCode ? "active" : ""}`} onClick={() => { setSelectedUnitCode(unit.unitCode); closeFineTune(); }} disabled={isExporting}>
                <span className="unit-main"><strong>{unit.unitCode}</strong><em className={`floorplan-badge ${badge.className}`}>{badge.icon} {badge.text}</em></span>
                <span>{formatUnitPrice(unit.priceEarly)}</span>
              </button>
            );
          })}
        </div>
      </aside>

      <main ref={collaborationSurfaceRef} data-collaboration-surface className={`component-stage pf-cursor-surface ${choosingWorkspace ? "detail-workspace-setup-mode" : ""} ${isLayoutEditing ? "layout-studio-mode" : ""} ${fineTuneUnitCode ? "finetune-mode" : ""} ${!choosingWorkspace && !isLayoutEditing && !fineTuneUnitCode ? "detail-preview-stage" : ""}`}>
        <CollaboratorCursors connection={cursorConnection} surface={cursorSurface} surfaceRef={collaborationSurfaceRef} hidden={Boolean(assetPickerType)} participants={participants} />
        {choosingWorkspace ? (
          <section className="detail-workspace-setup" aria-labelledby="detail-workspace-setup-title">
            <h2 id="detail-workspace-setup-title">{selectableUnits.length ? uiText("Chọn căn làm việc") : uiText("Kết nối giỏ hàng")}</h2>
            {selectableUnits.length ? (
              <>
                <p>{uiText("Đã đọc") + " "}{selectableUnits.length}{" " + uiText("căn. Chọn các căn cần mở trong Detail.")}</p>
                <DetailUnitSelection units={selectableUnits} selectedCodes={draftCodes}
                  onSelectionChange={(codes, checked) => updateSelection(setDraftUnitCodes, codes, checked)}
                  disabled={sourceClass === "loading"} />
                <div className="detail-workspace-setup-actions">
                  <button type="button" className="export-current-button" onClick={openWorkspace}
                    disabled={!draftCodes.size || sourceClass === "loading"}>
                    {draftCodes.size ? uiText("Mở {{1}} căn", draftCodes.size) : uiText("Mở căn đã chọn")}
                  </button>
                  {!!units.length && <button type="button" onClick={() => setDraftUnitCodes(null)}>{uiText("Hủy")}</button>}
                </div>
              </>
            ) : (
              <p>{uiText("Dán link vào ô Google Sheet để tải danh sách căn.")}</p>
            )}
          </section>
        ) : fineTuneUnitCode ? (
          fineTuneLoading ? <div className="finetune-loading">{uiText("Rendering PDF page…")}</div> : (
            <FloorplanFineTune
              key={`${fineTuneUnitCode}-${fineTuneCandidateIndex}`}
              unit={fineTuneUnit} posterBranding={fineTuneUnit ? getAssetsForUnit(fineTuneUnit, {}, assignmentForExport(fineTuneUnit, amenityManifest)) : null}
              locatorResult={fineTuneResult} pageRender={fineTunePageRender}
              initialView={fineTuneInitialView}
              initialOverlay={editingSavedCandidate ? lotOverlayForCrop(fineTuneUnitCode) : null}
              canEditRoadWidth={canEditMapFields(fineTuneUnitCode)}
              onCancel={closeFineTune} onSave={saveFineTune}
              onCandidateChange={(index) => loadFineTuneCandidate(fineTuneUnitCode, index, fineTuneManual)}
              onRenderVectorPreview={renderFineTuneVectorPreview}
              onBoundaryResult={(accepted) => setBoundaryFailures((previous) => ({
                ...previous, [fineTuneUnitCode]: accepted ? null : fineTuneCandidateIndex,
              }))}
              startManual={fineTuneManual}
              onPresenceDetail={setFloorplanPresence}
              presence={unitPresence}
            />
          )
        ) : (
          <>
            <header className="stage-header">
              <div><span>{isLayoutEditing ? "LAYOUT CALIBRATION" : "COMPONENT PREVIEW"}</span><h2>{isLayoutEditing ? "Edit Layout" : "PlotFlow Preview"}</h2></div>
              <div className="stage-actions">
                <strong>{selectedUnit?.unitCode || "NO DATA"}</strong>
                {unitPresence}
                {usesProjectArtwork && selectedUnit && !isLayoutEditing && <ArtworkProfile inventoryId={inventoryId} projectId={projectId} unit={selectedCode} canvasRef={componentCanvasRef} disabled={pricePreviewCount > 0} />}
                {selectedUnit && !isLayoutEditing && <ArtworkVersions projectId={projectId} code={selectedCode} inventoryId={inventoryId} allowSavedVersions={usesProjectArtwork}
                  readSnapshot={readArtworkVersion} capture={() => renderArtworkVersion(selectedUnit)} exporting={isExporting || sourceClass === "loading"} disabled={pricePreviewCount > 0} />}
                {!isLayoutEditing && (
                  <div className="preview-zoom-controls">
                    <button type="button" onClick={fitPreview}>{uiText("Fit")}</button>
                    <button type="button" onClick={() => setDetailPreviewZoom((z) => z - 0.05)}>−</button>
                    <strong ref={previewZoomLabelRef}>38%</strong>
                    <button type="button" onClick={() => setDetailPreviewZoom((z) => z + 0.05)}>+</button>
                    <button type="button" onClick={() => setDetailPreviewZoom(1)}>100%</button>
                  </div>
                )}
                {!isLayoutEditing && <div ref={setCompassControlsTarget} className="pf-compass-control-slot" />}
                {selectedLocator?.matches?.length > 0 && !isLayoutEditing && <button className="edit-floorplan-top lot-button" onClick={() => openFineTune()}>{uiText("Mở bản đồ lô")}</button>}
              </div>
            </header>
            <div
              ref={componentCanvasRef}
              className="component-canvas round1-canvas"
              style={{ "--detail-preview-zoom": previewZoomRef.current }}
            >
              <PosterCanvas
                key={selectedCode}
                projectId={projectId}
                canAdjustCompass={draftWritable && !isExporting}
                onChangeFloors={selectedUnit && canEditMapFields(selectedCode) && !isLayoutEditing && !isExporting
                  ? value => saveMapField(selectedCode, "floors", value) : null}
                onChangeArchitecture={projectId === "vinhomes-saigon-park" && selectedUnit && canEditMapFields(selectedCode) && !isLayoutEditing && !isExporting
                  ? saveSelectedArchitecture : null}
                compassControlsTarget={compassControlsTarget}
                compassLocalOnly={!profileWritable}
                unit={previewUnit}
                pricePreviewCount={pricePreviewCount}
                assets={selectedAssets}
                isEditing={isLayoutEditing}
                floorplanStatus={selectedLocator?.status}
                manualLocateRequest={manualLocateRequest}
                onManualFloorplanLocated={(code) => {
                  setManualLocateRequest(null);
                  setManuallyLocated(current => ({ ...current, [code]: true }));
                }}
                floorplanDocument={pdfDocRef.current}
                onEditFloorplan={selectedLocator?.matches?.length ? () => openFineTune() : null}
                onChooseAsset={selectedUnit ? toggleAssetPicker : null}
                assetPickerType={assetPickerType}
                onResetHouse={selectedUnit ? () => selectHouse(null) : null}
                lotOverlay={selectedLotOverlay}
                      />

              {selectedUnit && !isLayoutEditing && (
                <aside className="design-assignment-dock">
                  <div className="dock-heading"><span>{uiText("DESIGN ASSIGNMENT")}</span><strong>{selectedUnit.unitCode}</strong></div>
                  <PriceLayoutPreview count={pricePreviewCount} onChange={setPricePreviewCount} />
                  <p className="dock-profile-status">{profileStatus}</p>
                  <details className="dock-unit-profile" key={selectedCode} onToggle={(event) => {
                    setReviewedProfileCode(event.currentTarget.open ? selectedCode : null);
                  }}>
                    <summary>{uiText("Kiểm tra hồ sơ")}{!ambiguousProfile && hasProfile && profileChanges.length > 0
                      ? (" " + uiText("· Có thông số cần xác nhận")) : ""}</summary>
                    {ambiguousProfile ? <p>{uiText("Kiểm tra các dòng trùng mã trước khi chốt hồ sơ.")}</p> : <>
                      {profileChanges.length > 0 && <ul>
                        {profileChanges.map(({ key, label, inProfile, fromList }) => (
                          <li key={key}><strong>{uiText(label)}</strong>{inProfile ? <>{" " + uiText("· Hồ sơ") + " "}{inProfile}{" " + uiText("· Bảng") + " "}{fromList}</> : <>{" " + uiText("· Bảng") + " "}{fromList}</>}</li>
                        ))}
                      </ul>}
                      {profileOpen && <>
                        <ul aria-label={uiText("Nguồn thông số đang dùng")}>
                          {profileReview.map(({ key, label, value, saved }) => {
                            const edited = !saved && Object.hasOwn(posterText, key);
                            return <li key={key}><strong>{uiText(label)}</strong> · {edited
                              ? uiText("{{1}} (chữ đã chỉnh trên poster)", posterText[key] || "Để trống")
                              : value ? `${value} (${saved ? uiText("hồ sơ") : uiText("bảng hiện tại")})` : uiText("Chưa có trong hồ sơ hoặc bảng")}</li>;
                          })}
                          {profileAssets.map(({ label, name }) => <li key={label}><strong>{label}</strong> · {name
                            ? uiText("{{1}} (ảnh đã chọn)", name) : uiText("Ảnh đã chọn cần kiểm tra")}</li>)}
                          <li><strong>{uiText("Pin 3D")}</strong> · {savedProfilePin ? uiText("Có vị trí hoặc kích thước riêng") : uiText("Theo mặc định")}</li>
                          <li><strong>{uiText("Vùng tô lô")}</strong> · {lotOverlays[selectedCode]
                            ? (selectedLotOverlay ? uiText("Đang dùng vùng đã lưu") : uiText("Có vùng đã lưu, hãy kiểm tra trên bản đồ"))
                            : uiText("Chưa có vùng tô lưu riêng")}</li>
                        </ul>
                        <p>{uiText("Đối chiếu pin và vùng tô trực tiếp trên poster.")}</p>
                      </>}
                      {profileChanges.length > 0 && (profileWritable
                        ? <button type="button" className="dock-layout-button" onClick={confirmUnitProfile}>{hasProfile ? uiText("Cập nhật hồ sơ theo bảng") : uiText("Chốt hồ sơ căn")}</button>
                        : <p>{uiText("Cần quyền chỉnh sửa và kết nối lưu cloud để chốt hồ sơ.")}</p>)}
                    </>}
                    {profileError && <p role="alert">{profileError}</p>}
                  </details>
                  <AssetChip label={uiText("Choose House Model")} asset={selectedHouse} expanded={assetPickerType === "house"} onClick={() => toggleAssetPicker("house")} emptyLabel={uiText("Auto-selected")} />
                  <AssetChip label={uiText("Amenity 01")} asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity1Id)} expanded={assetPickerType === "amenity1"} onClick={() => toggleAssetPicker("amenity1")} emptyLabel={uiText("Choose amenity")} />
                  <AssetChip label={uiText("Amenity 02")} asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity2Id)} expanded={assetPickerType === "amenity2"} onClick={() => toggleAssetPicker("amenity2")} emptyLabel={uiText("Choose amenity")} />
                  <AssetChip label="Logo" asset={logoCatalog.find((item) => item.id === selectedAssignment.logoId)} expanded={assetPickerType === "logo"} onClick={() => toggleAssetPicker("logo")} emptyLabel={uiText("No logo")} />
                  <div className="dock-badges">
                    <span>{uiText("BADGES")}</span>
                    <button type="button" className={selectedAssignment.badges.includes("BADGE_HOT_DEAL") ? "active" : ""} onClick={() => toggleBadge("BADGE_HOT_DEAL")}>{uiText("Hot Deal")}</button>
                    <button type="button" className={selectedAssignment.badges.includes("BADGE_VE_O_SOM") ? "active" : ""} onClick={() => toggleBadge("BADGE_VE_O_SOM")}>{uiText("Về ở sớm")}</button>
                  </div>
                  {selectedLotOverlay?.stale && <div className="dock-warning">{uiText("△ Floorplan view đã đổi · highlight cần review lại.")}</div>}
                </aside>
              )}
            </div>
            {!!selectedUnit && !isLayoutEditing && <UnitReviewBar />}
          </>
        )}
      </main>


      <AssetPicker collaboration={assetCollaboration} presence={unitPresence}
        open={assetPickerType === "house"} title={uiText("Choose House Model")} catalog={houseCatalog}
        value={selectedHouse?.id} onSelect={selectHouse}
        resetLabel={selectedAssignment.houseId ? uiText("Dùng lại mẫu tự động") : undefined}
        onClose={() => setAssetPickerType(null)} />
      <AssetPicker collaboration={assetCollaboration} presence={unitPresence}
        open={assetPickerType === "amenity1" || assetPickerType === "amenity2"}
        title={uiText(isFirstAmenity ? "Choose Amenity 01" : "Choose Amenity 02")}
        subtitle={amenitySuggestion
          ? uiText(isFirstAmenity ? "Tiện ích gần nhất trên mặt bằng: {{1}}" : "Tiện ích gần tiếp theo trên mặt bằng: {{1}}",
            amenityCatalog.find(item => item.id === amenitySuggestion)?.name)
          : uiText("Featured amenities only.")}
        catalog={amenityCatalog}
        value={selectedAssignment[amenityField]}
        resetLabel={amenitySuggestion && designAssignments[selectedCode]?.[amenityField]
          ? uiText("Dùng lại tiện ích tự động") : undefined}
        onSelect={(id) => {
          patchSelectedAssignment({ [amenityField]: id });
          setAssetPickerType(null);
        }}
        onClose={() => setAssetPickerType(null)} />
      <AssetPicker collaboration={assetCollaboration} presence={unitPresence} open={assetPickerType === "logo"} title={uiText("Choose Project Logo")} subtitle="Logo là layer động; có thể hide hoặc đổi variant." catalog={logoCatalog} value={selectedAssignment.logoId} allowNone onSelect={(id) => { patchSelectedAssignment({ logoId: id, logoOverride: true }); setAssetPickerType(null); }} onClose={() => setAssetPickerType(null)} />
    </div>
  );
}

function AssetChip({ label, asset, onClick, expanded, emptyLabel = "Choose" }) {
  return (
    <button type="button" className="design-asset-chip" data-asset-picker-trigger aria-haspopup="dialog" aria-expanded={expanded} onClick={onClick}>
      <span>{label}</span>
      <div>{asset ? <img src={asset.thumbnailSrc || asset.src} alt="" /> : <i>＋</i>}<strong>{asset?.name || emptyLabel}</strong></div>
      <b aria-hidden="true">›</b>
    </button>
  );
}

export default App;
