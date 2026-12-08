import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey, overviewGroupStyleKey } from "./overviewHandoverGroups.js";
import { applyOverviewCardCorners } from "./overviewCardCorners.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { routeOverviewConnectors } from "./overviewConnectorGeometry.js";
import { useEffect } from "react";
import "./OverviewArrangeModesRuntime.css";

const ARRANGE_UI_KEY = "plotflow-overview-arrange-preview-v1";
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
    let autoArrangeTimer = 0;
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

    function arrangedScale(item, ratio) {
      return currentGroup() === ALL_OVERVIEW_GROUP
        ? clamp(Math.round(items[0].baseScale * ratio * 100) / 100, 0.2, 2.2)
        : item.baseScale * ratio;
    }

    function sized(item, ratio) {
      const scale = arrangedScale(item, ratio);
      return {
        width: item.rawWidth * scale,
        height: item.rawHeight * scale,
      };
    }

    function scaleRatios() {
      const smallestScale = Math.min(...items.map(item => item.baseScale));
      const minimum = currentGroup() === ALL_OVERVIEW_GROUP ? 0.26 : MIN_AUTO_SCALE;
      const floor = Math.min(1, minimum / smallestScale);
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
      if (items.length > 10) {
        if (currentGroup() !== ALL_OVERVIEW_GROUP) return [primary];
        const byHorizontalPosition = [...items].sort((a, b) => a.anchor.x - b.anchor.x || a.anchor.y - b.anchor.y);
        const middle = Math.ceil(items.length / 2);
        return [primary, primarySplit(mode === "smart" ? "balanced" : "smart", ratio, gapPx),
          ...[0, -1, 1, -2, 2].map(offset => ({
            left: byHorizontalPosition.slice(0, middle + offset),
            right: byHorizontalPosition.slice(middle + offset),
          })),
        ];
      }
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
      if (!xs) return { feasible: false, reason: `${side} side needs more horizontal room` };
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
                lastReason = `${mode === "left" ? "Left" : "Right"} side cannot contain every card safely`;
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
        return { feasible: false, mode, reason: `${items.length} cards cannot fit entirely on the ${mode} safely` };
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
        button.title = solution?.reason || "Preview this layout";
        const small = button.querySelector("small");
        if (small) small.dataset.baseText ||= small.textContent;
        if (small) small.textContent = !solution || solution.feasible
          ? `${small.dataset.baseText}${solution?.gap < ui.gap ? ` · auto gap ${solution.gap}px` : ""}`
          : `Not feasible · ${solution.reason || "insufficient space"}`;
      });
    }

    function renderEmptyState() {
      if (!canvas) return;
      const reasons = MODES
        .map((mode) => solutions.get(mode)?.reason)
        .filter(Boolean);
      const reason = reasons[0] || "No safe geometry found";
      canvas.innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:32px;text-align:center;color:#666;font-size:13px;line-height:1.5"><div><strong style="display:block;color:#222;margin-bottom:6px">No safe layout found</strong>${reason}. No arrangement with separate connectors fits in the area beneath the header.</div></div>`;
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
      reserved.innerHTML = "<span>Reserved banner area</span>";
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
      if (label) label.textContent = modeLabel(selectedMode);
      const conflicts = !routes;
      const sideOk = sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds);
      const footer = overlay.querySelector("footer>span");
      const percent = Math.round((items[0]?.baseScale || 1) * selectedSolution.ratio * 100);
      const gapText = selectedSolution.gap < ui.gap ? `auto gap ${selectedSolution.gap}px` : `${selectedSolution.gap}px gap`;
      if (footer) footer.textContent = `${items.length} cards · ${gapText} · ${selectedSolution.lanes} lane${selectedSolution.lanes === 1 ? "" : "s"}${selectedSolution.ratio < 0.999 ? ` · auto-fit ${percent}%` : ""} · ${conflicts ? "Connectors touch or cross" : "0 connector conflicts"}`;
      const apply = overlay.querySelector("[data-arrange-apply]");
      if (apply) {
        apply.disabled = conflicts || !sideOk;
        apply.textContent = !sideOk ? "Keep cards on selected side" : conflicts ? "Resolve connector conflict" : "Apply layout";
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
      if (!items.length || (ratio >= 0.999 && currentGroup() !== ALL_OVERVIEW_GROUP)) return;
      const group = currentGroup();
      const styles = readJson(overviewGroupStyleKey(stage), {});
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
      if (!selectedSolution?.feasible) return;
      const bounds = pdfBounds();
      if (!bounds) return;
      if (!sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds)) return;
      if (!connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds)) return;
      const safe = safeArea(bounds);
      persistScale(selectedSolution.ratio);
      const layout = readJson(overviewCardLayoutKey(stage), {});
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
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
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
        if (Object.keys(readJson(overviewCardLayoutKey(stage), {})).length) return;
        items = captureItems();
        if (!items.length || items.some(item => !item.anchor.resolved)
          || layer.querySelectorAll(".pf-routed-connector").length >= items.length) return;
        attemptedAutoLayouts.add(layer);
        selectedMode = "smart";
        selectedSolution = solve(selectedMode);
        applySelected();
      }, 120);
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
        <section class="pf-arrange-preview-panel" role="dialog" aria-modal="true" aria-label="Arrange preview">
          <header><div><span>AUTO ARRANGE</span><strong>Choose a layout solution</strong></div><button type="button" data-arrange-close aria-label="Close">×</button></header>
          <div class="pf-arrange-preview-body">
            <div class="pf-arrange-preview-map-wrap">
              <div class="pf-arrange-preview-map-head"><span>Layout preview</span><b data-arrange-mode-label>Smart L/R</b></div>
              <div class="pf-arrange-preview-map"></div>
              <small>Auto Arrange keeps cards below the header and checks each connector from card to lot. Preferred gap is reduced automatically when needed. All left/right stay strict.</small>
            </div>
            <aside class="pf-arrange-preview-modes">
              <span>LAYOUT OPTIONS</span>
              <label class="pf-arrange-gap-control"><span>Preferred gap</span><input data-arrange-gap type="number" min="0" max="120" step="1" value="${ui.gap}"><b>px</b></label>
              <button type="button" data-arrange-mode="smart"><strong>Smart L/R</strong><small>Follow lot side first, then solve conflicts</small></button>
              <button type="button" data-arrange-mode="balanced"><strong>Balanced</strong><small>Balance visual load across both sides</small></button>
              <button type="button" data-arrange-mode="compact"><strong>Compact</strong><small>Balanced with tighter lane spacing</small></button>
              <button type="button" data-arrange-mode="left"><strong>All left</strong><small>Every card must stay completely on the left</small></button>
              <button type="button" data-arrange-mode="right"><strong>All right</strong><small>Every card must stay completely on the right</small></button>
            </aside>
          </div>
          <footer><span>${items.length} cards · finding solutions</span><div><button type="button" data-arrange-cancel>Cancel</button><button type="button" class="primary" data-arrange-apply>Apply layout</button></div></footer>
        </section>`;
      document.body.appendChild(overlay);
      canvas = overlay.querySelector(".pf-arrange-preview-map");
      const firstMode = findSolution("smart");
      syncModeButtons();
      if (firstMode) selectMode(firstMode);
      else {
        renderEmptyState();
        const apply = overlay.querySelector("[data-arrange-apply]");
        if (apply) { apply.disabled = true; apply.textContent = "No feasible layout"; }
        const footer = overlay.querySelector("footer>span");
        if (footer) footer.textContent = `${items.length} cards · no safe layout after automatic side/gap/size search`;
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
          if (apply) { apply.disabled = true; apply.textContent = "No feasible layout"; }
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
