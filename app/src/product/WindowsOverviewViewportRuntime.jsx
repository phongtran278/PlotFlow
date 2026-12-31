import { connectorEditorAvailable, embeddedFeatureDefaults, readFeatureFlags } from "./featureFlags.js";
import { completeConnectorRoutes, connectorIssues, createConnectorEditor } from "./overviewConnectorEditor.js";
import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey, overviewDiagonalLimit } from "./overviewHandoverGroups.js";
import { overviewConnectorObstacles, overviewProtectedMapAreas, overviewRightLabelBoxes } from "./overviewProtectedMapAreas.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { DENSE_GRID_CLEARANCE, routeDenseOverviewGrid, alternateOverviewConnector, connectorStartPoint, rerouteMovedOverviewCard, routeOverviewConnectors, routeOverviewPerimeter } from "./overviewConnectorGeometry.js";
import { PERIMETER_LAYOUT, MIXED_PERIMETER_LAYOUT, DENSE_GRID_LAYOUT, overviewPerimeterObstacles } from "./overviewPerimeterLayout.js";
import { LOT_NUMBER_LAYOUT, numberOverviewLots, overviewLotSvg, placeOverviewLotNumbers, renderOverviewLotMarkers } from "./overviewLotNumbers.js";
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
    let hoveredCode = "";
    let lastCamera = { scale: 1, tx: 0, ty: 0 };
    let cardHistory = [];
    let cardFuture = [];
    let lastStableSnapshot = null;
    let routeRoot = null;
    let routeSignature = "";
    let routeLayout = null;
    const hydrationTimers = new Set();
    let featureFlags = embeddedFeatureDefaults();
    let disposed = false;
    const connectorEditor = createConnectorEditor({
      onUpdate(preferences) {
        if (!syncStage()) return;
        localStorage.setItem(`${overviewCardLayoutKey(stage)}:connector-routes`, JSON.stringify(preferences));
        routeSignature = "";
        positionConnectorsWorld();
      },
      onFocus: selectUnitByCode,
    });

    readFeatureFlags().then(flags => {
      if (disposed || flags.connectorEditor === featureFlags.connectorEditor) return;
      featureFlags = flags;
      routeSignature = "";
      syncGeometryNow();
    });

    function syncStage() {
      stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts") || null;
      if (!stage) connectorEditor.hide();
      return stage;
    }

    function activeOverlayRoot() {
      if (!stage) return null;
      const layer = stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)");
      if (layer) return layer.dataset.overviewGroup === stage.dataset.overviewGroup ? layer : null;
      return stage.querySelector(".pf-callouts-leaving") ? null : stage;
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
      if(stage)stage.dataset.pfHistoryOwner="card";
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
      connectorEditor.followCard(codeForCard(key || (selected.length === 1 ? selected[0] : null)));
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

    function readRoutePreferences() {
      try { return JSON.parse(localStorage.getItem(`${overviewCardLayoutKey(stage)}:connector-routes`)) || {}; }
      catch { return {}; }
    }

    function syncNumberedFocus(root) {
      const code = hoveredCode || activeCode;
      root.querySelectorAll(".pf-numbered-lot,.pf-numbered-focus-line").forEach(node => {
        node.classList.toggle("pf-numbered-active", Boolean(code) && node.dataset.unitCode === code);
      });
    }

    function renderNumberedOverview(root, cards, segments, boxes, frame, pdf, savedLayout) {
      root.querySelector(".pf-numbered-overlay")?.remove();
      const svg = overviewLotSvg("svg", { class: "pf-numbered-overlay",
        viewBox: `0 0 ${stage.clientWidth} ${stage.clientHeight}`, "aria-hidden": "true" });
      const lots = numberOverviewLots(segments, savedLayout);
      const protectedAreas = overviewProtectedMapAreas(stage.dataset.overviewProjectId, pdf)
        .map(area => ({ ...area, x: pdf.x + area.x, y: pdf.y + area.y }));
      const markers = placeOverviewLotNumbers(lots, frame, [...boxes, ...protectedAreas]);
      const labels = new Map(markers.map(marker => [marker.code, marker.label]));
      for (const { code, a, b } of lots) {
        svg.append(overviewLotSvg("line", { class: "pf-numbered-focus-line", "data-unit-code": code,
          x1: a.x, y1: a.y, x2: b.x, y2: b.y }));
      }
      renderOverviewLotMarkers(svg, markers);
      root.prepend(svg);
      for (const card of cards) {
        const code = codeForCard(card);
        const title = card.querySelector(".pf-sell-card-code");
        if (!title) continue;
        const label = labels.get(code);
        let badge = title.querySelector(".pf-card-lot-number");
        if (!label) { badge?.remove(); continue; }
        if (!badge) {
          badge = document.createElement("span");
          badge.className = "pf-card-lot-number";
          title.prepend(badge);
        }
        badge.textContent = label;
      }
      syncNumberedFocus(root);
    }

    function onNumberedCardHover(event) {
      const card = event.target.closest?.(".pf-live-sales-callout");
      if (!card?.closest("[data-numbered-lots]") || (event.relatedTarget instanceof Node && card.contains(event.relatedTarget))) return;
      hoveredCode = event.type === "pointerover" ? codeForCard(card) : "";
      syncNumberedFocus(card.closest(".pf-live-overview-callouts"));
    }

    function positionConnectorsWorld(movingCode = "") {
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
      const preferences = readRoutePreferences();
      const savedLayout = readCardLayout(stage);
      const orthogonal = cards.length > 0 && cards.every(card => savedLayout[codeForCard(card)]?.connectorLayout === "orthogonal");
      const perimeter = savedLayout && cards.length > 0
        && cards.every(card => savedLayout[codeForCard(card)]?.connectorLayout === PERIMETER_LAYOUT);
      const mixedPerimeter = cards.length > 0 && cards.every(card => savedLayout[codeForCard(card)]?.connectorLayout === MIXED_PERIMETER_LAYOUT);
      const denseGrid = cards.length > 0 && cards.every(card => savedLayout[codeForCard(card)]?.connectorLayout === DENSE_GRID_LAYOUT);
      const numbered = Boolean(savedLayout && cards.some(card => savedLayout[codeForCard(card)]?.connectorLayout === LOT_NUMBER_LAYOUT));
      const signature = JSON.stringify([frame, segments, boxes, preferences, perimeter, mixedPerimeter, denseGrid, numbered, orthogonal,
        numbered && cards.map(card => savedLayout[codeForCard(card)]?.lotNumber)]);
      if (routeRoot === root && routeSignature === signature) { connectorEditor.refresh(); return; }
      const diagonalLimit = overviewDiagonalLimit(stage);
      const { pfPdfX, pfPdfY, pfPdfWidth, pfPdfHeight } = stage.dataset;
      const pdf = { x: Number(pfPdfX), y: Number(pfPdfY), width: Number(pfPdfWidth), height: Number(pfPdfHeight) };
      root.toggleAttribute("data-numbered-lots", numbered);
      if (numbered) {
        connectorEditor.hide();
        root.querySelectorAll(".pf-routed-connector").forEach(node => node.remove());
        lines.forEach(line => line.setAttribute("data-routed-connector", ""));
        routeRoot = root;
        routeSignature = signature;
        routeLayout = null;
        delete stage.dataset.pfManualConnectorConflicts;
        renderNumberedOverview(root, cards, segments, boxes, frame, pdf, savedLayout);
        return;
      }
      root.querySelectorAll(".pf-numbered-overlay,.pf-card-lot-number").forEach(node => node.remove());
      const avoid = diagonalLimit ? overviewRightLabelBoxes(pdf) : [];
      const dense = segments.length === boxes.length && boxes.length >= 12;
      const strictAvoid = dense || orthogonal || mixedPerimeter || denseGrid ? overviewConnectorObstacles(stage.dataset.overviewProjectId, pdf) : [];
      const routing = { frame, boxes, diagonalLimit: orthogonal ? 0 : mixedPerimeter ? segments.length : diagonalLimit, avoid: orthogonal || mixedPerimeter ? strictAvoid : avoid };
      const geometry = { ...routing, segments };
      const moving = movingCode && segments.find(segment => segment.code === movingCode);
      const canReuse = moving && routeRoot === root && routeLayout?.solution?.length === segments.length
        && stationaryGeometry(routeLayout, movingCode) === stationaryGeometry(geometry, movingCode);
      const reuse = canReuse && !mixedPerimeter ? rerouteMovedOverviewCard(moving, routeLayout.solution, { ...geometry, boxes: [...boxes, ...avoid] }) : null;
      const aroundMap = perimeter && !moving && segments.length === boxes.length
        ? routeOverviewPerimeter(segments, { boxes, frame, avoid: overviewPerimeterObstacles(pdf) })
        : null;
      const mixedRoutes = mixedPerimeter && segments.length === boxes.length
        ? routeOverviewPerimeter(segments, { boxes, frame, avoid: strictAvoid, maxObstacleHits: 0 }) : null;
      const gridRoutes = denseGrid && !moving && segments.length === boxes.length
        ? routeDenseOverviewGrid(segments, { boxes, frame, avoid: strictAvoid }) : null;
      const spaced = !mixedPerimeter && !denseGrid && (dense || orthogonal) && !moving && !segments.some(({ code }) => preferences[code] && preferences[code].mode !== "manual")
        ? routeOverviewConnectors(segments, { frame, boxes, strict: true, adaptive: true, clearance: 4, avoid: strictAvoid }) : null;
      let solution = gridRoutes ?? mixedRoutes ?? spaced ?? aroundMap ?? reuse ?? (mixedPerimeter
        ? routeOverviewConnectors(segments, { frame, boxes, strict: true, adaptive: true, clearance: 4, avoid: strictAvoid })
        : routeOverviewConnectors(segments, { ...routing, partial: true }));
      if (!mixedPerimeter && !drag && (solution?.length ?? 0) < segments.length) {
        const expanded = routeOverviewConnectors(segments, {
          ...routing, partial: true, detours: true, budget: 2200,
        });
        if ((expanded?.length ?? 0) > (solution?.length ?? 0)) solution = expanded;
      }
      if (solution && Object.keys(preferences).length) {
        solution = [...solution];
        for (const [index, route] of solution.entries()) {
          const preference = preferences[route.code];
          if (!preference || preference.mode === "manual") continue;
          const segment = segments.find(segment => segment.code === route.code);
          const alternate = alternateOverviewConnector(segment, solution, { ...geometry, boxes: [...boxes, ...(mixedPerimeter ? strictAvoid : avoid)] }, preference.mode, preference.variant);
          if (alternate) solution[index] = alternate;
        }
      }
      const complete = completeConnectorRoutes(segments, solution, preferences, frame, boxes);
      const issues = connectorIssues(complete, boxes, orthogonal || mixedPerimeter || denseGrid ? strictAvoid : avoid,
        denseGrid ? DENSE_GRID_CLEARANCE : undefined);
      const routes = new Map(complete.map(route => [route.code, route.points]));

      routeRoot = root;
      routeSignature = signature;
      routeLayout = { ...geometry, boxes: mixedPerimeter ? [...boxes, ...strictAvoid] : boxes, solution };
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
        if (issues.get(code)?.length) {
          path.setAttribute("stroke-dasharray", "5 3");
          path.dataset.connectorConflict = "1";
        } else {
          path.removeAttribute("stroke-dasharray");
          delete path.dataset.connectorConflict;
        }
      });
      paths.forEach(path => path.remove());
      if (drag) return;
      const svg = lines[0]?.parentElement;
      if (svg && svg instanceof SVGElement && connectorEditorAvailable(featureFlags, preferences)) {
        connectorEditor.sync({ key: overviewCardLayoutKey(stage) + ":" + stage.dataset.overviewGroup,
          svg, frame, boxes, routes: complete, issues, preferences, activeCode, w, h });
      } else connectorEditor.hide();
      const missing = [...issues].filter(([, list]) => list.length).map(([code]) => code).join(", ");
      if (stage.dataset.pfManualConnectorConflicts !== missing) stage.dataset.pfManualConnectorConflicts = missing;
    }

    function onConnectorRouteChoice(event) {
      const { code, mode, status } = event.detail || {};
      if (!syncStage()) return;
      positionConnectorsWorld();
      const segment = routeLayout?.segments.find(item => item.code === code);
      if (!segment || !routeLayout.solution) { status?.(false); return; }
      const preferences = readRoutePreferences();
      if (preferences[code]?.locked) { status?.(false); return; }
      const variant = mode === "elbow" && preferences[code]?.mode === mode ? preferences[code].variant + 1 : 0;
      if (mode !== "auto" && !alternateOverviewConnector(segment, routeLayout.solution, routeLayout, mode, variant)) {
        status?.(false);
        return;
      }
      if (mode === "auto") delete preferences[code];
      else preferences[code] = { mode, variant };
      localStorage.setItem(`${overviewCardLayoutKey(stage)}:connector-routes`, JSON.stringify(preferences));
      positionConnectorsWorld();
      status?.(true);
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

      syncNumberedFocus(root);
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
      overviewCards().forEach((card) => card.classList.remove("pf-card-selected", "pf-card-key", "pf-focus-card-active"));
      stage.querySelectorAll("[data-pf-connector-selected]").forEach(node => delete node.dataset.pfConnectorSelected);
      syncLinkedSelection();
      emitSelectionChanged();
      window.dispatchEvent(new Event("pf-overview-selection-cleared"));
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

    function persistCards(cards) {
      const layout = readCardLayout(stage);
      for (const card of cards) {
        const code = codeForCard(card);
        layout[code] = { ...(layout[code] || {}), left: card.offsetLeft, top: card.offsetTop, manuallyPlaced: true };
        delete layout[code].width;
        delete layout[code].height;
      }
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
    }

    function onCardPointerDown(event) {
      if (event.button !== 0 || !syncStage()) return;
      // Drawing owns map pointer events, including the empty space around a lot.
      // Do not clear the active lot before the drawing runtime receives pointerdown.
      if (stage.classList.contains("pf-pen-active") && stage.contains(event.target)) return;
      const card = event.target?.closest?.(".pf-live-sales-callout,.pf-sales-callout");
      if (!card || !stage.contains(card)) {
        if (!event.target.closest?.(".pf-overview-control-rail,.pf-overview-header-actions,.pf-arrange-preview-overlay,[role='dialog'],.pf-overview-guide-line,.pf-live-map-anchor,.pf-pen-screen-anchor-layer,.pf-pen-shape,.pf-connector-editor,.pf-connector-editor-overlay")) clearCardSelection();
        return;
      }
      if ((stage.dataset.overviewTool || "select") !== "select") return;
      event.preventDefault();
      event.stopPropagation();
      const selectionMode = updateCardSelection(card, event);
      syncLinkedSelection(card.classList.contains("pf-card-selected") ? card : null);
      if (selectionMode === "selection-only" || selectedCards().some(node => readRoutePreferences()[codeForCard(node)]?.locked)) return;

      positionConnectorsWorld();
      drag = {
        card,
        entries: selectedCards().map(node => ({ node, left: node.offsetLeft, top: node.offsetTop })),
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        before: snapshotCards(),
        moved: false,
      };
    }

    function onCardPointerMove(event) {
      if (!drag?.card.isConnected || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
      drag.point = { x: event.clientX, y: event.clientY };
      if (!dragFrame) dragFrame = requestAnimationFrame(flushCardDrag);
    }

    function moveDragEntries(entries, dx, dy, fromCurrent = false) {
      const frame = artworkContentBounds(stage);
      const positions = entries.map(({ node, left, top }) => ({
        node, x: fromCurrent ? node.offsetLeft : left, y: fromCurrent ? node.offsetTop : top,
        w: node.offsetWidth * objectScale(node), h: node.offsetHeight * objectScale(node),
      }));
      const minX = Math.ceil(frame.x) - Math.min(...positions.map(({ x }) => x));
      const maxX = Math.floor(frame.x + frame.width - Math.max(...positions.map(({ x, w }) => x + w)));
      const minY = Math.ceil(frame.y) - Math.min(...positions.map(({ y }) => y));
      const maxY = Math.floor(frame.y + frame.height - Math.max(...positions.map(({ y, h }) => y + h)));
      if (minX > maxX || minY > maxY) return false;
      const xDelta = Math.min(maxX, Math.max(minX, Math.round(dx)));
      const yDelta = Math.min(maxY, Math.max(minY, Math.round(dy)));
      if (positions.every(({ node, x, y }) => node.offsetLeft === x + xDelta && node.offsetTop === y + yDelta)) return false;
      for (const { node, x, y } of positions) {
        node.style.left = `${x + xDelta}px`;
        node.style.top = `${y + yDelta}px`;
        node.style.right = "auto";
      }
      positionConnectorsWorld(entries.length === 1 ? codeForCard(entries[0].node) : "");
      return true;
    }

    function flushCardDrag() {
      dragFrame = 0;
      if (!drag?.card.isConnected || !drag.point) return;
      const point = drag.point;
      drag.point = null;
      const scale = Math.max(0.0001, Number(lastCamera.scale) || 1);
      if (moveDragEntries(drag.entries, (point.x - drag.startX) / scale, (point.y - drag.startY) / scale)) drag.moved = true;
    }

    function finishCardDrag(event) {
      if (!drag || (event?.pointerId != null && event.pointerId !== drag.pointerId)) return;
      cancelAnimationFrame(dragFrame);
      flushCardDrag();
      const { card, before, entries, moved } = drag;
      if (moved && card.isConnected) {
        const snap = { card, dx: 0, dy: 0 };
        window.dispatchEvent(new CustomEvent("pf-overview-card-snap-request", { detail: snap }));
        if (snap.dx || snap.dy) moveDragEntries(entries, snap.dx, snap.dy, true);
        pushCardHistory(before);
        persistCards(entries.map(({ node }) => node));
        lastStableSnapshot = snapshotCards();
        window.dispatchEvent(new CustomEvent("pf-overview-card-position-changed", {
          detail: { code: codeForCard(card), left: card.offsetLeft, top: card.offsetTop },
        }));
      }
      drag = null;
      if (moved) {
        routeSignature = "";
        positionConnectorsWorld();
      }
    }

    function onHistoryControl(event) {
      const button = event.target?.closest?.('.pf-editor-tools [data-action="undo"],.pf-editor-tools [data-action="redo"]');
      if (!button) return;
      const action = button.dataset.action;
      const handled = !window.dispatchEvent(new CustomEvent("pf-overview-highlight-history",{cancelable:true,detail:{direction:action}})) || (action === "undo" ? undoCardLayout() : redoCardLayout());
      if (!handled) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }

    function onHistoryKey(event) {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement || target?.closest?.('[contenteditable="true"],[contenteditable=""],[role="textbox"],[role="dialog"]')) return;
      if (event.key === "Escape") {
        clearCardSelection();
        return;
      }
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      const key = String(event.key || "").toLowerCase();
      let handled = false;
      if (key === "z" || key === "y") {
        const direction=key==="y"||event.shiftKey?"redo":"undo";
        handled=!window.dispatchEvent(new CustomEvent("pf-overview-highlight-history",{cancelable:true,detail:{direction}})) || (direction==="undo"?undoCardLayout():redoCardLayout());
      }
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

    function onGroupChanged() {
      connectorEditor.hide();
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      activeCode = "";
      drag = null;
      if (stage) stage.dataset.pfManualConnectorConflicts = "";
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
    window.addEventListener("pf-overview-clear-selection-request", clearCardSelection);
    window.addEventListener("pf-overview-connector-geometry-request", onLayoutChanged);
    window.addEventListener("pf-overview-connector-route-choice", onConnectorRouteChoice);
    document.addEventListener("pointerover", onNumberedCardHover);
    document.addEventListener("pointerout", onNumberedCardHover);

    return () => {
      disposed = true;
      connectorEditor.destroy();
      cancelAnimationFrame(dragFrame);
      drag = null;
      hydrationTimers.forEach((timer) => window.clearTimeout(timer));
      hydrationTimers.clear();
      document.removeEventListener("pointerdown", onCardPointerDown, true);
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
      window.removeEventListener("pf-overview-clear-selection-request", clearCardSelection);
      window.removeEventListener("pf-overview-connector-geometry-request", onLayoutChanged);
      window.removeEventListener("pf-overview-connector-route-choice", onConnectorRouteChoice);
      document.removeEventListener("pointerover", onNumberedCardHover);
      document.removeEventListener("pointerout", onNumberedCardHover);
    };
  }, []);

  return null;
}


