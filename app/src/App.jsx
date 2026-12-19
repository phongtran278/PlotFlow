import { FreestyleUnitButton, FreestyleUnitDialog } from "./product/FreestyleUnitDialog.jsx";
import { mergeFreestyleUnits, readFreestyleUnits, writeFreestyleUnits } from "./core/sales/freestyleUnits.js";
import { InventorySourceButton, InventorySourceDialog } from "./product/InventorySourceDialog.jsx";
import { PFSelect } from "./design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "./design-system/workspaceDesign.js";
import { googleSheetTabUrl } from "./core/sales/googleSheetTabs.js";
import { resolvePosterSalesDefaults } from "./data/posterSalesDefaults.js";
import { posterUnitCode, readInventoryPosterMap } from "./project/InventoryPoster.js";
import ArtworkVersions from "./project/ArtworkVersions.jsx";
import { t as uiText } from "./i18n/language.js";
import ArtworkProfile, { artworkSnapshot } from "./project/ArtworkProfile.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { exportDetailPngBatch, getAssetsForUnit, renderArtworkVersionBlob } from "./product/detailPosterExport.jsx";
import { DEFAULT_MASTER_PDF_URL, useFloorplanLocator } from "./product/useFloorplanLocator.js";
import { extractSheetId, fallbackSheetName, useProjectSalesInventory } from "./product/useProjectSalesInventory.js";

import "./App.css";
import PosterCanvas from "./components/PosterCanvas";
import {
  VGP_ARCH_DEFAULT_HOUSE,
  VGP_DEFAULT_AMENITY_IDS,
  VGP_DETAIL_AMENITY_CATALOG,
  VGP_DETAIL_BACKGROUNDS,
  VGP_DETAIL_HOUSES,
  VGP_DETAIL_TAGS,
  VGP_POLICIES,
  resolveVgpPolicy,
  defaultVgpBgForUnit,
  loadVgpArchMap,
  readVgpUnitSettings,
  writeVgpUnitSettings,
} from "./components/vgpDetailCatalog.js";
import { formatUnitPrice } from "./components/UnitInfoCard";
import CollaboratorCursors, { useCollaboratorCursors } from "./components/CollaboratorCursors.jsx";
import UnitPresence, { getPresenceActivity, useUnitPresence } from "./components/UnitPresence.jsx";
import FloorplanFineTune, { DEFAULT_FLOORPLAN_VIEW } from "./components/FloorplanFineTune";
import DetailUnitSelection from "./components/DetailUnitSelection.jsx";
import PriceLayoutPreview from "./components/PriceLayoutPreview.jsx";
import UnitReviewBar from "./components/UnitReviewBar.jsx";
import AssetPicker from "./components/AssetPicker";
import { readSavedUnitPin } from "./components/QuickPinOverlay.jsx";
import { readQuickTextOverride } from "./components/QuickTextOverride.jsx";
import {
  amenityCatalog,
  badgeCatalog,
  findCatalogAsset,
  houseCatalog,
  logoCatalog,
} from "./data/assetCatalog";
import { matchSaigonParkAmenities, resolveAmenitySlots } from "./data/saigonParkAmenities.js";
import { brandFont, buildBrandFontCss } from "./data/brandConfig";
import InventoryTabs from "./product/InventoryTabs.jsx";
import { useProjectContext } from "./project/ProjectContext.jsx";
import { getActiveProjectStorage } from "./project/ProjectStorage.js";
import { confirmLeaveDesignDraft } from "./project/DesignSaveNavigation.js";
import { setDesignDraftPoster, canEditUnitProfiles, canEditWorkspaceDrafts, watchCloudProjectState } from "./project/CloudProjectState.js";
import { readUnitProfiles, saveUnitArchitecture, saveUnitMapField, saveUnitProfile, unitProfileChanges, unitProfileReview, withUnitProfile } from "./core/sales/unitProfiles.js";
import { inventoryStorageDomain } from "./core/sales/projectSalesSource.js";
import { loadBundledManifest, normalizeUnitCode } from "./floorplan/pdfLocator";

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

