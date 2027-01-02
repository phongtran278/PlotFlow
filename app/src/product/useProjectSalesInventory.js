import { useEffect, useMemo, useRef, useState } from "react";
import { formatPriceBillions } from "../components/UnitInfoCard";
import { detailPriceRows } from "../core/sales/detailPriceRows.js";
import {
  googleSheetSelection,
  googleSheetTabUrl,
  knownSheetTabs,
  matchingSheetTab,
  sheetTabNameFromExport,
} from "../core/sales/googleSheetTabs.js";
import { parseProjectSalesCSV } from "../core/sales/overviewRow.js";
import {
  activeSalesDataset,
  disconnectSalesSheet,
  inventoryStorageDomain,
  isSalesSourceInitialized,
  overviewSalesUnits,
  readSalesSource,
  SALES_EVENT,
  writeSalesSource,
} from "../core/sales/projectSalesSource.js";
import { getGoogleSheetCSVUrl } from "../core/sales/unitImport.js";
import { requestGoogleSheetCsv, requestGoogleSheetTabs } from "../core/sales/googleSheetReader.js";
import { resolveRoadWidth } from "../core/sales/roadWidth.js";
import { lookupAutoUnitSpecs } from "../data/unitSpecsAutoLookup.js";
import { readQuickTextOverride, readQuickTextOverrides } from "../components/QuickTextOverride.jsx";
import { withUnitProfile } from "../core/sales/unitProfiles.js";
import { normalizeUnitCode } from "../floorplan/pdfLocator";
import { t as uiText } from "../i18n/language.js";
import { canEditUnitProfiles } from "../project/CloudProjectState.js";
import { posterUnitCode } from "../project/InventoryPoster.js";
import { checkPublishedPrices } from "../project/WorkspaceRecords.js";

const LEGACY_SHEET_HISTORY_KEY = "plotflow-sheet-history-r1";
const SHEET_TAB_DIRECTORY = "sheet-tab-directory";
const EMPTY_UNITS = [];
const SHARED_PROFILE = { physicalOnly: true };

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

export function extractSheetId(url = "") {
  return String(url).match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1] || "";
}

export function fallbackSheetName(url = "") {
  const id = extractSheetId(url);
  return id ? `Google Sheet · ${id.slice(-6)}` : "Google Sheet";
}

