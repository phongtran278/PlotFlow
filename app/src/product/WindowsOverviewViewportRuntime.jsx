import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey } from "./overviewHandoverGroups.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { connectorStartPoint, rerouteMovedOverviewCard, routeOverviewConnectors } from "./overviewConnectorGeometry.js";
import { useEffect } from "react";

const CARD_HISTORY_LIMIT = 60;

function codeForCard(card) {
  return card?.dataset?.unitCode
    || card?.querySelector(".pf-sell-card-code,header strong")?.textContent?.trim()
    || "";
}

function stationaryGeometry({ frame, segments, boxes }, movingCode) {
  return JSON.stringify([
    frame,
    segments.map(({ code, b }) => [code, b]),
    boxes.filter(box => box.code !== movingCode),
  ]);
}

function readCardLayout(stage) {
  try {
    const value = JSON.parse(localStorage.getItem(overviewCardLayoutKey(stage)) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function objectScale(card) {
  const value = Number(card?.dataset?.pfObjectScale || card?.style?.scale || 1);
  return Number.isFinite(value) ? Math.max(0.2, Math.min(2.2, value)) : 1;
}

export default function WindowsOverviewViewportRuntime() {
  useEffect(() => {
    let stage = null;
    let drag = null;
    let dragFrame = 0;
    let activeCode = "";
    let lastCamera = { scale: 1, tx: 0, ty: 0 };
    let cardHistory = [];
    let cardFuture = [];
    let lastStableSnapshot = null;
    let routeRoot = null;
    let routeSignature = "";
    let routeLayout = null;
    let routedCodes = new Set();
    const hydrationTimers = new Set();

    function syncStage() {
      stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts") || null;
      return stage;
    }

    function activeOverlayRoot() {
      if (!stage) return null;
      return stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)")
        || stage.querySelector(".pf-live-overview-callouts")
        || stage;
    }

    function overviewCards() {
      const root = activeOverlayRoot();
      return root ? Array.from(root.querySelectorAll(".pf-live-sales-callout,.pf-sales-callout")) : [];
    }

    function selectedCards() {
      return overviewCards().filter((card) => card.classList.contains("pf-card-selected"));
    }

    function snapshotCards() {
      const snapshot = {};
      overviewCards().forEach((card) => {
        const code = codeForCard(card);
        if (!code) return;
        snapshot[code] = {
          left: +card.offsetLeft.toFixed(2),
          top: +card.offsetTop.toFixed(2),
        };
      });
      return snapshot;
    }

    function snapshotsEqual(a, b) {
      const aKeys = Object.keys(a || {}).sort();
      const bKeys = Object.keys(b || {}).sort();
      if (aKeys.length !== bKeys.length) return false;
      return aKeys.every((code, index) => {
        if (code !== bKeys[index]) return false;
        return Math.abs(Number(a[code]?.left) - Number(b[code]?.left)) < 0.01
          && Math.abs(Number(a[code]?.top) - Number(b[code]?.top)) < 0.01;
      });
    }

    function pushCardHistory(snapshot) {
      if (!snapshot || !Object.keys(snapshot).length) return;
      const latest = cardHistory[cardHistory.length - 1];
      if (latest && snapshotsEqual(latest, snapshot)) return;
      cardHistory.push(snapshot);
      if (cardHistory.length > CARD_HISTORY_LIMIT) cardHistory.shift();
      cardFuture = [];
    }

    function restoreCardSnapshot(snapshot) {
      if (!snapshot || !syncStage()) return false;
      const layout = readCardLayout(stage);
      let restored = false;
      overviewCards().forEach((card) => {
        const code = codeForCard(card);
        const saved = snapshot[code];
        if (!code || !saved) return;
        const left = Number(saved.left);
        const top = Number(saved.top);
        if (!Number.isFinite(left) || !Number.isFinite(top)) return;
        card.style.left = `${left}px`;
        card.style.top = `${top}px`;
        card.style.right = "auto";
        layout[code] = { ...(layout[code] || {}), left, top };
        delete layout[code].width;
        delete layout[code].height;
        restored = true;
      });
      if (!restored) return false;
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
      positionConnectorsWorld();
      syncLinkedSelection();
      lastStableSnapshot = snapshotCards();
      window.dispatchEvent(new CustomEvent("pf-overview-card-position-changed", {
        detail: { source: "history", codes: Object.keys(snapshot) },
      }));
      return true;
    }

    function undoCardLayout() {
      if (!cardHistory.length || !syncStage()) return false;
      const current = snapshotCards();
      const previous = cardHistory.pop();
      if (!previous) return false;
      cardFuture.push(current);
      return restoreCardSnapshot(previous);
    }

    function redoCardLayout() {
      if (!cardFuture.length || !syncStage()) return false;
      const current = snapshotCards();
      const next = cardFuture.pop();
      if (!next) return false;
      cardHistory.push(current);
      if (cardHistory.length > CARD_HISTORY_LIMIT) cardHistory.shift();
      return restoreCardSnapshot(next);
    }

    function clearKeyCard() {
      overviewCards().forEach((card) => card.classList.remove("pf-card-key"));
    }

    function emitSelectionChanged() {
      const selected = selectedCards();
      const key = selected.find((card) => card.classList.contains("pf-card-key")) || null;
      window.dispatchEvent(new CustomEvent("pf-overview-card-selection-changed", {
        detail: {
          codes: selected.map(codeForCard).filter(Boolean),
          key: codeForCard(key),
        },
      }));
    }

    function updateCardSelection(card, event) {
      const current = selectedCards();
      const alreadySelected = card.classList.contains("pf-card-selected");

      if (event.shiftKey || event.ctrlKey || event.metaKey) {
        if (alreadySelected) {
          card.classList.remove("pf-card-selected", "pf-card-key");
        } else {
          card.classList.add("pf-card-selected");
        }
        if (selectedCards().length < 2) clearKeyCard();
        emitSelectionChanged();
        return "selection-only";
      }

      if (alreadySelected && current.length > 1) {
        clearKeyCard();
        card.classList.add("pf-card-key");
        emitSelectionChanged();
        return "key";
      }

      overviewCards().forEach((item) => item.classList.remove("pf-card-selected", "pf-card-key"));
      card.classList.add("pf-card-selected");
      emitSelectionChanged();
      return "single";
    }

    function normalizeOverlayOwnership() {
      if (!stage) return;
      stage.querySelectorAll(".pf-live-sales-callout,.pf-sales-callout").forEach((card) => {
        card.style.transform = "";
        card.style.transformOrigin = "0 0";
        card.style.willChange = "";
      });
      stage.querySelectorAll(".pf-live-map-anchor,.pf-map-anchor").forEach((anchor) => {
        anchor.style.translate = "";
      });
      stage.querySelectorAll(".pf-overview-markup-layer > *").forEach((shape) => {
        shape.removeAttribute("transform");
      });
    }

    function worldAnchorPoint(anchor) {
      if (!anchor) return { x: 50, y: 50 };
      const x = Number.parseFloat(anchor.style.left || "50");
      const y = Number.parseFloat(anchor.style.top || "50");
      return {
        x: Number.isFinite(x) ? x : 50,
        y: Number.isFinite(y) ? y : 50,
      };
    }

    function connectorSideFor(card, anchorWorldX, anchorWorldY) {
      const manual = String(card?.dataset?.pfConnectorSide || "").toLowerCase();
      if (["left", "right", "top", "bottom"].includes(manual)) return manual;

      const scale = objectScale(card);
      const width = card.offsetWidth * scale;
      const height = card.offsetHeight * scale;
      const left = card.offsetLeft;
      const top = card.offsetTop;
      const right = left + width;
      const bottom = top + height;

      if (anchorWorldX < left) return "left";
      if (anchorWorldX > right) return "right";
      if (anchorWorldY < top) return "top";
      if (anchorWorldY > bottom) return "bottom";

      const centerX = left + width / 2;
      const centerY = top + height / 2;
      const dx = centerX - anchorWorldX;
      const dy = centerY - anchorWorldY;
      if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "right" : "left";
      return dy > 0 ? "top" : "bottom";
    }

    function connectorStart(card, anchorWorldX, anchorWorldY) {
      const scale = objectScale(card);
      const left = card.offsetLeft;
      const top = card.offsetTop;
      const width = card.offsetWidth * scale;
      const height = card.offsetHeight * scale;
      const point = connectorStartPoint(left, top, width, height, anchorWorldX, anchorWorldY);
      return { ...point, side: connectorSideFor(card, anchorWorldX, anchorWorldY) };
    }

    function positionConnectorsWorld(requiredRoutes = null, movingCode = "") {
      if (!stage) return;
      const root = activeOverlayRoot();
      if (!root) return;
      const w = stage.clientWidth || 1;
      const h = stage.clientHeight || 1;
      const cards = Array.from(root.querySelectorAll(".pf-live-sales-callout,.pf-sales-callout"));
      const anchors = Array.from(root.querySelectorAll(".pf-live-map-anchor,.pf-map-anchor"));
      const lines = Array.from(root.querySelectorAll(".pf-live-callout-lines line,.pf-callout-lines line"));

      const segments = [];
      const boxes = [];
      const endpoints = [];
      cards.forEach((card) => {
        const code = codeForCard(card);
        if (!code) return;
        boxes.push({ code, x: card.offsetLeft, y: card.offsetTop,
          width: card.offsetWidth * objectScale(card), height: card.offsetHeight * objectScale(card) });
        const line = lines.find((item) => item.dataset?.unitCode === code);
        const anchor = anchors.find((item) => (item.dataset?.unitCode || item.textContent?.trim()) === code);
        if (!line || !anchor) return;

        const point = worldAnchorPoint(anchor);
        const anchorWorldX = point.x / 100 * w;
        const anchorWorldY = point.y / 100 * h;
        const start = connectorStart(card, anchorWorldX, anchorWorldY);

        endpoints.push({ card, line, start, point });
        if (anchor.dataset.located === "1" || anchor.dataset.saved === "1") {
          segments.push({ code, a: start, b: { x: anchorWorldX, y: anchorWorldY } });
        }
      });

      const frame = artworkContentBounds(stage);
      const signature = JSON.stringify([frame, segments, boxes]);
      if (routeRoot === root && routeSignature === signature) return true;
      const keepAll = Boolean(requiredRoutes?.size && requiredRoutes.size === segments.length);
      const geometry = { frame, segments, boxes };
      const moving = movingCode && segments.find(segment => segment.code === movingCode);
      const canReuse = moving && routeRoot === root && routeLayout?.solution?.length === segments.length
        && stationaryGeometry(routeLayout, movingCode) === stationaryGeometry(geometry, movingCode);
      const reuse = canReuse ? rerouteMovedOverviewCard(moving, routeLayout.solution, geometry) : null;
      let solution = reuse ?? routeOverviewConnectors(segments, { frame, boxes, partial: !keepAll });
      if (!moving && (solution?.length ?? 0) < segments.length) {
        const expanded = routeOverviewConnectors(segments, {
          frame, boxes, partial: !keepAll, detours: true, budget: 2200,
        });
        if ((expanded?.length ?? 0) > (solution?.length ?? 0)) solution = expanded;
      }
      const routes = new Map((solution || []).map(route => [route.code, route.points]));
      if (requiredRoutes && Array.from(requiredRoutes).some(code => !routes.has(code))) return false;

      routeRoot = root;
      routeSignature = signature;
      routeLayout = { ...geometry, solution };
      routedCodes = new Set(routes.keys());
      endpoints.forEach(({ card, line, start, point }) => {
        card.dataset.pfConnectorAutoSide = start.side;
        line.dataset.pfConnectorSide = start.side;
        line.setAttribute("x1", String(start.x / w * 100));
        line.setAttribute("y1", String(start.y / h * 100));
        line.setAttribute("x2", String(point.x));
        line.setAttribute("y2", String(point.y));
      });
      const paths = new Map(Array.from(root.querySelectorAll(".pf-routed-connector"), node => [node.dataset.unitCode, node]));
      lines.forEach(line => {
        const code = line.dataset.unitCode;
        const route = routes.get(code);
        if (!line.hasAttribute("data-routed-connector")) line.setAttribute("data-routed-connector", "");
        if (!route) return;
        let path = paths.get(code);
        paths.delete(code);
        if (!path) {
          path = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
          path.classList.add("pf-routed-connector");
          path.classList.toggle("pf-linked-active", code === activeCode);
          path.dataset.unitCode = code;
          line.after(path);
        }
        const points = route.map(point => `${point.x / w * 100},${point.y / h * 100}`).join(" ");
        if (path.getAttribute("points") !== points) path.setAttribute("points", points);
      });
      paths.forEach(path => path.remove());
      if (!requiredRoutes && stage.dataset.overviewGroup === ALL_OVERVIEW_GROUP && segments.length === cards.length
        && routes.size < segments.length) {
        window.dispatchEvent(new CustomEvent("pf-overview-arrange-unrouted", { detail: { layer: root } }));
      }
      return true;
    }

    function syncLinkedSelection(preferredCard = null) {
      if (!stage) return;
      const root = activeOverlayRoot();
      if (!root) return;
      const selected = (preferredCard && root.contains(preferredCard) ? preferredCard : null)
        || root.querySelector(".pf-live-sales-callout.pf-card-key,.pf-live-sales-callout.pf-card-selected,.pf-live-sales-callout.pf-focus-card-active");
      activeCode = selected ? codeForCard(selected) : "";
      const code = activeCode;
      stage.classList.toggle("pf-has-linked-selection", Boolean(code));

      const anchors = Array.from(root.querySelectorAll(".pf-live-map-anchor"));
      root.querySelectorAll(".pf-live-sales-callout").forEach((card) => {
        card.classList.toggle("pf-linked-active", Boolean(code) && codeForCard(card) === code);
      });
      root.querySelectorAll(".pf-live-callout-lines :is(line,polyline)").forEach((line) => {
        const lineCode = line.dataset.unitCode || "";
        const anchor = anchors.find((item) => (item.dataset.unitCode || item.textContent?.trim()) === lineCode);
        const resolved = anchor && (anchor.dataset.located === "1" || anchor.dataset.saved === "1");
        const linked = Boolean(code) && lineCode === code;
        line.classList.toggle("pf-linked-active", linked);
        line.style.opacity = resolved ? "1" : "0";
      });
      anchors.forEach((anchor) => {
        const anchorCode = anchor.dataset.unitCode || anchor.textContent?.trim() || "";
        const resolved = anchor.dataset.located === "1" || anchor.dataset.saved === "1";
        anchor.classList.toggle("pf-linked-active", resolved && Boolean(code) && anchorCode === code);
      });
    }

    function clearCardSelection() {
      if (!syncStage()) return;
      activeCode = "";
      overviewCards().forEach((card) => card.classList.remove("pf-card-selected", "pf-card-key"));
      syncLinkedSelection();
      emitSelectionChanged();
    }

    function selectUnitByCode(code) {
      if (!code || !syncStage()) return false;
      const card = overviewCards().find((item) => codeForCard(item) === code);
      if (!card) return false;
      overviewCards().forEach((item) => item.classList.remove("pf-card-selected", "pf-card-key"));
      card.classList.add("pf-card-selected");
      activeCode = code;
      syncLinkedSelection(card);
      emitSelectionChanged();
      return true;
    }

    function persistCard(card) {
      const code = codeForCard(card);
      if (!code) return;
      const layout = readCardLayout(stage);
      layout[code] = {
        ...(layout[code] || {}),
        left: +card.offsetLeft.toFixed(2),
        top: +card.offsetTop.toFixed(2),
      };
      delete layout[code].width;
      delete layout[code].height;
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
    }

    function onCardPointerDown(event) {
      if (event.button !== 0) return;
      if (!syncStage()) return;
      if ((stage.dataset.overviewTool || "select") !== "select") return;
      const card = event.target?.closest?.(".pf-live-sales-callout,.pf-sales-callout");
      if (!card || !stage.contains(card)) {
        if (stage.contains(event.target)) clearCardSelection();
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      const selectionMode = updateCardSelection(card, event);
      activeCode = codeForCard(card);
      syncLinkedSelection(card.classList.contains("pf-card-selected") ? card : null);
      if (selectionMode === "selection-only") return;

      positionConnectorsWorld();
      drag = {
        card,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: card.offsetLeft,
        startTop: card.offsetTop,
        before: snapshotCards(),
        requiredRoutes: routedCodes,
        blocked: false,
      };
    }

    function onCardPointerMove(event) {
      if (!drag?.card.isConnected || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      drag.point = { x: event.clientX, y: event.clientY };
      if (!dragFrame) dragFrame = requestAnimationFrame(flushCardDrag);
    }

    function flushCardDrag() {
      dragFrame = 0;
      if (!drag?.card.isConnected || !drag.point) return;
      const point = drag.point;
      drag.point = null;
      const scale = Math.max(0.0001, Number(lastCamera.scale) || 1);
      const left = drag.startLeft + (point.x - drag.startX) / scale;
      const top = drag.startTop + (point.y - drag.startY) / scale;
      const { card } = drag;
      const previous = { left: card.style.left, top: card.style.top, right: card.style.right };
      card.style.left = `${left}px`;
      card.style.top = `${top}px`;
      card.style.right = "auto";
      if (!positionConnectorsWorld(drag.requiredRoutes, codeForCard(card))) {
        Object.assign(card.style, previous);
        if (!drag.blocked) {
          drag.blocked = true;
          window.dispatchEvent(new Event("pf-overview-card-drag-blocked"));
        }
        return;
      }
      drag.requiredRoutes = routedCodes;
    }

    function finishCardDrag(event) {
      if (!drag || (event?.pointerId != null && event.pointerId !== drag.pointerId)) return;
      cancelAnimationFrame(dragFrame);
      flushCardDrag();
      const currentDrag = drag;
      const card = currentDrag.card;
      drag = null;
      if (!card.isConnected) return;
      const moved = Math.abs(card.offsetLeft - currentDrag.startLeft) >= 0.01
        || Math.abs(card.offsetTop - currentDrag.startTop) >= 0.01;
      if (moved) pushCardHistory(currentDrag.before);
      persistCard(card);
      positionConnectorsWorld();
      syncLinkedSelection(card);
      lastStableSnapshot = snapshotCards();
      window.dispatchEvent(new CustomEvent("pf-overview-card-position-changed", {
        detail: { code: codeForCard(card), left: card.offsetLeft, top: card.offsetTop },
      }));
    }

    function onHistoryControl(event) {
      const button = event.target?.closest?.('.pf-editor-tools [data-action="undo"],.pf-editor-tools [data-action="redo"]');
      if (!button) return;
      const action = button.dataset.action;
      const handled = action === "undo" ? undoCardLayout() : redoCardLayout();
      if (!handled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function onHistoryKey(event) {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
      if (event.key === "Escape") {
        clearCardSelection();
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = String(event.key || "").toLowerCase();
      let handled = false;
      if (key === "z") handled = event.shiftKey ? redoCardLayout() : undoCardLayout();
      else if (key === "y") handled = redoCardLayout();
      if (!handled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function onCamera(event) {
      const detail = event.detail || {};
      lastCamera = {
        scale: Number(detail.scale) || 1,
        tx: Number(detail.tx) || 0,
        ty: Number(detail.ty) || 0,
      };
      if (!syncStage()) return;
      normalizeOverlayOwnership();
      positionConnectorsWorld();
      syncLinkedSelection();
    }

    function syncGeometryNow() {
      if (!syncStage()) return;
      normalizeOverlayOwnership();
      positionConnectorsWorld();
      syncLinkedSelection();
    }

    function onLayoutChanged() {
      window.requestAnimationFrame(syncGeometryNow);
    }

    function hydrateEntryGeometry() {
      syncGeometryNow();
      window.requestAnimationFrame(() => {
        syncGeometryNow();
        window.requestAnimationFrame(syncGeometryNow);
      });
      [120, 360].forEach((delay) => {
        const timer = window.setTimeout(() => {
          hydrationTimers.delete(timer);
          syncGeometryNow();
        }, delay);
        hydrationTimers.add(timer);
      });
    }
    function onAutoArranged() {
      window.requestAnimationFrame(() => {
        if (!syncStage()) return;
        const current = snapshotCards();
        if (lastStableSnapshot && !snapshotsEqual(lastStableSnapshot, current)) {
          pushCardHistory(lastStableSnapshot);
        }
        lastStableSnapshot = current;
        normalizeOverlayOwnership();
        positionConnectorsWorld();
        syncLinkedSelection();
      });
    }

    function onSelectUnitRequest(event) {
      const code = String(event.detail?.code || "");
      if (!selectUnitByCode(code)) return;
      window.requestAnimationFrame(() => syncLinkedSelection());
    }

    function onPointerUpSelection(event) {
      const card = event.target?.closest?.(".pf-live-sales-callout,.pf-sales-callout");
      if (card && stage?.contains(card)) {
        activeCode = codeForCard(card);
        window.requestAnimationFrame(() => syncLinkedSelection(card));
      }
    }

    function onGroupChanged() {
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      activeCode = "";
      drag = null;
      cardHistory = [];
      cardFuture = [];
      lastStableSnapshot = null;
      overviewCards().forEach((card) => card.classList.remove("pf-card-selected", "pf-card-key"));
      emitSelectionChanged();
      window.requestAnimationFrame(() => {
        if (!syncStage()) return;
        lastStableSnapshot = snapshotCards();
      });
    }

    syncStage();
    normalizeOverlayOwnership();
    positionConnectorsWorld();
    syncLinkedSelection();
    lastStableSnapshot = snapshotCards();
    document.addEventListener("pointerdown", onCardPointerDown, true);
    document.addEventListener("pointerup", onPointerUpSelection, true);
    document.addEventListener("click", onHistoryControl, true);
    window.addEventListener("keydown", onHistoryKey, true);
    window.addEventListener("pointermove", onCardPointerMove, true);
    window.addEventListener("pointerup", finishCardDrag, true);
    window.addEventListener("pointercancel", finishCardDrag, true);
    window.addEventListener("pf-overview-camera", onCamera);
    window.addEventListener("pf-overview-auto-arranged", onAutoArranged);
    window.addEventListener("pf-overview-card-size-changed", onLayoutChanged);
    window.addEventListener("pf-overview-anchor-changed", onLayoutChanged);
    window.addEventListener("pf-overview-live-units-ready", hydrateEntryGeometry);
    window.addEventListener("pf-overview-group-changed", onGroupChanged);
    window.addEventListener("pf-overview-select-unit-request", onSelectUnitRequest);
    window.addEventListener("pf-overview-connector-geometry-request", onLayoutChanged);

    return () => {
      cancelAnimationFrame(dragFrame);
      drag = null;
      hydrationTimers.forEach((timer) => window.clearTimeout(timer));
      hydrationTimers.clear();
      document.removeEventListener("pointerdown", onCardPointerDown, true);
      document.removeEventListener("pointerup", onPointerUpSelection, true);
      document.removeEventListener("click", onHistoryControl, true);
      window.removeEventListener("keydown", onHistoryKey, true);
      window.removeEventListener("pointermove", onCardPointerMove, true);
      window.removeEventListener("pointerup", finishCardDrag, true);
      window.removeEventListener("pointercancel", finishCardDrag, true);
      window.removeEventListener("pf-overview-camera", onCamera);
      window.removeEventListener("pf-overview-auto-arranged", onAutoArranged);
      window.removeEventListener("pf-overview-card-size-changed", onLayoutChanged);
      window.removeEventListener("pf-overview-anchor-changed", onLayoutChanged);
      window.removeEventListener("pf-overview-live-units-ready", hydrateEntryGeometry);
      window.removeEventListener("pf-overview-group-changed", onGroupChanged);
      window.removeEventListener("pf-overview-select-unit-request", onSelectUnitRequest);
      window.removeEventListener("pf-overview-connector-geometry-request", onLayoutChanged);
    };
  }, []);

  return null;
}
