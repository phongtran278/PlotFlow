import { getDesignDraftStatus, usesManualDesignSave } from "../project/CloudProjectState.js";
import { localizeRuntime, t as uiText } from "../i18n/language.js";
import { useEffect } from "react";
import { useProjectContext } from "../project/ProjectContext.jsx";
import "./OverviewPenRuntime.css";
import { detectOverviewShape } from "./overviewAutoShape.js";
import { pageToStage, stageToPage, addAutoShape, highlightSource, editedHighlight, replaceAutomaticHighlight, highlightPresetPoints, highlightHistoryChange, applyHighlightHistory, NATIVE_AUTO_GEOMETRY_VERSION, needsNativeAutoUpgrade } from "./overviewAutoShapeGeometry.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";

const SHAPES_DOMAIN = "overview-highlight-shapes";
const STYLE_DOMAIN = "overview-highlight-style";
const LEGACY_SHAPES_KEY = "phongflow-overview-pen-shapes-v1";
const LEGACY_STYLE_KEY = "phongflow-overview-pen-style-v4";
const LEGACY_MARKUP_KEY = "phongflow-overview-markup-v2";

const DEFAULT_STYLE = {
  fill: "#ff3b30",
  fillOpacity: 0.7,
  outline: false,
  stroke: "#ff3b30",
  strokeWidth: 0.25,
  strokeOpacity: 0.82,
};

function safeNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normalizeStyle(value = {}) {
  const rawWidth = safeNumber(value.strokeWidth, DEFAULT_STYLE.strokeWidth);
  const migratedWidth = Math.abs(rawWidth - 1) < 0.001 ? DEFAULT_STYLE.strokeWidth : rawWidth;
  return {
    fill: typeof value.fill === "string" ? value.fill : DEFAULT_STYLE.fill,
    fillOpacity: Math.max(0, Math.min(1, safeNumber(value.fillOpacity, DEFAULT_STYLE.fillOpacity))),
    outline: value.outline === true,
    stroke: typeof value.stroke === "string" ? value.stroke : DEFAULT_STYLE.stroke,
    strokeWidth: Math.max(0.15, Math.min(2, migratedWidth)),
    strokeOpacity: Math.max(0.1, Math.min(1, safeNumber(value.strokeOpacity, DEFAULT_STYLE.strokeOpacity))),
  };
}

function normalizePoint(point = {}) {
  let x = safeNumber(point.x, 0);
  let y = safeNumber(point.y, 0);
  if (Math.abs(x) > 100 || Math.abs(y) > 100) { x /= 10; y /= 10; }
  return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
}

function readShapes(storage) {
  const value = storage.readJson(SHAPES_DOMAIN, {
    version: 1,
    fallback: [],
    legacyKey: LEGACY_SHAPES_KEY,
  });
  if (!Array.isArray(value)) return [];
  return value
    .filter((shape) => Array.isArray(shape?.points) && shape.points.length >= 3)
    .map((shape) => ({
      id: shape.id || `${Date.now()}-${Math.random()}`,
      points: shape.points.map(normalizePoint),
      style: normalizeStyle(shape.style),
      ...(shape.unitCode ? { unitCode: normalizeUnitCode(shape.unitCode) } : {}),
      ...(shape.autoSource === "native-masterplan" ? { autoSource: shape.autoSource } : {}),
      ...(shape.shapeSource === "manual" || shape.shapeSource === "auto" ? { shapeSource: shape.shapeSource } : {}),
      ...(Array.isArray(shape.pagePoints) ? { pagePoints: shape.pagePoints } : {}),
      ...(Number.isInteger(shape.autoGeometryVersion) ? { autoGeometryVersion: shape.autoGeometryVersion } : {}),
    }));
}

function saveShapes(storage, value) {
  storage.writeJson(SHAPES_DOMAIN, value, { version: 1 });
}

function readStyle(storage) {
  return normalizeStyle(storage.readJson(STYLE_DOMAIN, {
    version: 4,
    fallback: DEFAULT_STYLE,
    legacyKey: LEGACY_STYLE_KEY,
  }));
}

function saveStyle(storage, value) {
  storage.writeJson(STYLE_DOMAIN, normalizeStyle(value), { version: 4 });
}

function removeLegacyRectangles(enabled) {
  if (!enabled) return;
  try {
    const items = JSON.parse(localStorage.getItem(LEGACY_MARKUP_KEY) || "[]");
    if (!Array.isArray(items)) return;
    const next = items.filter((item) => item?.type !== "rect");
    if (next.length !== items.length) localStorage.setItem(LEGACY_MARKUP_KEY, JSON.stringify(next));
  } catch { /* noop */ }
}

