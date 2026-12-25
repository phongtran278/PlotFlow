import { readFreestyleAnchor, writeFreestyleAnchor } from "../core/sales/freestyleUnits.js";
import { overviewCameraScope, readOverviewCamera } from "./overviewCameraSession.js";
import { isCardInOverviewGroup } from "./overviewHandoverGroups.js";
import { subscribeLanguage, t as uiText } from "../i18n/language.js";
import { useEffect } from "react";
import "./OverviewAnchorRuntime.css";
import { createOverviewUnitCodeSearch } from "./overviewUnitCodeSearch.js";
import { useProjectContext } from "../project/ProjectContext.jsx";
import { interiorHighlightPoint } from "./overviewAutoShapeGeometry.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";

const STORAGE_KEY = "phongflow-overview-anchor-layout-v2";
const FOCUS_SCALE = 70;

function isWindows() {
  if (typeof navigator === "undefined") return false;
  const value = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
  return value.includes("win");
}

function readAnchors(storage) {
  const value = storage.readJson("overview-anchor-layout", {
    version: 2,
    legacyKey: STORAGE_KEY,
    fallback: {},
  });
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function saveAnchors(storage, value) {
  storage.writeJson("overview-anchor-layout", value, { version: 2 });
}

export default function OverviewAnchorRuntime() {
  const { storage, projectId } = useProjectContext();

  useEffect(() => {
    const windows = isWindows();
    let stage = null;
    let observer = null;
    let camera = { scale: 1, tx: 0, ty: 0 };
    let activeCode = "";
    let activeScope = "";
    let anchors = readAnchors(storage);
    let drag = null;
    let pendingDraft = null;
    let navigator = null;
    let navStatus = null;
    let navSearch = null;
    let navCodes = [];
    let navigatorFrame = 0;

    const cards = () => {
      if (!stage) return [];
      const group = String(stage.dataset.overviewGroup || "").trim();
      return Array.from(stage.querySelectorAll(".pf-live-sales-callout,.pf-sales-callout"))
        .filter((card) => isCardInOverviewGroup(card, group));
    };
    const codeForCard = (card) => card?.dataset?.unitCode || card?.querySelector(".pf-sell-card-code,header strong")?.textContent?.trim() || "";
    const codes = () => Array.from(new Set(cards().map(codeForCard).filter(Boolean)));
    const anchorForCode = (code) => stage ? Array.from(stage.querySelectorAll(".pf-live-map-anchor,.pf-map-anchor")).find((node) => (node.dataset?.unitCode || node.textContent?.trim()) === code) || null : null;
    const lineForCode = (code) => {
      if (!stage) return null;
      const lines = Array.from(stage.querySelectorAll(".pf-live-callout-lines line,.pf-callout-lines line"));
      const direct = lines.find((line) => line.dataset?.unitCode === code);
      if (direct) return direct;
      const index = cards().findIndex((card) => codeForCard(card) === code);
      return index >= 0 ? lines[index] || null : null;
    };

    function captureAutoAnchor(code) {
      const anchor = anchorForCode(code);
      if (!anchor) return null;
      const x = Number(anchor.dataset.pfAutoDetectedX);
      const y = Number(anchor.dataset.pfAutoDetectedY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      return { x, y, source: anchor.dataset.pfAutoDetectedSource || "prepared-manifest" };
    }

    function highlightPoint(id) {
      const shape = stage?.querySelector(`.pf-overview-pen-layer .pf-pen-shape[data-pen-shape-id="${CSS.escape(id)}"]`);
      return shape ? interiorHighlightPoint(Array.from(shape.points, ({ x, y }) => ({ x, y }))) : null;
    }

    function anchorSetting(code) {
      return anchorForCode(code)?.dataset.freestyle === "1" ? readFreestyleAnchor(projectId, code) : anchors[code];
    }

    function setAnchorSetting(code, value) {
      if (anchorForCode(code)?.dataset.freestyle === "1") {
        try { writeFreestyleAnchor(projectId, code, value); }
        catch {
          setStatus("Không lưu được vị trí thử trên trình duyệt.");
          return false;
        }
      } else {
        if (value) anchors[code] = value;
        else delete anchors[code];
        saveAnchors(storage, anchors);
      }
      return true;
    }

    function savedPoint(code) {
      const saved = anchorSetting(code);
      if (typeof saved?.shapeId === "string") return highlightPoint(saved.shapeId);
      return Number.isFinite(saved?.x) && Number.isFinite(saved?.y) ? saved : null;
    }

    function currentEndpointPoint(code) {
      const anchor = anchorForCode(code);
      if (!anchor) return null;
      if (pendingDraft?.code === code && Number.isFinite(pendingDraft.x) && Number.isFinite(pendingDraft.y)) {
        return { x: pendingDraft.x, y: pendingDraft.y, source: "draft" };
      }
      const saved = savedPoint(code);
      if (saved) return { x: saved.x, y: saved.y, source: "saved" };
      const auto = captureAutoAnchor(code);
      if (auto) return { ...auto, source: "auto" };
      const x = Number.parseFloat(anchor.style.left || "50");
      const y = Number.parseFloat(anchor.style.top || "50");
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y, source: anchor.dataset.pfShapeFallback ? "highlight" : "pending" } : null;
    }
    function applySavedAnchor(code, ownedShapeId) {
      const anchor = anchorForCode(code);
      if (!anchor || pendingDraft?.code === code) return;
      const saved = savedPoint(code);
      if (!saved) {
        const auto = captureAutoAnchor(code);
        const shapePoint = !auto && ownedShapeId ? highlightPoint(ownedShapeId) : null;
        if (shapePoint) {
          delete anchor.dataset.saved;
          delete anchor.dataset.pfLinkedHighlight;
          anchor.dataset.pfShapeFallback = ownedShapeId;
          anchor.dataset.located = "1";
          anchor.dataset.anchorMode = "owned-highlight";
          anchor.style.left = `${shapePoint.x}%`;
          anchor.style.top = `${shapePoint.y}%`;
          const line = lineForCode(code);
          if (line) line.classList.remove("pf-connector-needs-placement");
          return;
        }
        if (anchor.dataset.pfLinkedHighlight || anchor.dataset.pfShapeFallback) {
          delete anchor.dataset.pfLinkedHighlight;
          delete anchor.dataset.pfShapeFallback;
          delete anchor.dataset.saved;
          anchor.dataset.located = auto ? "1" : "0";
          anchor.style.left = `${auto?.x ?? 50}%`;
          anchor.style.top = `${auto?.y ?? 50}%`;
        }
        return;
      }
      delete anchor.dataset.pfShapeFallback;
      if (anchorSetting(code)?.shapeId) anchor.dataset.pfLinkedHighlight = anchorSetting(code).shapeId;
      else delete anchor.dataset.pfLinkedHighlight;
      anchor.style.left = `${saved.x}%`;
      anchor.style.top = `${saved.y}%`;
      anchor.dataset.saved = "1";
      anchor.dataset.pfCommittedX = String(saved.x);
      anchor.dataset.pfCommittedY = String(saved.y);
      delete anchor.dataset.pfAnchorDraft;
      const line = lineForCode(code);
      if (line) {
        line.classList.remove("pf-connector-needs-placement");
        line.style.opacity = "";
        line.setAttribute("x2", String(saved.x));
        line.setAttribute("y2", String(saved.y));
      }
    }

    function setStatus(message = "") {
      if (!navStatus) return;
      navStatus.textContent = message;
      navStatus.hidden = !message;
    }

    function setDraftUi(active) {
      navigator?.classList.toggle("has-anchor-draft", Boolean(active));
      navigator?.querySelectorAll("[data-nav='save-anchor'],[data-nav='cancel-anchor']").forEach((button) => {
        button.hidden = !active;
      });
    }

    function syncLineToPoint(code, x, y) {
      const line = lineForCode(code);
      if (!line) return;
      line.classList.remove("pf-connector-needs-placement");
      line.style.opacity = "";
      line.setAttribute("x2", String(x));
      line.setAttribute("y2", String(y));
      window.dispatchEvent(new CustomEvent("pf-overview-anchor-changed", { detail: { code, x, y, live: true, draft: true } }));
    }

    function restoreDraftOrigin() {
      if (!pendingDraft) return;
      const { code, originX, originY, wasSaved } = pendingDraft;
      const anchor = anchorForCode(code);
      if (anchor) {
        anchor.style.left = `${originX}%`;
        anchor.style.top = `${originY}%`;
        delete anchor.dataset.pfAnchorDraft;
        if (wasSaved) anchor.dataset.saved = "1";
        else delete anchor.dataset.saved;
      }
      const line = lineForCode(code);
      if (line) {
        line.setAttribute("x2", String(originX));
        line.setAttribute("y2", String(originY));
      }
      pendingDraft = null;
      setDraftUi(false);
      window.dispatchEvent(new CustomEvent("pf-overview-anchor-changed", { detail: { code, x: originX, y: originY, cancelled: true } }));
    }

    function resetAnchor(code = pendingDraft?.code || activeCode || navCodes[0]) {
      if (!code) return;
      const anchor = anchorForCode(code);
      if (!anchor) {
        setStatus("No connector endpoint for this unit");
        return;
      }
      const auto = captureAutoAnchor(code);
      if (!auto && !anchorSetting(code)?.shapeId) {
        setStatus("Auto-detected PDF anchor is still resolving · try again in a moment");
        return;
      }
      const autoX = auto?.x ?? 50;
      const autoY = auto?.y ?? 50;
      if (!setAnchorSetting(code, null)) return;
      pendingDraft = null;
      setDraftUi(false);
      anchor.style.left = `${autoX}%`;
      anchor.style.top = `${autoY}%`;
      anchor.dataset.located = auto ? "1" : "0";
      anchor.dataset.anchorMode = auto ? "prepared-manifest" : "needs-placement";
      delete anchor.dataset.saved;
      delete anchor.dataset.pfLinkedHighlight;
      delete anchor.dataset.pfAnchorDraft;
      anchor.dataset.pfCommittedX = String(autoX);
      anchor.dataset.pfCommittedY = String(autoY);
      syncLineToPoint(code, autoX, autoY);
      setActive(code);
      setStatus(auto ? "Reset to original auto-detected PDF anchor" : uiText("Highlight link removed."));
      window.dispatchEvent(new CustomEvent("pf-overview-anchor-changed", { detail: { code, x: autoX, y: autoY, reset: true, auto: true } }));
    }
    function saveDraft() {
      if (!pendingDraft) return;
      const { code, x, y } = pendingDraft;
      const point = { x: Number(x.toFixed(5)), y: Number(y.toFixed(5)) };
      if (!setAnchorSetting(code, point)) return;
      const anchor = anchorForCode(code);
      if (anchor) {
        anchor.dataset.saved = "1";
        delete anchor.dataset.pfLinkedHighlight;
        anchor.dataset.pfCommittedX = String(point.x);
        anchor.dataset.pfCommittedY = String(point.y);
        delete anchor.dataset.pfAnchorDraft;
      }
      pendingDraft = null;
      setDraftUi(false);
      setStatus("Position saved · Auto Arrange will use this PDF anchor");
      window.dispatchEvent(new CustomEvent("pf-overview-anchor-changed", { detail: { code, ...point, saved: true } }));
    }

    function cancelDraft() {
      if (!pendingDraft) return;
      restoreDraftOrigin();
      setStatus("Manual adjustment cancelled");
    }

    function scaleEndpoint(anchor, active) {
      const keepScreenSize = active || (windows && camera.scale !== 1);
      const scale = 1 / Math.max(camera.scale, 0.0001);
      anchor.style.transform = keepScreenSize
        ? `translate(-50%, -50%) scale(${scale})`
        : "translate(-50%, -50%)";
    }

    function refreshAnchorVisuals() {
      if (!stage) return;
      const ownedShapes = new Map(Array.from(stage.querySelectorAll(".pf-pen-shape[data-unit-code]"),
        shape => [normalizeUnitCode(shape.dataset.unitCode), shape.dataset.penShapeId]));
      Array.from(stage.querySelectorAll(".pf-live-map-anchor,.pf-map-anchor")).forEach((anchor) => {
        const code = anchor.dataset?.unitCode || anchor.textContent?.trim() || "";
        applySavedAnchor(code, ownedShapes.get(normalizeUnitCode(code)));
        if (!pendingDraft || pendingDraft.code !== code) {
          const x = Number.parseFloat(anchor.style.left || "50");
          const y = Number.parseFloat(anchor.style.top || "50");
          if (Number.isFinite(x)) anchor.dataset.pfCommittedX = String(x);
          if (Number.isFinite(y)) anchor.dataset.pfCommittedY = String(y);
        }
        const active = code === activeCode;
        anchor.classList.toggle("pf-anchor-dot-active", active);
        anchor.setAttribute("aria-label", active ? `Connector endpoint ${code}. Drag to refine.` : `Connector endpoint ${code}`);
        anchor.title = active ? `${code} · drag endpoint to refine` : code;
        scaleEndpoint(anchor, active);
      });
    }

    function setActive(code) {
      if (pendingDraft && pendingDraft.code !== code) cancelDraft();
      activeCode = code;
      refreshAnchorVisuals();
      stage?.classList.toggle("pf-has-active-anchor", Boolean(activeCode));
      if (stage) stage.dataset.pfActiveAnchor = activeCode;
      navSearch?.select(code);
      cards().forEach((item) => item.classList.toggle("pf-focus-card-active", codeForCard(item) === code));
    }

    function focusCode(code, { scale = FOCUS_SCALE, verifiedOnly = false } = {}) {
      if (!code || !stage) return;
      const anchor = anchorForCode(code);
      const point = currentEndpointPoint(code);
      if (!anchor || !point) return;
      setActive(code);
      const verified = anchor.dataset?.located === "1" || Boolean(anchorSetting(code));
      setStatus(point.source === "draft" ? uiText("Đang xem điểm nối chưa lưu") : verified ? "" : code + " · needs placement");
      if (verifiedOnly && !verified && point.source !== "draft") return;
      window.dispatchEvent(new CustomEvent("pf-overview-focus-request", { detail: { code, x: point.x, y: point.y, scale, located: verified, source: point.source } }));
    }
    function editConnector(code) {
      if (!code || !stage) return;
      if (pendingDraft && pendingDraft.code !== code) cancelDraft();
      applySavedAnchor(code);
      const anchor = anchorForCode(code);
      const point = currentEndpointPoint(code);
      if (!anchor || !point) { setStatus("No connector endpoint for this unit"); return; }
      setActive(code);
      window.dispatchEvent(new CustomEvent("pf-overview-focus-request", { detail: { code, x: point.x, y: point.y, scale: FOCUS_SCALE, located: true, source: "edit-endpoint" } }));
      setStatus("Drag the highlighted lot point · Save position when done");
    }
    function stepNavigator(delta) {
      if (pendingDraft) cancelDraft();
      const list = codes();
      if (!list.length) return;
      const current = activeCode || list[0];
      const index = Math.max(0, list.indexOf(current));
      const next = list[(index + delta + list.length) % list.length];
      selectNavigatorCode(next);
    }

    function selectNavigatorCode(code) {
      setStatus("");
      window.dispatchEvent(new CustomEvent("pf-overview-select-unit-request", { detail: { code, source: "unit-navigator" } }));
    }

    function localizeNavigator() {
      if (!navigator) return;
      navigator.querySelectorAll("[data-copy]").forEach((node) => {
        node.textContent = uiText(node.dataset.copy);
      });
      navigator.querySelector("[data-nav='prev']").title = uiText("Previous unit");
      navigator.querySelector("[data-nav='next']").title = uiText("Next unit");
      navigator.querySelector("[data-nav='adjust']").title = uiText("Move the connector endpoint on the lot");
      navSearch.localize();
      navigator.querySelector(":scope > small").textContent = uiText("{{1}} căn", navCodes.length);
    }

    const unsubscribeLanguage = subscribeLanguage(localizeNavigator);

    function buildNavigator() {
      if (!stage) return;
      const scope = overviewCameraScope(stage);
      const list = codes();
      const scopeChanged = scope !== activeScope;
      if (scopeChanged && list.length) {
        activeScope = scope;
        const rememberedCode = readOverviewCamera(scope)?.focusedCode;
        setActive(list.includes(rememberedCode) ? rememberedCode : "");
      }
      if (!list.length) {
        navCodes = [];
        navigator?.remove();
        navSearch = null;
        navStatus = null;
        if (scopeChanged) setActive("");
        return;
      }
      if (!scopeChanged && navigator?.isConnected) {
        if (list.length !== navCodes.length || list.some((code, index) => code !== navCodes[index])) {
          navCodes = list;
          navSearch.sync(list, list.includes(activeCode) ? activeCode : list[0]);
          localizeNavigator();
        }
        return;
      }
      navigator?.remove();
      navCodes = list;
      navigator = document.createElement("div");
      navigator.className = "pf-unit-navigator";
      navigator.innerHTML = `
        <span class="pf-unit-navigator-label">UNIT</span>
        <button type="button" data-nav="prev">‹</button>
        <select></select>
        <button type="button" data-nav="next">›</button>
        <button type="button" class="pf-unit-focus-button" data-nav="focus" data-copy="Go to unit on map"></button>
        <button type="button" class="pf-unit-adjust-button" data-nav="adjust" data-copy="Edit lot point"></button>
        <button type="button" class="pf-unit-save-anchor" data-nav="save-anchor" hidden data-copy="Save position"></button>
        <button type="button" class="pf-unit-reset-anchor" data-nav="reset-anchor" data-copy="Reset position"></button>
        <button type="button" class="pf-unit-cancel-anchor" data-nav="cancel-anchor" hidden data-copy="Cancel"></button>
        <small></small>
        <em class="pf-unit-focus-status" hidden></em>`;
      const navSelect = navigator.querySelector("select");
      navStatus = navigator.querySelector(".pf-unit-focus-status");
      navSearch = createOverviewUnitCodeSearch({ select: navSelect, onSelect: selectNavigatorCode });
      navigator.prepend(navSearch.container);
      navSearch.sync(list, list.includes(activeCode) ? activeCode : list[0]);
      localizeNavigator();
      navigator.addEventListener("click", (event) => {
        const button = event.target.closest("button[data-nav]");
        if (!button) return;
        event.preventDefault();
        event.stopPropagation();
        const code = activeCode || navCodes[0];
        if (button.dataset.nav === "prev") stepNavigator(-1);
        if (button.dataset.nav === "next") stepNavigator(1);
        if (button.dataset.nav === "focus") focusCode(code, { scale: Math.max(2, Math.min(8, camera.scale)), verifiedOnly: true });
        if (button.dataset.nav === "adjust") editConnector(code);
        if (button.dataset.nav === "save-anchor") saveDraft();
        if (button.dataset.nav === "reset-anchor") resetAnchor(code);
        if (button.dataset.nav === "cancel-anchor") cancelDraft();
      });
      document.querySelector(".pf-overview-control-rail")?.appendChild(navigator);
      setDraftUi(Boolean(pendingDraft));
    }

    function onCamera(event) {
      const detail = event.detail || {};
      const previousScale = camera.scale;
      if (Number.isFinite(detail.scale)) camera.scale = detail.scale;
      if (Number.isFinite(detail.tx)) camera.tx = detail.tx;
      if (Number.isFinite(detail.ty)) camera.ty = detail.ty;
      if (camera.scale === previousScale) return;

      // Positions are stored in map coordinates. Zoom only changes handle size.
      if (windows) {
        stage?.querySelectorAll(".pf-live-map-anchor,.pf-map-anchor").forEach(anchor => {
          scaleEndpoint(anchor, anchor.classList.contains("pf-anchor-dot-active"));
        });
      } else {
        const activeAnchor = stage?.querySelector(".pf-anchor-dot-active");
        if (activeAnchor) scaleEndpoint(activeAnchor, true);
      }
    }

    function onAnchorPointerDown(event) {
      if (event.button !== 0 || !stage) return;
      let anchor = event.target.closest?.(".pf-live-map-anchor.pf-anchor-dot-active,.pf-map-anchor.pf-anchor-dot-active");
      // At deep zoom Chromium can hit the stage behind the inverse-scaled handle.
      if (!anchor && event.target === stage && stage.dataset.overviewTool === "select" && !stage.classList.contains("pf-pen-active")) {
        const activeAnchor = anchorForCode(activeCode);
        const rect = activeAnchor?.getBoundingClientRect();
        if (rect?.width && event.clientX >= rect.left && event.clientX <= rect.right
          && event.clientY >= rect.top && event.clientY <= rect.bottom) {
          anchor = activeAnchor;
        }
      }
      if (!anchor || !stage.contains(anchor)) return;
      event.preventDefault();
      event.stopPropagation();
      const code = anchor.dataset?.unitCode || anchor.textContent?.trim() || activeCode;
      if (pendingDraft && pendingDraft.code !== code) cancelDraft();
      const startX = Number.parseFloat(anchor.style.left || "50");
      const startY = Number.parseFloat(anchor.style.top || "50");
      const committed = anchorSetting(code);
      pendingDraft = {
        code,
        originX: Number.isFinite(committed?.x) ? committed.x : startX,
        originY: Number.isFinite(committed?.y) ? committed.y : startY,
        x: startX,
        y: startY,
        wasSaved: Boolean(committed || anchor.dataset.saved === "1"),
      };
      drag = {
        anchor,
        code,
        pointerId: event.pointerId,
        clientX: event.clientX,
        clientY: event.clientY,
        startX,
        startY,
      };
      anchor.dataset.pfAnchorDraft = "1";
      anchor.classList.add("is-dragging");
      anchor.setPointerCapture?.(event.pointerId);
      setDraftUi(false);
    }

    function onAnchorPointerMove(event) {
      if (!drag || event.pointerId !== drag.pointerId || !stage) return;
      event.preventDefault();
      const rect = stage.getBoundingClientRect();
      const scale = Math.max(camera.scale, 0.0001);
      const x = Math.max(-20, Math.min(120, drag.startX + ((event.clientX - drag.clientX) / (rect.width * scale)) * 100));
      const y = Math.max(-20, Math.min(120, drag.startY + ((event.clientY - drag.clientY) / (rect.height * scale)) * 100));
      drag.anchor.style.left = `${x}%`;
      drag.anchor.style.top = `${y}%`;
      drag.anchor.dataset.pfAnchorDraft = "1";
      pendingDraft = { ...pendingDraft, x, y };
      syncLineToPoint(drag.code, x, y);
    }

    function finishAnchorDrag(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      drag.anchor.classList.remove("is-dragging");
      drag.anchor.releasePointerCapture?.(event.pointerId);
      drag = null;
      setDraftUi(true);
      setStatus("Unsaved adjustment · Save position to use it as the PDF anchor, or Cancel");
    }

    function onDoubleClick(event) {
      const card = event.target.closest?.(".pf-live-sales-callout,.pf-sales-callout");
      if (!card || !stage?.contains(card)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      focusCode(codeForCard(card));
    }

    function onCardClick(event) {
      if (event.detail !== 0) return;
      const card = event.target.closest?.(".pf-live-sales-callout,.pf-sales-callout");
      if (!card || !stage?.contains(card)) return;
      const code = codeForCard(card);
      if (code) selectNavigatorCode(code);
    }

    function onSelectionCleared() {
      setActive("");
      setStatus("");
    }

    function onSelectionRequest(event) {
      const code = String(event.detail?.code || "");
      if (!code || code === activeCode || !codes().includes(code)) return;
      setActive(code);
    }

    function onCardSelectionChanged(event) {
      const selected = Array.isArray(event.detail?.codes) ? event.detail.codes.filter(Boolean) : [];
      const code = String(event.detail?.key || (selected.length === 1 ? selected[0] : ""));
      if (!code || code === activeCode || !codes().includes(code)) return;
      setActive(code);
    }
    function onAutoShapeRequest(event) {
      const status = event.detail?.status;
      if (!stage?.isConnected) return;
      if (pendingDraft) { status?.("Save or cancel the connector edit first"); return; }
      const list = codes();
      const code = event.detail?.code || activeCode || navCodes[0];
      if (!code || !list.includes(code)) { status?.("Select a unit first"); return; }
      focusCode(code);
      setActive(code);
      window.dispatchEvent(new CustomEvent("pf-overview-auto-shape", {
        detail: { code, stage, retryExisting: event.detail?.retryExisting === true, resetManualToAuto: event.detail?.resetManualToAuto === true, status: message => { if (activeCode === code) status?.(message); } },
      }));
    }
    function onDrawHighlightRequest(event) {
      const { code, status } = event.detail || {};
      if (!codes().includes(code)) return;
      if (pendingDraft) { status?.("Save or cancel the connector edit first"); return; }
      const anchor = anchorForCode(code);
      if (anchor?.dataset.located === "1" || anchor?.dataset.saved === "1") focusCode(code);
      else setActive(code);
      window.dispatchEvent(new CustomEvent("pf-overview-start-highlight-drawing", { detail: { status } }));
    }

    function onEditEndpointRequest(event) {
      const requested = String(event.detail?.code || "");
      const code = requested || activeCode || codes()[0] || "";
      if (!code) {
        setStatus("Select a unit first");
        return;
      }
      editConnector(code);
      if (anchorForCode(code)) event.detail?.status?.("Drag the lot point, then save its position");
    }

    function onLiveUnitsReady() {
      if (navigatorFrame) return;
      navigatorFrame = requestAnimationFrame(() => {
        navigatorFrame = 0;
        if (!stage?.isConnected) return;
        refreshAnchorVisuals();
        buildNavigator();
        window.dispatchEvent(new Event("pf-overview-connector-geometry-request"));
      });
    }

    function onLinkHighlight(event) {
      const { code, id } = event.detail || {};
      if (!codes().includes(code) || typeof id !== "string" || !highlightPoint(id)) return;
      if (pendingDraft) restoreDraftOrigin();
      if (!setAnchorSetting(code, { shapeId: id })) return;
      setActive(code);
      setStatus(uiText("Connector linked to highlight for {{1}}.", code));
      window.dispatchEvent(new Event("pf-overview-connector-geometry-request"));
    }

    let highlightFrame = 0;
    function onHighlightGeometryChanged() {
      cancelAnimationFrame(highlightFrame);
      highlightFrame = requestAnimationFrame(() => {
        refreshAnchorVisuals();
        window.dispatchEvent(new Event("pf-overview-connector-geometry-request"));
      });
    }

    function detachStage() {
      if (pendingDraft) restoreDraftOrigin();
      stage?.removeEventListener("dblclick", onDoubleClick, true);
      stage?.removeEventListener("click", onCardClick, true);
      stage?.removeEventListener("pointerdown", onAnchorPointerDown, true);
      stage?.removeEventListener("pointermove", onAnchorPointerMove, true);
      stage?.removeEventListener("pointerup", finishAnchorDrag, true);
      stage?.removeEventListener("pointercancel", finishAnchorDrag, true);
      navigator?.remove();
      navigator = null;
      navStatus = null;
      navSearch = null;
    }

    function attach(nextStage) {
      if (!nextStage || nextStage === stage) return;
      detachStage();
      stage = nextStage;
      activeScope = "";
      stage.addEventListener("dblclick", onDoubleClick, true);
      stage.addEventListener("click", onCardClick, true);
      stage.addEventListener("pointerdown", onAnchorPointerDown, true);
      stage.addEventListener("pointermove", onAnchorPointerMove, true);
      stage.addEventListener("pointerup", finishAnchorDrag, true);
      stage.addEventListener("pointercancel", finishAnchorDrag, true);
      refreshAnchorVisuals();
      buildNavigator();
    }

    function sync() {
      const nextStage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (nextStage) attach(nextStage);
    }

    sync();
    observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("pf-overview-camera", onCamera);
    window.addEventListener("pf-overview-live-units-ready", onLiveUnitsReady);
    window.addEventListener("pf-overview-group-changed", onLiveUnitsReady);
    window.addEventListener("pf-overview-select-unit-request", onSelectionRequest);
    window.addEventListener("pf-overview-selection-cleared", onSelectionCleared);
    window.addEventListener("pf-overview-card-selection-changed", onCardSelectionChanged);
    window.addEventListener("pf-overview-edit-endpoint-request", onEditEndpointRequest);
    window.addEventListener("pf-overview-auto-shape-request", onAutoShapeRequest);
    window.addEventListener("pf-overview-draw-highlight-request", onDrawHighlightRequest);
    window.addEventListener("pf-overview-link-highlight", onLinkHighlight);
    window.addEventListener("pf-overview-highlights-changed", onHighlightGeometryChanged);
    window.addEventListener("pf-overview-pdf-bounds", onHighlightGeometryChanged);

    return () => {
      unsubscribeLanguage();
      observer?.disconnect();
      window.removeEventListener("pf-overview-camera", onCamera);
      window.removeEventListener("pf-overview-live-units-ready", onLiveUnitsReady);
      window.removeEventListener("pf-overview-group-changed", onLiveUnitsReady);
      window.removeEventListener("pf-overview-select-unit-request", onSelectionRequest);
      window.removeEventListener("pf-overview-selection-cleared", onSelectionCleared);
      window.removeEventListener("pf-overview-card-selection-changed", onCardSelectionChanged);
      window.removeEventListener("pf-overview-edit-endpoint-request", onEditEndpointRequest);
      window.removeEventListener("pf-overview-auto-shape-request", onAutoShapeRequest);
      window.removeEventListener("pf-overview-draw-highlight-request", onDrawHighlightRequest);
      window.removeEventListener("pf-overview-link-highlight", onLinkHighlight);
      window.removeEventListener("pf-overview-highlights-changed", onHighlightGeometryChanged);
      window.removeEventListener("pf-overview-pdf-bounds", onHighlightGeometryChanged);
      cancelAnimationFrame(highlightFrame);
      cancelAnimationFrame(navigatorFrame);
      detachStage();
    };
  }, [storage, projectId]);

  return null;
}