const DETAIL_STORAGE_DOMAINS = {
  "plotflow-design-assignments-r1": { domain: "design-assignments", version: 1 },
  "plotflow-lot-overlays-r1-v9": { domain: "lot-overlays", version: 9 },
  "plotflow-floorplan-overrides-v6": { domain: "floorplan-overrides", version: 6 },
  "plotflow-manual-floorplans-v1": { domain: "manual-floorplans", version: 1 },
};

function detailStorageSpec(key) {
  const entry = DETAIL_STORAGE_DOMAINS[key];
  return entry ? { ...entry, legacyKey: key, preserveLegacyKey: true } : null;
}

function loadLocalJson(key, fallback = {}, storage = getActiveProjectStorage()) {
  const spec = detailStorageSpec(key);
  if (spec) {
    return storage.readJson(spec.domain, { ...spec, fallback });
  }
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
  const { project, projectId, storage, profile, inventoryId, onInventory, zones = [], zoneId = "", onZone } = useProjectContext();
  const workspaceKey = `plotflow-detail-workspace:${inventoryStorageDomain(projectId, inventoryId)}`;
  const freestyleAllowed = workspaceDesignEnabled && projectId === "vinhomes-saigon-park" && inventoryId === "common";
  const [freestyleUnits, setFreestyleUnits] = useState(() => freestyleAllowed ? readFreestyleUnits(projectId, inventoryId) : EMPTY_UNITS);
  const [unitProfiles, setUnitProfiles] = useState(() => readUnitProfiles(projectId));
  const [profileWritable, setProfileWritable] = useState(canEditUnitProfiles);
  const [draftWritable, setDraftWritable] = useState(canEditWorkspaceDrafts);
  const [compassControlsTarget, setCompassControlsTarget] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [reviewedProfileCode, setReviewedProfileCode] = useState(null);
  const [restoredWorkspace] = useState(() => readDetailWorkspace(workspaceKey));
  const [selectedUnitCode, setSelectedUnitCode] = useState(restoredWorkspace.selected);
  const [pricePreviewCount, setPricePreviewCount] = useState(0);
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
  const {
    salesSource,
    activeDataset,
    sourceUnits,
    sheetUnits,
    connectedSheetUrl,
    connectedSheetSelection,
    connectedTabLabel,
    sheetUrl,
    sheetInputRef,
    sheetInputSelection,
    tabPickerOpen,
    selectedSheetTab,
    setSelectedSheetTab,
    tabLookup,
    pickerTabs,
    sharedWorkbookId,
    hasSharedWorkbook,
    sheetHistory,
    usesCommonSheetHistory,
    connectionState,
    message,
    updateSheetUrl,
    openSheetTabPicker,
    submitSheetConnection,
    connectGoogleSheet,
    disconnectGoogleSheet,
    renameSheetHistory,
    removeSheetHistory,
  } = useProjectSalesInventory({
    projectId,
    inventoryId,
    storage,
    profile,
    unitProfiles,
    restoredWorkspace,
    extraUnits: freestyleUnits,
    mergeSourceUnits: (imported) => mergeFreestyleUnits(imported, freestyleUnits),
    onResetWorkspaceSelection: () => resetWorkspaceSelection(),
    onKeepImportedCodes: (importedCodes) => {
      const keepImported = (previous) => previous && new Set([...previous].filter((code) => importedCodes.has(code)));
      setWorkspaceUnitCodes(keepImported);
      setDraftUnitCodes(keepImported);
      setExportUnitCodes(keepImported);
    },
  });
  const selectableUnits = useMemo(() => {
    const seen = new Set();
    return sheetUnits.filter(({ unitCode }) => {
      if (seen.has(unitCode)) return false;
      seen.add(unitCode);
      return true;
    });
  }, [sheetUnits]);
  const isSamplePreview = selectableUnits.length > 0 && selectableUnits.every((unit) => unit.sample);
  const units = useMemo(() => {
    if (workspaceUnitCodes.size) {
      const matched = selectableUnits.filter((unit) => workspaceUnitCodes.has(unit.unitCode));
      if (matched.length || !isSamplePreview) return matched;
    }
    return isSamplePreview ? selectableUnits : EMPTY_UNITS;
  }, [selectableUnits, workspaceUnitCodes, isSamplePreview]);
  const choosingWorkspace = draftUnitCodes !== null || !units.length;
  const draftCodes = useMemo(() => new Set(selectableUnits
    .filter((unit) => draftUnitCodes?.has(unit.unitCode)).map((unit) => unit.unitCode)), [selectableUnits, draftUnitCodes]);
  const exportUnits = useMemo(() => units.filter((unit) => exportUnitCodes.has(unit.unitCode)), [units, exportUnitCodes]);
  const selectedExportCodes = useMemo(() => new Set(exportUnits.map((unit) => unit.unitCode)), [exportUnits]);
  const [isExporting, setIsExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });
  const [isLayoutEditing, setIsLayoutEditing] = useState(false);
  const previewZoomRef = useRef(0.38);
  const previewHasFitRef = useRef(false);
  const previewZoomLabelRef = useRef(null);
  const [exportScale, setExportScale] = useState(3);
  function readPosterMap(key) {
    return readInventoryPosterMap(loadLocalJson(key, {}, storage), inventoryId);
  }

  function writePosterEntry(key, code, value) {
    const saved = loadLocalJson(key, {}, storage);
    const next = { ...saved, [posterUnitCode(inventoryId, code)]: value };
    const spec = detailStorageSpec(key);
    if (spec) {
      storage.writeJson(spec.domain, next, spec);
      return;
    }
    localStorage.setItem(key, JSON.stringify(next));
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

  const issuesDialogRef = useRef(null);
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

  const selectedUnit = useMemo(
    () => units.find((unit) => unit.unitCode === selectedUnitCode) ?? units[0] ?? null,
    [units, selectedUnitCode]
  );
  const selectedCode = normalizeUnitCode(selectedUnit?.unitCode);
  useEffect(() => {
    setDesignDraftPoster(posterUnitCode(inventoryId, selectedCode));
    return () => setDesignDraftPoster(null);
  }, [inventoryId, selectedCode]);

  const {
    pdfDocRef,
    locatorFileName,
    locatorSourceMode,
    setLocatorSourceMode,
    locatorUrl,
    setLocatorUrl,
    connectedLocatorUrl,
    locatorState,
    locatorMessage,
    locatorProgress,
    locatorSummary,
    locatorResults,
    floorplanImages,
    usesBundledLocator,
    selectedMatchIndex,
    selectedLocator,
    selectedLotOverlay,
    lotOverlayForCrop,
    manualLocateRequest,
    setManualLocateRequest,
    setBoundaryFailures,
    fineTuneCandidateIndex,
    fineTuneManual,
    floorplanPresence,
    setFloorplanPresence,
    fineTuneUnitCode,
    fineTunePageRender,
    fineTuneLoading,
    connectBundledMasterplan,
    connectMasterPdfLink,
    handleMasterPdf,
    closeFineTune,
    loadFineTuneCandidate,
    openFineTune,
    saveFineTune,
    renderFineTuneVectorPreview,
    floorplanForExport,
    issues,
  } = useFloorplanLocator({
    inventoryId,
    units,
    selectedCode,
    lotOverlays,
    setLotOverlays,
    overrides,
    setOverrides,
    loadOverrides,
    manuallyLocated,
    readPosterMap,
    writePosterEntry,
    saveMapField: (...args) => saveMapField(...args),
    setIsLayoutEditing,
    simplifyLotBoundary: profile?.detail?.template === "vgp-blue",
    projectMasterplan: project?.profile?.sales?.zones?.find((z) => z.masterplan && (!inventoryId || inventoryId.startsWith(`${z.id}:`)))?.masterplan
      || project?.profile?.sales?.zones?.find((z) => z.masterplan)?.masterplan
      || null,
  });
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
  const automaticAmenities = Boolean(profile?.detail?.automaticAmenities);
  const automaticBranding = Boolean(profile?.detail?.automaticBranding);
  const editableArchitecture = Boolean(profile?.detail?.editableArchitecture);

  useEffect(() => {
    if (!automaticAmenities || !selectedCode || amenityManifest) return;
    let active = true;
    loadBundledManifest().then(manifest => {
      if (active) setAmenityManifest(manifest);
    }).catch(error => {
      if (active) console.warn("Saigon Park amenity locations unavailable", error);
    });
    return () => { active = false; };
  }, [automaticAmenities, selectedCode, amenityManifest]);

  const selectedAmenityRankings = useMemo(
    () => automaticAmenities ? matchSaigonParkAmenities(selectedCode, amenityManifest) : [],
    [automaticAmenities, selectedCode, amenityManifest]
  );
  const selectedAssignment = useMemo(
    () => resolveDesignAssignment(selectedUnit, designAssignments, selectedAmenityRankings, selectedMatchIndex, automaticBranding),
    [selectedUnit, designAssignments, selectedAmenityRankings, selectedMatchIndex, automaticBranding]
  );
  const isFirstAmenity = assetPickerType === "amenity1";
  const amenityField = isFirstAmenity ? "amenity1Id" : "amenity2Id";
  const amenitySuggestion = selectedAssignment.amenitySuggestions[isFirstAmenity ? 0 : 1];

  function assignmentForExport(unit, manifest) {
    const code = normalizeUnitCode(unit.unitCode);
    return resolveDesignAssignment(
      unit, designAssignments, automaticAmenities ? matchSaigonParkAmenities(code, manifest) : [],
      usesBundledLocator ? overrides[code]?.selectedMatchIndex : undefined, automaticBranding,
    );
  }
  const selectedHouse = findCatalogAsset(houseCatalog, selectedAssignment.houseId)
    || findCatalogAsset(houseCatalog, selectedUnit?.houseModel);
  const selectedAssets = useMemo(
    () => selectedUnit ? getAssetsForUnit(selectedUnit, floorplanImages, selectedAssignment) : getAssetsForUnit(null),
    [selectedUnit, floorplanImages, selectedAssignment]
  );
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
  const isVgpDetail = project?.profile?.detail?.template === "vgp-blue";
  const vgpPosterCode = previewUnit?.posterCode || previewUnit?.unitCode || "";
  const [vgpArchMap, setVgpArchMap] = useState({});
  const [vgpUnitSettings, setVgpUnitSettings] = useState(() => (isVgpDetail ? readVgpUnitSettings(vgpPosterCode) : {}));

  useEffect(() => {
    if (!isVgpDetail) return undefined;
    let alive = true;
    loadVgpArchMap().then((map) => {
      if (alive && map && typeof map === "object") setVgpArchMap(map);
    });
    return () => { alive = false; };
  }, [isVgpDetail]);

  useEffect(() => {
    if (!isVgpDetail) return undefined;
    const sync = () => setVgpUnitSettings(readVgpUnitSettings(vgpPosterCode));
    sync();
    window.addEventListener("plotflow-vgp-detail-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("plotflow-vgp-detail-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [isVgpDetail, vgpPosterCode]);

  function updateVgpUnitSettings(patch) {
    setVgpUnitSettings((prev) => ({ ...prev, ...patch }));
    writeVgpUnitSettings(vgpPosterCode, patch);
  }

  const vgpUnitNormCode = normalizeUnitCode(previewUnit?.unitCode || "");
  const vgpMappedArch = vgpArchMap[vgpUnitNormCode] || vgpArchMap[vgpUnitNormCode.replace(/^TD-/, "TĐ-")] || "";
  const vgpAutoHouseId = VGP_ARCH_DEFAULT_HOUSE[vgpMappedArch] || (vgpUnitNormCode.startsWith("BT") ? "bt-ch01-1" : "lk-ch01-1");
  const vgpActiveBg = VGP_DETAIL_BACKGROUNDS.find((b) => b.id === (vgpUnitSettings.bgId || defaultVgpBgForUnit(previewUnit?.unitCode))) || VGP_DETAIL_BACKGROUNDS[0];
  const vgpActiveHouse = VGP_DETAIL_HOUSES.find((h) => h.id === (vgpUnitSettings.houseId || vgpAutoHouseId)) || VGP_DETAIL_HOUSES[0];
  const vgpAmenityIds = Array.isArray(vgpUnitSettings.amenityIds) && vgpUnitSettings.amenityIds.length === 6
    ? vgpUnitSettings.amenityIds
    : VGP_DEFAULT_AMENITY_IDS;
  const vgpAmenitySlotIndex = assetPickerType && assetPickerType.startsWith("vgp-amenity-")
    ? Number(assetPickerType.replace("vgp-amenity-", ""))
    : -1;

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
    previewHasFitRef.current = true;

    const host = componentCanvasRef.current;
    if (host) host.style.setProperty("--detail-preview-zoom", String(next));
    if (previewZoomLabelRef.current) previewZoomLabelRef.current.textContent = `${Math.round(next * 100)}%`;
  }

  function fitPreview() {
    const host = componentCanvasRef.current;
    if (!host || host.closest(".pf-product-workspace")?.classList.contains("is-hidden") || !host.clientWidth) return;
    const rect = host.getBoundingClientRect();
    const availableW = Math.max(360, rect.width - 390);
    const availableH = Math.max(420, window.innerHeight - rect.top - 40);
    const next = Math.min(1, availableW / 1080, availableH / 1920);
    setDetailPreviewZoom(next);
  }

  useEffect(() => {
    if (choosingWorkspace || isLayoutEditing || fineTuneUnitCode) return;
    // The Detail tree is retained while Overview is visible. Never fit a
    // hidden canvas or reset a user's existing zoom when returning to it.
    function fitInitialPreview() {
      if (!previewHasFitRef.current) fitPreview();
    }
    const timer = setTimeout(fitInitialPreview, 30);
    window.addEventListener("resize", fitInitialPreview);
    window.addEventListener("plotflow-product-view-changed", fitInitialPreview);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", fitInitialPreview);
      window.removeEventListener("plotflow-product-view-changed", fitInitialPreview);
    };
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
    if (automaticBranding || automaticAmenities) {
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

  function openIssue(issue) {
    if (issue.unitCode !== selectedUnitCode && !confirmLeaveDesignDraft()) return;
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
    if (!draftCodes.has(selectedUnitCode) && !confirmLeaveDesignDraft()) return;
    setWorkspaceUnitCodes(draftCodes);
    setDraftUnitCodes(null);
    setExportUnitCodes((previous) => new Set([...previous].filter((code) => draftCodes.has(code))));
    setExportMessage("");
    if (!draftCodes.has(selectedUnitCode)) {
      setSelectedUnitCode(selectableUnits.find((unit) => draftCodes.has(unit.unitCode)).unitCode);
    }
  }

  async function renderArtworkVersion(unit) {
    const manifest = amenityManifest ?? (automaticAmenities ? await loadBundledManifest().catch(() => null) : null);
    const assignment = assignmentForExport(unit, manifest);
    return renderArtworkVersionBlob({ projectId, unit, assignment, floorplanForExport });
  }

  const readArtworkVersion = () => artworkSnapshot(componentCanvasRef.current?.querySelector(".poster-canvas"));

  async function exportDetailPngs(targets) {
    if (!targets.length || isExporting) return;
    try {
      setIsExporting(true);
      setIsLayoutEditing(false);
      setExportProgress({ current: 0, total: targets.length });
      const manifest = amenityManifest ?? (automaticAmenities ? await loadBundledManifest().catch(() => null) : null);
      await exportDetailPngBatch({
        projectId,
        targets,
        exportScale,
        manifest,
        assignmentForExport,
        floorplanForExport,
        onProgress: setExportProgress,
        onMessage: setExportMessage,
      });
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
              <button type="button" className="sheet-history-open" title={item.url} onClick={() => connectGoogleSheet(item.url)} disabled={sourceClass === "loading" || isExporting}>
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

        {zones.length > 0 && (
          <PFSelect className="pf-animated-select" label={uiText("Phân khu / Vịnh")} value={zoneId}
            onChange={(event) => onZone?.(event.target.value)} disabled={sourceClass === "loading" || isExporting || Boolean(fineTuneUnitCode)}>
            {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.label}</option>)}
          </PFSelect>
        )}
        <InventoryTabs inventories={zones.length ? (profile?.sales?.inventories || []).filter((item) => item.zoneId === zoneId) : (profile?.sales?.inventories || [])} inventoryId={inventoryId}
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
          <DetailUnitSelection showHandover={!isVgpDetail} units={units} currentCode={selectedUnit?.unitCode}
            selectedCodes={selectedExportCodes} onSelectionChange={(codes, checked) => updateSelection(setExportUnitCodes, codes, checked)}
            onOpen={(code) => { if (code !== selectedUnitCode && !confirmLeaveDesignDraft()) return; setSelectedUnitCode(code); closeFineTune(); }}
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
          {project?.masterplan && <button type="button" className="review-issues-button" onClick={connectBundledMasterplan} disabled={!units.length || locatorState === "indexing"}>{locatorState === "indexing" ? "Indexing..." : "Use Bundled Masterplan"}</button>}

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
              <button key={unit.unitCode} className={`unit-select ${selectedUnit?.unitCode === unit.unitCode ? "active" : ""}`} onClick={() => { if (unit.unitCode !== selectedUnitCode && !confirmLeaveDesignDraft()) return; setSelectedUnitCode(unit.unitCode); closeFineTune(); }} disabled={isExporting}>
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
                <DetailUnitSelection showHandover={!isVgpDetail} units={selectableUnits} selectedCodes={draftCodes}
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
              projectId={projectId}
              vgpSettings={isVgpDetail ? vgpUnitSettings : null}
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
                {selectedUnit && !isLayoutEditing && <ArtworkProfile inventoryId={inventoryId} projectId={projectId} unit={selectedCode} canvasRef={componentCanvasRef} disabled={pricePreviewCount > 0} />}
                {selectedUnit && !isLayoutEditing && <ArtworkVersions projectId={projectId} code={selectedCode} inventoryId={inventoryId}
                  readSnapshot={readArtworkVersion} capture={() => renderArtworkVersion(selectedUnit)} exporting={isExporting || sourceClass === "loading"} disabled={pricePreviewCount > 0} />}
                {!isLayoutEditing && (
                  <div className="preview-zoom-controls">
                    <button type="button" onClick={fitPreview}>{uiText("Fit")}</button>
                    <button type="button" onClick={() => setDetailPreviewZoom((z) => z - 0.05)}>−</button>
                    <strong ref={previewZoomLabelRef}>{Math.round(previewZoomRef.current * 100)}%</strong>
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
                automaticBranding={automaticBranding}
                canAdjustCompass={draftWritable && !isExporting}
                onChangeFloors={selectedUnit && canEditMapFields(selectedCode) && !isLayoutEditing && !isExporting
                  ? value => saveMapField(selectedCode, "floors", value) : null}
                onChangeRoadWidth={selectedUnit && canEditMapFields(selectedCode) && !isLayoutEditing && !isExporting && selectedUnit.roadWidthState
                  ? value => { if (value.mode === "manual" && !value.manual) { openFineTune(); return; } saveMapField(selectedCode, "roadWidthSettings", value); if (value.mode === "manual") openFineTune(); } : null}
                onChangeArchitecture={editableArchitecture && selectedUnit && canEditMapFields(selectedCode) && !isLayoutEditing && !isExporting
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
                vgpSettings={isVgpDetail ? vgpUnitSettings : null}
                onEditAmenity={isVgpDetail ? index => setAssetPickerType(`vgp-amenity-${index}`) : null}
                onUpdateVgpSettings={isVgpDetail ? updateVgpUnitSettings : null}
                      />

              {selectedUnit && !isLayoutEditing && (
                <aside className="design-assignment-dock">
                  <div className="dock-heading"><span>{uiText("DESIGN ASSIGNMENT")}</span><strong>{selectedUnit.unitCode}</strong></div>
                  {!isVgpDetail && <PriceLayoutPreview count={pricePreviewCount} onChange={setPricePreviewCount} />}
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
                  {isVgpDetail ? (
                    <>
                      <AssetChip label="Nền phối cảnh 3D" asset={vgpActiveBg} expanded={assetPickerType === "vgp-bg"} onClick={() => toggleAssetPicker("vgp-bg")} emptyLabel="Chọn nền 3D" />
                      <AssetChip label={uiText("Choose House Model")} asset={vgpActiveHouse} expanded={assetPickerType === "vgp-house"} onClick={() => toggleAssetPicker("vgp-house")} emptyLabel={vgpMappedArch ? `Tự khớp ${vgpMappedArch}` : uiText("Auto-selected")} />
                      {vgpAmenityIds.map((amId, idx) => (
                        <AssetChip
                          key={idx}
                          label={`Tiện ích 0${idx + 1}`}
                          asset={VGP_DETAIL_AMENITY_CATALOG.find((item) => item.id === amId)}
                          expanded={assetPickerType === `vgp-amenity-${idx}`}
                          onClick={() => toggleAssetPicker(`vgp-amenity-${idx}`)}
                          emptyLabel={uiText("Choose amenity")}
                        />
                      ))}
                      <details className="pf-policy-card">
                        <summary>Vị trí và kích thước mẫu nhà</summary>
                        <label>Dịch dọc · {vgpUnitSettings.houseY ?? 0} px
                          <input type="range" min="-160" max="160" step="2" value={vgpUnitSettings.houseY ?? 0}
                            onChange={event => updateVgpUnitSettings({ houseY: Number(event.target.value) })} />
                        </label>
                        <label>Phóng to · {vgpUnitSettings.houseZoom ?? 100}%
                          <input type="range" min="100" max="150" value={vgpUnitSettings.houseZoom ?? 100}
                            onChange={event => updateVgpUnitSettings({ houseZoom: Number(event.target.value) })} />
                        </label>
                        <button type="button" onClick={() => updateVgpUnitSettings({ houseY: 0, houseZoom: 100 })}>Đặt lại mẫu nhà</button>
                      </details>
                      <div className="campaign-control-card" role="group" aria-label="Chương trình khuyến mãi">
                        <div className="campaign-control-heading"><div><span>{uiText("Promotions")}</span><strong>{VGP_DETAIL_TAGS.find(tag => tag.id === (vgpUnitSettings.tagId || "qcdt"))?.name}</strong></div></div>
                        <div className="campaign-toggle-grid">
                        {VGP_DETAIL_TAGS.map((tag) => (
                          <button
                            key={tag.id}
                            type="button"
                            className={(vgpUnitSettings.tagId || "qcdt") === tag.id ? "active" : ""}
                            aria-pressed={(vgpUnitSettings.tagId || "qcdt") === tag.id}
                            onClick={() => updateVgpUnitSettings({ tagId: tag.id })}
                          >
                            <span>{(vgpUnitSettings.tagId || "qcdt") === tag.id ? "✓" : "+"}</span>{tag.name}
                          </button>
                        ))}
                        </div>
                      </div>
                      <section className="pf-policy-card" aria-label="Chính sách bán hàng">
                        <h3>{uiText("Sales policy settings")}</h3>
                        <label><span>{uiText("Policy to edit")}</span>
                          <select value={resolveVgpPolicy(vgpUnitSettings.policyId)?.id || ""} onChange={event => updateVgpUnitSettings({ policyId: event.target.value })}>

                            <option value="" disabled>Chưa gán chính sách</option>
                            {VGP_POLICIES.map(policy => <option key={policy.id} value={policy.id}>{policy.name}</option>)}
                          </select>
                        </label>

                        {resolveVgpPolicy(vgpUnitSettings.policyId) && <>
                          <div className="pf-vgp-policy-tools" />
                          <details>
                            <summary>{uiText("Policy image size and position")}</summary>
                          <label>Kích thước chính sách · {vgpUnitSettings.policyScale ?? 100}%
                            <input type="range" min="70" max="130" value={vgpUnitSettings.policyScale ?? 100}
                              onChange={event => updateVgpUnitSettings({ policyScale: Number(event.target.value) })} />
                          </label>
                          <label>Dịch dọc chính sách · {vgpUnitSettings.policyY ?? 0} px
                            <input type="range" min="-120" max="120" value={vgpUnitSettings.policyY ?? 0}
                              onChange={event => updateVgpUnitSettings({ policyY: Number(event.target.value) })} />
                          </label>
                            <button type="button" onClick={() => updateVgpUnitSettings({ policyScale: 100, policyY: 0 })}>{uiText("Reset position")}</button>
                          </details>
                        </>}
                        {!resolveVgpPolicy(vgpUnitSettings.policyId) && <div className="pf-policy-preview"><small>Chưa gán chính sách cho căn này</small></div>}
                      </section>
                    </>
                  ) : (
                    <>
                      <AssetChip label={uiText("Choose House Model")} asset={selectedHouse} expanded={assetPickerType === "house"} onClick={() => toggleAssetPicker("house")} emptyLabel={uiText("Auto-selected")} />
                      <AssetChip label={uiText("Amenity 01")} asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity1Id)} expanded={assetPickerType === "amenity1"} onClick={() => toggleAssetPicker("amenity1")} emptyLabel={uiText("Choose amenity")} />
                      <AssetChip label={uiText("Amenity 02")} asset={amenityCatalog.find((item) => item.id === selectedAssignment.amenity2Id)} expanded={assetPickerType === "amenity2"} onClick={() => toggleAssetPicker("amenity2")} emptyLabel={uiText("Choose amenity")} />
                      <AssetChip label="Logo" asset={logoCatalog.find((item) => item.id === selectedAssignment.logoId)} expanded={assetPickerType === "logo"} onClick={() => toggleAssetPicker("logo")} emptyLabel={uiText("No logo")} />
                      <div className="dock-badges">
                        <span>{uiText("BADGES")}</span>
                        <button type="button" className={selectedAssignment.badges.includes("BADGE_HOT_DEAL") ? "active" : ""} onClick={() => toggleBadge("BADGE_HOT_DEAL")}>{uiText("Hot Deal")}</button>
                        <button type="button" className={selectedAssignment.badges.includes("BADGE_VE_O_SOM") ? "active" : ""} onClick={() => toggleBadge("BADGE_VE_O_SOM")}>{uiText("Về ở sớm")}</button>
                      </div>
                    </>
                  )}
                  {selectedLotOverlay?.stale && <div className="dock-warning">{uiText("△ Floorplan view đã đổi · highlight cần review lại.")}</div>}
                </aside>
              )}
            </div>
            {!!selectedUnit && !isLayoutEditing && <UnitReviewBar />}
          </>
        )}
      </main>


      {isVgpDetail ? (
        <>
          <AssetPicker
            collaboration={assetCollaboration}
            presence={unitPresence}
            open={assetPickerType === "vgp-bg"}
            title="Chọn nền phối cảnh 3D"
            subtitle="4 góc phối cảnh 3D phân khu Vịnh Tiên."
            catalog={VGP_DETAIL_BACKGROUNDS}
            value={vgpActiveBg?.id}
            onSelect={(id) => { updateVgpUnitSettings({ bgId: id }); setAssetPickerType(null); }}
            onClose={() => setAssetPickerType(null)}
          />
          <AssetPicker
            collaboration={assetCollaboration}
            presence={unitPresence}
            open={assetPickerType === "vgp-house"}
            title={uiText("Choose House Model")}
            subtitle={vgpMappedArch ? `Tự động khớp theo bản đồ kiến trúc: ${vgpMappedArch}` : "18 phối cảnh mẫu nhà Vịnh Tiên."}
            catalog={VGP_DETAIL_HOUSES}
            value={vgpActiveHouse?.id}
            resetLabel={vgpUnitSettings.houseId ? uiText("Dùng lại mẫu tự động") : undefined}
            onSelect={(id) => { updateVgpUnitSettings({ houseId: id || "" }); setAssetPickerType(null); }}
            onClose={() => setAssetPickerType(null)}
          />
          <AssetPicker
            collaboration={assetCollaboration}
            presence={unitPresence}
            open={Boolean(assetPickerType && assetPickerType.startsWith("vgp-amenity-"))}
            title={vgpAmenitySlotIndex >= 0 ? `Chọn Tiện ích 0${vgpAmenitySlotIndex + 1}` : "Chọn Tiện ích"}
            subtitle="21 tiện ích nổi bật Vinhomes Green Paradise."
            catalog={VGP_DETAIL_AMENITY_CATALOG}
            value={vgpAmenitySlotIndex >= 0 ? vgpAmenityIds[vgpAmenitySlotIndex] : undefined}
            onSelect={(id) => {
              if (vgpAmenitySlotIndex >= 0 && id) {
                const next = [...vgpAmenityIds];
                next[vgpAmenitySlotIndex] = id;
                updateVgpUnitSettings({ amenityIds: next });
              }
              setAssetPickerType(null);
            }}
            onClose={() => setAssetPickerType(null)}
          />
        </>
      ) : (
        <>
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
        </>
      )}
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

