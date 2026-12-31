import { usesManualDesignSave } from "../project/CloudProjectState.js";
import { parseUnitRoadWidth } from "../core/sales/unitProfiles.js";
import { readQuickTextOverride } from "./QuickTextOverride.jsx";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import CloudSaveStatus from "../project/CloudSaveStatus.jsx";
import DesignSaveControls from "../project/DesignSaveControls.jsx";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useMemo, useRef, useState } from "react";
import PosterCanvas from "./PosterCanvas";
import { detectNativeLotShape } from "../floorplan/detectNativeLotShape.js";
import { AUTO_LOT_PIN_SCALE, automaticLotPin, simplifyGreenParadiseBoundary } from "../floorplan/automaticLotOverlay.js";
import { detectLotShape } from "../floorplan/autoLotShape";
import { getMemoryProfile } from "../runtime/memoryProfile";
import {
  calculateCropRect,
  FLOORPLAN_FRAME_ASPECT,
  FLOORPLAN_ZOOM_MAX,
  FLOORPLAN_ZOOM_MIN,
  releasePreparedDetailRaster,
} from "../floorplan/pdfLocator";
import "./UnifiedFloorplanEditor.css";
import "./UnifiedFloorplanEditorV2.css";

export const DEFAULT_FLOORPLAN_VIEW = {
  zoom: 1000,
  offsetX: 0,
  offsetY: 0,
};

const DEFAULT_STYLE = {
  fill: "#d91e36",
  opacity: 0.32,
  blendMode: "multiply",
  stroke: "none",
  strokeWidth: 0,
};

const PIN_SCALE_MIN = 0.25;
const PIN_SCALE_MAX = 6;
const CAMERA_SETTLE_MS = 260;
const HQ_RENDER_DELAY_MS = 120;
const LOW_MEMORY_EDITOR = getMemoryProfile().lowMemory;

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function normalizeRotation(value) {
  const number = Number(value) || 0;
  return ((number % 360) + 360) % 360;
}

function emptyOverlay(anchor = { x: 0.5, y: 0.5 }) {
  return {
    shape: { type: "polygon", source: "locator", points: [] },
    style: DEFAULT_STYLE,
    pin: { visible: false, x: anchor.x, y: anchor.y, scale: 1, rotation: 0, anchor: "tip" },
    status: "locator",
    stale: false,
  };
}

function pointFromEvent(event, element) {
  const rect = element.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width,
    y: (event.clientY - rect.top) / rect.height,
  };
}

function cropPointToPage(point, crop) {
  return {
    x: crop.x + Number(point.x || 0) * crop.w,
    y: crop.y + Number(point.y || 0) * crop.h,
  };
}

function pagePointToCrop(point, crop) {
  return {
    x: (Number(point.x || 0) - crop.x) / crop.w,
    y: (Number(point.y || 0) - crop.y) / crop.h,
  };
}

function overlayToPageSpace(overlay, crop, fallbackAnchor, autoPin) {
  const base = overlay ? clone(overlay) : emptyOverlay(fallbackAnchor);
  base.style = { ...DEFAULT_STYLE, ...(base.style || {}) };
  base.shape = base.shape || { type: "polygon", source: "locator", points: [] };
  base.pin = { ...emptyOverlay(fallbackAnchor).pin, ...(base.pin || {}) };
  if (!overlay && autoPin) {
    base.pin.visible = true;
    base.pin.scale = AUTO_LOT_PIN_SCALE;
  }
  if (!crop) return base;
  base.stale = false;
  base.shape.points = (base.shape.points || []).map((point) => cropPointToPage(point, crop));
  if (base.pin) {
    const pagePin = cropPointToPage(base.pin, crop);
    base.pin = { ...base.pin, ...pagePin };
  }
  return base;
}

function overlayToCropSpace(pageOverlay, crop) {
  const next = clone(pageOverlay);
  next.shape = next.shape || { type: "polygon", source: "locator", points: [] };
  next.shape.points = (next.shape.points || []).map((point) => pagePointToCrop(point, crop));
  if (next.pin) {
    const cropPin = pagePointToCrop(next.pin, crop);
    next.pin = { ...next.pin, ...cropPin };
  }
  next.stale = false;
  return next;
}

function formatDetection(result) {
  if (!result?.accepted) {
    if (result?.reason === "low-confidence") {
      return uiText("Boundary chưa đủ chắc · {{1}}%", Math.round((result.confidence || 0) * 100));
    }
    return uiText("Chưa tìm thấy boundary khép kín đủ tin cậy.");
  }
  const kind = result.classification === "rectangle" ? "Rectangle" : uiText("Polygon {{1}} cạnh", result.vertices);
  return `${kind} · ${Math.round(result.confidence * 100)}%`;
}