function extractFilenameFromDisposition(value = "") {
  const utf = value.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const basic = value.match(/filename=\"?([^\";]+)\"?/i)?.[1];
  const raw = utf || basic || "";
  try { return decodeURIComponent(raw).replace(/\.csv$/i, "").trim(); } catch { return raw.replace(/\.csv$/i, "").trim(); }
}

export function useProjectSalesInventory({
  projectId,
  inventoryId,
  storage,
  profile,
  unitProfiles,
  restoredWorkspace,
  extraUnits,
  mergeSourceUnits,
  onResetWorkspaceSelection,
  onKeepImportedCodes,
}) {
  const sheetFormat = profile?.sales?.inventories?.find(({ id }) => id === inventoryId)?.sheetFormat;
  const historyDomain = inventoryStorageDomain("sheet-history", inventoryId);
  const inventoryLinkDomain = inventoryStorageDomain("sheet-link", inventoryId);
  const usesCommonSheetHistory = historyDomain === "sheet-history";

  const [salesSource, setSalesSource] = useState(() => readSalesSource(projectId, inventoryId));
  const activeDataset = activeSalesDataset(salesSource);
  const importedUnits = activeDataset?.units ?? EMPTY_UNITS;
  const activeZoneId = profile?.sales?.inventories?.find(({ id }) => id === inventoryId)?.zoneId || "";
  const sampleUnits = !importedUnits.length && activeZoneId
    ? (profile?.sales?.sampleUnitsByZone?.[activeZoneId] ?? EMPTY_UNITS)
    : EMPTY_UNITS;
  const baseUnits = importedUnits.length ? importedUnits : sampleUnits;
  const sourceUnits = useMemo(
    () => (mergeSourceUnits ? mergeSourceUnits(baseUnits) : baseUnits),
    [mergeSourceUnits, baseUnits],
  );

  const defaultFloors = String(profile?.detail?.defaultFloors ?? "").trim();
  const sheetUnits = useMemo(() => {
    const quickText = readQuickTextOverrides();
    return sourceUnits.map(unit => {
    if (unit.freestyle) return { ...unit, posterCode: posterUnitCode(inventoryId, unit.unitCode) };
    const resolved = { ...withUnitProfile(unit, unitProfiles, SHARED_PROFILE), posterCode: posterUnitCode(inventoryId, unit.unitCode) };
    const road = resolveRoadWidth(projectId, unit, unitProfiles[normalizeUnitCode(unit.unitCode)], readQuickTextOverride(resolved.posterCode, quickText).roadWidth);
    if (road) {
      resolved.roadWidth = road.value;
      resolved.roadWidthState = road;
      resolved.profileFields = [...new Set([...(resolved.profileFields || []), "roadWidth"])];
    }
    const autoSpecs = lookupAutoUnitSpecs(unit.unitCode, projectId);
    if (autoSpecs) {
      resolved.floors = autoSpecs.floors;
      resolved.floorsAuto = autoSpecs.floors;
      if (autoSpecs.direction) {
        resolved.autoDirection = autoSpecs.direction;
        resolved.autoDirectionCode = autoSpecs.directionCode;
      }
    }
    return defaultFloors && !String(resolved.floors ?? "").trim()
      ? { ...resolved, floors: defaultFloors } : resolved;
    });
  }, [sourceUnits, unitProfiles, defaultFloors, inventoryId, projectId]);

  const connectedSheetUrl = salesSource.active === "sheet" ? salesSource.sheet?.url || "" : "";
  const [sheetUrl, setSheetUrl] = useState(connectedSheetUrl);
  const [sheetDirectory, setSheetDirectory] = useState(() => storage.readJson(SHEET_TAB_DIRECTORY));
  const [tabPickerOpen, setTabPickerOpen] = useState(false);
  const [selectedSheetTab, setSelectedSheetTab] = useState("");
  const [tabLookup, setTabLookup] = useState("");
  const [sheetHistory, setSheetHistory] = useState(() => readProjectSheetHistory(storage, historyDomain));
  const [connectionState, setConnectionState] = useState("idle");
  const [message, setMessage] = useState("");

  const sheetInputRef = useRef(null);
  const autoConnectSheetRef = useRef(false);
  const tabRequestRef = useRef(null);
  const sourceBusyRef = useRef(false);
  const sheetRequestRef = useRef(null);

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
      const tabs = await requestGoogleSheetTabs(selection.id, request.signal);
      if (request.signal.aborted) return;
      const loaded = { id: selection.id, tabs };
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
      response = await requestGoogleSheetCsv(csvUrl, signal);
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
          const prices = detailPriceRows(unit).map(item => formatPriceBillions(item.value));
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
        onResetWorkspaceSelection();
      } else {
        onKeepImportedCodes(new Set(importedUnits.map((unit) => unit.unitCode)));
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
    onResetWorkspaceSelection();
    setConnectionState("idle");
    setMessage(saved ? uiText("Đã ngắt Google Sheet.") : uiText("Đã ngắt trong phiên này. Trình duyệt không lưu được thay đổi."));
  }

  useEffect(() => {
    setSheetHistory(readProjectSheetHistory(storage, historyDomain));
  }, [storage, historyDomain]);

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
    if (!connectedSheetUrl) return;
    let active = true;
    let controller = null;
    const poll = async () => {
      if (!active || sourceBusyRef.current || document.visibilityState !== "visible") return;
      controller = new AbortController();
      sourceBusyRef.current = true;
      try {
        const { units: importedUnits, displayName } = await fetchSheetData(connectedSheetUrl, controller.signal);
        if (!active || controller.signal.aborted) return;
        const currentUnits = salesSource.sheet?.units || [];
        if (JSON.stringify(importedUnits) === JSON.stringify(currentUnits)) return;
        const resolvedTab = matchingSheetTab(sheetDirectory, connectedSheetUrl)?.name
          || salesSource.sheet?.tabName
          || sheetTabNameFromExport(displayName);
        commitSalesSource({
          ...salesSource,
          active: "sheet",
          sheet: { url: connectedSheetUrl, label: displayName, tabName: resolvedTab, units: importedUnits, updatedAt: Date.now() },
        });
        onKeepImportedCodes(new Set(importedUnits.map((unit) => unit.unitCode)));
        setMessage(uiText("Đã tự động cập nhật giỏ hàng mới từ Google Sheet."));
      } catch {
        // Silent background check: never interrupt the active workspace on transient network hiccups.
      } finally {
        sourceBusyRef.current = false;
        controller = null;
      }
    };
    const interval = window.setInterval(() => { void poll(); }, 60000);
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const lastUpdated = Number(salesSource.sheet?.updatedAt || 0);
      if (Date.now() - lastUpdated >= 20000) void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      controller?.abort();
    };
  }, [connectedSheetUrl, salesSource, sheetDirectory, projectId, inventoryId]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent(SALES_EVENT, {
      detail: { projectId, inventoryId, units: overviewSalesUnits(salesSource, unitProfiles, extraUnits), status: connectionState, source: salesSource.active },
    }));
  }, [projectId, inventoryId, salesSource, unitProfiles, extraUnits, connectionState]);

  return {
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
    sheetDirectory,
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
    setMessage,
    updateSheetUrl,
    openSheetTabPicker,
    submitSheetConnection,
    connectGoogleSheet,
    disconnectGoogleSheet,
    renameSheetHistory,
    removeSheetHistory,
  };
}

