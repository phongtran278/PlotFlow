import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

import "./App.css";
import PosterCanvas from "./components/PosterCanvas";
import { formatPriceBillions } from "./components/UnitInfoCard";
import FloorplanFineTune, { DEFAULT_FLOORPLAN_VIEW } from "./components/FloorplanFineTune";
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
import { brandFont, buildBrandFontCss } from "./data/brandConfig";
import { getMemoryProfile } from "./runtime/memoryProfile";
import { useProjectContext } from "./project/ProjectContext.jsx";
import { canEditUnitProfiles } from "./project/CloudProjectState.js";
import { readUnitProfiles, saveUnitProfile, unitProfileChanges, unitProfileReview, withUnitProfile } from "./core/sales/unitProfiles.js";
import { normalizeProjectSalesRow } from "./core/sales/overviewRow.js";
import {
  activeSalesDataset, disconnectSalesSheet, isSalesSourceInitialized,
  overviewSalesUnits, readSalesSource, SALES_EVENT, writeSalesSource,
} from "./core/sales/projectSalesSource.js";
import { needsLegacyHighlightReview } from "./floorplan/legacyHighlightReview.js";
import { parseCSV, parseWorkbookUnits, getGoogleSheetCSVUrl } from "./core/sales/unitImport.js";
import {
  attachMatchToPageRender,
  buildFloorplanIndex,
  FLOORPLAN_FRAME_ASPECT,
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

const NO_SALES_SOURCE_MESSAGE = "Chưa kết nối dữ liệu. Hãy chọn Google Sheet hoặc Excel khi cần.";

const EMPTY_UNITS = [];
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

function truthy(value) {
  return ["1", "TRUE", "YES", "Y", "X", "ON"].includes(String(value || "").trim().toUpperCase());
}

function resolveDesignAssignment(unit, designAssignments) {
  if (!unit?.unitCode) return EMPTY_ASSIGNMENT;
  const code = normalizeUnitCode(unit.unitCode);
  const saved = designAssignments[code] || {};
  const houseFromSheet = findCatalogAsset(houseCatalog, unit?.houseModel);
  const amenity1FromSheet = findCatalogAsset(amenityCatalog, unit?.amenity1);
  const amenity2FromSheet = findCatalogAsset(amenityCatalog, unit?.amenity2);
  const logoFromSheet = findCatalogAsset(logoCatalog, unit?.logoVariant);
  const sheetBadges = [
    truthy(unit?.showHotDeal) ? "BADGE_HOT_DEAL" : null,
    truthy(unit?.showEarlyMoveIn) ? "BADGE_VE_O_SOM" : null,
  ].filter(Boolean);

  return {
    houseId: Object.prototype.hasOwnProperty.call(saved, "houseId") ? saved.houseId : (houseFromSheet?.id ?? null),
    amenity1Id: Object.prototype.hasOwnProperty.call(saved, "amenity1Id") ? saved.amenity1Id : (amenity1FromSheet?.id ?? null),
    amenity2Id: Object.prototype.hasOwnProperty.call(saved, "amenity2Id") ? saved.amenity2Id : (amenity2FromSheet?.id ?? null),
    logoId: Object.prototype.hasOwnProperty.call(saved, "logoId") ? saved.logoId : (logoFromSheet?.id ?? null),
    badges: Object.prototype.hasOwnProperty.call(saved, "badges") ? saved.badges : sheetBadges,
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

async function renderUnitToPngBlob(unit, floorplanImages, assignment, lotOverlay, exportScale = 1) {
  const { toBlob } = await import("html-to-image");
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
        unit={unit}
        assets={getAssetsForUnit(unit, floorplanImages, assignment)}
        lotOverlay={lotOverlay}
        isEditing={false}
        previewZoom={1}
      />
    );
    await waitTwoFrames();
    await waitForImages(exportHost);
    if (document.fonts?.ready) await document.fonts.ready;
    await waitTwoFrames();
    const posterNode = exportHost.querySelector(".poster-canvas");
    if (!posterNode) throw new Error(`Không tìm thấy PosterCanvas của ${unit.unitCode}.`);
    const scale = Math.max(1, Math.min(5, Number(exportScale) || 1));
    const blob = await toBlob(posterNode, {
      width: 1080,
      height: 1920,
      canvasWidth: 1080 * scale,
      canvasHeight: 1920 * scale,
      pixelRatio: 1,
      cacheBust: true,
      backgroundColor: "#087665",
      style: { transform: "none", margin: "0", boxShadow: "none" },
    });
    if (!blob) throw new Error(`Không tạo được PNG cho ${unit.unitCode}.`);
    return blob;
  } finally {
    root.unmount();
    exportHost.remove();
  }
}

function statusLabel(status, overridden) {
  if (overridden) return { icon: "✎", text: "Đã định vị", className: "ready" };
  if (status === "ready") return { icon: "✓", text: "Đã định vị", className: "ready" };
  if (status === "review") return { icon: "△", text: "Cần kiểm tra", className: "review" };
  if (status === "not_found") return { icon: "✕", text: "Chưa tìm thấy", className: "not-found" };
  return { icon: "·", text: "Chưa dò", className: "unindexed" };
}

function loadOverrides() {
  try {
    return JSON.parse(localStorage.getItem("plotflow-floorplan-overrides-v6") || "{}");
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

function readProjectSheetHistory(storage) {
  return normalizeSheetHistory(storage.readJson("sheet-history", {
    version: 1,
    legacyKey: LEGACY_SHEET_HISTORY_KEY,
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

function App() {
  const { projectId, storage } = useProjectContext();
  const [salesSource, setSalesSource] = useState(() => readSalesSource(projectId));
  const activeDataset = activeSalesDataset(salesSource);
  const sourceUnits = activeDataset?.units ?? EMPTY_UNITS;
  const [unitProfiles, setUnitProfiles] = useState(() => readUnitProfiles(projectId));
  const [profileWritable, setProfileWritable] = useState(canEditUnitProfiles);
  const [profileError, setProfileError] = useState("");
  const [reviewedProfileCode, setReviewedProfileCode] = useState(null);
  const units = useMemo(
    () => sourceUnits.map(unit => withUnitProfile(unit, unitProfiles)),
    [sourceUnits, unitProfiles],
  );
  const connectedSheetUrl = salesSource.active === "sheet" ? salesSource.sheet?.url || "" : "";
  const [selectedUnitCode, setSelectedUnitCode] = useState("");
  const [sheetUrl, setSheetUrl] = useState("");
  const [sheetHistory, setSheetHistory] = useState(() => readProjectSheetHistory(storage));
  const [connectionState, setConnectionState] = useState("idle");
  const [message, setMessage] = useState("");
  const sheetDialogRef = useRef(null);
  const sourceBusyRef = useRef(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const [isLayoutEditing, setIsLayoutEditing] = useState(false);
  const previewZoomRef = useRef(0.38);
  const previewZoomLabelRef = useRef(null);
  const [exportScale, setExportScale] = useState(3);
  const [designAssignments, setDesignAssignments] = useState(() => loadLocalJson("plotflow-design-assignments-r1", {}));
  const [lotOverlays, setLotOverlays] = useState(() => loadLocalJson("plotflow-lot-overlays-r1-v9", {}));
  const [assetPickerType, setAssetPickerType] = useState(null);
  const componentCanvasRef = useRef(null);
  const excelInputRef = useRef(null);
  const sheetInputRef = useRef(null);
  const autoConnectSheetRef = useRef(false);

  const pdfDocRef = useRef(null);
  const pageCacheRef = useRef(new Map());
  const previewCacheRef = useRef(new Map());
  const previewInFlightRef = useRef(new Map());
  const previewGenerationRef = useRef(0);
  const [locatorFileName, setLocatorFileName] = useState("");
  const [locatorSourceMode, setLocatorSourceMode] = useState("link");
  const [locatorUrl, setLocatorUrl] = useState("");
  const [connectedLocatorUrl, setConnectedLocatorUrl] = useState("");
  const [locatorState, setLocatorState] = useState("idle");
  const [locatorMessage, setLocatorMessage] = useState("Chưa kết nối masterplan. Chỉ index PDF khi bạn chủ động chọn.");
  const [locatorProgress, setLocatorProgress] = useState({ current: 0, total: 0, codes: 0 });
  const [floorplanIndex, setFloorplanIndex] = useState({});
  const [locatorResults, setLocatorResults] = useState({});
  const [floorplanImages, setFloorplanImages] = useState({});
  const [overrides, setOverrides] = useState(loadOverrides);
  const [manuallyLocated, setManuallyLocated] = useState(() => Object.fromEntries(
    Object.entries(loadLocalJson("plotflow-manual-floorplans-v1", {}))
      .filter(([, item]) => item?.dataUrl?.startsWith("data:image/"))
      .map(([code]) => [code, true])
  ));
  const [manualLocateRequest, setManualLocateRequest] = useState(null);
  const issuesDialogRef = useRef(null);
  const [boundaryFailures, setBoundaryFailures] = useState({});
  const [legacyHighlightReview, setLegacyHighlightReview] = useState(null);
  const [fineTuneCandidateIndex, setFineTuneCandidateIndex] = useState(0);
  const [fineTuneManual, setFineTuneManual] = useState(false);
  const fineTuneRequestRef = useRef(0);
  const [fineTuneUnitCode, setFineTuneUnitCode] = useState(null);
  const [fineTunePageRender, setFineTunePageRender] = useState(null);
  const [fineTuneLoading, setFineTuneLoading] = useState(false);

  const selectedUnit = useMemo(
    () => units.find((unit) => unit.unitCode === selectedUnitCode) ?? units[0] ?? null,
    [units, selectedUnitCode]
  );
  const selectedCode = normalizeUnitCode(selectedUnit?.unitCode);
  const profileSource = sourceUnits.find(unit => unit.unitCode === selectedUnit?.unitCode);
  const profileChanges = unitProfileChanges(profileSource, unitProfiles);
  const hasProfile = Object.hasOwn(unitProfiles, selectedCode);
  const ambiguousProfile = selectedCode && sourceUnits.filter(unit => normalizeUnitCode(unit.unitCode) === selectedCode).length > 1;

  function confirmUnitProfile() {
    if (!profileSource || ambiguousProfile || !canEditUnitProfiles()) return;
    try {
      const next = saveUnitProfile(projectId, profileSource, profileChanges);
      setUnitProfiles(next || readUnitProfiles(projectId));
      setProfileError(next ? "" : "Hồ sơ vừa thay đổi. Hãy xem lại thông số trước khi lưu.");
    } catch {
      setProfileError("Không lưu được hồ sơ trên trình duyệt. Vui lòng thử lại.");
    }
  }
  const selectedLocator = selectedCode ? locatorResults[selectedCode] || null : null;
  const selectedAssignment = useMemo(
    () => selectedUnit ? resolveDesignAssignment(selectedUnit, designAssignments) : EMPTY_ASSIGNMENT,
    [selectedUnit, designAssignments]
  );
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
  const selectedLotOverlay = selectedCode ? lotOverlayForCrop(selectedCode) : null;
  const profileOpen = Boolean(selectedCode && reviewedProfileCode === selectedCode);
  const profileReview = profileOpen ? unitProfileReview(profileSource, unitProfiles) : [];
  const posterText = profileOpen ? readQuickTextOverride(selectedUnit?.unitCode) : {};
  const profileAssignment = designAssignments[selectedCode];
  const savedProfilePin = selectedCode ? readSavedUnitPin(selectedUnit.unitCode) : null;
  const profileAssets = [
    ["Ảnh nhà", houseCatalog, profileAssignment?.houseId],
    ["Ảnh tiện ích 1", amenityCatalog, profileAssignment?.amenity1Id],
    ["Ảnh tiện ích 2", amenityCatalog, profileAssignment?.amenity2Id],
  ].flatMap(([label, catalog, id]) => id ? [{ label, name: catalog.find((item) => item.id === id)?.name }] : []);
  const hasSavedDesign = profileAssets.length > 0 || savedProfilePin || lotOverlays[selectedCode];
  const profileStatus = ambiguousProfile ? "Trùng mã trong bảng"
    : hasProfile ? "Đang dùng hồ sơ đã lưu"
    : hasSavedDesign ? "Có thiết lập đã lưu · Hồ sơ chưa chốt" : "Hồ sơ căn chưa chốt";
  const previewUnit = selectedUnit || EMPTY_PREVIEW_UNIT;

  useEffect(() => {
    setSheetHistory(readProjectSheetHistory(storage));
  }, [projectId, storage]);

  useEffect(() => {
    function syncProfiles(event) {
      if (event.key === null || event.key === storage.key("unit-profiles")) setUnitProfiles(readUnitProfiles(projectId));
    }
    function refreshPermissions() {
      setProfileWritable(canEditUnitProfiles());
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

  useEffect(() => {
    if (autoConnectSheetRef.current) return;
    if (connectedSheetUrl) {
      autoConnectSheetRef.current = true;
      void connectGoogleSheet(connectedSheetUrl, { restore: true, refresh: true });
      return;
    }
    if (!sheetHistory.length || isSalesSourceInitialized(projectId)) return;
    autoConnectSheetRef.current = true;
    void connectGoogleSheet(sheetHistory[0].url, { restore: true });
  }, [connectedSheetUrl, sheetHistory, projectId]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(SALES_EVENT, {
      detail: { projectId, units: overviewSalesUnits(salesSource, unitProfiles), status: connectionState, source: salesSource.active },
    }));
  }, [projectId, salesSource, unitProfiles, connectionState]);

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
    if (isLayoutEditing || fineTuneUnitCode) return;
    const timer = setTimeout(fitPreview, 30);
    window.addEventListener("resize", fitPreview);
    return () => { clearTimeout(timer); window.removeEventListener("resize", fitPreview); };
  }, [isLayoutEditing, fineTuneUnitCode]);

  useEffect(() => {
    function keydown(event) {
      if (event.shiftKey && event.key === "1") { event.preventDefault(); fitPreview(); }
      if ((event.metaKey || event.ctrlKey) && event.key === "0") { event.preventDefault(); setDetailPreviewZoom(1); }
    }
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, []);

  function saveDesignAssignments(next) {
    setDesignAssignments(next);
    localStorage.setItem("plotflow-design-assignments-r1", JSON.stringify(next));
  }

  function patchSelectedAssignment(patch) {
    if (!selectedUnit) return;
    const code = normalizeUnitCode(selectedUnit.unitCode);
    const current = resolveDesignAssignment(selectedUnit, designAssignments);
    saveDesignAssignments({ ...designAssignments, [code]: { ...current, ...patch } });
  }

  function toggleBadge(id) {
    const current = selectedAssignment.badges || [];
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id].slice(-2);
    patchSelectedAssignment({ badges: next });
  }

  function viewSignature(view) {
    const v = { ...DEFAULT_FLOORPLAN_VIEW, ...(view || {}) };
    return JSON.stringify({ zoom: v.zoom, offsetX: v.offsetX, offsetY: v.offsetY });
  }

  function saveSheetHistoryEntry(url, suggestedName) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl) return;
    const current = readProjectSheetHistory(storage);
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
    storage.writeJson("sheet-history", next, { version: 1 });
  }

  function renameSheetHistory(url) {
    const current = readProjectSheetHistory(storage);
    const item = current.find((entry) => entry.url === url);
    const nextName = window.prompt("Tên hiển thị của Google Sheet", item?.name || fallbackSheetName(url));
    if (!nextName?.trim()) return;
    const next = current.map((entry) => entry.url === url ? { ...entry, name: nextName.trim() } : entry);
    setSheetHistory(next);
    storage.writeJson("sheet-history", next, { version: 1 });
  }

  function removeSheetHistory(url) {
    const next = readProjectSheetHistory(storage).filter((entry) => entry.url !== url);
    setSheetHistory(next);
    storage.writeJson("sheet-history", next, { version: 1 });
    window.requestAnimationFrame(() => sheetInputRef.current?.focus({ preventScroll: true }));
  }

  async function fetchSheetData(sourceUrl) {
    const response = await fetch(getGoogleSheetCSVUrl(sourceUrl), { cache: "no-store" });
    if (!response.ok) throw new Error(`Không tải được Google Sheet (${response.status}).`);
    const importedUnits = await parseCSV(await response.text(), normalizeProjectSalesRow);
    if (!importedUnits.length) throw new Error("Không tìm thấy căn hợp lệ trong Google Sheet.");
    const disposition = response.headers?.get?.("content-disposition") || "";
    const displayName = extractFilenameFromDisposition(disposition) || fallbackSheetName(sourceUrl);
    return { units: importedUnits, displayName };
  }

  function commitSalesSource(next) {
    const saved = writeSalesSource(projectId, next);
    setSalesSource(next);
    return saved;
  }

  async function connectGoogleSheet(sourceUrl = sheetUrl, { restore = false, refresh = false } = {}) {
    const targetUrl = sourceUrl.trim();
    if (!targetUrl || sourceBusyRef.current) return;
    sourceBusyRef.current = true;
    autoConnectSheetRef.current = true;
    try {
      setConnectionState("loading");
      setMessage(refresh ? "Đang làm mới Google Sheet…" : "Đang kết nối Google Sheet…");
      const { units: importedUnits, displayName } = await fetchSheetData(targetUrl);
      const saved = commitSalesSource({
        ...salesSource,
        active: "sheet",
        sheet: { url: targetUrl, label: displayName, units: importedUnits, updatedAt: Date.now() },
      });
      if (!restore) saveSheetHistoryEntry(targetUrl, displayName);
      if (!refresh) setSelectedUnitCode(importedUnits[0].unitCode);
      setConnectionState("idle");
      setMessage(saved ? "" : "Chỉ dùng dữ liệu trong phiên này vì không lưu được trên trình duyệt.");
    } catch (error) {
      setConnectionState("error");
      setMessage(error.message || "Không tải được Google Sheet.");
    } finally {
      sourceBusyRef.current = false;
    }
  }

  function disconnectGoogleSheet() {
    if (sourceBusyRef.current || !connectedSheetUrl) return;
    const saved = commitSalesSource(disconnectSalesSheet(salesSource));
    setConnectionState("idle");
    setMessage(saved ? "Đã ngắt Google Sheet." : "Đã ngắt trong phiên này. Trình duyệt không lưu được thay đổi.");
  }

  async function handleExcelImport(event) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || sourceBusyRef.current) return;
    sourceBusyRef.current = true;
    try {
      setConnectionState("loading");
      setMessage("Đang đọc Excel…");
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const { units: importedUnits, sheetName } = parseWorkbookUnits(workbook, XLSX, normalizeProjectSalesRow);
      if (!importedUnits.length) throw new Error("Không có căn hợp lệ trong Excel. Hãy kiểm tra sheet UNITS hoặc cột mã căn.");
      const saved = commitSalesSource({
        ...salesSource,
        sheet: null,
        active: "excel",
        excel: { label: sheetName, units: importedUnits, updatedAt: Date.now() },
      });
      setSelectedUnitCode(importedUnits[0].unitCode);
      setConnectionState("idle");
      setMessage(saved ? "" : "Chỉ dùng Excel trong phiên này vì không lưu được trên trình duyệt.");
    } catch (error) {
      setConnectionState("error");
      setMessage(error.message || "Không đọc được Excel.");
    } finally {
      sourceBusyRef.current = false;
      input.value = "";
    }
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

  function commitFloorplanPreview(code, signature, dataUrl) {
    const cache = previewCacheRef.current;
    cache.delete(code);
    cache.set(code, { signature, dataUrl });
    while (cache.size > PREVIEW_CACHE_LIMIT) {
      const oldest = Array.from(cache.keys()).find((key) => key !== selectedCode) || cache.keys().next().value;
      if (!oldest) break;
      cache.delete(oldest);
    }
    setFloorplanImages(Object.fromEntries(Array.from(cache.entries()).map(([key, value]) => [key, value.dataUrl])));
  }

  async function renderFloorplanPreview(code, results = locatorResults) {
    if (!code || !pdfDocRef.current) return null;
    const result = results[code];
    if (!result?.matches?.length) return null;
    const signature = floorplanPreviewSignature(code, result);
    const cached = previewCacheRef.current.get(code);
    if (cached?.signature === signature) {
      previewCacheRef.current.delete(code);
      previewCacheRef.current.set(code, cached);
      return cached.dataUrl;
    }

    const generation = previewGenerationRef.current;
    const inFlightKey = `${generation}:${code}:${signature}`;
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
      if (generation === previewGenerationRef.current) commitFloorplanPreview(code, signature, preview.dataUrl);
      return preview.dataUrl;
    })().finally(() => previewInFlightRef.current.delete(inFlightKey));

    previewInFlightRef.current.set(inFlightKey, task);
    return task;
  }

  useEffect(() => {
    if (!pdfDocRef.current || !Object.keys(floorplanIndex).length || !units.length) {
      if (!units.length) setLocatorResults({});
      return;
    }
    const nextResults = resolveUnitsAgainstIndex(units, floorplanIndex);
    previewGenerationRef.current += 1;
    previewCacheRef.current.clear();
    previewInFlightRef.current.clear();
    setFloorplanImages({});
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
        if (!cancelled) setLocatorMessage("Đã index nhưng có lỗi khi render crop preview.");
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
      setLocatorMessage(sourceType === "link" ? "Đang kết nối PDF từ link..." : sourceType === "local" ? "Đang mở masterplan mặc định..." : "Đang đọc text vector trong PDF...");
      pageCacheRef.current.clear();
      previewGenerationRef.current += 1;
      previewCacheRef.current.clear();
      previewInFlightRef.current.clear();
      setFloorplanImages({});
      setLocatorResults({});
      setFloorplanIndex({});

      const pdfDoc = await openVectorPdf(source);
      pdfDocRef.current = pdfDoc;
      setLocatorProgress({ current: 0, total: pdfDoc.numPages, codes: 0 });
      setLocatorMessage(`PDF connected · ${pdfDoc.numPages} pages · đang index text...`);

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
        ? " Link có thể bị giới hạn quyền truy cập/CORS. Hãy thử link public/direct PDF hoặc Upload PDF."
        : "";
      setLocatorMessage(`${rawMessage || "Không đọc được PDF vector."}${linkHint}`);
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
      setLocatorMessage(error.message || "Link PDF không hợp lệ.");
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
        setLocatorMessage(error.message || "Không mở được bản đồ lô đất.");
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

  async function saveFineTune(view, overlay) {
    const code = fineTuneUnitCode;
    const match = locatorResults[code]?.matches[fineTuneCandidateIndex];
    if (!match || !fineTunePageRender) return;
    const request = fineTuneRequestRef.current;
    const hq = await renderPdfRegion(pdfDocRef.current, fineTunePageRender, view, {
      outputWidth: 1084, aspect: FLOORPLAN_FRAME_ASPECT, includeHighlight: false,
    });
    if (request !== fineTuneRequestRef.current) return;
    if (!hq?.dataUrl) throw new Error("Khung bản đồ đã đổi. Hãy chờ tải ảnh rồi lưu lại.");
    const signature = cropSignature(match, fineTuneCandidateIndex, view);
    const nextOverrides = { ...overrides, [code]: { selectedMatchIndex: fineTuneCandidateIndex, view } };
    const nextLots = { ...lotOverlays, [code]: { ...overlay, cropSignature: signature, stale: false } };
    previewGenerationRef.current += 1;
    setOverrides(nextOverrides);
    setLotOverlays(nextLots);
    localStorage.setItem("plotflow-floorplan-overrides-v6", JSON.stringify(nextOverrides));
    localStorage.setItem("plotflow-lot-overlays-r1-v9", JSON.stringify(nextLots));
    commitFloorplanPreview(code, signature, hq.dataUrl);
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
          console.warn("Không thể kiểm tra tọa độ highlight cũ:", code, error);
        }
      }
      if (!cancelled) setLegacyHighlightReview({ codes, locatorResults, lotOverlays, overrides });
    }
    void checkLegacyHighlights();
    return () => { cancelled = true; };
  }, [locatorResults, lotOverlays, manuallyLocated, overrides]);

  async function floorplanImagesForExport(unit, scale) {
    if (!pdfDocRef.current) return floorplanImages;
    const code = normalizeUnitCode(unit?.unitCode);
    const result = locatorResults[code];
    if (!result?.matches?.length) return floorplanImages;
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
    return vector?.dataUrl ? { ...floorplanImages, [code]: vector.dataUrl } : floorplanImages;
  }

  const legacyReviewCodes = legacyHighlightReview?.locatorResults === locatorResults
    && legacyHighlightReview.lotOverlays === lotOverlays && legacyHighlightReview.overrides === overrides
    ? legacyHighlightReview.codes : null;

  const issues = units.flatMap((unit) => {
    const code = normalizeUnitCode(unit.unitCode);
    const result = locatorResults[code];
    if (!result) return [];
    if (result.status === "not_found") {
      return manuallyLocated[code] ? [] : [{ code, unitCode: unit.unitCode, text: "Bản đồ · Không tìm thấy mã lô", action: "Mở bản đồ và chọn vị trí thủ công", kind: "missing" }];
    }
    const items = [];
    if (result.status === "review" && !overrides[code]) {
      items.push({ code, unitCode: unit.unitCode, text: `Bản đồ · Có ${result.positionGroups.length} vị trí khác nhau có cùng mã`, action: "Mở bản đồ và xác nhận vị trí", kind: "candidate" });
    }
    if (legacyReviewCodes?.has(code) && !manuallyLocated[code]) {
      items.push({ code, unitCode: unit.unitCode, text: "Highlight · Mã lô nằm ngoài vùng tô cũ", action: "Mở bản đồ để kiểm tra và dò lại viền", kind: "legacy-highlight" });
    }
    const index = overrides[code]?.selectedMatchIndex ?? result.selectedMatchIndex;
    if (boundaryFailures[code] === index && !lotOverlayForCrop(code)?.shape?.points?.length) {
      items.push({ code, unitCode: unit.unitCode, text: "Highlight · Chưa xác định được viền lô", action: "Mở Highlight thủ công", kind: "boundary" });
    }
    return items;
  });

  function openIssue(issue) {
    issuesDialogRef.current?.close();
    setSelectedUnitCode(issue.unitCode);
    if (issue.kind === "missing") setManualLocateRequest({ code: issue.code });
    else openFineTune(issue.code, issue.kind === "boundary");
  }

  async function exportCurrentPng() {
    if (!selectedUnit || isExporting) return;
    try {
      setIsExporting(true); setIsLayoutEditing(false); setExportProgress({ current: 1, total: 1 });
      setExportMessage(`Đang xuất ${selectedUnit.unitCode}...`);
      const exportFloorplans = await floorplanImagesForExport(selectedUnit, exportScale);
      const blob = await renderUnitToPngBlob(selectedUnit, exportFloorplans, selectedAssignment, selectedLotOverlay, exportScale);
      downloadBlob(blob, `${selectedUnit.unitCode}.png`);
      setExportMessage(`Đã xuất ${selectedUnit.unitCode}.png`);
    } catch (error) { setExportMessage(error.message || "Xuất PNG thất bại."); }
    finally { setIsExporting(false); }
  }

  async function exportAllPng() {
    if (!units.length || isExporting) return;
    try {
      setIsExporting(true); setIsLayoutEditing(false); setExportProgress({ current: 0, total: units.length });
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      for (let index = 0; index < units.length; index += 1) {
        const unit = units[index];
        setExportProgress({ current: index + 1, total: units.length });
        setExportMessage(`Đang xuất ${index + 1}/${units.length} · ${unit.unitCode}`);
        const code = normalizeUnitCode(unit.unitCode);
        const assignment = resolveDesignAssignment(unit, designAssignments);
        const exportFloorplans = await floorplanImagesForExport(unit, exportScale);
        zip.file(`${unit.unitCode}.png`, await renderUnitToPngBlob(unit, exportFloorplans, assignment, lotOverlayForCrop(code), exportScale));
      }
      setExportMessage("Đang đóng gói ZIP...");
      const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      downloadBlob(zipBlob, `PlotFlow_Export_${units.length}_Units.zip`);
      setExportMessage(`Hoàn tất · ${units.length} PNG`);
    } catch (error) { setExportMessage(error.message || "Batch export thất bại."); }
    finally { setIsExporting(false); }
  }

  const fineTuneUnit = fineTuneUnitCode ? units.find((unit) => normalizeUnitCode(unit.unitCode) === fineTuneUnitCode) : null;
  const fineTuneLocator = locatorResults[fineTuneUnitCode];
  const fineTuneResult = fineTuneLocator ? { ...fineTuneLocator, selectedMatchIndex: fineTuneCandidateIndex } : null;
  const fineTuneOverride = overrides[fineTuneUnitCode];
  const editingSavedCandidate = fineTuneCandidateIndex === (fineTuneOverride?.selectedMatchIndex ?? fineTuneLocator?.selectedMatchIndex ?? 0);
  const fineTuneDefaultView = { ...DEFAULT_FLOORPLAN_VIEW, zoom: 1000 };
  const fineTuneInitialView = (editingSavedCandidate && fineTuneOverride?.view) || fineTuneDefaultView;
  const sourceClass = connectionState !== "idle" ? connectionState
    : salesSource.active === "sheet" ? "connected" : salesSource.active || "idle";
  const connectionLabel = sourceClass === "error" ? (activeDataset ? "Đang xem dữ liệu đã lưu" : "Không tải được dữ liệu")
    : sourceClass === "connected" ? "Google Sheet" : sourceClass === "excel" ? "Excel"
      : sourceClass === "loading" ? "Đang tải" : "Chưa có nguồn dữ liệu";

  return (
    <div className="plotflow-shell">
      <dialog ref={issuesDialogRef} className="unit-review-dialog" aria-label="Vấn đề bản đồ">
          <section className="unit-review-modal">
            <header className="unit-review-modal-head">
              <h3>{issues.length} vấn đề cần kiểm tra</h3>
              <button type="button" autoFocus onClick={() => issuesDialogRef.current?.close()} aria-label="Đóng vấn đề bản đồ">×</button>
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
              {!issues.length && <li>Không có vấn đề bản đồ cần kiểm tra.</li>}
            </ul>
          </section>
      </dialog>
      <aside className="unit-sidebar">
        <div><h1>PlotFlow</h1><p>Đời lắm Phong Trần · Plot smarter.</p></div>

        <div className="sheet-connect">
          <span>GOOGLE SHEETS</span>
          <dialog ref={sheetDialogRef} className="sheet-source-dialog" aria-label="Kết nối Google Sheet">
            <form onSubmit={(event) => {
              event.preventDefault();
              sheetDialogRef.current?.close();
              void connectGoogleSheet();
            }}>
              <label>Link Google Sheet
                <input ref={sheetInputRef} value={sheetUrl} onChange={(event) => setSheetUrl(event.target.value)} placeholder="Paste Google Sheet link..." required />
              </label>
              <div>
                <button type="button" onClick={() => sheetDialogRef.current?.close()}>Hủy</button>
                <button type="submit" disabled={!sheetUrl.trim()}>Kết nối</button>
              </div>
            </form>
          </dialog>
          {sheetHistory.length > 0 && (
            <div className="sheet-history">
              <div className="sheet-history-title"><span>RECENT SHEETS</span><em>{sheetHistory.length}/10</em></div>
              {sheetHistory.slice(0, 10).map((item) => (
                <div className={`sheet-history-row ${connectedSheetUrl === item.url ? "active" : ""}`} key={item.url}>
                  <button type="button" className="sheet-history-open" title={item.url} onClick={() => connectGoogleSheet(item.url)} disabled={sourceBusyRef.current || isExporting}>
                    <strong>{item.name || fallbackSheetName(item.url)}</strong>
                    <small>{extractSheetId(item.url).slice(-8) || "saved link"}</small>
                  </button>
                  <button type="button" className="sheet-history-icon" title="Đổi tên" onClick={() => renameSheetHistory(item.url)}>✎</button>
                  <button type="button" className="sheet-history-icon danger" title="Xóa khỏi recent" onMouseDown={(e) => e.preventDefault()} onClick={() => removeSheetHistory(item.url)}>×</button>
                </div>
              ))}
            </div>
          )}
          <button type="button" data-connect-sheet onClick={() => {
            setSheetUrl(connectedSheetUrl);
            sheetDialogRef.current?.showModal();
          }} disabled={sourceClass === "loading" || isExporting}>Connect Sheet</button>
          <button type="button" className="refresh-button" onClick={() => connectGoogleSheet(connectedSheetUrl, { refresh: true })} disabled={sourceClass === "loading" || !connectedSheetUrl || isExporting}>↻ Refresh Data</button>
          {connectedSheetUrl && <button type="button" className="refresh-button" onClick={disconnectGoogleSheet} disabled={sourceClass === "loading" || isExporting}>Ngắt Google Sheet</button>}
          <div className={`connection-status ${sourceClass}`} role="status">
            <div className="status-line"><span className="status-dot" /><strong>{connectionLabel}</strong></div>
            {activeDataset && <p>{activeDataset.label} · {units.length} căn</p>}
            {!activeDataset && <p>{message || NO_SALES_SOURCE_MESSAGE}</p>}
            {message && activeDataset && <small>{message}</small>}
            {activeDataset?.updatedAt && <small>Lần tải thành công: {formatTime(new Date(activeDataset.updatedAt))}</small>}
          </div>
        </div>

        <button type="button" className="excel-import-button" onClick={() => excelInputRef.current?.click()} disabled={isExporting || sourceClass === "loading"}>Import Excel</button>
        <input type="file" ref={excelInputRef} accept=".xlsx,.xls" onChange={handleExcelImport} disabled={isExporting || sourceClass === "loading"} hidden />

        <div className="locator-card">
          <div className="unit-list-header"><span>FLOORPLAN LOCATOR</span><strong>ON DEMAND</strong></div>
          <button type="button" className="review-issues-button" onClick={connectBundledMasterplan} disabled={locatorState === "indexing"}>{locatorState === "indexing" ? "Indexing..." : "Use Bundled Masterplan"}</button>

          <div className="pdf-source-tabs">
            <button type="button" className={locatorSourceMode === "link" ? "active" : ""} onClick={() => setLocatorSourceMode("link")} disabled={locatorState === "indexing"}>Link</button>
            <button type="button" className={locatorSourceMode === "upload" ? "active" : ""} onClick={() => setLocatorSourceMode("upload")} disabled={locatorState === "indexing"}>Upload</button>
          </div>

          {locatorSourceMode === "link" ? (
            <div className="pdf-link-connect">
              <input type="url" value={locatorUrl} onChange={(e) => setLocatorUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") connectMasterPdfLink(); }} placeholder="Paste direct/public PDF link..." disabled={locatorState === "indexing"} />
              <button type="button" onClick={connectMasterPdfLink} disabled={!locatorUrl.trim() || locatorState === "indexing"}>{locatorState === "indexing" ? "Indexing..." : connectedLocatorUrl && connectedLocatorUrl !== DEFAULT_MASTER_PDF_URL ? "Reconnect & Index" : "Connect & Index"}</button>
              <small>Không tự tải PDF khi mở app để giữ startup nhẹ.</small>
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
              <div><strong>{locatorSummary.ready}</strong><span>Ready</span></div>
              <div><strong>{locatorSummary.review}</strong><span>Review</span></div>
              <div><strong>{locatorSummary.notFound}</strong><span>Not Found</span></div>
            </div>
          )}
          <button type="button" className="review-issues-button" data-issue-count={issues.length} aria-haspopup="dialog" onClick={() => issuesDialogRef.current?.showModal()} disabled={!issues.length || isExporting}>Vấn đề bản đồ</button>
        </div>

        <div className="export-panel">
          <div className="unit-list-header"><span>EXPORT</span><strong>{1080 * exportScale}×{1920 * exportScale}</strong></div>
          <div className="export-scale-picker">
            {[1,2,3,4,5].map((scale) => <button key={scale} type="button" className={exportScale === scale ? "active" : ""} onClick={() => setExportScale(scale)}>{scale}×</button>)}
          </div>
          <small className="export-scale-note">3× là preset cân bằng. 5× dùng cho zoom sâu / gửi dạng file.</small>
          <button type="button" className="export-current-button" onClick={exportCurrentPng} disabled={!selectedUnit || isExporting}>Xuất PNG · {selectedUnit?.unitCode || "căn đang xem"}</button>
          <button type="button" className="export-all-button" onClick={exportAllPng} disabled={!units.length || isExporting}>Xuất ZIP · {units.length} căn</button>
          {exportMessage && <div className="export-status"><span>{exportMessage}</span>{isExporting && exportProgress.total > 0 && <div className="export-progress-track"><div className="export-progress-bar" style={{ width: `${(exportProgress.current / exportProgress.total) * 100}%` }} /></div>}</div>}
        </div>

        <div className="unit-list-header"><span>UNITS</span><strong>{units.length}</strong></div>
        <div className="unit-selector">
          {!units.length && <div className="locator-status idle"><span>Chưa có unit · Connect Sheet hoặc Import Excel.</span></div>}
          {units.map((unit) => {
            const code = normalizeUnitCode(unit.unitCode);
            const result = locatorResults[code];
            const badge = statusLabel(result?.status, overrides[code] || manuallyLocated[code]);
            return (
              <button key={unit.unitCode} className={`unit-select ${selectedUnit?.unitCode === unit.unitCode ? "active" : ""}`} onClick={() => { setSelectedUnitCode(unit.unitCode); closeFineTune(); }} disabled={isExporting}>
                <span className="unit-main"><strong>{unit.unitCode}</strong><em className={`floorplan-badge ${badge.className}`}>{badge.icon} {badge.text}</em></span>
                <span>{unit.priceEarly ? `${formatPriceBillions(unit.priceEarly)} tỷ` : "—"}</span>
              </button>
            );
          })}
        </div>
      </aside>

      <main className={`component-stage ${isLayoutEditing ? "layout-studio-mode" : ""} ${fineTuneUnitCode ? "finetune-mode" : ""}`}>
        {fineTuneUnitCode ? (
          fineTuneLoading ? <div className="finetune-loading">Rendering PDF page…</div> : (
            <FloorplanFineTune
              key={`${fineTuneUnitCode}-${fineTuneCandidateIndex}`}
              unit={fineTuneUnit} locatorResult={fineTuneResult} pageRender={fineTunePageRender}
              initialView={fineTuneInitialView}
              initialOverlay={editingSavedCandidate ? lotOverlayForCrop(fineTuneUnitCode) : null}
              onCancel={closeFineTune} onSave={saveFineTune}
              onCandidateChange={(index) => loadFineTuneCandidate(fineTuneUnitCode, index, fineTuneManual)}
              onRenderVectorPreview={renderFineTuneVectorPreview}
              onBoundaryResult={(accepted) => setBoundaryFailures((previous) => ({
                ...previous, [fineTuneUnitCode]: accepted ? null : fineTuneCandidateIndex,
              }))}
              startManual={fineTuneManual}
            />
          )
        ) : (
          <>
            <header className="stage-header">
              <div><span>{isLayoutEditing ? "LAYOUT CALIBRATION" : "COMPONENT PREVIEW"}</span><h2>{isLayoutEditing ? "Edit Layout" : "PlotFlow Preview"}</h2></div>
              <div className="stage-actions">
                <strong>{selectedUnit?.unitCode || "NO DATA"}</strong>
                {!isLayoutEditing && (
                  <div className="preview-zoom-controls">
                    <button type="button" onClick={fitPreview}>Fit</button>
                    <button type="button" onClick={() => setDetailPreviewZoom((z) => z - 0.05)}>−</button>
                    <strong ref={previewZoomLabelRef}>38%</strong>
                    <button type="button" onClick={() => setDetailPreviewZoom((z) => z + 0.05)}>+</button>
                    <button type="button" onClick={() => setDetailPreviewZoom(1)}>100%</button>
                  </div>
                )}
                {selectedLocator?.matches?.length > 0 && !isLayoutEditing && <button className="edit-floorplan-top lot-button" onClick={() => openFineTune()}>Mở bản đồ lô</button>}
                <button type="button" className={isLayoutEditing ? "edit-layout-button active" : "edit-layout-button"} onClick={() => setIsLayoutEditing((current) => !current)} disabled={isExporting}>{isLayoutEditing ? "✓ Done" : "⌘ Sửa bố cục"}</button>
              </div>
            </header>
            <div
              ref={componentCanvasRef}
              className="component-canvas round1-canvas"
              style={{ "--detail-preview-zoom": previewZoomRef.current }}
            >
              <PosterCanvas
                key={selectedCode}
                unit={previewUnit}
                assets={selectedAssets}
                isEditing={isLayoutEditing}
                placeholderMode={!selectedUnit}
                floorplanStatus={selectedLocator?.status}
                manualLocateRequest={manualLocateRequest}
                onManualFloorplanLocated={(code) => {
                  setManualLocateRequest(null);
                  setManuallyLocated(current => ({ ...current, [code]: true }));
                }}
                floorplanDocument={pdfDocRef.current}
                onEditFloorplan={selectedLocator?.matches?.length ? () => openFineTune() : null}
                onChooseAsset={selectedUnit ? (type) => setAssetPickerType(type) : null}
                onResetHouse={selectedUnit ? () => patchSelectedAssignment({ houseId: null }) : null}
                lotOverlay={selectedLotOverlay}
                      />

              {selectedUnit && !isLayoutEditing && (
                <aside className="design-assignment-dock">
                  <div className="dock-heading"><span>DESIGN ASSIGNMENT</span><strong>{selectedUnit.unitCode}</strong></div>
                  <p className="dock-profile-status">{profileStatus}</p>
                  <details className="dock-unit-profile" key={selectedCode} onToggle={(event) => {
                    setReviewedProfileCode(event.currentTarget.open ? selectedCode : null);
                  }}>
                    <summary>Kiểm tra hồ sơ{!ambiguousProfile && hasProfile && profileChanges.length > 0
                      ? " · Có thông số cần xác nhận" : ""}</summary>
                    {ambiguousProfile ? <p>Kiểm tra các dòng trùng mã trước khi chốt hồ sơ.</p> : <>
                      {profileChanges.length > 0 && <ul>
                        {profileChanges.map(({ key, label, inProfile, fromList }) => (
                          <li key={key}><strong>{label}</strong>{inProfile ? <> · Hồ sơ {inProfile} · Bảng {fromList}</> : <> · Bảng {fromList}</>}</li>
                        ))}
                      </ul>}
                      {profileOpen && <>
                        <ul aria-label="Nguồn thông số đang dùng">
                          {profileReview.map(({ key, label, value, saved }) => {
                            const edited = !saved && Object.hasOwn(posterText, key);
                            return <li key={key}><strong>{label}</strong> · {edited
                              ? `${posterText[key] || "Để trống"} (chữ đã chỉnh trên poster)`
                              : value ? `${value} (${saved ? "hồ sơ" : "bảng hiện tại"})` : "Chưa có trong hồ sơ hoặc bảng"}</li>;
                          })}
                          {profileAssets.map(({ label, name }) => <li key={label}><strong>{label}</strong> · {name
                            ? `${name} (ảnh đã chọn)` : "Ảnh đã chọn cần kiểm tra"}</li>)}
                          <li><strong>Pin 3D</strong> · {savedProfilePin ? "Có vị trí hoặc kích thước riêng" : "Theo mặc định"}</li>
                          <li><strong>Vùng tô lô</strong> · {lotOverlays[selectedCode]
                            ? (selectedLotOverlay ? "Đang dùng vùng đã lưu" : "Có vùng đã lưu, hãy kiểm tra trên bản đồ")
                            : "Chưa có vùng tô lưu riêng"}</li>
                        </ul>
                        <p>Đối chiếu pin và vùng tô trực tiếp trên poster.</p>
                      </>}
                      {profileChanges.length > 0 && (profileWritable
                        ? <button type="button" className="dock-layout-button" onClick={confirmUnitProfile}>{hasProfile ? "Cập nhật hồ sơ theo bảng" : "Chốt hồ sơ căn"}</button>
                        : <p>Cần quyền chỉnh sửa và kết nối lưu cloud để chốt hồ sơ.</p>)}
                    </>}
                    {profileError && <p role="alert">{profileError}</p>}
                  </details>
                  <AssetChip label="House" asset={houseCatalog.find((item) => item.id === selectedAssignment.houseId)} onClick={() => setAssetPickerType("house")} emptyLabel="Choose house" />
                  <AssetChip label="Amenity 01" asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity1Id)} onClick={() => setAssetPickerType("amenity1")} emptyLabel="Choose amenity" />
                  <AssetChip label="Amenity 02" asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity2Id)} onClick={() => setAssetPickerType("amenity2")} emptyLabel="Choose amenity" />
                  <AssetChip label="Logo" asset={logoCatalog.find((item) => item.id === selectedAssignment.logoId)} onClick={() => setAssetPickerType("logo")} emptyLabel="No logo" />
                  <div className="dock-badges">
                    <span>BADGES</span>
                    <button type="button" className={selectedAssignment.badges.includes("BADGE_HOT_DEAL") ? "active" : ""} onClick={() => toggleBadge("BADGE_HOT_DEAL")}>Hot Deal</button>
                    <button type="button" className={selectedAssignment.badges.includes("BADGE_VE_O_SOM") ? "active" : ""} onClick={() => toggleBadge("BADGE_VE_O_SOM")}>Về ở sớm</button>
                  </div>
                  <label className="pin-toggle"><input type="checkbox" checked={selectedAssignment.pin3DVisible} onChange={(e) => patchSelectedAssignment({ pin3DVisible: e.target.checked })} /><span>Show 3D Pin</span></label>
                  <button type="button" className="dock-layout-button" onClick={() => setIsLayoutEditing(true)}>⌘ Position in Edit Layout</button>
                  {selectedLotOverlay?.stale && <div className="dock-warning">△ Floorplan view đã đổi · highlight cần review lại.</div>}
                </aside>
              )}
            </div>
          </>
        )}
      </main>


      <AssetPicker open={assetPickerType === "house"} title="Choose House Model" subtitle="Chọn bằng thumbnail; Sheet vẫn có thể preset bằng tên mẫu nhà." catalog={houseCatalog} value={selectedAssignment.houseId} onSelect={(id) => { patchSelectedAssignment({ houseId: id }); setAssetPickerType(null); }} onClose={() => setAssetPickerType(null)} />
      <AssetPicker open={assetPickerType === "amenity1" || assetPickerType === "amenity2"} title={assetPickerType === "amenity1" ? "Choose Amenity 01" : "Choose Amenity 02"} subtitle="Featured amenities only." catalog={amenityCatalog} value={assetPickerType === "amenity1" ? selectedAssignment.amenity1Id : selectedAssignment.amenity2Id} onSelect={(id) => { patchSelectedAssignment(assetPickerType === "amenity1" ? { amenity1Id: id } : { amenity2Id: id }); setAssetPickerType(null); }} onClose={() => setAssetPickerType(null)} />
      <AssetPicker open={assetPickerType === "logo"} title="Choose Project Logo" subtitle="Logo là layer động; có thể hide hoặc đổi variant." catalog={logoCatalog} value={selectedAssignment.logoId} allowNone onSelect={(id) => { patchSelectedAssignment({ logoId: id }); setAssetPickerType(null); }} onClose={() => setAssetPickerType(null)} />
    </div>
  );
}

function AssetChip({ label, asset, onClick, emptyLabel = "Choose" }) {
  return (
    <button type="button" className="design-asset-chip" onClick={onClick}>
      <span>{label}</span>
      <div>{asset ? <img src={asset.thumbnailSrc || asset.src} alt="" /> : <i>＋</i>}<strong>{asset?.name || emptyLabel}</strong></div>
      <b>›</b>
    </button>
  );
}

export default App;