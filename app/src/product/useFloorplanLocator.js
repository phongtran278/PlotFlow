import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_FLOORPLAN_VIEW } from "../components/FloorplanFineTune";
import { automaticLotOverlay, detectAutomaticLotOverlay } from "../floorplan/automaticLotOverlay.js";
import { decodeFloorplanPreview, overlayForFloorplanPreview } from "../floorplan/floorplanPreview.js";
import { needsLegacyHighlightReview } from "../floorplan/legacyHighlightReview.js";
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
} from "../floorplan/pdfLocator";
import { t as uiText } from "../i18n/language.js";
import { getMemoryProfile } from "../runtime/memoryProfile";

const MEMORY_PROFILE = getMemoryProfile();
const PREVIEW_CACHE_LIMIT = Math.max(1, Number(MEMORY_PROFILE.previewCacheTarget) || 2);
const PAGE_CACHE_LIMIT = Math.max(1, Number(MEMORY_PROFILE.pageCacheTarget) || (MEMORY_PROFILE.lowMemory ? 2 : 4));
export const DEFAULT_MASTER_PDF_URL = "/masterplan/masterplan.pdf";
const DEFAULT_MASTER_PDF_LABEL = "Masterplan mặc định";

function viewSignature(view) {
  const v = { ...DEFAULT_FLOORPLAN_VIEW, ...(view || {}) };
  return JSON.stringify({ zoom: v.zoom, offsetX: v.offsetX, offsetY: v.offsetY });
}

export function useFloorplanLocator({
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
  saveMapField,
  setIsLayoutEditing,
  projectMasterplan = null,
  simplifyLotBoundary = false,
}) {
  const pdfDocRef = useRef(null);
  const pageCacheRef = useRef(new Map());
  const previewCacheRef = useRef(new Map());
  const previewInFlightRef = useRef(new Map());
  const previewGenerationRef = useRef(0);
  const previewRequestByCodeRef = useRef(new Map());
  const fineTuneRequestRef = useRef(0);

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
  const [manualLocateRequest, setManualLocateRequest] = useState(null);
  const [boundaryFailures, setBoundaryFailures] = useState({});
  const [legacyHighlightReview, setLegacyHighlightReview] = useState(null);
  const [fineTuneCandidateIndex, setFineTuneCandidateIndex] = useState(0);
  const [fineTuneManual, setFineTuneManual] = useState(false);
  const [floorplanPresence, setFloorplanPresence] = useState("");
  const [fineTuneUnitCode, setFineTuneUnitCode] = useState(null);
  const [fineTunePageRender, setFineTunePageRender] = useState(null);
  const [fineTuneLoading, setFineTuneLoading] = useState(false);

  const floorplanImages = useMemo(() => Object.fromEntries(
    Object.entries(floorplanPreviews).map(([code, preview]) => [code, preview.dataUrl]),
  ), [floorplanPreviews]);

  const usesBundledLocator = Boolean(pdfDocRef.current?.__plotflowPreparedMasterplan);
  // Saved crop candidates refer to this index only in bundled masterplan mode.
  const selectedMatchIndex = usesBundledLocator ? overrides[selectedCode]?.selectedMatchIndex : undefined;
  const selectedLocator = selectedCode ? locatorResults[selectedCode] || null : null;
  const selectedLotOverlay = selectedCode ? overlayForFloorplanPreview(
    floorplanPreviews[selectedCode], floorplanPreviewSignature(selectedCode, selectedLocator), lotOverlays[selectedCode],
  ) : null;

  const locatorSummary = useMemo(() => {
    const values = units.map((unit) => locatorResults[normalizeUnitCode(unit.unitCode)]).filter(Boolean);
    return {
      ready: values.filter((item) => item.status === "ready" || overrides[item.unitCode] || manuallyLocated[item.unitCode]).length,
      review: values.filter((item) => item.status === "review" && !overrides[item.unitCode]).length,
      notFound: values.filter((item) => item.status === "not_found" && !manuallyLocated[item.unitCode]).length,
    };
  }, [units, locatorResults, overrides, manuallyLocated]);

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
        const overlay = await detectAutomaticLotOverlay(pageRender, preview, isCurrent, simplifyLotBoundary);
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
    const source = projectMasterplan?.manifestUrl
      ? { manifestUrl: projectMasterplan.manifestUrl, tileVersion: projectMasterplan.tileVersion || "" }
      : DEFAULT_MASTER_PDF_URL;
    const label = projectMasterplan?.label || DEFAULT_MASTER_PDF_LABEL;
    const urlKey = projectMasterplan?.manifestUrl || DEFAULT_MASTER_PDF_URL;
    const ok = await indexMasterPdf(source, label, "local");
    if (ok) {
      setConnectedLocatorUrl(urlKey);
      setLocatorFileName(label);
    }
  }

  useEffect(() => {
    const manifestUrl = projectMasterplan?.manifestUrl;
    if (!manifestUrl || !units.length) return;
    if (connectedLocatorUrl === manifestUrl || locatorState === "indexing") return;
    connectBundledMasterplan();
  }, [projectMasterplan?.manifestUrl, units.length, connectedLocatorUrl]);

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

  async function saveFineTune(view, overlay, { roadWidth, roadWidthSettings } = {}) {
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
    if (roadWidthSettings) saveMapField(code, "roadWidthSettings", roadWidthSettings);
    else if (roadWidth) saveMapField(code, "roadWidth", roadWidth);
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
      ? (cached?.shape ? cached : await detectAutomaticLotOverlay(pageRender, vector, () => true, simplifyLotBoundary))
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

  return {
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
    floorplanPreviews,
    floorplanImages,
    usesBundledLocator,
    selectedMatchIndex,
    selectedLocator,
    selectedLotOverlay,
    lotOverlayForCrop,
    manualLocateRequest,
    setManualLocateRequest,
    boundaryFailures,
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
  };
}