export default function UnifiedFloorplanEditorV2({
  unit,
  locatorResult,
  pageRender,
  initialView,
  initialOverlay,
  posterAssets,
  pinSrc,
  onCancel,
  onSave,
  canEditRoadWidth = false,
  onCandidateChange,
  onRenderVectorPreview,
  onBoundaryResult,
  onPreviewAuto,
  previewingAuto = false,
  startManual = false,
  presence,
  onPresenceDetail,
  projectId,
  vgpSettings = null,
}) {
  const isGreenParadise = projectId === "vinhomes-green-paradise";
  const originalRoadWidth = String(unit?.profileFields?.includes("roadWidth")
    ? unit.roadWidth : readQuickTextOverride(unit?.posterCode || unit?.unitCode).roadWidth ?? unit?.roadWidth ?? "");
  const [roadInput, setRoadInput] = useState(null);
  const roadState = unit?.roadWidthState;
  const [roadMode, setRoadMode] = useState(roadState?.mode || "manual");
  const initialManual = roadState?.manual || (roadState?.roads?.length ? String(Math.max(...roadState.roads)) : "");
  const roadWidth = roadInput ?? (roadState ? initialManual : originalRoadWidth);
  const roadEdited = roadState ? roadMode !== roadState.mode || (roadMode === "manual" && roadInput !== null && roadInput.trim() !== initialManual) : roadInput !== null && roadInput.trim() !== originalRoadWidth.trim();
  const parsedRoadWidth = parseUnitRoadWidth(roadWidth);
  const stageRef = useRef(null);
  const renderSequence = useRef(0);
  const detectionSequence = useRef(0);
  const autoRanRef = useRef(false);
  const cameraIdleTimerRef = useRef(null);

  const initialViewValue = useMemo(
    () => ({ ...DEFAULT_FLOORPLAN_VIEW, ...(initialView || {}) }),
    [initialView]
  );
  const initialCrop = useMemo(
    () => pageRender ? calculateCropRect(pageRender, initialViewValue, FLOORPLAN_FRAME_ASPECT) : null,
    [pageRender, initialViewValue]
  );
  const initialAnchor = useMemo(() => {
    if (!pageRender || !initialCrop) return { x: 0.5, y: 0.5 };
    return {
      x: (pageRender.anchorX - initialCrop.x) / initialCrop.w,
      y: (pageRender.anchorY - initialCrop.y) / initialCrop.h,
    };
  }, [pageRender, initialCrop]);

  const [view, setView] = useState(initialViewValue);
  const [pageOverlay, setPageOverlay] = useState(() => overlayToPageSpace(initialOverlay, initialCrop, initialAnchor, !startManual));
  const [tool, setTool] = useState(startManual ? "pen" : "select");
  const [selectedObject, setSelectedObject] = useState(() => {
    if (initialOverlay?.shape?.points?.length) return "shape";
    if (initialOverlay?.pin?.visible) return "pin";
    return null;
  });
  const presenceDetail = tool === "pin" || (tool === "select" && selectedObject === "pin") ? "lot-pin"
    : tool === "pen" || tool === "rectangle" ? "lot-draw"
    : tool === "pan" ? "lot-pan" : selectedObject === "shape" ? "lot-shape" : "";
  useEffect(() => {
    onPresenceDetail?.(presenceDetail);
  }, [onPresenceDetail, presenceDetail]);

  const [drag, setDrag] = useState(null);
  const [dragNode, setDragNode] = useState(null);
  const [rectStart, setRectStart] = useState(null);
  const [pathDraft, setPathDraft] = useState([]);
  const [spaceDown, setSpaceDown] = useState(false);
  const [liveCrop, setLiveCrop] = useState(null);
  const [cameraSettled, setCameraSettled] = useState(true);
  const [renderState, setRenderState] = useState("idle");
  const [saveState, setSaveState] = useState({ pending: false, error: "" });
  const [detectState, setDetectState] = useState({ state: "idle", message: "" });

  const crop = useMemo(() => {
    if (!pageRender) return null;
    return calculateCropRect(pageRender, view, FLOORPLAN_FRAME_ASPECT);
  }, [pageRender, view.zoom, view.offsetX, view.offsetY]);

  const overlay = useMemo(
    () => crop ? overlayToCropSpace(pageOverlay, crop) : emptyOverlay(),
    [pageOverlay, crop]
  );

  const autoAnchor = useMemo(() => {
    if (!pageRender || !crop) return { x: 0.5, y: 0.5 };
    return {
      x: (pageRender.anchorX - crop.x) / crop.w,
      y: (pageRender.anchorY - crop.y) / crop.h,
    };
  }, [pageRender, crop]);

  useEffect(() => {
    document.body.classList.add("plotflow-floorplan-editing");
    return () => {
      document.body.classList.remove("plotflow-floorplan-editing");
      renderSequence.current += 1;
      detectionSequence.current += 1;
      if (cameraIdleTimerRef.current) window.clearTimeout(cameraIdleTimerRef.current);
      releasePreparedDetailRaster();
    };
  }, []);

  useEffect(() => {
    if (!pageRender || !onRenderVectorPreview || !cameraSettled) return undefined;
    const sequence = ++renderSequence.current;
    const timer = window.setTimeout(async () => {
      try {
        setRenderState("rendering");
        const result = await onRenderVectorPreview(view);
        if (sequence !== renderSequence.current || !result) return;
        setLiveCrop(result);
        setRenderState("ready");
      } catch (error) {
        if (sequence !== renderSequence.current) return;
        console.error(error);
        setRenderState("error");
      }
    }, HQ_RENDER_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [pageRender, view.zoom, view.offsetX, view.offsetY, cameraSettled, onRenderVectorPreview]);

  useEffect(() => {
    if (startManual || !liveCrop?.dataUrl || initialOverlay?.shape?.points?.length || autoRanRef.current) return;
    autoRanRef.current = true;
    runAutoDetect();
  }, [liveCrop?.dataUrl]);

  useEffect(() => {
    function keydown(event) {
      const activeTag = document.activeElement?.tagName;
      if (["INPUT", "TEXTAREA", "SELECT"].includes(activeTag)) return;

      if (event.code === "Space") {
        event.preventDefault();
        setSpaceDown(true);
        return;
      }

      const key = event.key.toLowerCase();
      if (key === "v") setTool("select");
      if (key === "h") setTool("pan");
      if (key === "r") setTool("rectangle");
      if (key === "p") setTool("pen");
      if (key === "i") setTool("pin");

      if (event.key === "Enter" && pathDraft.length >= 3) finishPath();

      if (event.key === "Escape") {
        if (pathDraft.length || rectStart) {
          setPathDraft([]);
          setRectStart(null);
        } else if (selectedObject) {
          setSelectedObject(null);
        } else {
          onCancel?.();
        }
      }

      if ((event.key === "Delete" || event.key === "Backspace") && selectedObject) {
        event.preventDefault();
        if (selectedObject === "shape") clearShape();
        if (selectedObject === "pin") clearPin();
      }

      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key) && selectedObject && crop) {
        event.preventDefault();
        const amount = event.shiftKey ? 10 : 1;
        const dx = event.key === "ArrowLeft" ? -amount : event.key === "ArrowRight" ? amount : 0;
        const dy = event.key === "ArrowUp" ? -amount : event.key === "ArrowDown" ? amount : 0;
        nudgeSelected(dx, dy);
      }
    }

    function keyup(event) {
      if (event.code === "Space") setSpaceDown(false);
    }

    window.addEventListener("keydown", keydown);
    window.addEventListener("keyup", keyup);
    return () => {
      window.removeEventListener("keydown", keydown);
      window.removeEventListener("keyup", keyup);
    };
  }, [pathDraft, rectStart, selectedObject, crop, pageOverlay]);

  function patchView(patch) {
    renderSequence.current += 1;
    detectionSequence.current += 1;
    setDetectState(current => current.state === "scanning" ? { state: "idle", message: "" } : current);
    setRenderState("preview");
    setLiveCrop(null);
    releasePreparedDetailRaster();
    setCameraSettled(false);
    if (cameraIdleTimerRef.current) window.clearTimeout(cameraIdleTimerRef.current);
    cameraIdleTimerRef.current = window.setTimeout(() => {
      cameraIdleTimerRef.current = null;
      setCameraSettled(true);
    }, CAMERA_SETTLE_MS);

    setView((current) => {
      const next = { ...current, ...patch };
      next.zoom = clamp(next.zoom, FLOORPLAN_ZOOM_MIN, FLOORPLAN_ZOOM_MAX) || 100;
      next.offsetX = Number(next.offsetX) || 0;
      next.offsetY = Number(next.offsetY) || 0;
      return next;
    });
  }

  function patchStyle(patch) {
    setPageOverlay((current) => ({
      ...current,
      style: { ...DEFAULT_STYLE, ...(current.style || {}), ...patch },
      status: "edited",
      stale: false,
    }));
  }

  function patchPin(patch) {
    setPageOverlay((current) => ({
      ...current,
      pin: { ...(current.pin || {}), ...patch, anchor: "tip" },
      status: "edited",
      stale: false,
    }));
  }

  function setPinScale(value) {
    patchPin({ scale: clamp(value, PIN_SCALE_MIN, PIN_SCALE_MAX), visible: true });
  }

  function setPinRotation(value) {
    patchPin({ rotation: normalizeRotation(value), visible: true });
  }

  function nudgeSelected(dxPosterPixels, dyPosterPixels) {
    if (!crop || !selectedObject) return;
    const dx = dxPosterPixels * crop.w / 506;
    const dy = dyPosterPixels * crop.h / 390;
    setPageOverlay((current) => {
      const next = clone(current);
      if (selectedObject === "shape" && next.shape?.points?.length) {
        next.shape.points = next.shape.points.map((point) => ({ x: point.x + dx, y: point.y + dy }));
      }
      if (selectedObject === "pin" && next.pin) {
        next.pin.x += dx;
        next.pin.y += dy;
      }
      next.status = "edited";
      next.stale = false;
      return next;
    });
  }

  async function runAutoDetect() {
    const src = liveCrop?.dataUrl;
    if (!src || !crop || detectState.state === "scanning") return;
    const sequence = ++detectionSequence.current;
    const isCurrent = () => sequence === detectionSequence.current;
    setDetectState({ state: "scanning", message: uiText("Đang dò shape quanh mã lô…") });
    try {
      const detection = pageRender.nativeTextCoordinates
        ? await detectNativeLotShape(pageRender, isCurrent)
        : { result: await detectLotShape(src, autoAnchor), crop };
      if (!detection || !isCurrent()) return;
      const { result: detected, crop: detectionCrop } = detection;
      const anchor = {
        x: (pageRender.anchorX - detectionCrop.x) / detectionCrop.w,
        y: (pageRender.anchorY - detectionCrop.y) / detectionCrop.h,
      };
      const result = isGreenParadise ? simplifyGreenParadiseBoundary(detected, anchor) : detected;
      onBoundaryResult?.(result.accepted);
      if (result.accepted) {
        const pagePoints = result.shape.points.map((point) => cropPointToPage(point, detectionCrop));
        const pin = automaticLotPin(pagePoints.map(point => pagePointToCrop(point, crop)), autoAnchor);
        const centeredPin = { ...pin, ...cropPointToPage(pin, crop) };
        setPageOverlay((current) => ({
          ...current,
          shape: { ...result.shape, points: pagePoints },
          pin: !startManual && !initialOverlay && current.status === "locator" && current.pin.visible ? centeredPin : current.pin,
          style: { ...DEFAULT_STYLE, ...(current.style || {}) },
          status: "auto-detected",
          autoConfidence: result.confidence,
          autoClassification: result.classification,
          stale: false,
        }));
        setSelectedObject("shape");
        setTool("select");
        setDetectState({ state: "detected", message: formatDetection(result) });
      } else {
        setDetectState({ state: "fallback", message: uiText("{{1}} Dùng Pen / Path để nối các đỉnh rồi nhấn Enter.", formatDetection(result)) });
      }
    } catch (error) {
      if (!isCurrent()) return;
      setDetectState({ state: "fallback", message: error.message || uiText("Auto Shape thất bại.") });
    }
  }

  function beginPan(event) {
    if (!stageRef.current || !crop) return;
    event.preventDefault();
    const rect = stageRef.current.getBoundingClientRect();
    setDrag({
      type: "pan",
      x: event.clientX,
      y: event.clientY,
      offsetX: view.offsetX,
      offsetY: view.offsetY,
      sourcePerPixel: crop.w / rect.width,
    });
  }

  function beginShapeDrag(event) {
    if (tool !== "select" || !crop || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const start = cropPointToPage(pointFromEvent(event, stageRef.current), crop);
    setSelectedObject("shape");
    setDrag({ type: "shape", start, points: clone(pageOverlay.shape?.points || []) });
  }

  function beginPinDrag(event) {
    if (tool !== "select" || !crop || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedObject("pin");
    setDrag({ type: "pin" });
  }

  function startStage(event) {
    if (!stageRef.current || !crop || !event.isPrimary || event.button > 1) return;
    const point = pointFromEvent(event, stageRef.current);

    if (tool === "pan" || spaceDown || event.button === 1) {
      beginPan(event);
      return;
    }

    if (tool === "select") {
      setSelectedObject(null);
      return;
    }

    if (tool === "rectangle") {
      setRectStart(point);
      return;
    }

    if (tool === "pen") {
      if (pathDraft.length >= 3) {
        const first = pathDraft[0];
        const rect = stageRef.current.getBoundingClientRect();
        const tolerance = 14 / Math.max(1, rect.width);
        if (Math.hypot(first.x - point.x, first.y - point.y) <= tolerance) {
          finishPath();
          return;
        }
      }
      setPathDraft((current) => [...current, point]);
      return;
    }

    if (tool === "pin") {
      const pagePoint = cropPointToPage(point, crop);
      patchPin({ visible: true, x: pagePoint.x, y: pagePoint.y });
      setSelectedObject("pin");
      setTool("select");
    }
  }

  function moveStage(event) {
    if (!stageRef.current || !crop || !event.isPrimary) return;

    if (drag?.type === "pan") {
      patchView({
        offsetX: Math.round(drag.offsetX - (event.clientX - drag.x) * drag.sourcePerPixel),
        offsetY: Math.round(drag.offsetY - (event.clientY - drag.y) * drag.sourcePerPixel),
      });
      return;
    }

    const normalized = pointFromEvent(event, stageRef.current);
    const pagePoint = cropPointToPage(normalized, crop);

    if (drag?.type === "shape") {
      const dx = pagePoint.x - drag.start.x;
      const dy = pagePoint.y - drag.start.y;
      setPageOverlay((current) => ({
        ...current,
        shape: {
          ...(current.shape || {}),
          points: drag.points.map((point) => ({ x: point.x + dx, y: point.y + dy })),
        },
        status: "edited",
        stale: false,
      }));
      return;
    }

    if (drag?.type === "pin") {
      patchPin({ visible: true, x: pagePoint.x, y: pagePoint.y });
      return;
    }

    if (dragNode) {
      setPageOverlay((current) => {
        const next = clone(current);
        next.shape.points[dragNode.index] = pagePoint;
        next.status = "edited";
        next.stale = false;
        return next;
      });
      return;
    }

    if (rectStart && tool === "rectangle") {
      const x1 = Math.min(rectStart.x, normalized.x);
      const x2 = Math.max(rectStart.x, normalized.x);
      const y1 = Math.min(rectStart.y, normalized.y);
      const y2 = Math.max(rectStart.y, normalized.y);
      const points = [
        { x: x1, y: y1 },
        { x: x2, y: y1 },
        { x: x2, y: y2 },
        { x: x1, y: y2 },
      ].map((point) => cropPointToPage(point, crop));
      setPageOverlay((current) => ({
        ...current,
        shape: { type: "polygon", source: "manual", points },
        status: "edited",
        stale: false,
      }));
    }
  }

  function endStage() {
    if (rectStart && pageOverlay.shape?.points?.length >= 3) {
      setSelectedObject("shape");
      setTool("select");
    }
    setDrag(null);
    setDragNode(null);
    setRectStart(null);
  }

  function finishPath() {
    if (!crop || pathDraft.length < 3) return;
    const points = pathDraft.map((point) => cropPointToPage(point, crop));
    setPageOverlay((current) => ({
      ...current,
      shape: { type: "polygon", source: "manual", points },
      status: "edited",
      stale: false,
    }));
    setPathDraft([]);
    setSelectedObject("shape");
    setTool("select");
  }

  function clearShape() {
    setPageOverlay((current) => ({
      ...current,
      shape: { type: "polygon", source: "locator", points: [] },
      status: current.pin?.visible ? "edited" : "locator",
      stale: false,
    }));
    setPathDraft([]);
    setSelectedObject(null);
  }

  function clearPin() {
    setPageOverlay((current) => ({
      ...current,
      pin: { ...(current.pin || {}), visible: false },
      status: current.shape?.points?.length ? current.status : "locator",
      stale: false,
    }));
    setSelectedObject(null);
  }

  const preparingAuto = previewingAuto && !autoRanRef.current;
  const canSave = Boolean(liveCrop) && !saveState.pending && !preparingAuto && detectState.state !== "scanning";

  async function saveAndDone() {
    if (!crop || !canSave) return;
    if (canEditRoadWidth && roadEdited && roadMode === "manual" && !parsedRoadWidth) {
      setSaveState({ pending: false, error: uiText("Nhập lộ giới bằng số mét lớn hơn 0.") });
      return;
    }
    setSaveState({ pending: true, error: "" });
    try {
      await onSave?.(view, { ...overlayToCropSpace(pageOverlay, crop), stale: false }, {
        roadWidth: canEditRoadWidth && roadEdited && !roadState ? parsedRoadWidth : undefined,
        roadWidthSettings: canEditRoadWidth && roadEdited && roadState ? { mode: roadMode, manual: parsedRoadWidth } : undefined,
      });
      setSaveState({ pending: false, error: "" });
    } catch (error) {
      setSaveState({ pending: false, error: error.message || uiText("Không lưu được bản đồ.") });
    }
  }

  if (!locatorResult || !pageRender || !crop) {
    return (
      <div className="unified-floorplan-empty">
        <strong>{uiText("Không có floorplan để chỉnh.")}</strong>
        <button type="button" onClick={onCancel}>{uiText("Back to Poster")}</button>
      </div>
    );
  }

  const shapePoints = overlay.shape?.points || [];
  const hasShape = shapePoints.length >= 3;
  const polygonString = shapePoints.map((point) => `${point.x * 100},${point.y * 100}`).join(" ");
  const draftString = pathDraft.map((point) => `${point.x * 100},${point.y * 100}`).join(" ");
  const style = { ...DEFAULT_STYLE, ...(overlay.style || {}) };
  const previewAssets = {
    ...(posterAssets || {}),
    floorplanImage: liveCrop?.dataUrl || pageRender.dataUrl || posterAssets?.floorplanImage || null,
  };

  return (
    <div className={`unified-floorplan unified-floorplan-v2 ${LOW_MEMORY_EDITOR ? "memory-editor" : ""}`} data-vgp-lot-editor={isGreenParadise || undefined}>
      <header className="unified-floorplan-topbar">
        <button type="button" className="unified-back" onClick={onCancel}>{uiText("← Hủy và quay lại")}</button>
        <div>
          <span>{uiText("Bản đồ lô")}</span>
          <strong>{unit?.unitCode}</strong>
          <div className="unified-lot-status">{presence}<CloudSaveStatus compact /></div>
        </div>
        <div className="unified-topbar-actions">
          <LanguageSwitch />
          <button type="button" className="unified-save" onClick={saveAndDone} disabled={!canSave}>{saveState.pending ? uiText("Đang lưu…") : uiText(usesManualDesignSave() ? "Apply" : "Save & Done")}</button>
          <DesignSaveControls />
        </div>
      </header>
      <div className="unified-auto-toolbar" role="group" aria-label={uiText("Lot map controls")}>
        {canEditRoadWidth && (
          <label className="unified-road-width">
            <span>{uiText("Lộ giới")}</span>
            {roadState && <select aria-label={uiText("Chế độ lộ giới")} value={roadMode} disabled={saveState.pending} onChange={e => setRoadMode(e.target.value)}>
              <option value="auto">Auto</option><option value="manual">Manual</option><option value="full" disabled={roadState.roads.length < 2}>Full</option>
            </select>}
            {roadMode === "manual" ? <><input inputMode="decimal" value={roadWidth} placeholder="—" disabled={saveState.pending}
              aria-invalid={roadEdited && !parsedRoadWidth}
              onChange={event => setRoadInput(event.target.value)} /><span aria-hidden="true">m</span></>
              : <span>{roadState?.roads.length ? (roadMode === "full" ? roadState.roads.map(n => n + "m").join(" & ") : Math.max(...roadState.roads) + "m") : uiText("Cần xác minh")}</span>}
          </label>
        )}
        <div className="unified-map-tools" role="group" aria-label={uiText("Công cụ vẽ")}>
          {[
            ["select", "↖", uiText("Select"), "V"],
            ["pan", "✋", uiText("Pan"), "H"],
            ["rectangle", "▭", uiText("Rectangle"), "R"],
            ["pen", "✒", uiText("Pen / Path"), "P"],
            ["pin", "⌖", uiText("2D pin"), "I"],
          ].map(([key, icon, label, shortcut]) => (
            <button
              type="button"
              key={key}
              className={tool === key ? "active" : ""}
              aria-pressed={tool === key}
              title={`${label} (${shortcut})`}
              onClick={() => {
                setTool(key);
                if (key !== "pen") setPathDraft([]);
                setRectStart(null);
              }}
            >
              <b aria-hidden="true">{icon}</b><span>{label}</span>
            </button>
          ))}
        </div>
        {pathDraft.length >= 3 && (
          <button type="button" className="unified-finish-path" onClick={finishPath}>{uiText("Finish Path ·") + " "}{pathDraft.length} {uiText("points")}
          </button>
        )}
        <button type="button" className="unified-auto" onClick={onPreviewAuto} disabled={saveState.pending}>{uiText("Đưa căn này về Auto") + " "}</button>
        <button type="button" className="unified-secondary" onClick={runAutoDetect} disabled={!liveCrop?.dataUrl || detectState.state === "scanning" || saveState.pending}>
          {detectState.state === "scanning" ? uiText("Đang dò viền…") : uiText("Dò lại viền lô")}
        </button>
        <div className="unified-auto-status" role="status">
          {previewingAuto && <span>{uiText("Đang xem trước bản Auto")}</span>}
          {detectState.message && <span className={`unified-detect-status ${detectState.state}`}>{detectState.message}</span>}
        </div>
        {saveState.error && <p role="alert">{saveState.error}</p>}
      </div>

      <div className="unified-floorplan-workspace">
        <aside className="unified-tools">
          <div className="unified-section">
            <span className="unified-label">{uiText("View")}</span>
            <div className="unified-zoom-row">
              <button type="button" onClick={() => patchView({ zoom: view.zoom - 25 })} aria-label={uiText("Zoom out")}>−</button>
              <label><input type="number" min={FLOORPLAN_ZOOM_MIN} max={FLOORPLAN_ZOOM_MAX} step="25" value={Math.round(view.zoom)} onChange={(event) => patchView({ zoom: event.target.value })} /><span>%</span></label>
              <button type="button" onClick={() => patchView({ zoom: view.zoom + 25 })} aria-label={uiText("Zoom in")}>+</button>
            </div>
            <details className="unified-position-options">
              <summary>{uiText("Advanced view")}</summary>
              <input className="unified-range" type="range" min={FLOORPLAN_ZOOM_MIN} max={FLOORPLAN_ZOOM_MAX} step="10" value={view.zoom} onChange={(event) => patchView({ zoom: event.target.value })} />
              <div className="unified-presets">
                {[100, 250, 500, 1000, 1500, 2000].map((zoom) => (
                  <button type="button" key={zoom} className={Math.round(view.zoom) === zoom ? "active" : ""} onClick={() => patchView({ zoom })}>{zoom}%</button>
                ))}
              </div>
                <div className="unified-position">
                <label><span>X</span><input type="number" value={Math.round(view.offsetX)} onChange={(event) => patchView({ offsetX: event.target.value })} /></label>
                <label><span>Y</span><input type="number" value={Math.round(view.offsetY)} onChange={(event) => patchView({ offsetY: event.target.value })} /></label>
                </div>
              <button type="button" className="unified-reset-view" onClick={() => patchView(DEFAULT_FLOORPLAN_VIEW)}>{uiText("Đặt lại góc nhìn")}</button>
            </details>
          </div>

          <div className="unified-section">
            <span className="unified-label">{uiText("Viền và ghim")}</span>
            <div className="unified-object-list">
              <button
                type="button"
                className={selectedObject === "shape" ? "active" : ""}
                disabled={!hasShape}
                onClick={() => { setSelectedObject("shape"); setTool("select"); }}
              >
                <span><i className="object-swatch" style={{ background: style.fill }} />{uiText("Highlight")}</span>
                <em>{hasShape ? `${shapePoints.length} points` : "Empty"}</em>
              </button>
              <button
                type="button"
                className={selectedObject === "pin" ? "active" : ""}
                disabled={!overlay.pin?.visible}
                onClick={() => { setSelectedObject("pin"); setTool("select"); }}
              >
                <span>⌖ {uiText("2D pin")}</span>
                <em>{overlay.pin?.visible ? `${Math.round((overlay.pin.scale || 1) * 100)}%` : "Hidden"}</em>
              </button>
            </div>
          </div>

          <div className="unified-section unified-inspector-section">
            <span className="unified-label">{uiText("Thuộc tính đang chọn")}</span>
            {!selectedObject && <div className="unified-empty-inspector">{uiText("Chọn Highlight hoặc 2D Pin trên canvas để chỉnh thuộc tính.")}</div>}

            {selectedObject === "shape" && hasShape && (
              <div className="unified-context-panel">
                <label className="unified-style-row">
                  <span>{uiText("Fill")}</span>
                  <input type="color" value={style.fill} onChange={(event) => patchStyle({ fill: event.target.value })} />
                </label>
                <label className="unified-style-row">
                  <span>{uiText("Opacity") + " "}<b>{Math.round(style.opacity * 100)}%</b></span>
                  <input type="range" min="0" max="0.85" step="0.01" value={style.opacity} onChange={(event) => patchStyle({ opacity: Number(event.target.value) })} />
                </label>
                <label className="unified-style-row">
                  <span>{uiText("Blend mode")}</span>
                  <select value={style.blendMode} onChange={(event) => patchStyle({ blendMode: event.target.value })}>
                    <option value="multiply">{uiText("Multiply")}</option>
                    <option value="normal">{uiText("Normal")}</option>
                    <option value="overlay">{uiText("Overlay")}</option>
                    <option value="screen">{uiText("Screen")}</option>
                    <option value="darken">{uiText("Darken")}</option>
                  </select>
                </label>
                <button type="button" className="unified-secondary danger-soft" onClick={clearShape}>{uiText("Delete Highlight")}</button>
              </div>
            )}

            {selectedObject === "pin" && overlay.pin?.visible && (
              <div className="unified-context-panel">
                <label className="unified-style-row">
                  <span>{uiText("Size")} <b>{Math.round((overlay.pin.scale || 1) * 100)}%</b></span>
                  <input type="range" min={PIN_SCALE_MIN} max={PIN_SCALE_MAX} step="0.05" value={overlay.pin.scale || 1} onChange={(event) => setPinScale(event.target.value)} />
                </label>
                <label className="unified-style-row">
                  <span>{uiText("Rotation") + " "}<b>{Math.round(overlay.pin.rotation || 0)}°</b></span>
                  <input type="range" min="0" max="360" step="1" value={overlay.pin.rotation || 0} onChange={(event) => setPinRotation(event.target.value)} />
                </label>
                <button type="button" className="unified-secondary" onClick={() => setPinRotation(0)}>{uiText("Reset Rotation")}</button>
                <button type="button" className="unified-secondary danger-soft" onClick={clearPin}>{uiText("Remove Pin")}</button>
              </div>
            )}
          </div>

          {(locatorResult.positionGroups?.length ?? locatorResult.matches.length) > 1 && (
            <div className="unified-section">
              <span className="unified-label">{uiText("Vị trí tìm được")}</span>
              <div className="unified-candidates">
                {(locatorResult.positionGroups ?? locatorResult.matches.map((_, index) => [index])).map((group, position) => {
                  const active = group.includes(locatorResult.selectedMatchIndex);
                  const index = active ? locatorResult.selectedMatchIndex : group[0];
                  const match = locatorResult.matches[index];
                  return (
                    <button type="button" key={group[0]} className={active ? "active" : ""} onClick={() => onCandidateChange?.(index)}>
                      #{position + 1} · P{match.pageNumber}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        <main className="unified-canvas-column">
          <div className="unified-canvas-head">
            <strong>{uiText("MASTERPLAN CROP")}</strong>
            {renderState === "rendering" && <span role="status">{uiText("Rendering PDF page…")}</span>}
          </div>

          <div
            ref={stageRef}
            className={`unified-floorplan-stage tool-${tool} ${spaceDown ? "space-pan" : ""} ${drag?.type === "pan" ? "dragging" : ""}`}
            onPointerDown={startStage}
            onPointerMove={moveStage}
            onPointerUp={endStage}
            onPointerCancel={endStage}
            onPointerLeave={endStage}
          >
            {cameraSettled && liveCrop?.dataUrl && <img src={liveCrop.dataUrl} alt={`Raster crop ${unit?.unitCode}`} className="unified-hq-image" draggable="false" />}

            <svg className="unified-overlay-svg unified-overlay-svg-v2" viewBox="0 0 100 100" preserveAspectRatio="none">
              {hasShape && (
                <polygon
                  className="unified-shape-hit"
                  points={polygonString}
                  fill={style.fill}
                  fillOpacity={style.opacity}
                  stroke={style.stroke === "none" ? "none" : style.stroke}
                  strokeWidth={style.strokeWidth || 0}
                  style={{ mixBlendMode: style.blendMode, pointerEvents: tool === "select" ? "all" : "none" }}
                  onPointerDown={beginShapeDrag}
                />
              )}
              {selectedObject === "shape" && hasShape && (
                <polygon className="unified-selection-outline" points={polygonString} fill="none" stroke="#2f6bff" strokeWidth="0.5" vectorEffect="non-scaling-stroke" />
              )}
              {pathDraft.length >= 2 && <polyline points={draftString} fill="none" stroke="#2f6bff" strokeWidth="0.55" vectorEffect="non-scaling-stroke" />}
            </svg>

            {!hasShape && <i className="unified-locator-dot" style={{ left: `${autoAnchor.x * 100}%`, top: `${autoAnchor.y * 100}%` }} title={uiText("Unit code locator")} />}

            {tool === "select" && selectedObject === "shape" && shapePoints.map((point, index) => (
              <button
                key={index}
                type="button"
                className="unified-node"
                style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
                onPointerDown={(event) => { if (!event.isPrimary || event.button !== 0) return; event.preventDefault(); event.stopPropagation(); setDragNode({ index }); }}
                title={uiText("Drag anchor point")}
              />
            ))}

            {pathDraft.map((point, index) => <i key={`draft-${index}`} className="unified-draft-node" style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }} />)}

            {overlay.pin?.visible && pinSrc && (
              <button
                type="button"
                className={`unified-pin ${selectedObject === "pin" ? "selected" : ""}`}
                style={{ left: `${overlay.pin.x * 100}%`, top: `${overlay.pin.y * 100}%`, pointerEvents: tool === "select" ? "auto" : "none" }}
                onPointerDown={beginPinDrag}
                title={uiText("Select and drag 2D pin")}
              >
                <img src={pinSrc} alt={uiText("2D pin")} draggable="false" style={{ transform: `rotate(${overlay.pin.rotation || 0}deg) scale(${overlay.pin.scale || 1})` }} />
              </button>
            )}
          </div>

        </main>

        {!LOW_MEMORY_EDITOR && (
          <aside className="unified-live-panel unified-live-panel-v2">
            <div className="unified-live-head">
              <span>{uiText("LIVE POSTER")}</span>
              <strong>{uiText("Đúng layout thật · cập nhật cùng composition")}</strong>
            </div>
            <div className="unified-poster-frame">
              <PosterCanvas
                projectId={projectId}
                vgpSettings={vgpSettings}
                unit={unit}
                assets={previewAssets}
                isEditing={false}
                lotOverlay={{ ...overlay, stale: false }}
                previewZoom={1}
              />
            </div>
            <div className="unified-live-note">
              <strong>{hasShape ? "Highlight synced" : "Locator only"}</strong>
              <span>{uiText("Poster này dùng đúng crop, highlight và pin đang chỉnh — không scale hai lần.")}</span>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
