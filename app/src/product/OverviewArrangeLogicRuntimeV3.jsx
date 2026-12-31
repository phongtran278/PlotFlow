import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey, overviewDiagonalLimit, overviewGroupStyleKey } from "./overviewHandoverGroups.js";
import { applyOverviewCardCorners } from "./overviewCardCorners.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { PERIMETER_LAYOUT, MIXED_PERIMETER_LAYOUT, DENSE_GRID_LAYOUT } from "./overviewPerimeterLayout.js";
import { LOT_NUMBER_LAYOUT, renderOverviewLotMarkers } from "./overviewLotNumbers.js";
import { useEffect } from "react";
import { localizeRuntime, t } from "../i18n/language.js";
import { readArtworkCoverage } from "./overviewArtworkCoverage.js";
import "./OverviewArrangeModesRuntime.css";
import { CENTER_PAD_PX, MODES, clamp, createOverviewArrangeSolver } from "./overviewArrangeSolver.js";

import { completeConnectorRoutes, connectorIssues } from "./overviewConnectorEditor.js";
import { DENSE_GRID_CLEARANCE } from "./overviewConnectorGeometry.js";
import { overviewConnectorObstacles } from "./overviewProtectedMapAreas.js";

const ARRANGE_UI_KEY = "plotflow-overview-arrange-preview-v1";
function readJson(key, fallback = {}) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value && typeof value === "object" ? value : fallback;
  } catch {
    return fallback;
  }
}

function codeFor(card) {
  return card?.dataset?.unitCode
    || card?.querySelector(".pf-sell-card-code")?.textContent?.trim()
    || "";
}

function scaleFor(card) {
  const value = Number(card?.dataset?.pfObjectScale || card?.style?.scale || 1);
  return Number.isFinite(value) ? clamp(value, 0.2, 2.2) : 1;
}