export default function OverviewPenRuntime() {
  const { profile, storage } = useProjectContext();

  useEffect(() => {
    let stage = null;
    let layer = null;
    let anchorLayer = null;
    let button = null;
    let autoButton = null;
    let resetButton = null;
    const histories=new Map();
    let draftFuture=[];
    let presetSelect = null;
    let drawTool = "pen";
    let presetDrag = null;
    let autoStatus = null;
    let doneButton = null;
    let styleMenu = null;
    let cursor = null;
    let active = false;
    let draft = [];
    let vertexDrag = null;
    let transformDrag = null;
    let shapes = readShapes(storage);
    let currentStyle = readStyle(storage);
    let selectedId = null;
    let camera = { scale: 1, tx: 0, ty: 0 };
    let disposed = false;
    let autoSequence = 0;
    let autoBusy = false;
    let autoBatchTimer = 0;
    const attemptedAutoShapes = new Set();
    const autoFailures = new Set();
    const migrationFailures = new Set();
    const migrationStarted = new Set();
    const nativeUpgradeEnabled = () => stage?.dataset.overviewProjectId === "vinhomes-saigon-park" && !stage.dataset.overviewManifestUrl;
    const upgradeScope = () => JSON.stringify([stage?.dataset.overviewProjectId,stage?.dataset.overviewInventory,stage?.dataset.overviewGroup]);
    let detectingKey = null;
    const lotKey = code => JSON.stringify([stage?.dataset.overviewProjectId, stage?.dataset.overviewInventory, stage?.dataset.overviewManifestUrl, stage?.dataset.overviewTileBase, stage?.dataset.overviewTileVersion, stage?.dataset.overviewGroup, code]);
    let retryRaf = 0;
    let retryCount = 0;
    let domObserver = null;
    let activeAnchorObserver = null;
    let stageResizeObserver = null;

    const manualSave = usesManualDesignSave();
    if (!manualSave) {
      removeLegacyRectangles(Boolean(profile?.legacyStorage));
      saveShapes(storage, shapes);
    }

    const escapeAttr = (value) => String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
    const pointsAttr = (points) => points.map((point) => `${point.x.toFixed(8)},${point.y.toFixed(8)}`).join(" ");
    const pointDistance = (a, b) => (!a || !b) ? Number.POSITIVE_INFINITY : Math.hypot(a.x - b.x, a.y - b.y);

    function emitHighlightsChanged(automatic = false) {
      window.dispatchEvent(new CustomEvent("pf-overview-highlights-changed", { detail: { count: shapes.length, selectedId, automatic } }));
    }

    function highlightOwners() {
      return storage.readJson("overview-highlight-owners", { legacyKey: "plotflow-overview-highlight-owners-v1", fallback: {} }) || {};
    }

    function cleanedDraft() {
      const clean = [];
      draft.forEach((point) => { if (!clean.length || pointDistance(point, clean.at(-1)) > 0.01) clean.push(point); });
      return clean;
    }

    function selectedShape() {
      return shapes.find((shape) => String(shape.id) === String(selectedId)) || null;
    }

    function isProtectedKeyboardTarget(target) {
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
      const element = target instanceof Element ? target : null;
      if (!element) return false;
      return Boolean(element.closest(
        '[contenteditable="true"],[contenteditable=""],[role="textbox"],.pf-overview-control-rail,.pf-overview-zoom-toolbar,.pf-unit-navigator,.pf-overview-v2-controls,.pf-pen-style-menu'
      ));
    }

    function hasBlockingDialog() {
      return Boolean(document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]'));
    }

    function shapeBounds(points = []) {
      if (!points.length) return null;
      const xs = points.map((point) => point.x);
      const ys = points.map((point) => point.y);
      return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    }

    function syncStyleControls() {
      if (!styleMenu) return;
      const style = selectedShape()?.style || currentStyle;
      const set = (name, value) => {
        const input = styleMenu.querySelector(`[data-pen-style="${name}"]`);
        if (input && String(input.value) !== String(value)) input.value = String(value);
      };
      set("fill", style.fill);
      set("fillOpacity", style.fillOpacity);
      set("stroke", style.stroke);
      set("strokeWidth", style.strokeWidth);
      set("strokeOpacity", style.strokeOpacity);
      const outline = styleMenu.querySelector('[data-pen-style="outline"]');
      if (outline) outline.checked = Boolean(style.outline);
      const label = styleMenu.querySelector("[data-pen-selection]");
      if (label) label.textContent = selectedShape() ? "Selected shape" : "New shapes";
      styleMenu.classList.toggle("has-selection", Boolean(selectedShape()));
      styleMenu.classList.toggle("has-outline", Boolean(style.outline));
    }

    function screenPoint(point) {
      if (!stage || !point) return { x: 0, y: 0 };
      const scale = Math.max(camera.scale, 0.0001);
      return {
        x: camera.tx + (point.x / 100) * stage.clientWidth * scale,
        y: camera.ty + (point.y / 100) * stage.clientHeight * scale,
      };
    }

    function worldPoint(event) {
      if (!stage) return null;
      const rect = stage.getBoundingClientRect();
      const scale = Math.max(0.0001, camera.scale);
      const xPx = (event.clientX - rect.left - camera.tx) / scale;
      const yPx = (event.clientY - rect.top - camera.ty) / scale;
      return {
        x: Math.max(0, Math.min(100, (xPx / Math.max(1, stage.clientWidth)) * 100)),
        y: Math.max(0, Math.min(100, (yPx / Math.max(1, stage.clientHeight)) * 100)),
      };
    }

    function replaceSelectedPoints(points, persist = false) {
      const shapeIndex = shapes.findIndex((shape) => String(shape.id) === String(selectedId));
      if (shapeIndex < 0) return;
      const shape = shapes[shapeIndex];
      shapes = shapes.map((item, indexShape) => indexShape === shapeIndex ? updateGeometry(shape, points.map(normalizePoint)) : item);
      if (persist) saveShapes(storage, shapes);
      render();
    }

    function updateSelectedVertex(index, point) {
      const shapeIndex = shapes.findIndex((shape) => String(shape.id) === String(selectedId));
      if (shapeIndex < 0 || !point) return;
      const shape = shapes[shapeIndex];
      const points = shape.points.map((current, pointIndex) => pointIndex === index ? normalizePoint(point) : current);
      shapes = shapes.map((item, indexShape) => indexShape === shapeIndex ? updateGeometry(shape, points) : item);
      saveShapes(storage, shapes);
      render();
      emitHighlightsChanged();
    }

    function startTransformDrag(kind, handle, event) {
      if (event.button !== 0) return;
      const shape = selectedShape();
      const bounds = shapeBounds(shape?.points);
      const start = worldPoint(event);
      if (!shape || !bounds || !start) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      transformDrag = {
        kind,
        handle,
        pointerId: event.pointerId,
        start,
        bounds,
        points: shape.points.map((point) => ({ ...point })),
        before:shapes,
      };
      stage?.classList.add("pf-highlight-transforming");
      syncResetButton();
      window.addEventListener("pointermove", onTransformPointerMove, true);
      window.addEventListener("pointerup", onTransformPointerUp, true);
      window.addEventListener("pointercancel", onTransformPointerUp, true);
    }

    function transformedPoints(point) {
      if (!transformDrag || !point) return null;
      const { kind, handle, start, bounds, points } = transformDrag;
      if (kind === "move") {
        const rawDx = point.x - start.x;
        const rawDy = point.y - start.y;
        const dx = Math.max(-bounds.minX, Math.min(100 - bounds.maxX, rawDx));
        const dy = Math.max(-bounds.minY, Math.min(100 - bounds.maxY, rawDy));
        return points.map((item) => ({ x: item.x + dx, y: item.y + dy }));
      }

      const minSize = 0.5;
      let { minX, maxX, minY, maxY } = bounds;
      if (handle.includes("w")) minX = Math.min(point.x, maxX - minSize);
      if (handle.includes("e")) maxX = Math.max(point.x, minX + minSize);
      if (handle.includes("n")) minY = Math.min(point.y, maxY - minSize);
      if (handle.includes("s")) maxY = Math.max(point.y, minY + minSize);
      const sourceWidth = Math.max(minSize, bounds.maxX - bounds.minX);
      const sourceHeight = Math.max(minSize, bounds.maxY - bounds.minY);
      const nextWidth = Math.max(minSize, maxX - minX);
      const nextHeight = Math.max(minSize, maxY - minY);
      return points.map((item) => ({
        x: minX + ((item.x - bounds.minX) / sourceWidth) * nextWidth,
        y: minY + ((item.y - bounds.minY) / sourceHeight) * nextHeight,
      }));
    }

    function onTransformPointerMove(event) {
      if (!transformDrag || event.pointerId !== transformDrag.pointerId) return;
      event.preventDefault();
      const next = transformedPoints(worldPoint(event));
      if (next) replaceSelectedPoints(next, false);
    }

    function onTransformPointerUp(event) {
      if (!transformDrag || event.pointerId !== transformDrag.pointerId) return;
      event.preventDefault();
      const before=transformDrag.before;
      transformDrag = null;
      recordHistory(before);
      stage?.classList.remove("pf-highlight-transforming");
      window.removeEventListener("pointermove", onTransformPointerMove, true);
      window.removeEventListener("pointerup", onTransformPointerUp, true);
      window.removeEventListener("pointercancel", onTransformPointerUp, true);
      saveShapes(storage, shapes);
      render();
      emitHighlightsChanged();
    }

    function renderAnchors() {
      syncResetButton();
      if (!anchorLayer) return;
      anchorLayer.innerHTML = "";
      if (presetDrag) {
        if (draft.length >= 3) {
          const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          svg.classList.add("pf-pen-preset-preview");
          svg.setAttribute("viewBox", `0 0 ${stage.clientWidth} ${stage.clientHeight}`);
          svg.setAttribute("preserveAspectRatio", "none");
          svg.style.width=`${stage.clientWidth}px`; svg.style.height=`${stage.clientHeight}px`;
          const polygon = document.createElementNS(svg.namespaceURI, "polygon");
          polygon.setAttribute("points", draft.map(p=>{const q=screenPoint(p);return `${q.x},${q.y}`;}).join(" "));
          polygon.setAttribute("fill", currentStyle.fill);
          polygon.setAttribute("fill-opacity", String(currentStyle.fillOpacity));
          polygon.setAttribute("stroke", "#ffffff");
          polygon.setAttribute("stroke-width", "1.5");
          svg.appendChild(polygon); anchorLayer.appendChild(svg);
        }
        return;
      }
      if (draft.length) {
        draft.forEach((point, index) => {
          const pos = screenPoint(point);
          const closable = index === 0 && draft.length >= 3;
          const node = document.createElement(closable ? "button" : "i");
          if (closable) node.type = "button";
          node.className = `pf-pen-screen-anchor${index === 0 ? " is-first" : ""}${closable ? " is-closable" : ""}`;
          node.style.left = `${pos.x}px`;
          node.style.top = `${pos.y}px`;
          if (closable) {
            node.title = uiText("Close highlight");
            node.setAttribute("aria-label", uiText("Close highlight at first point"));
            node.addEventListener("pointerdown", (event) => {
              event.preventDefault();
              event.stopPropagation();
              event.stopImmediatePropagation?.();
              finish();
              setActive(false);
            });
          }
          anchorLayer.appendChild(node);
        });
        return;
      }

      const selected = selectedShape();
      if (!selected) return;
      const bounds = shapeBounds(selected.points);
      if (bounds) {
        const topLeft = screenPoint({ x: bounds.minX, y: bounds.minY });
        const bottomRight = screenPoint({ x: bounds.maxX, y: bounds.maxY });
        const box = document.createElement("div");
        box.className = "pf-pen-transform-box";
        box.style.left = `${topLeft.x}px`;
        box.style.top = `${topLeft.y}px`;
        box.style.width = `${Math.max(1, bottomRight.x - topLeft.x)}px`;
        box.style.height = `${Math.max(1, bottomRight.y - topLeft.y)}px`;
        box.title = uiText("Drag to move highlight");
        box.addEventListener("pointerdown", (event) => startTransformDrag("move", "move", event));
        const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
        handles.forEach((handle) => {
          const node = document.createElement("button");
          node.type = "button";
          node.className = `pf-pen-transform-handle is-${handle}`;
          node.dataset.transformHandle = handle;
          node.title = `Resize highlight (${handle.toUpperCase()})`;
          node.setAttribute("aria-label", `Resize highlight from ${handle}`);
          node.addEventListener("pointerdown", (event) => startTransformDrag("resize", handle, event));
          box.appendChild(node);
        });
        anchorLayer.appendChild(box);
      }

      selected.points.forEach((point, index) => {
        const pos = screenPoint(point);
        const node = document.createElement("button");
        node.type = "button";
        node.className = "pf-pen-edit-anchor";
        node.dataset.vertexIndex = String(index);
        node.style.left = `${pos.x}px`;
        node.style.top = `${pos.y}px`;
        node.title = `Anchor ${index + 1} · drag to refine`;
        node.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation?.();
          vertexDrag = { index, pointerId: event.pointerId, node, before:shapes };
          syncResetButton();
          node.classList.add("is-dragging");
          stage.setPointerCapture?.(event.pointerId);
        });
        anchorLayer.appendChild(node);
      });
    }

    function overviewBounds() {
      if (!stage) return null;
      const b={x:Number(stage.dataset.pfPdfX),y:Number(stage.dataset.pfPdfY),width:Number(stage.dataset.pfPdfWidth),height:Number(stage.dataset.pfPdfHeight),stageWidth:stage.clientWidth,stageHeight:stage.clientHeight};
      try {pageToStage({x:0,y:0},b);return b;} catch {return null;}
    }
    function reprojectAutoShapes() {
      const b=overviewBounds();
      if (!b) return;
      shapes=shapes.map(s=>s.pagePoints ? {...s,points:s.pagePoints.map(q=>pageToStage(q,b))}:s);
      render();
    }
    function updateGeometry(shape,points) {
      const b=overviewBounds();
      return editedHighlight(shape, points, shape.pagePoints && b ? points.map(q=>stageToPage(q,b)) : null);
    }
    async function onAutoShape(event) {
      const {code:rawCode,stage:requestedStage,status,automatic=false,retryExisting=false,resetManualToAuto=false,upgradeLegacy=false}=event.detail||{};
      const code=normalizeUnitCode(rawCode);
      if (!code||!stage||stage!==requestedStage||!stage.isConnected) return;
      if (presetDrag||draft.length||vertexDrag||transformDrag) {status?.("Finish current highlight edit first");return;}
      const owners=highlightOwners();
      const owned=shapes.filter(s=>normalizeUnitCode(s.unitCode || owners[s.id])===code);
      const existing=owned[0];
      const canRetry=retryExisting && !automatic && owned.length===1 && highlightSource(existing)==="auto";
      const canReset=resetManualToAuto && !automatic && owned.length===1 && highlightSource(existing)==="manual";
      const canUpgrade=automatic && upgradeLegacy && nativeUpgradeEnabled() && needsNativeAutoUpgrade(owned);
      if (upgradeLegacy && (!canUpgrade || (manualSave && !getDesignDraftStatus().writable))) return;
      if (resetManualToAuto && !canReset) {status?.("Reset requires exactly one manual highlight for this lot");return;}
      if (existing && !canRetry && !canReset && !canUpgrade) {
        if (!automatic) selectShape(existing.id);
        status?.("Existing highlight selected");
        return;
      }
      if (autoBusy) {status?.("Auto Shape already running");return;}
      if (stage.dataset.overviewAutoShape!=="true" || stage.dataset.overviewRenderMode!=="raster") {status?.("Native Masterplan required");return;}
      const group=stage.dataset.overviewGroup;
      const sourceKey=()=>JSON.stringify([stage.dataset.overviewProjectId,stage.dataset.overviewInventory,stage.dataset.overviewManifestUrl,stage.dataset.overviewTileBase,stage.dataset.overviewTileVersion,stage.dataset.overviewRasterSource]);
      const source=sourceKey();
      const ticket=++autoSequence;
      const current=()=>!disposed && ticket===autoSequence && stage===requestedStage && stage.isConnected && stage.dataset.overviewGroup===group && sourceKey()===source && (automatic || normalizeUnitCode(stage.dataset.pfActiveAnchor)===code);
      autoBusy=true;
      const key = lotKey(code);
      detectingKey = key;
      autoFailures.delete(key);
      if (canUpgrade) migrationFailures.delete(key);
      render();
      if (autoButton) autoButton.disabled = true;
      status?.("Detecting shape…");
      try {
        const pagePoints=await detectOverviewShape(code,current,stage.dataset.overviewInventory,requestedStage);
        if(!pagePoints||!current()) { attemptedAutoShapes.delete(key); if(canReset && current()) status?.("Reset failed; manual highlight kept"); return; }
        if (canUpgrade && manualSave && !getDesignDraftStatus().writable) { attemptedAutoShapes.delete(key); return; }
        const b=overviewBounds();
        if(!b || (automatic && active) || presetDrag || draft.length || vertexDrag || transformDrag) { attemptedAutoShapes.delete(key); status?.("Overview changed; retry Auto Shape"); return; }
        const shape={id:`auto-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,unitCode:code,autoSource:"native-masterplan",shapeSource:"auto",pagePoints,points:pagePoints.map(q=>pageToStage(q,b)),style:{...currentStyle},...(nativeUpgradeEnabled()?{autoGeometryVersion:NATIVE_AUTO_GEOMETRY_VERSION}:{})};
        let next;
        if (canRetry || canReset || canUpgrade) {
          // A user edit or duplicate while detection was running must always win.
          if (canUpgrade && !needsNativeAutoUpgrade(shapes.filter(s=>normalizeUnitCode(s.unitCode || highlightOwners()[s.id])===code))) return;
          const replaced=replaceAutomaticHighlight(shapes,existing,shape,{allowManualReset:canReset});
          if (!replaced) {if(canUpgrade)attemptedAutoShapes.delete(key);status?.("Overview changed; retry Auto Shape");return;}
          next={shapes:replaced,id:existing.id};
        } else {
          if (shapes.some(s=>normalizeUnitCode(s.unitCode || highlightOwners()[s.id])===code)) return;
          next=addAutoShape(shapes,shape);
        }
        const before=shapes;
        shapes=next.shapes;
        if (!automatic) recordHistory(before);
        if (!manualSave || getDesignDraftStatus().writable) saveShapes(storage, shapes);
        if (automatic) { render(); emitHighlightsChanged(true); }
        else selectShape(next.id);
        status?.("Auto Shape ready · drag corners to refine");
      } catch(error) {
        if(current()) { autoFailures.add(key); if(canUpgrade)migrationFailures.add(key); status?.(canReset?"Reset failed; manual highlight kept":error.message||"Auto Shape failed"); }
      }
      finally {
        autoBusy=false; detectingKey=null;
        if (autoButton) autoButton.disabled = false;
        if (!disposed && stage?.isConnected) render();
      }
    }

    function scheduleDefaultAutoShapes(delay = 140) {
      clearTimeout(autoBatchTimer);
      autoBatchTimer = window.setTimeout(async () => {
        if (disposed || !stage?.isConnected || stage.dataset.overviewAutoShape !== "true" ||
            stage.dataset.overviewRenderMode !== "raster") return;
        if (autoBusy || active || draft.length || vertexDrag || transformDrag || !overviewBounds()) {
          scheduleDefaultAutoShapes(300);
          return;
        }
        const group = stage.dataset.overviewGroup;
        const activeLayer = stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)");
        if (!activeLayer || activeLayer.dataset.overviewGroup !== group) return;
        const owners = highlightOwners();
        const candidates=Array.from(activeLayer.querySelectorAll(".pf-live-sales-callout"), card => normalizeUnitCode(card.dataset.unitCode));
        const matching=code=>shapes.filter(shape=>normalizeUnitCode(shape.unitCode || owners[shape.id])===code);
        const eligible=code=>code && !attemptedAutoShapes.has(lotKey(code));
        // Prioritize versioned upgrades of existing native Auto records. Manual and duplicates never enter this queue.
        const legacy=nativeUpgradeEnabled()?candidates.find(code=>eligible(code)&&needsNativeAutoUpgrade(matching(code))):null;
        if (legacy && manualSave && !getDesignDraftStatus().writable) {scheduleDefaultAutoShapes(1000);return;}
        const next=legacy || candidates.find(code=>eligible(code)&&!matching(code).length);
        if (!next) {renderMigrationProgress();return;}
        const key = lotKey(next);
        if (legacy) migrationStarted.add(upgradeScope());
        attemptedAutoShapes.add(key);
        await onAutoShape({ detail: { code: next, stage, automatic: true, upgradeLegacy:Boolean(legacy) } });
        renderMigrationProgress();
        if (!stage?.isConnected || lotKey(next) !== key) attemptedAutoShapes.delete(key);
        if (!disposed) scheduleDefaultAutoShapes(40);
      }, delay);
    }

    function autoMigrationCounts(activeCards, owners) {
      const counts={current:0,legacy:0,manual:0,failed:0,other:0};
      if (!nativeUpgradeEnabled()) return counts;
      for (const card of activeCards?.querySelectorAll(".pf-live-sales-callout") || []) {
        const code=normalizeUnitCode(card.dataset.unitCode);
        const matching=shapes.filter(s=>normalizeUnitCode(s.unitCode||owners[s.id])===code);
        if(matching.some(s=>highlightSource(s)==="manual"))counts.manual++;
        else if(needsNativeAutoUpgrade(matching)){counts.legacy++;if(migrationFailures.has(lotKey(code)))counts.failed++;}
        else if(matching.length===1 && highlightSource(matching[0])==="auto")counts.current++;
        else counts.other++;
      }
      return counts;
    }
    function renderMigrationProgress() {
      if (!stage?.isConnected || !nativeUpgradeEnabled() || !migrationStarted.has(upgradeScope()) || !autoStatus) return;
      const counts=autoMigrationCounts(stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)"),highlightOwners());
      delete autoStatus.dataset.uiText;
      autoStatus.textContent=`${uiText("Auto geometry updated")} ${counts.current}/${counts.current+counts.legacy} · ${uiText("Manual unchanged")} ${counts.manual}${counts.failed ? ` · ${uiText("Kept old Auto")} ${counts.failed}` : ""}`;
    }
    function renderLotSources(activeCards, owners) {
      const statuses = {};
      for (const card of activeCards?.querySelectorAll(".pf-live-sales-callout") || []) {
        const code = normalizeUnitCode(card.dataset.unitCode);
        if (!code) continue;
        const matching = shapes.filter(shape => normalizeUnitCode(shape.unitCode || owners[shape.id]) === code);
        const key = lotKey(code);
        statuses[code] = detectingKey === key ? "pending"
          : matching.length ? (matching.some(shape => highlightSource(shape) === "manual") ? "manual" : "auto")
          : autoFailures.has(key) || attemptedAutoShapes.has(key) || stage.dataset.overviewAutoShape !== "true" || stage.dataset.overviewRenderMode !== "raster" ? "missing" : "waiting";
      }
      if(nativeUpgradeEnabled()) stage.dataset.pfAutoUpgrade=JSON.stringify(autoMigrationCounts(activeCards,owners));
      else delete stage.dataset.pfAutoUpgrade;
      const encoded = JSON.stringify(statuses);
      if (stage.dataset.pfLotSources !== encoded) {
        stage.dataset.pfLotSources = encoded;
        window.dispatchEvent(new CustomEvent("pf-overview-lot-sources-changed"));
      }
    }

    function syncLayerFrame() {
      if (!stage?.isConnected || !layer?.isConnected) return false;
      // Use the same integer client frame as raster fit, not fractional CSS percentages.
      const width=`${stage.clientWidth}px`,height=`${stage.clientHeight}px`;
      if(layer.style.width===width&&layer.style.height===height)return false;
      layer.style.width=width;layer.style.height=height;
      return true;
    }

    function render() {
      if (!layer) return;
      syncLayerFrame();
      syncResetButton();
      const activeCards = stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)");
      const codes = new Set(Array.from(activeCards?.querySelectorAll(".pf-live-sales-callout") || [],
        card => normalizeUnitCode(card.dataset.unitCode)));
      const owners = highlightOwners();
      layer.innerHTML = shapes.map((shape) => {
        const code = normalizeUnitCode(shape.unitCode || owners[shape.id]);
        if (code && !codes.has(code)) return "";
        const style = normalizeStyle(shape.style);
        const selected = String(shape.id) === String(selectedId) ? " is-selected" : "";
        return `<polygon class="pf-pen-shape${selected}" data-pen-shape-id="${escapeAttr(shape.id)}" data-unit-code="${escapeAttr(code)}" data-highlight-source="${highlightSource(shape)}" data-auto-geometry-version="${Number.isInteger(shape.autoGeometryVersion)?shape.autoGeometryVersion:""}" points="${pointsAttr(shape.points)}" fill="${style.fill}" fill-opacity="${style.fillOpacity}" stroke="${style.stroke}" stroke-width="${style.strokeWidth}" stroke-opacity="${style.outline ? style.strokeOpacity : 0}" vector-effect="non-scaling-stroke" />`;
      }).join("");
      renderLotSources(activeCards, owners);
      renderAnchors();
    }

    function applyCamera() {
      if (!layer) return;
      layer.style.transformOrigin = "0 0";
      layer.style.transform = `translate3d(${camera.tx}px,${camera.ty}px,0) scale(${camera.scale})`;
      renderAnchors();
    }

    function finish({replacePreset=false,unitCode=null}={}) {
      const points = cleanedDraft();
      if (points.length >= 3) {
        const before=shapes;
        const selectedCode = normalizeUnitCode(unitCode ?? stage?.dataset.pfActiveAnchor);
        const hasSelectedUnit = Array.from(stage?.querySelectorAll(".pf-live-overview-callouts:not(.pf-callouts-leaving) .pf-live-sales-callout") || [])
          .some(card => normalizeUnitCode(card.dataset.unitCode) === selectedCode);
        const bounds = overviewBounds();
        const pagePoints = bounds ? points.map(point => stageToPage(point, bounds)) : [];
        const shape = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          points: points.map((point) => ({ ...point })),
          shapeSource: "manual",
          ...(hasSelectedUnit && selectedCode ? { unitCode: selectedCode } : {}),
          ...(pagePoints.length && pagePoints.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1) ? { pagePoints } : {}),
          style: { ...currentStyle, outline: false },
        };
        if (replacePreset && hasSelectedUnit && selectedCode) {
          const owners=highlightOwners();
          const owned=shapes.filter(item=>normalizeUnitCode(item.unitCode || owners[item.id])===selectedCode);
          if (owned.length===1) {
            if(!window.confirm(uiText("Replace existing highlight with this manual shape?"))) {draft=[]; render(); return;}
            const original=owned[0];
            shape.id=original.id; shape.style=original.style;
            shapes=shapes.map(item=>item===original?shape:item);
          } else shapes=[...shapes,shape];
        } else shapes = [...shapes, shape];
        selectedId = shape.id;
        recordHistory(before);
        saveShapes(storage, shapes);
        emitHighlightsChanged();
      }
      draft = []; draftFuture=[];
      render();
      syncStyleControls();
    }

    function cancelDraft() {
      const drag=presetDrag; presetDrag=null;
      if (drag && stage?.hasPointerCapture?.(drag.pointerId)) stage.releasePointerCapture(drag.pointerId);
      draft = []; draftFuture=[];
      render();
    }

    function syncDoneButton() {
      if (!doneButton) return;
      doneButton.hidden = !active;
      doneButton.textContent = draft.length >= 3 ? "Save & Done" : "Done";
      doneButton.title = draft.length >= 3
        ? "Save the current highlight and exit Highlight mode"
        : "Exit Highlight mode (Esc)";
    }

    function completeAndExit() {
      if (!presetDrag && draft.length >= 3) finish();
      setActive(false);
    }

    function setActive(next) {
      active = next;
      button?.classList.toggle("active", active);
      stage?.classList.toggle("pf-pen-active", active);
      cursor?.classList.toggle("active", active);
      styleMenu?.classList.toggle("is-contextual", active || Boolean(selectedShape()));
      if (!active) { cancelDraft(); scheduleDefaultAutoShapes(); }
      else renderAnchors();
      syncDoneButton();
    }

    function onStartDrawing(event) {
      if (!stage?.isConnected) return;
      if (presetDrag || draft.length || vertexDrag || transformDrag) {
        event.detail?.status?.("Finish current highlight edit first");
        return;
      }
      selectShape(null);
      setActive(true);
      if (!stage.hasAttribute("tabindex")) stage.tabIndex = -1;
      stage.focus({ preventScroll: true });
      event.detail?.status?.("Draw the lot boundary on the map");
    }

    function selectShape(id) {
      selectedId = id || null;
      render();
      syncStyleControls();
      styleMenu?.classList.toggle("is-contextual", active || Boolean(selectedShape()));
      emitHighlightsChanged();
    }

    function deleteShape(id) {
      if (!id) return;
      const before = shapes;
      shapes = shapes.filter((shape) => String(shape.id) !== String(id));
      if (shapes.length === before.length) return;
      recordHistory(before);
      if (String(selectedId) === String(id)) selectedId = null;
      saveShapes(storage, shapes);
      render();
      syncStyleControls();
      styleMenu?.classList.toggle("is-contextual", active || Boolean(selectedShape()));
      emitHighlightsChanged();
    }

    function applyStylePatch(patch) {
      const next = normalizeStyle({ ...(selectedShape()?.style || currentStyle), ...patch });
      const index = shapes.findIndex((shape) => String(shape.id) === String(selectedId));
      if (index >= 0) {
        const before=shapes;
        shapes = shapes.map((shape, shapeIndex) => shapeIndex === index ? { ...shape, style: next } : shape);
        recordHistory(before);
        saveShapes(storage, shapes);
      } else {
        currentStyle = next;
        saveStyle(storage, currentStyle);
      }
      render();
      syncStyleControls();
      emitHighlightsChanged();
    }

    function applyCurrentStyleToAll() {
      const next = normalizeStyle(selectedShape()?.style || currentStyle);
      currentStyle = next;
      saveStyle(storage, currentStyle);
      const before=shapes;
      shapes = shapes.map((shape) => ({ ...shape, style: { ...next } }));
      recordHistory(before);
      saveShapes(storage, shapes);
      render();
      syncStyleControls();
      emitHighlightsChanged();
    }

    function onPointerDown(event) {
      if (event.button !== 0 || !stage?.contains(event.target)) return;
      if (event.target.closest?.(".pf-overview-control-rail,.pf-overview-zoom-toolbar,.pf-unit-navigator,.pf-overview-v2-controls,.pf-pen-style-menu,.pf-pen-screen-anchor-layer")) return;

      if (active && drawTool !== "pen") {
        if (presetDrag || vertexDrag || transformDrag) return;
        const start=worldPoint(event); if (!start) return;
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.();
        presetDrag={pointerId:event.pointerId,start,clientX:event.clientX,clientY:event.clientY,kind:drawTool,unitCode:normalizeUnitCode(stage.dataset.pfActiveAnchor),group:stage.dataset.overviewGroup};
        stage.setPointerCapture?.(event.pointerId); draft=[]; renderAnchors(); return;
      }

      const shapeNode = event.target.closest?.("[data-pen-shape-id]");
      if (shapeNode && !draft.length) {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        selectShape(shapeNode.dataset.penShapeId);
        startTransformDrag("move", "move", event);
        return;
      }

      if (!active) {
        if (selectedShape()) selectShape(null);
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      const point = worldPoint(event);
      if (!point) return;
      draft.push(point); draftFuture=[];
      renderAnchors();
      syncDoneButton();
    }

    function onDoubleClick(event) {
      if (!active || drawTool !== "pen" || draft.length < 3) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      finish();
      setActive(false);
    }

    function onPointerMove(event) {
      if (presetDrag && event.pointerId===presetDrag.pointerId) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.();
        draft=highlightPresetPoints(presetDrag.kind,presetDrag.start,worldPoint(event)); renderAnchors(); return;
      }
      if (vertexDrag && event.pointerId === vertexDrag.pointerId) {
        event.preventDefault();
        updateSelectedVertex(vertexDrag.index, worldPoint(event));
        return;
      }
      if (!active || !stage) return;
      if (cursor) {
        cursor.style.left = `${event.clientX}px`;
        cursor.style.top = `${event.clientY}px`;
      }
    }

    function onPointerUp(event) {
      if (presetDrag && event.pointerId===presetDrag.pointerId) {
        event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation?.();
        const drag=presetDrag; presetDrag=null;
        if(stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
        draft=event.type==="pointercancel" || drag.group!==stage.dataset.overviewGroup || drag.unitCode!==normalizeUnitCode(stage.dataset.pfActiveAnchor) || Math.abs(event.clientX-drag.clientX)<4 || Math.abs(event.clientY-drag.clientY)<4 ? [] : highlightPresetPoints(drag.kind,drag.start,worldPoint(event));
        if(draft.length>=3) {finish({replacePreset:true,unitCode:drag.unitCode});setActive(false);} else {draft=[];renderAnchors();}
        return;
      }
      if (!vertexDrag || event.pointerId !== vertexDrag.pointerId) return;
      vertexDrag.node?.classList.remove("is-dragging");
      if(stage.hasPointerCapture?.(event.pointerId)) stage.releasePointerCapture(event.pointerId);
      const before=vertexDrag.before;
      vertexDrag = null;
      recordHistory(before);
      saveShapes(storage, shapes);
      render();
      emitHighlightsChanged();
    }

    function historyState() {
      const key=JSON.stringify([stage?.dataset.overviewProjectId,stage?.dataset.overviewInventory,stage?.dataset.overviewGroup]);
      if(!histories.has(key))histories.set(key,{past:[],future:[]});
      return histories.get(key);
    }
    function recordHistory(before) {
      if(!before)return;
      const change=highlightHistoryChange(before,shapes);
      if(!change.length)return;
      const h=historyState();h.past.push(change);if(h.past.length>60)h.past.shift();h.future=[];
      if(stage)stage.dataset.pfHistoryOwner="highlight";
    }
    function onHighlightHistory(event) {
      if(!stage?.isConnected||hasBlockingDialog())return;
      const direction=event.detail?.direction;
      if(direction!=="undo"&&direction!=="redo")return;
      if(!active&&stage.dataset.pfHistoryOwner==="card"&&stage.querySelector(".pf-card-selected"))return;
      const contextual=active||Boolean(selectedShape());
      if(!contextual&&stage.dataset.pfHistoryOwner!=="highlight")return;
      if(presetDrag||vertexDrag||transformDrag||autoBusy){event.preventDefault();return;}
      if(active&&(draft.length||draftFuture.length)){
        if(direction==="undo"&&draft.length)draftFuture.push(draft.pop());
        if(direction==="redo"&&draftFuture.length)draft.push(draftFuture.pop());
        renderAnchors();syncDoneButton();event.preventDefault();return;
      }
      const h=historyState(),from=direction==="undo"?h.past:h.future,to=direction==="undo"?h.future:h.past;
      const change=from.at(-1);
      if(!change){if(contextual)event.preventDefault();return;}
      const result=applyHighlightHistory(shapes,change,direction);
      event.preventDefault();if(!result)return;
      from.pop();to.push(change);
      const retained=new Set(result.map(s=>String(s.id)));
      const owners=highlightOwners();
      for(const s of shapes){if(!retained.has(String(s.id))){const code=normalizeUnitCode(s.unitCode||owners[s.id]);if(code)attemptedAutoShapes.add(lotKey(code));}}
      shapes=result;
      const b=overviewBounds();if(b)shapes=shapes.map(s=>s.pagePoints?{...s,points:s.pagePoints.map(q=>pageToStage(q,b))}:s);
      if(!selectedShape())selectedId=null;
      stage.dataset.pfHistoryOwner="highlight";
      saveShapes(storage,shapes);render();syncStyleControls();emitHighlightsChanged();
    }
    function resetTarget() {
      if(!stage)return null;
      const owners=highlightOwners();
      const selected=selectedShape();
      const code=normalizeUnitCode(selected?.unitCode||owners[selectedId]||stage.dataset.pfActiveAnchor);
      if(!code)return null;
      const own=shapes.filter(s=>normalizeUnitCode(s.unitCode||owners[s.id])===code);
      return own.length===1?{code,source:highlightSource(own[0])}:null;
    }
    function syncResetButton() {
      if(!resetButton)return;
      resetButton.hidden=stage?.dataset.overviewAutoShape!=="true";
      resetButton.disabled=autoBusy||!resetTarget()||Boolean(presetDrag||draft.length||vertexDrag||transformDrag);
    }
    function syncResetAfterSelection(event){requestAnimationFrame(()=>{
      if(!stage?.isConnected)return;
      const code=normalizeUnitCode(event.detail?.code||event.detail?.key||stage.dataset.pfActiveAnchor);
      const selected=selectedShape();
      if(code&&selected&&!active&&!vertexDrag&&!transformDrag&&normalizeUnitCode(selected.unitCode||highlightOwners()[selected.id])!==code)selectShape(null);
      syncResetButton();
    });}

    function onKeyDown(event) {
      if (!stage?.isConnected || isProtectedKeyboardTarget(event.target) || hasBlockingDialog()) return;
      const key = String(event.key || "").toLowerCase();
      if (key === "r") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        return;
      }
      if (key === "p") {
        event.preventDefault();
        event.stopPropagation();
        if (active) setActive(false); else {drawTool="pen";if(presetSelect) presetSelect.value="pen";setActive(true);}
        return;
      }
      if (event.key === "Escape") {
        const shouldHandle = active || Boolean(selectedShape());
        if (!shouldHandle) return;
        event.preventDefault();
        if (active) setActive(false);
        if (selectedShape()) selectShape(null);
        return;
      }
      if ((event.key === "Backspace" || event.key === "Delete") && !presetDrag && !draft.length && selectedShape()) {
        event.preventDefault();
        deleteShape(selectedId);
        return;
      }
      if (!active) return;
      if (event.key === "Enter") {
        event.preventDefault();
        completeAndExit();
      }
      if ((event.key === "Backspace" || event.key === "Delete") && !presetDrag && draft.length) {
        event.preventDefault();
        draft.pop();
        renderAnchors();
      }
    }

    function onCamera(event) {
      const detail = event.detail || {};
      if (Number.isFinite(detail.scale)) camera.scale = detail.scale;
      if (Number.isFinite(detail.tx)) camera.tx = detail.tx;
      if (Number.isFinite(detail.ty)) camera.ty = detail.ty;
      applyCamera();
    }

    function onClearHighlights() {
      if(presetDrag) cancelDraft();
      autoSequence += 1;
      const before=shapes;
      shapes = [];
      recordHistory(before);
      draft = [];
      selectedId = null;
      saveShapes(storage, shapes);
      render();
      syncStyleControls();
      styleMenu?.classList.toggle("is-contextual", active);
      emitHighlightsChanged();
    }

    function onSelectHighlight(event) {
      if(presetDrag || draft.length) return;
      drawTool="pen"; if(presetSelect) presetSelect.value=drawTool;
      const id = event.detail?.id;
      if (!id) return;
      selectShape(id);
      setActive(true);
      styleMenu?.setAttribute("open", "");
    }

    function onDeleteHighlight(event) {
      deleteShape(event.detail?.id);
    }

    function detachStage() {
      activeAnchorObserver?.disconnect();
      activeAnchorObserver = null;
      stageResizeObserver?.disconnect();
      stageResizeObserver = null;
      if(presetDrag){const drag=presetDrag; presetDrag=null;draft=[];if(stage?.hasPointerCapture?.(drag.pointerId))stage.releasePointerCapture(drag.pointerId);}
      stage?.removeEventListener("pointerdown", onPointerDown, true);
      stage?.removeEventListener("dblclick", onDoubleClick, true);
      stage?.removeEventListener("pointermove", onPointerMove, true);
      stage?.removeEventListener("pointerup", onPointerUp, true);
      stage?.removeEventListener("pointercancel", onPointerUp, true);
    }

    function attach(nextStage) {
      if (!nextStage || nextStage === stage) return;
      detachStage();
      stage = nextStage;
      // Navigator focus updates this attribute even when no selection event is emitted.
      activeAnchorObserver = new MutationObserver(records => {
        const code = normalizeUnitCode(stage?.dataset.pfActiveAnchor);
        if (!records.some(record => normalizeUnitCode(record.oldValue) !== code)) return;
        const selected = selectedShape();
        if (selected && !draft.length && !presetDrag && !vertexDrag && !transformDrag &&
            normalizeUnitCode(selected.unitCode || highlightOwners()[selected.id]) !== code) selectShape(null);
        syncResetButton();
      });
      activeAnchorObserver.observe(stage, {attributes:true,attributeFilter:["data-pf-active-anchor"],attributeOldValue:true});
      autoSequence += 1;
      layer?.remove();
      anchorLayer?.remove();
      cursor?.remove();

      layer = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      layer.setAttribute("class", "pf-overview-pen-layer");
      layer.setAttribute("viewBox", "0 0 100 100");
      layer.setAttribute("preserveAspectRatio", "none");
      layer.setAttribute("aria-label", uiText("Highlight polygon layer"));
      stage.appendChild(layer);

      anchorLayer = document.createElement("div");
      anchorLayer.className = "pf-pen-screen-anchor-layer";
      stage.appendChild(anchorLayer);

      // A layout-only resize can occur without selection, camera, or raster
      // events. Keep the integer overlay frame aligned without rewriting shapes.
      stageResizeObserver = new ResizeObserver(() => {
        if (!disposed && stage === nextStage && syncLayerFrame()) renderAnchors();
      });
      stageResizeObserver.observe(stage);
      applyCamera();
      reprojectAutoShapes();
      scheduleDefaultAutoShapes();
      render();
      emitHighlightsChanged();

      cursor = document.createElement("div");
      cursor.className = "pf-pen-cursor";
      document.body.appendChild(cursor);
      cursor.classList.toggle("active", active);

      stage.addEventListener("pointerdown", onPointerDown, true);
      stage.addEventListener("dblclick", onDoubleClick, true);
      stage.addEventListener("pointermove", onPointerMove, true);
      stage.addEventListener("pointerup", onPointerUp, true);
      stage.addEventListener("pointercancel", onPointerUp, true);
    }

    function installButton() {
      const tools = document.querySelector(".pf-overview-header-commandbar .pf-editor-tools, .pf-overview-zoom-toolbar .pf-editor-tools");
      if (!tools) return false;
      tools.querySelector('[data-tool="rect"]')?.remove();

      if (!button?.isConnected) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "pf-pen-tool-button";
        button.dataset.uiTitle = "Highlight area (P) · click corners, then click the first point to close";
        button.dataset.uiLabel = "Highlight area polygon tool";
        button.innerHTML = `<span>✒</span><b data-ui-text="Highlight"></b>`;
        button.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          setActive(!active);
        });
        const divider = tools.querySelector(".pf-overview-zoom-divider");
        divider?.after(button);
        if (!divider) tools.appendChild(button);
      }

      if (!presetSelect?.isConnected) {
        presetSelect=document.createElement("select");
        presetSelect.className="pf-pen-preset-select";
        presetSelect.dataset.uiLabel="Highlight drawing tool";
        presetSelect.dataset.uiTitle="Choose a shape, then drag on the map";
        for(const [value,label] of [["pen","Pen Tool"],["rectangle","Rectangle (4 sides)"],["triangle","Triangle (3 sides)"],["pentagon","Pentagon (5 sides)"],["hexagon","Hexagon (6 sides)"],["octagon","Octagon (8 sides)"]]) {
          const option=document.createElement("option"); option.value=value; option.dataset.uiText=label; presetSelect.appendChild(option);
        }
        presetSelect.value=drawTool;
        presetSelect.addEventListener("change",()=>{
          if(presetDrag || draft.length || vertexDrag || transformDrag) {presetSelect.value=drawTool;return;}
          drawTool=presetSelect.value; selectShape(null); setActive(true);
          if(stage){if(!stage.hasAttribute("tabindex"))stage.tabIndex=-1;stage.focus({preventScroll:true});}
        });
      }
      if(presetSelect.nextElementSibling!==button) button.before(presetSelect);
      if (!autoButton?.isConnected) {
        autoButton = document.createElement("button");
        autoButton.type = "button";
        autoButton.className = "pf-pen-tool-button pf-auto-shape-tool";
        autoButton.dataset.uiTitle = "Automatically detect the selected lot boundary";
        autoButton.dataset.uiLabel = "Auto Shape";
        autoButton.innerHTML = `<span aria-hidden="true">✦</span><b data-ui-text="Auto Shape"></b>`;
        autoButton.addEventListener("click", event => {
          event.preventDefault();
          event.stopPropagation();
          const status = message => {
            if (autoStatus) autoStatus.dataset.uiText = message;
            if (autoButton) autoButton.dataset.uiTitle = message || "Automatically detect the selected lot boundary";
            localizeRuntime(tools);
          };
          if (presetDrag || draft.length || vertexDrag || transformDrag) {
            status("Finish current highlight edit first");
            return;
          }
          if (autoBusy) { status("Auto Shape already running"); return; }
          window.dispatchEvent(new CustomEvent("pf-overview-auto-shape-request", { detail: { status } }));
        });
      }
      if (autoButton.previousElementSibling !== button) button.after(autoButton);
      localizeRuntime(tools);
      if (!autoStatus?.isConnected) {
        autoStatus = document.createElement("span");
        autoStatus.className = "pf-auto-shape-status";
        autoStatus.setAttribute("role", "status");
        autoStatus.setAttribute("aria-live", "polite");
      }
      if (!resetButton?.isConnected) {
        resetButton=document.createElement("button");resetButton.type="button";resetButton.className="pf-auto-reset-tool";
        resetButton.dataset.uiTitle="Reset to Auto Shape";resetButton.dataset.uiLabel="Reset to Auto Shape";
        resetButton.innerHTML='<span aria-hidden="true">↺</span><b data-ui-text="Reset to Auto Shape"></b>';
        resetButton.addEventListener("click",event=>{
          event.preventDefault();event.stopPropagation();
          const target=resetTarget();if(!target||autoBusy||presetDrag||draft.length||vertexDrag||transformDrag)return;
          if(target.source==="manual"&&!window.confirm(uiText("Replace manual highlight with Auto Shape if detection succeeds?")))return;
          const status=message=>{if(autoStatus)autoStatus.dataset.uiText=message;localizeRuntime(tools);};
          window.dispatchEvent(new CustomEvent("pf-overview-auto-shape-request",{detail:{code:target.code,retryExisting:target.source==="auto",resetManualToAuto:target.source==="manual",status}}));
        });
      }
      if(resetButton.previousElementSibling!==autoButton)autoButton.after(resetButton);
      if(autoStatus.previousElementSibling!==resetButton)resetButton.after(autoStatus);
      syncResetButton();localizeRuntime(tools);
      autoButton.hidden = stage?.dataset?.overviewAutoShape !== "true";
      if (!doneButton?.isConnected) {
        doneButton = document.createElement("button");
        doneButton.type = "button";
        doneButton.className = "pf-pen-done-button";
        doneButton.hidden = true;
        doneButton.dataset.uiText = "Done";
        doneButton.title = uiText("Exit Highlight mode (Esc)");
        doneButton.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          completeAndExit();
        });
        autoStatus.after(doneButton);
        localizeRuntime(tools);
        syncDoneButton();
      }

      if (!styleMenu?.isConnected) {
        styleMenu = document.createElement("details");
        styleMenu.className = "pf-pen-style-menu";
        styleMenu.innerHTML = `<summary data-ui-title="Highlight appearance" data-ui-text="Highlight style"></summary><div class="pf-pen-style-popover"><header><strong data-ui-text="Highlight style"></strong><span data-pen-selection>New shapes</span></header><label><span data-ui-text="Fill"></span><input data-pen-style="fill" type="color"></label><label><span data-ui-text="Fill opacity"></span><input data-pen-style="fillOpacity" type="range" min="0" max="1" step="0.01"></label><label data-ui-title="Show an outline around the highlight"><span data-ui-text="Outline"></span><input data-pen-style="outline" type="checkbox"></label><label><span data-ui-text="Outline color"></span><input data-pen-style="stroke" type="color"></label><label><span data-ui-text="Outline width"></span><input data-pen-style="strokeWidth" type="range" min="0.15" max="1" step="0.05"></label><label><span data-ui-text="Outline opacity"></span><input data-pen-style="strokeOpacity" type="range" min="0.1" max="1" step="0.05"></label><div class="pf-pen-style-actions"><button type="button" data-pen-style-action="apply-all" data-ui-text="Apply to all"></button></div><small data-ui-text="Apply to all also becomes the default style for highlights drawn next."></small></div>`;
        localizeRuntime(styleMenu);
        styleMenu.addEventListener("input", (event) => {
          const key = event.target?.dataset?.penStyle;
          if (!key) return;
          if (key === "outline") {
            applyStylePatch({ outline: Boolean(event.target.checked) });
            return;
          }
          const numeric = ["fillOpacity", "strokeWidth", "strokeOpacity"].includes(key);
          applyStylePatch({ [key]: numeric ? Number(event.target.value) : event.target.value });
        });
        styleMenu.addEventListener("click", (event) => {
          const action = event.target.closest?.("[data-pen-style-action]")?.dataset?.penStyleAction;
          if (action === "apply-all") {
            event.preventDefault();
            applyCurrentStyleToAll();
          }
        });
        styleMenu.addEventListener("toggle", () => {
          if (!styleMenu.open) return;
          requestAnimationFrame(() => {
            const summary = styleMenu.querySelector(":scope > summary");
            const popover = styleMenu.querySelector(".pf-pen-style-popover");
            if (!summary || !popover) return;
            const trigger = summary.getBoundingClientRect();
            const panel = popover.getBoundingClientRect();
            const left = Math.max(12, Math.min(window.innerWidth - panel.width - 12, trigger.right - panel.width));
            const top = Math.max(12, Math.min(window.innerHeight - panel.height - 12, trigger.bottom + 8));
            popover.style.setProperty("--pf-pen-popover-left", `${left}px`);
            popover.style.setProperty("--pf-pen-popover-top", `${top}px`);
          });
        });
        doneButton?.after(styleMenu) || button.after(styleMenu);
        syncStyleControls();
        styleMenu.classList.toggle("is-contextual", active || Boolean(selectedShape()));
      }
      return true;
    }

    function sync() {
      if (disposed) return true;
      const nextStage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (nextStage && nextStage !== stage) attach(nextStage);
      return Boolean(nextStage && installButton());
    }

    function syncWithRetry() {
      cancelAnimationFrame(retryRaf);
      retryCount = 0;
      const attempt = () => {
        if (disposed || sync()) return;
        retryCount += 1;
        if (retryCount < 60) retryRaf = requestAnimationFrame(attempt);
      };
      attempt();
    }

    syncWithRetry();
    function onSelectionCleared() { if (selectedId && !active && !vertexDrag && !transformDrag) selectShape(null); }
    function onAutoBatch() { if (layer?.isConnected) render(); scheduleDefaultAutoShapes(); }
    domObserver = new MutationObserver(() => {
      if (!button?.isConnected || !presetSelect?.isConnected || !resetButton?.isConnected || !autoButton?.isConnected || !autoStatus?.isConnected || !styleMenu?.isConnected || !layer?.isConnected) syncWithRetry();
    });
    domObserver.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("pf-overview-live-units-ready", syncWithRetry);
    window.addEventListener("pf-overview-live-units-ready", onAutoBatch);
    window.addEventListener("pf-overview-group-changed", syncWithRetry);
    window.addEventListener("plotflow-product-view-changed", syncWithRetry);
    window.addEventListener("pf-overview-camera", onCamera);
    window.addEventListener("pf-overview-auto-shape", onAutoShape);
    window.addEventListener("pf-overview-start-highlight-drawing", onStartDrawing);
    window.addEventListener("pf-overview-pdf-bounds", reprojectAutoShapes);
    window.addEventListener("pf-overview-clear-highlights", onClearHighlights);
    window.addEventListener("pf-overview-select-highlight", onSelectHighlight);
    window.addEventListener("pf-overview-selection-cleared", onSelectionCleared);
    window.addEventListener("pf-overview-delete-highlight", onDeleteHighlight);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pf-overview-highlight-history",onHighlightHistory);
    window.addEventListener("pf-overview-select-unit-request",syncResetAfterSelection);
    window.addEventListener("pf-overview-card-selection-changed",syncResetAfterSelection);
    window.addEventListener("pf-overview-selection-cleared",syncResetAfterSelection);

    return () => {
      disposed = true;
      clearTimeout(autoBatchTimer);
      cancelAnimationFrame(retryRaf);
      domObserver?.disconnect();
      window.removeEventListener("pf-overview-live-units-ready", syncWithRetry);
      window.removeEventListener("pf-overview-live-units-ready", onAutoBatch);
      window.removeEventListener("pf-overview-group-changed", syncWithRetry);
      window.removeEventListener("plotflow-product-view-changed", syncWithRetry);
      window.removeEventListener("pf-overview-camera", onCamera);
      window.removeEventListener("pf-overview-auto-shape", onAutoShape);
      window.removeEventListener("pf-overview-start-highlight-drawing", onStartDrawing);
      window.removeEventListener("pf-overview-pdf-bounds", reprojectAutoShapes);
      window.removeEventListener("pf-overview-clear-highlights", onClearHighlights);
      window.removeEventListener("pf-overview-select-highlight", onSelectHighlight);
      window.removeEventListener("pf-overview-selection-cleared", onSelectionCleared);
      window.removeEventListener("pf-overview-delete-highlight", onDeleteHighlight);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pf-overview-highlight-history",onHighlightHistory);
      window.removeEventListener("pf-overview-select-unit-request",syncResetAfterSelection);
      window.removeEventListener("pf-overview-card-selection-changed",syncResetAfterSelection);
      window.removeEventListener("pf-overview-selection-cleared",syncResetAfterSelection);
      window.removeEventListener("pointermove", onTransformPointerMove, true);
      window.removeEventListener("pointerup", onTransformPointerUp, true);
      window.removeEventListener("pointercancel", onTransformPointerUp, true);
      stage?.classList.remove("pf-highlight-transforming");
      detachStage();
      if (stage) delete stage.dataset.pfLotSources;
      layer?.remove();
      anchorLayer?.remove();
      cursor?.remove();
      button?.remove();
      presetSelect?.remove();
      autoButton?.remove();
      resetButton?.remove();
      autoStatus?.remove();
      doneButton?.remove();
      styleMenu?.remove();
    };
  }, [profile?.legacyStorage, storage]);

  return null;
}

