import { localizeRuntime, t as uiText } from "../i18n/language.js";
import { applyOverviewCardCorners } from "./overviewCardCorners.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { routeOverviewConnectors } from "./overviewConnectorGeometry.js";
import { useEffect } from "react";
import "./OverviewArrangeModesRuntime.css";

const CARD_LAYOUT_KEY = "phongflow-overview-card-layout-v2";
const ARRANGE_UI_KEY = "plotflow-overview-arrange-preview-v1";
const GROUP_STYLE_KEY = "plotflow-overview-group-style-v1";
const EDGE_PAD_PX = 14;
const CENTER_PAD_PX = 18;
const LANE_GAP_PX = 16;
const MIN_AUTO_SCALE = 0.42;
const MODES = ["smart", "balanced", "compact", "left", "right"];

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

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
    let drag = null;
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
      return layers.find((node) => String(node.dataset.overviewGroup || "").trim() === group) || null;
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

    function anchorFor(code, bounds) {
      const layer = activeLayer();
      const anchor = Array.from(layer?.querySelectorAll(".pf-live-map-anchor") || [])
        .find((node) => (node.dataset.unitCode || node.textContent?.trim()) === code);
      if (!anchor) return { x: 0.5, y: 0.5, resolved: false };
      const stageW = stage.clientWidth || 1;
      const stageH = stage.clientHeight || 1;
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
      return Array.from(layer.querySelectorAll(".pf-live-sales-callout"))
        .map((card, index) => {
          const code = codeFor(card);
          return {
            card,
            code,
            index,
            rawWidth: card.offsetWidth || 192,
            rawHeight: card.offsetHeight || 132,
            baseScale: scaleFor(card),
            anchor: anchorFor(code, bounds),
          };
        })
        .filter((item) => item.code);
    }

    function sized(item, ratio) {
      return {
        width: item.rawWidth * item.baseScale * ratio,
        height: item.rawHeight * item.baseScale * ratio,
      };
    }

    function scaleRatios() {
      const smallestScale = Math.min(...items.map(item => item.baseScale));
      const floor = Math.min(1, MIN_AUTO_SCALE / smallestScale);
      const ratios = [1, 0.94, 0.9, 0.86, 0.82, 0.78, 0.74, 0.72, 0.66, 0.60, 0.54, 0.48, floor];
      return [...new Set(ratios.filter(ratio => ratio >= floor - 0.001))];
    }

    function gapCandidates() {
      const preferred = clamp(ui.gap, 0, 120);
      const candidates = [preferred, 32, 24, 20, 16, 14, 12, 10, 8, 6, 4, 2, 0]
        .filter((gap) => gap <= preferred + 0.001);
      return [...new Set(candidates)].sort((a, b) => b - a);
    }

    function loadOf(list, ratio, gapPx) {
      return list.reduce((sum, item) => sum + sized(item, ratio).height, 0)
        + Math.max(0, list.length - 1) * gapPx;
    }

    function primarySplit(mode, ratio, gapPx) {
      const sorted = [...items].sort((a, b) => a.anchor.y - b.anchor.y || a.code.localeCompare(b.code));
      if (mode === "left") return { left: sorted, right: [] };
      if (mode === "right") return { left: [], right: sorted };
      if (mode === "smart") {
        const left = [];
        const right = [];
        let leftLoad = 0;
        let rightLoad = 0;
        sorted.forEach((item) => {
          const preferred = item.anchor.x < 0.47 ? "left" : item.anchor.x > 0.53 ? "right" : null;
          if (preferred === "left") { left.push(item); leftLoad += sized(item, ratio).height + gapPx; return; }
          if (preferred === "right") { right.push(item); rightLoad += sized(item, ratio).height + gapPx; return; }
          if (leftLoad <= rightLoad) { left.push(item); leftLoad += sized(item, ratio).height + gapPx; }
          else { right.push(item); rightLoad += sized(item, ratio).height + gapPx; }
        });
        return { left, right };
      }
      const left = [];
      const right = [];
      sorted.forEach((item) => {
        if (loadOf(left, ratio, gapPx) <= loadOf(right, ratio, gapPx)) left.push(item);
        else right.push(item);
      });
      return { left, right };
    }

    function splitPenalty(mode, groups, ratio, gapPx) {
      if (mode === "left" || mode === "right") return 0;
      const leftSet = new Set(groups.left.map((item) => item.code));
      const leftLoad = loadOf(groups.left, ratio, gapPx);
      const rightLoad = loadOf(groups.right, ratio, gapPx);
      const balance = Math.abs(leftLoad - rightLoad) / Math.max(1, leftLoad + rightLoad);
      if (mode === "smart") {
        let wrongSide = 0;
        items.forEach((item) => {
          const onLeft = leftSet.has(item.code);
          const preferredLeft = item.anchor.x < 0.47;
          const preferredRight = item.anchor.x > 0.53;
          if ((preferredLeft && !onLeft) || (preferredRight && onLeft)) wrongSide += 1;
        });
        return wrongSide * 1000 + balance * 10;
      }
      return Math.abs(groups.left.length - groups.right.length) * 100 + balance * 10;
    }

    function candidateSplits(mode, ratio, gapPx) {
      const primary = primarySplit(mode, ratio, gapPx);
      if (mode === "left" || mode === "right") return [primary];
      if (items.length > 10) return [primary];
      const sorted = [...items].sort((a, b) => a.anchor.y - b.anchor.y || a.code.localeCompare(b.code));
      const entries = [];
      const seen = new Set();
      const push = (groups) => {
        const signature = groups.left.map((item) => item.code).sort().join(",");
        if (seen.has(signature)) return;
        seen.add(signature);
        entries.push({ groups, penalty: splitPenalty(mode, groups, ratio, gapPx) });
      };
      push(primary);
      const masks = 1 << sorted.length;
      for (let mask = 0; mask < masks; mask += 1) {
        const left = [];
        const right = [];
        sorted.forEach((item, index) => ((mask >> index) & 1 ? right : left).push(item));
        push({ left, right });
      }
      entries.sort((a, b) => a.penalty - b.penalty);
      const alternate = primarySplit(mode === "smart" ? "balanced" : "smart", ratio, gapPx);
      const signatureFor = groups => groups.left.map(item => item.code).sort().join(",");
      const first = [primary, alternate].filter((groups, index, both) =>
        index === 0 || signatureFor(groups) !== signatureFor(both[0]));
      const firstKeys = new Set(first.map(signatureFor));
      return [...first, ...entries.map(entry => entry.groups).filter(groups => !firstKeys.has(signatureFor(groups)))];
    }

    function packLanes(list, ratio, bounds, gapPx) {
      if (!list.length) return [];
      const safe = safeArea(bounds);
      const sorted = [...list].sort((a, b) => a.anchor.y - b.anchor.y || a.code.localeCompare(b.code));
      const lanes = [[]];
      const loads = [0];
      sorted.forEach((item) => {
        const height = sized(item, ratio).height;
        let laneIndex = lanes.length - 1;
        const current = lanes[laneIndex];
        const extra = height + (current.length ? gapPx : 0);
        if (current.length && loads[laneIndex] + extra > safe.heightPx + 0.5) {
          lanes.push([]);
          loads.push(0);
          laneIndex += 1;
        }
        const lane = lanes[laneIndex];
        loads[laneIndex] += height + (lane.length ? gapPx : 0);
        lane.push(item);
      });
      return lanes;
    }

    function laneXPositions(lanes, side, ratio, bounds, compact) {
      if (!lanes.length) return [];
      const widths = lanes.map((lane) => Math.max(...lane.map((item) => sized(item, ratio).width), 1));
      const laneGap = compact ? 10 : LANE_GAP_PX;
      const available = bounds.width / 2 - EDGE_PAD_PX - CENTER_PAD_PX;
      const required = widths.reduce((sum, width) => sum + width, 0) + Math.max(0, widths.length - 1) * laneGap;
      if (required > available + 0.5) return null;
      const positions = [];
      if (side === "left") {
        let cursor = EDGE_PAD_PX;
        widths.forEach((width) => {
          positions.push((cursor + width / 2) / bounds.width);
          cursor += width + laneGap;
        });
      } else {
        let cursor = bounds.width - EDGE_PAD_PX;
        widths.forEach((width) => {
          positions.push((cursor - width / 2) / bounds.width);
          cursor -= width + laneGap;
        });
      }
      return positions;
    }

    function placeSide(list, side, mode, ratio, gapPx, bounds, layout) {
      if (!list.length) return { feasible: true, lanes: 0 };
      const safe = safeArea(bounds);
      const lanes = packLanes(list, ratio, bounds, gapPx);
      const xs = laneXPositions(lanes, side, ratio, bounds, mode === "compact");
      if (!xs) return { feasible: false, reason: uiText(side === "left" ? "Left side needs more horizontal room" : "Right side needs more horizontal room") };
      for (let laneIndex = 0; laneIndex < lanes.length; laneIndex += 1) {
        const lane = lanes[laneIndex];
        const totalHeight = loadOf(lane, ratio, gapPx);
        if (totalHeight > safe.heightPx + 0.5) return { feasible: false, reason: "Cards exceed usable PDF height" };
        const anchorMean = lane.reduce((sum, item) => sum + item.anchor.y, 0) / Math.max(1, lane.length);
        const targetCenterPx = mode === "smart" ? anchorMean * bounds.height : safe.topPx + safe.heightPx / 2;
        const minStart = safe.topPx;
        const maxStart = Math.max(minStart, bounds.height - safe.bottomPx - totalHeight);
        let cursor = clamp(targetCenterPx - totalHeight / 2, minStart, maxStart);
        lane.forEach((item) => {
          const size = sized(item, ratio);
          layout[item.code] = { x: xs[laneIndex], y: (cursor + size.height / 2) / bounds.height };
          cursor += size.height + gapPx;
        });
      }
      return { feasible: true, lanes: lanes.length };
    }

    function sideContractSatisfied(mode, layout, ratio, bounds) {
      if (mode !== "left" && mode !== "right") return true;
      const centerPad = CENTER_PAD_PX / bounds.width;
      return items.every((item) => {
        const point = layout[item.code];
        if (!point) return false;
        const halfW = sized(item, ratio).width / bounds.width / 2;
        return mode === "left"
          ? point.x + halfW <= 0.5 - centerPad + 0.0001
          : point.x - halfW >= 0.5 + centerPad - 0.0001;
      });
    }

    function cardBox(item, point, ratio, bounds) {
      if (!point) return null;
      const size = sized(item, ratio);
      const left = Math.round(bounds.x + point.x * bounds.width - size.width / 2) - bounds.x;
      const top = Math.round(bounds.y + point.y * bounds.height - size.height / 2) - bounds.y;
      return { code: item.code, x: left, y: top, ...size };
    }

    function connectorRoutes(layout, ratio, bounds, budget) {
      const boxes = items.map(item => cardBox(item, layout[item.code], ratio, bounds)).filter(Boolean);
      const connectors = items.filter(item => item.anchor.resolved && layout[item.code]).map(item => ({
        code: item.code,
        b: { x: item.anchor.x * bounds.width, y: item.anchor.y * bounds.height },
      }));
      const safe = safeArea(bounds);
      return routeOverviewConnectors(connectors, {
        budget, boxes, frame: { x: 0, y: safe.topPx, width: bounds.width, height: safe.heightPx },
      });
    }

    function solve(mode) {
      const bounds = pdfBounds();
      if (!bounds) return { feasible: false, reason: "PDF bounds are not ready" };
      let lastReason = "No safe geometry found";
      const sizes = scaleRatios();
      const gaps = gapCandidates();
      const quickGaps = [...new Set([gaps[0], gaps.find(gap => gap <= 8), gaps.at(-1)].filter(Number.isFinite))];
      let routeAttempts = 0;
      const phases = [[quickGaps, 1024, mode !== "left" && mode !== "right"], [quickGaps, 12, false], [gaps, 24, false]];
      searchLayout: for (const [availableGaps, splitCount, singleLane] of phases) {
        for (const ratio of sizes) {
          for (const gapPx of availableGaps) {
            const splits = candidateSplits(mode, ratio, gapPx);
            for (const groups of splits.slice(0, splitCount)) {
              const layout = {};
              const left = placeSide(groups.left, "left", mode, ratio, gapPx, bounds, layout);
              if (!left.feasible) { lastReason = left.reason; continue; }
              const right = placeSide(groups.right, "right", mode, ratio, gapPx, bounds, layout);
              if (!right.feasible) { lastReason = right.reason; continue; }
              if (singleLane && (left.lanes > 1 || right.lanes > 1)) continue;
              if (!sideContractSatisfied(mode, layout, ratio, bounds)) {
                lastReason = uiText(mode === "left" ? "Left side cannot fit all cards" : "Right side cannot fit all cards");
                continue;
              }
              if (++routeAttempts > 1050) break searchLayout;
              if (!connectorRoutes(layout, ratio, bounds, 420)) { lastReason = "Connectors touch or cross"; continue; }
              return { feasible: true, mode, layout, ratio, gap: gapPx, lanes: left.lanes + right.lanes };
            }
          }
        }
      }
      if (mode === "left" || mode === "right") {
        return { feasible: false, mode, reason: uiText(mode === "left" ? "{{1}} cards cannot fit on the left" : "{{1}} cards cannot fit on the right", items.length) };
      }
      return { feasible: false, mode, reason: lastReason };
    }

    function solutionFor(mode) {
      if (!solutions.has(mode)) solutions.set(mode, solve(mode));
      return solutions.get(mode);
    }

    function findSolution(preferred) {
      solutions.clear();
      const modes = [preferred, ...MODES.filter(mode => mode !== preferred)];
      return modes.find(mode => solutionFor(mode)?.feasible);
    }

    function modeLabel(mode) {
      return mode === "smart" ? "Smart L/R"
        : mode === "balanced" ? "Balanced"
          : mode === "compact" ? "Compact"
            : mode === "left" ? "All left" : "All right";
    }

    function syncModeButtons() {
      overlay?.querySelectorAll("[data-arrange-mode]").forEach((button) => {
        const solution = solutions.get(button.dataset.arrangeMode);
        button.disabled = solution?.feasible === false;
        button.setAttribute("aria-disabled", String(button.disabled));
        button.title = uiText(solution?.reason || "Preview this layout");
        const small = button.querySelector("small");
        if (small) small.dataset.baseText ||= small.textContent;
        if (small) small.textContent = !solution || solution.feasible
          ? `${small.dataset.baseText}${solution?.gap < ui.gap ? " · " + uiText("Auto gap {{1}} px", solution.gap) : ""}`
          : uiText("Not feasible · {{1}}", uiText(solution.reason || "insufficient space"));
      });
    }

    function renderEmptyState() {
      if (!canvas) return;
      canvas.innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:32px;text-align:center;color:#666;font-size:13px;line-height:1.5"><div><strong style="display:block;color:#222;margin-bottom:6px">${uiText("No safe layout found")}</strong>${uiText("No arrangement with separate connectors fits in the area beneath the header.")}</div></div>`;
    }

    function renderSelected() {
      if (!canvas || !selectedSolution?.feasible) return;
      const bounds = pdfBounds();
      if (!bounds) return;
      const safe = safeArea(bounds);
      canvas.innerHTML = "";
      const reserved = document.createElement("div");
      reserved.className = "pf-arrange-preview-safe-top";
      reserved.style.height = `${safe.top * 100}%`;
      const reservedLabel = document.createElement("span");
      reservedLabel.textContent = uiText("Reserved banner area");
      reserved.appendChild(reservedLabel);
      canvas.appendChild(reserved);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("pf-arrange-preview-lines");
      svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
      svg.setAttribute("preserveAspectRatio", "none");
      canvas.appendChild(svg);

      const routes = connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds);
      const routeByCode = new Map((routes || []).map(route => [route.code, route.points]));
      items.forEach((item) => {
        const point = selectedSolution.layout[item.code];
        if (!point) return;
        const size = sized(item, selectedSolution.ratio);
        const anchor = document.createElement("span");
        anchor.className = `pf-arrange-preview-anchor${item.anchor.resolved ? " is-resolved" : ""}`;
        anchor.style.left = `${item.anchor.x * 100}%`;
        anchor.style.top = `${item.anchor.y * 100}%`;
        canvas.appendChild(anchor);

        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "pf-arrange-preview-chip";
        chip.dataset.code = item.code;
        chip.textContent = item.code;
        chip.style.left = `${point.x * 100}%`;
        chip.style.top = `${point.y * 100}%`;
        chip.style.setProperty("--pf-preview-card-w", `${clamp(size.width / bounds.width * 100, 4, 20)}%`);
        chip.style.setProperty("--pf-preview-card-h", `${clamp(size.height / bounds.height * 100, 3.5, 20)}%`);
        chip.addEventListener("pointerdown", (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          drag = { code: item.code, pointerId: event.pointerId, node: chip };
          chip.setPointerCapture?.(event.pointerId);
        });
        canvas.appendChild(chip);

        const route = routeByCode.get(item.code);
        if (route) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
          line.setAttribute("points", route.map(point => `${point.x},${point.y}`).join(" "));
          line.setAttribute("fill", "none");
          svg.appendChild(line);
        }
      });

      overlay.querySelectorAll("[data-arrange-mode]").forEach((button) => {
        button.classList.toggle("active", button.dataset.arrangeMode === selectedMode);
      });
      const label = overlay.querySelector("[data-arrange-mode-label]");
      if (label) label.textContent = uiText(modeLabel(selectedMode));
      const conflicts = !routes;
      const sideOk = sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds);
      const footer = overlay.querySelector("footer>span");
      const percent = Math.round((items[0]?.baseScale || 1) * selectedSolution.ratio * 100);
      const gapText = selectedSolution.gap < ui.gap ? uiText("Auto gap {{1}} px", selectedSolution.gap) : uiText("{{1}} px gap", selectedSolution.gap);
      if (footer) footer.textContent = [uiText("{{1}} cards", items.length), gapText, uiText(selectedSolution.lanes === 1 ? "{{1}} lane" : "{{1}} lanes", selectedSolution.lanes), selectedSolution.ratio < 0.999 ? uiText("Auto fit {{1}}%", percent) : "", uiText(conflicts ? "Connectors touch or cross" : "0 connector conflicts")].filter(Boolean).join(" · ");
      const apply = overlay.querySelector("[data-arrange-apply]");
      if (apply) {
        apply.disabled = conflicts || !sideOk;
        apply.textContent = uiText(!sideOk ? "Keep cards on selected side" : conflicts ? "Resolve connector conflict" : "Apply layout");
      }
    }

    function selectMode(mode) {
      const solution = solutionFor(mode);
      syncModeButtons();
      if (!solution?.feasible) return;
      selectedMode = mode;
      selectedSolution = structuredClone(solution);
      renderSelected();
    }

    function persistScale(ratio) {
      if (ratio >= 0.999 || !items.length) return;
      const group = currentGroup();
      const styles = readJson(GROUP_STYLE_KEY, {});
      const finalScale = clamp(items[0].baseScale * ratio, 0.2, 2.2);
      styles[group] = { ...(styles[group] || {}), scale: Math.round(finalScale * 100) };
      localStorage.setItem(GROUP_STYLE_KEY, JSON.stringify(styles));
      items.forEach((item) => {
        const scale = clamp(item.baseScale * ratio, 0.2, 2.2);
        item.card.dataset.pfObjectScale = String(scale);
        item.card.style.transformOrigin = "0 0";
        item.card.style.scale = String(scale);
        applyOverviewCardCorners(item.card, styles[group]);
      });
    }

    function applySelected() {
      if (!selectedSolution?.feasible) return;
      const bounds = pdfBounds();
      if (!bounds) return;
      if (!sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds)) return;
      if (!connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds)) return;
      const safe = safeArea(bounds);
      persistScale(selectedSolution.ratio);
      const layout = readJson(CARD_LAYOUT_KEY, {});
      items.forEach((item) => {
        const point = selectedSolution.layout[item.code];
        if (!point) return;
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
        delete layout[item.code].width;
        delete layout[item.code].height;
      });
      localStorage.setItem(CARD_LAYOUT_KEY, JSON.stringify(layout));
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

    function closePreview() {
      drag = null;
      overlay?.remove();
      overlay = null;
      canvas = null;
      selectedSolution = null;
    }

    function openPreview() {
      if (disposed || !syncStage()) return;
      items = captureItems();
      if (!items.length) return;
      closePreview();
      overlay = document.createElement("div");
      overlay.className = "pf-arrange-preview-overlay";
      overlay.innerHTML = `
        <section class="pf-arrange-preview-panel" role="dialog" aria-modal="true" data-ui-label="Arrange preview">
          <header><div><span data-ui-text="AUTO ARRANGE"></span><strong data-ui-text="Choose a layout solution"></strong></div><button type="button" data-arrange-close data-ui-label="Close">×</button></header>
          <div class="pf-arrange-preview-body">
            <div class="pf-arrange-preview-map-wrap">
              <div class="pf-arrange-preview-map-head"><span data-ui-text="Layout preview"></span><b data-arrange-mode-label data-ui-text="Smart L/R"></b></div>
              <div class="pf-arrange-preview-map"></div>
              <small data-ui-text="Auto Arrange keeps cards below the header and checks each connector from card to lot. Preferred gap is reduced automatically when needed. All left/right stay strict."></small>
            </div>
            <aside class="pf-arrange-preview-modes">
              <span data-ui-text="LAYOUT OPTIONS"></span>
              <label class="pf-arrange-gap-control"><span data-ui-text="Preferred gap"></span><input data-arrange-gap type="number" min="0" max="120" step="1" value="${ui.gap}"><b>px</b></label>
              <button type="button" data-arrange-mode="smart"><strong data-ui-text="Smart L/R"></strong><small data-ui-text="Follow lot side first, then solve conflicts"></small></button>
              <button type="button" data-arrange-mode="balanced"><strong data-ui-text="Balanced"></strong><small data-ui-text="Balance visual load across both sides"></small></button>
              <button type="button" data-arrange-mode="compact"><strong data-ui-text="Compact"></strong><small data-ui-text="Balanced with tighter lane spacing"></small></button>
              <button type="button" data-arrange-mode="left"><strong data-ui-text="All left"></strong><small data-ui-text="Every card must stay completely on the left"></small></button>
              <button type="button" data-arrange-mode="right"><strong data-ui-text="All right"></strong><small data-ui-text="Every card must stay completely on the right"></small></button>
            </aside>
          </div>
          <footer><span>${uiText("{{1}} cards · finding solutions", items.length)}</span><div><button type="button" data-arrange-cancel data-ui-text="Cancel"></button><button type="button" class="primary" data-arrange-apply data-ui-text="Apply layout"></button></div></footer>
        </section>`;
      localizeRuntime(overlay);
      document.body.appendChild(overlay);
      canvas = overlay.querySelector(".pf-arrange-preview-map");
      const firstMode = findSolution("smart");
      syncModeButtons();
      if (firstMode) selectMode(firstMode);
      else {
        renderEmptyState();
        const apply = overlay.querySelector("[data-arrange-apply]");
        if (apply) { apply.disabled = true; apply.textContent = uiText("No feasible layout"); }
        const footer = overlay.querySelector("footer>span");
        if (footer) footer.textContent = uiText("{{1}} cards · no safe layout found", items.length);
      }

      overlay.addEventListener("click", (event) => {
        const button = event.target.closest("[data-arrange-mode]");
        if (button && !button.disabled) { selectMode(button.dataset.arrangeMode); return; }
        if (event.target.closest("[data-arrange-apply]")) { applySelected(); return; }
        if (event.target.closest("[data-arrange-close],[data-arrange-cancel]")) { closePreview(); return; }
        if (event.target === overlay) closePreview();
      });

      overlay.addEventListener("input", (event) => {
        if (!event.target.matches("[data-arrange-gap]")) return;
        ui.gap = clamp(event.target.value, 0, 120);
        localStorage.setItem(ARRANGE_UI_KEY, JSON.stringify(ui));
        const next = findSolution(selectedMode);
        syncModeButtons();
        if (next) selectMode(next);
        else {
          selectedSolution = null;
          renderEmptyState();
          const apply = overlay.querySelector("[data-arrange-apply]");
          if (apply) { apply.disabled = true; apply.textContent = uiText("No feasible layout"); }
        }
      });
    }

    function onPointerMove(event) {
      if (!drag || event.pointerId !== drag.pointerId || !canvas || !selectedSolution) return;
      const bounds = pdfBounds();
      const item = items.find((entry) => entry.code === drag.code);
      if (!bounds || !item) return;
      const rect = canvas.getBoundingClientRect();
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
    window.addEventListener("pf-overview-group-changed", onGroupChanged);
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", finishDrag, true);
    window.addEventListener("pointercancel", finishDrag, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      closePreview();
      window.removeEventListener("pf-overview-arrange-preview-request", openPreview);
      window.removeEventListener("pf-overview-group-changed", onGroupChanged);
      window.removeEventListener("pointermove", onPointerMove, true);
      window.removeEventListener("pointerup", finishDrag, true);
      window.removeEventListener("pointercancel", finishDrag, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return null;
}