export default function OverviewArrangeLogicRuntimeV3() {
  useEffect(() => {
    let disposed = false;
    let overlay = null;
    let stage = null;
    let canvas = null;
    let items = [];
    let solutions = new Map();
    let selectedMode = "smart";
    let selectedSolution = null;
    let scope = "all";
    let previewLayer = null;
    let drag = null;
    let autoArrangeTimer = 0;
    let solveWorker = null;
    let geometry = null;
    let geometryKey = "";
    let requestedMode = null;
    let pendingMode = null;
    let showingRecommendation = false;
    let rerouteManual = false;
    const attemptedAutoLayouts = new WeakSet();
    const ui = { gap: clamp(readJson(ARRANGE_UI_KEY, {}).gap ?? 14, 0, 120) };

    function currentGroup() {
      return String(stage?.dataset?.overviewGroup || "").trim();
    }

    function syncStage() {
      stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts") || null;
      return stage;
    }

    function activeLayer() {
      if (!stage) return null;
      const group = currentGroup();
      const layers = Array.from(stage.querySelectorAll(".pf-live-overview-callouts:not(.pf-callouts-leaving)"));
      if (!group) return layers[0] || stage.querySelector(".pf-live-overview-callouts");
      return layers.find(node => node.dataset.overviewGroup === group
        && node.dataset.overviewInventory === stage.dataset.overviewInventory) || null;
    }

    function pdfBounds() {
      if (!stage) return null;
      const x = Number(stage.dataset.pfPdfX);
      const y = Number(stage.dataset.pfPdfY);
      const width = Number(stage.dataset.pfPdfWidth);
      const height = Number(stage.dataset.pfPdfHeight);
      if (![x, y, width, height].every(Number.isFinite) || width < 2 || height < 2) return null;
      return { x, y, width, height };
    }

    function safeArea(bounds) {
      const topPx = Math.max(0, artworkContentBounds(stage).y - bounds.y);
      const bottomPx = 0;
      return {
        topPx,
        bottomPx,
        top: topPx / bounds.height,
        bottom: bottomPx / bounds.height,
        heightPx: Math.max(1, bounds.height - topPx - bottomPx),
      };
    }

    function anchorFor(anchor, bounds, stageW, stageH) {
      if (!anchor) return { x: 0.5, y: 0.5, resolved: false };
      const px = Number.parseFloat(anchor.style.left || "50") / 100 * stageW;
      const py = Number.parseFloat(anchor.style.top || "50") / 100 * stageH;
      return {
        x: (px - bounds.x) / bounds.width,
        y: (py - bounds.y) / bounds.height,
        resolved: anchor.dataset.located === "1" || anchor.dataset.saved === "1",
      };
    }

    function captureItems() {
      const bounds = pdfBounds();
      const layer = activeLayer();
      if (!bounds || !layer) return [];
      const stageW = stage.clientWidth || 1;
      const stageH = stage.clientHeight || 1;
      const anchors = new Map(Array.from(layer.querySelectorAll(".pf-live-map-anchor"),
        node => [node.dataset.unitCode || node.textContent?.trim(), node]));
      return Array.from(layer.querySelectorAll(".pf-live-sales-callout"))
        .map(card => {
          const code = codeFor(card);
          return {
            card,
            code,
            rawWidth: card.offsetWidth || 192,
            rawHeight: card.offsetHeight || 132,
            baseScale: scaleFor(card),
            left: card.offsetLeft,
            top: card.offsetTop,
            anchor: anchorFor(anchors.get(code), bounds, stageW, stageH),
          };
        })
        .filter((item) => item.code);
    }

    function captureGeometry(currentItems = items) {
      const bounds = pdfBounds();
      if (!bounds) return null;
      return {
        items: currentItems.map(({ card, ...item }) => item),
        bounds,
        topPx: safeArea(bounds).topPx,
        projectId: stage.dataset.overviewProjectId,
        combined: currentGroup() === ALL_OVERVIEW_GROUP,
        diagonalLimit: overviewDiagonalLimit(stage),
        gapPreference: ui.gap,
        saved: readJson(overviewCardLayoutKey(stage), {}),
        affectedCodes: [...readArtworkCoverage(stage).connectors,
          ...currentItems.filter(item => item.card.classList.contains("pf-card-selected")).map(item => item.code)],
      };
    }

    function stopSolver() {
      solveWorker?.terminate();
      solveWorker = null;
    }

    function requestSolution(mode, onComplete, onError) {
      stopSolver();
      if (!geometry) { onError(); return; }
      let worker;
      try {
        worker = new Worker(new URL("./overviewArrange.worker.js", import.meta.url), { type: "module" });
      } catch {
        onError();
        return;
      }
      solveWorker = worker;
      worker.onmessage = ({ data }) => {
        if (worker !== solveWorker) return;
        stopSolver();
        if (data.error) onError();
        else onComplete(data);
      };
      worker.onerror = () => {
        if (worker !== solveWorker) return;
        stopSolver();
        onError();
      };
      worker.postMessage({ geometry, mode });
    }

    const denseRouting = () => items.length >= 12;

    function modeLabel(mode) {
      if (mode === LOT_NUMBER_LAYOUT) return "Lot numbers";
      if (mode === PERIMETER_LAYOUT || mode === MIXED_PERIMETER_LAYOUT) return "Connector lines";
      return mode === "corners" ? "Lower corners"
        : mode === "smart" ? "Smart L/R"
        : mode === "balanced" ? "Balanced"
          : mode === "compact" ? "Compact"
            : mode === "left" ? "All left" : "All right";
    }

    function statusForMode(mode, result) {
      if (pendingMode === mode) return t("Checking layout…");
      if (!result) return "";
      if (result.solution?.feasible) return t("Available · {{1}}", cardScaleLabel(result.solution));
      return t("Not feasible · {{1}}", t(result.solution?.reason || "No safe geometry found", items.length));
    }

    function cardScaleLabel(solution) {
      const { arrangedScale } = createOverviewArrangeSolver(geometry);
      const scales = items.map(item => Math.round(arrangedScale(item, solution.ratio) * 100));
      const minimum = Math.min(...scales), maximum = Math.max(...scales);
      return t("Card size {{1}}", minimum === maximum ? `${minimum}%` : `${minimum}–${maximum}%`);
    }

    function syncModeButtons() {
      overlay?.querySelectorAll("[data-arrange-mode]").forEach(button => {
        const mode = button.dataset.arrangeMode;
        const status = button.querySelector("[data-arrange-mode-status]");
        const message = statusForMode(mode, solutions.get(mode));
        status.textContent = message;
        status.hidden = !message;
        button.classList.toggle("is-unavailable", solutions.get(mode)?.solution?.feasible === false);
        const active = selectedSolution?.feasible && (mode === "automatic" ? showingRecommendation
          : !showingRecommendation && mode === selectedMode && !selectedSolution.affected);
        button.classList.toggle("active", Boolean(active));
        button.setAttribute("aria-pressed", String(Boolean(active)));
      });
    }

    function announceLayout(message = "") {
      overlay.querySelector("[data-arrange-feedback]").textContent = message;
    }

    function renderEmptyState() {
      if (!canvas) return;
      canvas.removeAttribute("aria-busy");
      const reasons = MODES
        .map((mode) => solutions.get(mode)?.solution?.reason)
        .filter(Boolean);
      const reason = selectedSolution?.reason || reasons[0] || "No safe geometry found";
      canvas.innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:32px;text-align:center;color:#666;font-size:13px;line-height:1.5"><div><strong style="display:block;color:#222;margin-bottom:6px">${t("No safe layout found")}</strong><span data-arrange-reason></span></div></div>`;
      canvas.querySelector("[data-arrange-reason]").textContent = t(reason, items.length);
    }

    function previewManualWires(routes, bounds, boxes) {
      const control = overlay.querySelector("[data-arrange-manual-control]");
      const prefs = readJson(`${overviewCardLayoutKey(stage)}:connector-routes`, {});
      const count = items.filter(item => prefs[item.code]?.mode === "manual").length;
      control.hidden = selectedSolution.routing !== DENSE_GRID_LAYOUT || !count;
      if (control.hidden) return { routes, conflicts: false };
      control.querySelector("input").checked = rerouteManual;
      control.querySelector("span").textContent = t("Recalculate {{1}} manually edited connectors", count);
      if (rerouteManual || !routes || !boxes) return { routes, conflicts: false };

      const safe = safeArea(bounds);
      const frame = { x: 0, y: safe.topPx, width: bounds.width, height: safe.heightPx };
      const actual = completeConnectorRoutes(routes.map(({ code, points }) => ({
        code, a: points[0], b: points.at(-1),
      })), routes, prefs, frame, boxes);
      const avoid = overviewConnectorObstacles(geometry.projectId, { width: bounds.width, height: bounds.height });
      return { routes: actual, conflicts: [...connectorIssues(actual, boxes, avoid, DENSE_GRID_CLEARANCE).values()]
        .some(issues => issues.length > 0) };
    }

    function renderSelected() {
      if (!canvas || !selectedSolution?.feasible) return;
      canvas.removeAttribute("aria-busy");
      const bounds = pdfBounds();
      if (!bounds) return;
      const safe = safeArea(bounds);
      const { sized, sideContractSatisfied, numberedMarkers, connectorRoutes, layoutBoxes } = createOverviewArrangeSolver(geometry);
      canvas.innerHTML = "";
      const reserved = document.createElement("div");
      reserved.className = "pf-arrange-preview-safe-top";
      reserved.style.height = `${safe.top * 100}%`;
      const reservedLabel = document.createElement("span");
      reservedLabel.textContent = t("Reserved banner area");
      reserved.appendChild(reservedLabel);
      canvas.appendChild(reserved);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("pf-arrange-preview-lines");
      svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
      svg.setAttribute("preserveAspectRatio", "none");
      canvas.appendChild(svg);

      const numbered = selectedMode === LOT_NUMBER_LAYOUT;
      const markers = numbered ? selectedSolution.markers ?? numberedMarkers(selectedSolution.layout, selectedSolution.ratio, bounds) : null;
      if (markers) renderOverviewLotMarkers(svg, markers);
      const labels = new Map(markers?.map(marker => [marker.code, marker.label]));
      const routes = numbered ? null
        : selectedSolution.routes ?? connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds, undefined, selectedSolution.routing ?? (selectedMode === MIXED_PERIMETER_LAYOUT ? MIXED_PERIMETER_LAYOUT : selectedMode === PERIMETER_LAYOUT));
      const manual = previewManualWires(routes, bounds, selectedSolution.routing === DENSE_GRID_LAYOUT
        ? layoutBoxes(selectedSolution.layout, selectedSolution.ratio, bounds) : null);
      const routeByCode = new Map((manual.routes || []).map(route => [route.code, route.points]));
      items.forEach((item) => {
        const point = selectedSolution.layout[item.code];
        if (!point) return;
        const size = sized(item, selectedSolution.ratio);
        const anchor = document.createElement("span");
        anchor.className = `pf-arrange-preview-anchor${item.anchor.resolved ? " is-resolved" : ""}`;
        anchor.style.left = `${item.anchor.x * 100}%`;
        anchor.style.top = `${item.anchor.y * 100}%`;
        if (!numbered) canvas.appendChild(anchor);

        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "pf-arrange-preview-chip";
        chip.dataset.code = item.code;
        chip.textContent = labels.has(item.code) ? `${labels.get(item.code)} · ${item.code}` : item.code;
        if (numbered) chip.classList.add("pf-numbered-preview-chip");
        chip.disabled = Boolean(selectedSolution.affected && !selectedSolution.affected.has(item.code));
        chip.style.left = `${point.x * 100}%`;
        chip.style.top = `${point.y * 100}%`;
        chip.style.setProperty("--pf-preview-card-w", `${clamp(size.width / bounds.width * 100, 4, 20)}%`);
        chip.style.setProperty("--pf-preview-card-h", `${clamp(size.height / bounds.height * 100, 3.5, 20)}%`);
        chip.addEventListener("pointerdown", (event) => {
          if (event.button !== 0 || chip.disabled || solveWorker) return;
          event.preventDefault();
          drag = { code: item.code, pointerId: event.pointerId, node: canvas };
          canvas.setPointerCapture?.(event.pointerId);
        });
        canvas.appendChild(chip);

        const route = routeByCode.get(item.code);
        if (route) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
          line.setAttribute("points", route.map(point => `${point.x},${point.y}`).join(" "));
          line.setAttribute("fill", "none");
          line.dataset.unitCode = item.code;
          svg.appendChild(line);
        }
      });

      syncModeButtons();
      const label = overlay.querySelector("[data-arrange-mode-label]");
      label.textContent = selectedSolution.affected ? t("Affected area")
        : showingRecommendation ? t("Recommended · {{1}}", t(modeLabel(selectedMode))) : t(modeLabel(selectedMode));
      const conflicts = numbered ? markers?.length !== items.length : routes?.length !== items.length;
      const sideOk = sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds);
      const hint = overlay.querySelector("[data-arrange-hint]");
      hint.textContent = t(manual.conflicts ? "Manually edited wires cross in this layout. To apply it, recalculate those wires." : numbered ? "Match the number on each card to its lot. Drag a card to adjust the layout."
        : "Auto Arrange keeps cards below the header and checks each connector from card to lot. Preferred gap is reduced automatically when needed. All left/right stay strict.");
      const gapControl = overlay.querySelector(".pf-arrange-gap-control");
      gapControl.hidden = numbered;
      const footer = overlay.querySelector("footer>span");
      const sizeLabel = cardScaleLabel(selectedSolution);
      const gapText = selectedSolution.gap < ui.gap ? t("Auto gap {{1}} px", selectedSolution.gap) : t("{{1}} px gap", selectedSolution.gap);
      if (footer) {
        const coverage = numbered ? t("{{1}}/{{2}} numbered lots", markers?.length || 0, items.length)
          : t("{{1}}/{{2}} preview connectors", routes?.length || 0, items.length);
        footer.textContent = selectedSolution.affected
          ? `${coverage} · ${t("{{1}} cards can move", selectedSolution.affected.size)}`
          : numbered || selectedMode === PERIMETER_LAYOUT ? [coverage, sizeLabel].join(" · ")
          : [coverage, gapText, (selectedMode === "corners" ? t("{{1}} cards in lower corners", selectedSolution.cornerCount) : t(selectedSolution.lanes === 1 ? "{{1}} lane" : "{{1}} lanes", selectedSolution.lanes)), sizeLabel].filter(Boolean).join(" · ");
      }
      const apply = overlay.querySelector("[data-arrange-apply]");
      if (apply) {
        apply.disabled = conflicts || manual.conflicts || !sideOk;
        apply.textContent = t(manual.conflicts ? "Resolve connector conflict" : !sideOk ? "Keep cards on selected side" : conflicts ? (numbered ? "No safe layout found" : "Resolve connector conflict") : "Apply layout");
      }
    }

    function nameForMode(mode) {
      return t(mode === "automatic" ? "Recommended layout" : mode === "affected" ? "Affected area" : modeLabel(mode));
    }

    function finishMode(request, result) {
      pendingMode = null;
      canvas.removeAttribute("aria-busy");
      solutions.set(request, result);
      if (result.solution?.feasible) {
        if (request === "automatic") solutions.set(result.mode, result);
        showingRecommendation = request === "automatic";
        selectedMode = result.mode;
        selectedSolution = structuredClone(result.solution);
        renderSelected();
        if (!overlay.querySelector("[data-arrange-apply]").disabled) {
          announceLayout(t("{{1}} is ready. {{2}}", nameForMode(request), cardScaleLabel(selectedSolution)));
        } else {
          announceLayout(cardScaleLabel(selectedSolution));
        }
        return;
      }

      const reason = t(result.solution?.reason || "No safe geometry found", items.length);
      if (selectedSolution?.feasible) {
        renderSelected();
        announceLayout(t("{{1}} is unavailable. {{2}} The current preview is still available.", nameForMode(request), reason));
      } else {
        showFailure(result.solution);
        announceLayout(t("{{1}} is unavailable. {{2}}", nameForMode(request), reason));
      }
      syncModeButtons();
    }

    function selectMode(mode) {
      if (pendingMode === mode) return;
      requestedMode = mode;
      const cached = solutions.get(mode);
      if (cached) {
        stopSolver();
        finishMode(mode, cached);
        return;
      }
      pendingMode = mode;
      canvas.setAttribute("aria-busy", "true");
      overlay.querySelector("[data-arrange-apply]").disabled = true;
      syncModeButtons();
      announceLayout(t("Checking {{1}}…", nameForMode(mode)));
      requestSolution(mode, result => finishMode(mode, result), () => {
        finishMode(mode, { solution: { feasible: false, reason: "Could not calculate this layout. Select it again to retry." } });
        solutions.delete(mode);
        syncModeButtons();
      });
    }

    function persistScale(ratio) {
      if (!items.length || (selectedMode !== PERIMETER_LAYOUT && selectedMode !== MIXED_PERIMETER_LAYOUT && selectedMode !== LOT_NUMBER_LAYOUT && Math.abs(ratio - 1) < 0.001 && currentGroup() !== ALL_OVERVIEW_GROUP)) return;
      const group = currentGroup();
      const styles = readJson(overviewGroupStyleKey(stage), {});
      const { arrangedScale } = createOverviewArrangeSolver(geometry);
      const finalScale = clamp(arrangedScale(items[0], ratio), 0.2, 2.2);
      styles[group] = { ...(styles[group] || {}), scale: Math.round(finalScale * 100) };
      localStorage.setItem(overviewGroupStyleKey(stage), JSON.stringify(styles));
      items.forEach((item) => {
        const scale = clamp(arrangedScale(item, ratio), 0.2, 2.2);
        item.card.dataset.pfObjectScale = String(scale);
        item.card.style.transformOrigin = "0 0";
        item.card.style.scale = String(scale);
        applyOverviewCardCorners(item.card, styles[group]);
      });
    }

    function applySelected() {
      if (!selectedSolution?.feasible || (overlay && activeLayer() !== previewLayer)
        || overlay?.querySelector("[data-arrange-apply]").disabled) return;
      const currentItems = captureItems();
      const freshGeometry = captureGeometry(currentItems);
      if (JSON.stringify(freshGeometry) !== geometryKey) {
        if (overlay) {
          items = currentItems;
          updatePreview(requestedMode);
          announceLayout(t("The map changed. The layout is being recalculated."));
        }
        return;
      }
      items = currentItems;
      const preferences = readJson(`${overviewCardLayoutKey(stage)}:connector-routes`, {});
      if (items.some(item => preferences[item.code]?.locked)) {
        if (overlay) announceLayout(t("Unlock the connectors before applying Auto Arrange."));
        return;
      }
      const bounds = pdfBounds();
      if (!bounds) return;
      const { sized, sideContractSatisfied, numberedMarkers, connectorRoutes } = createOverviewArrangeSolver(geometry);
      if (!sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds)) {
        if (overlay) announceLayout(t("Keep cards on selected side"));
        return;
      }
      const numbered = selectedMode === LOT_NUMBER_LAYOUT;
      const markers = numbered ? selectedSolution.markers ?? numberedMarkers(selectedSolution.layout, selectedSolution.ratio, bounds) : null;
      const routes = numbered ? null
        : selectedSolution.routes ?? connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds, undefined, selectedSolution.routing ?? (selectedMode === MIXED_PERIMETER_LAYOUT ? MIXED_PERIMETER_LAYOUT : selectedMode === PERIMETER_LAYOUT));
      if (numbered ? markers?.length !== items.length : routes?.length !== items.length) {
        if (overlay) announceLayout(t(numbered ? "No safe layout found" : "Resolve connector conflict"));
        return;
      }
      const numbers = new Map(markers?.map(marker => [marker.code, marker.number]));
      const safe = safeArea(bounds);
      if (selectedSolution.ratio !== null) persistScale(selectedSolution.ratio);
      const layout = readJson(overviewCardLayoutKey(stage), {});
      items.forEach((item) => {
        const point = selectedSolution.layout[item.code];
        if (!point || (selectedSolution.affected && !selectedSolution.affected.has(item.code))) return;
        const size = sized(item, selectedSolution.ratio);
        const minTop = bounds.y + safe.topPx;
        const maxTop = bounds.y + bounds.height - safe.bottomPx - size.height;
        const left = clamp(bounds.x + point.x * bounds.width - size.width / 2, bounds.x, bounds.x + bounds.width - size.width);
        const top = clamp(bounds.y + point.y * bounds.height - size.height / 2, minTop, Math.max(minTop, maxTop));
        item.card.style.left = `${left}px`;
        item.card.style.right = "auto";
        item.card.style.top = `${top}px`;
        item.card.dataset.pfAutoSide = selectedMode === "left" ? "left" : selectedMode === "right" ? "right" : point.x < 0.5 ? "left" : "right";
        layout[item.code] = { ...(layout[item.code] || {}), left, top };
        delete layout[item.code].manuallyPlaced;
        if (numbered) {
          layout[item.code].connectorLayout = LOT_NUMBER_LAYOUT;
          layout[item.code].lotNumber = numbers.get(item.code);
        } else if (!selectedSolution.affected) {
          if (selectedSolution.routing) layout[item.code].connectorLayout = selectedSolution.routing;
          else if (selectedMode === PERIMETER_LAYOUT || selectedMode === MIXED_PERIMETER_LAYOUT) layout[item.code].connectorLayout = selectedMode;
          else layout[item.code].connectorLayout = "orthogonal";
        }
        delete layout[item.code].width;
        delete layout[item.code].height;
      });
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
      if (!numbered && !selectedSolution.affected) {
        const key = `${overviewCardLayoutKey(stage)}:connector-routes`;
        items.forEach(item => {
          if (preferences[item.code]?.mode !== "manual" || (selectedSolution.routing === DENSE_GRID_LAYOUT && rerouteManual)) {
            delete preferences[item.code];
          }
        });
        localStorage.setItem(key, JSON.stringify(preferences));
      }
      window.dispatchEvent(new CustomEvent("pf-overview-auto-arranged", {
        detail: {
          mode: selectedMode,
          count: items.length,
          gap: selectedSolution.gap,
          requestedGap: ui.gap,
          lanes: selectedSolution.lanes,
        },
      }));
      window.dispatchEvent(new CustomEvent("pf-overview-connector-geometry-request"));
      closePreview();
    }

    function onUnroutedOverview(event) {
      const layer = event.detail?.layer;
      if (!layer || attemptedAutoLayouts.has(layer)) return;
      window.clearTimeout(autoArrangeTimer);
      autoArrangeTimer = window.setTimeout(() => {
        if (overlay || disposed || !syncStage() || activeLayer() !== layer || currentGroup() !== ALL_OVERVIEW_GROUP) return;
        items = captureItems();
        const layout = readJson(overviewCardLayoutKey(stage), {});
        if (!items.length || items.some(item => !item.anchor.resolved || layout[item.code]?.manuallyPlaced)
          || layer.querySelectorAll(".pf-routed-connector").length >= items.length) return;
        attemptedAutoLayouts.add(layer);
        geometry = captureGeometry();
        geometryKey = JSON.stringify(geometry);
        requestSolution("initial-wires", ({ mode, solution }) => {
          if (disposed || overlay || activeLayer() !== layer || !solution?.feasible) return;
          selectedMode = mode;
          selectedSolution = solution;
          applySelected();
        }, () => {});
      }, 120);
    }

    function closePreview() {
      stopSolver();
      drag = null;
      overlay?.remove();
      overlay = null;
      canvas = null;
      selectedSolution = null;
      previewLayer = null;
    }

    function showFailure(solution) {
      selectedSolution = solution ?? null;
      overlay.querySelector("[data-arrange-manual-control]").hidden = true;
      renderEmptyState();
      overlay.querySelector(".pf-arrange-gap-control").hidden = false;
      overlay.querySelector("footer>span").textContent = "";
      const apply = overlay.querySelector("[data-arrange-apply]");
      apply.disabled = true;
      apply.textContent = t("No feasible layout");
    }

    function updatePreview(mode = scope === "affected" ? "affected" : "automatic") {
      stopSolver();
      pendingMode = null;
      showingRecommendation = false;
      overlay.querySelectorAll("[data-arrange-scope]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.arrangeScope === scope));
      });
      overlay.querySelector("[data-arrange-full-options]").hidden = scope === "affected";
      geometry = captureGeometry();
      geometryKey = JSON.stringify(geometry);
      solutions.clear();
      selectedSolution = null;
      canvas.replaceChildren();
      overlay.querySelector("footer>span").textContent = "";
      selectMode(mode);
    }

    function openPreview() {
      if (disposed || !syncStage()) return;
      items = captureItems();
      if (!items.length) return;
      closePreview();
      geometry = captureGeometry();
      if (!geometry) return;
      const { supportsCorners, supportsMixedPerimeter, supportsPerimeter } = createOverviewArrangeSolver(geometry);
      scope = "all";
      rerouteManual = false;
      previewLayer = activeLayer();
      overlay = document.createElement("div");
      overlay.className = "pf-arrange-preview-overlay";
      overlay.innerHTML = `
        <section class="pf-arrange-preview-panel" role="dialog" aria-modal="true" data-ui-label="Arrange preview">
          <header><div><span data-ui-text="AUTO ARRANGE"></span><strong data-ui-text="Recommended layout"></strong></div><button type="button" data-arrange-close data-ui-label="Close">×</button></header>
          <div class="pf-arrange-preview-body">
            <div class="pf-arrange-preview-map-wrap">
              <div class="pf-arrange-preview-map-head"><span data-ui-text="Layout preview"></span><b data-arrange-mode-label></b></div>
              <div class="pf-arrange-preview-map"></div>
              <small data-arrange-hint></small>
              <p class="pf-arrange-feedback" role="status" data-arrange-feedback></p>
              <label class="pf-arrange-manual-control" data-arrange-manual-control hidden><input type="checkbox"><span></span></label>
            </div>
            <aside class="pf-arrange-preview-modes">
              <div class="pf-arrange-scope" role="group" aria-label="${t("Arrange scope")}">
                <button type="button" data-arrange-scope="affected">${t("Rearrange affected area")}</button>
                <button type="button" data-arrange-scope="all">${t("Rearrange all")}</button>
              </div>
              <div class="pf-arrange-full-options" data-arrange-full-options>
              <button type="button" data-arrange-mode="automatic"><strong data-ui-text="Recommended layout"></strong></button>
              <details class="pf-arrange-alternatives">
              <summary data-ui-text="Try another layout"></summary>
              <label class="pf-arrange-gap-control"><span data-ui-text="Preferred gap"></span><input data-arrange-gap type="number" min="${denseRouting() ? 6 : 0}" max="120" step="1" value="${denseRouting() ? Math.max(6, ui.gap) : ui.gap}"><b>px</b></label>
              <button type="button" data-arrange-mode="smart"><strong data-ui-text="Smart L/R"></strong><small data-ui-text="Follow lot side first, then solve conflicts"></small></button>
              <button type="button" data-arrange-mode="balanced"><strong data-ui-text="Balanced"></strong><small data-ui-text="Balance visual load across both sides"></small></button>
              <button type="button" data-arrange-mode="compact"><strong data-ui-text="Compact"></strong><small data-ui-text="Balanced with tighter lane spacing"></small></button>
              <button type="button" data-arrange-mode="left"><strong data-ui-text="All left"></strong><small data-ui-text="Every card must stay completely on the left"></small></button>
              <button type="button" data-arrange-mode="right"><strong data-ui-text="All right"></strong><small data-ui-text="Every card must stay completely on the right"></small></button>
              </details>
              </div>
            </aside>
          </div>
          <footer><span role="status">${t("{{1}} cards · finding solutions", items.length)}</span><div><button type="button" data-arrange-cancel data-ui-text="Cancel"></button><button type="button" class="primary" data-arrange-apply data-ui-text="Apply layout"></button></div></footer>
        </section>`;
      if (supportsCorners()) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.arrangeMode = "corners";
        button.innerHTML = '<strong data-ui-text="Lower corners"></strong><small data-ui-text="Use open corners and keep amenity labels visible"></small>';
        overlay.querySelector('[data-arrange-mode="balanced"]').after(button);
      }
      if (supportsMixedPerimeter() || supportsPerimeter()) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.arrangeMode = supportsMixedPerimeter() ? MIXED_PERIMETER_LAYOUT : PERIMETER_LAYOUT;
        button.innerHTML = '<strong data-ui-text="Connector lines"></strong><small data-ui-text="Use the lower edge and favor straight connectors"></small>';
        overlay.querySelector('[data-arrange-mode="smart"]').before(button);
      }
      {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.arrangeMode = LOT_NUMBER_LAYOUT;
        button.innerHTML = '<strong data-ui-text="Lot numbers"></strong>';
        overlay.querySelector('[data-arrange-mode="smart"]').before(button);
      }
      overlay.querySelectorAll("[data-arrange-mode]").forEach(button => {
        const status = document.createElement("small");
        status.dataset.arrangeModeStatus = "";
        status.hidden = true;
        button.append(status);
      });
      localizeRuntime(overlay);
      document.body.appendChild(overlay);
      canvas = overlay.querySelector(".pf-arrange-preview-map");
      updatePreview();

      overlay.addEventListener("click", (event) => {
        const scopeButton = event.target.closest("[data-arrange-scope]");
        if (scopeButton && scope !== scopeButton.dataset.arrangeScope) {
          scope = scopeButton.dataset.arrangeScope;
          updatePreview();
          return;
        }
        const button = event.target.closest("[data-arrange-mode]");
        if (button && !button.disabled) { selectMode(button.dataset.arrangeMode); return; }
        if (event.target.closest("[data-arrange-apply]")) { applySelected(); return; }
        if (event.target.closest("[data-arrange-close],[data-arrange-cancel]")) { closePreview(); return; }
        if (event.target === overlay) closePreview();
      });

      overlay.addEventListener("input", (event) => {
        if (event.target.matches("[data-arrange-manual-control] input")) {
          rerouteManual = event.target.checked;
          renderSelected();
          return;
        }
        if (!event.target.matches("[data-arrange-gap]")) return;
        ui.gap = clamp(event.target.value, denseRouting() ? 6 : 0, 120);
        localStorage.setItem(ARRANGE_UI_KEY, JSON.stringify(ui));
        updatePreview(requestedMode);
      });
    }

    function onPointerMove(event) {
      if (!drag || event.pointerId !== drag.pointerId || !canvas || !selectedSolution) return;
      const bounds = pdfBounds();
      const item = items.find((entry) => entry.code === drag.code);
      if (!bounds || !item) return;
      const rect = canvas.getBoundingClientRect();
      const { sized } = createOverviewArrangeSolver(geometry);
      const size = sized(item, selectedSolution.ratio);
      const halfW = size.width / bounds.width / 2;
      const halfH = size.height / bounds.height / 2;
      const safe = safeArea(bounds);
      let minX = halfW;
      let maxX = 1 - halfW;
      if (selectedMode === "left") maxX = 0.5 - CENTER_PAD_PX / bounds.width - halfW;
      if (selectedMode === "right") minX = 0.5 + CENTER_PAD_PX / bounds.width + halfW;
      const x = clamp((event.clientX - rect.left) / Math.max(1, rect.width), minX, maxX);
      const y = clamp((event.clientY - rect.top) / Math.max(1, rect.height), safe.top + halfH, 1 - safe.bottom - halfH);
      selectedSolution.layout[drag.code] = { x, y };
      delete selectedSolution.markers;
      delete selectedSolution.routes;
      renderSelected();
    }

    function finishDrag(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      try { drag.node.releasePointerCapture?.(event.pointerId); } catch { /* noop */ }
      drag = null;
    }

    function onKeyDown(event) {
      if (event.key === "Escape" && overlay) closePreview();
    }

    function onGroupChanged() {
      closePreview();
      syncStage();
    }

    syncStage();
    window.addEventListener("pf-overview-arrange-preview-request", openPreview);
    window.addEventListener("pf-overview-arrange-unrouted", onUnroutedOverview);
    window.addEventListener("pf-overview-group-changed", onGroupChanged);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", finishDrag, true);
    window.addEventListener("pointercancel", finishDrag, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      closePreview();
      window.removeEventListener("pf-overview-arrange-preview-request", openPreview);
      window.removeEventListener("pf-overview-arrange-unrouted", onUnroutedOverview);
      window.clearTimeout(autoArrangeTimer);
      window.removeEventListener("pf-overview-group-changed", onGroupChanged);
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", finishDrag, true);
      window.removeEventListener("pointercancel", finishDrag, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return null;
}

