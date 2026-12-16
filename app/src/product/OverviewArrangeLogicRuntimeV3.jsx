import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey, overviewDiagonalLimit, overviewGroupStyleKey } from "./overviewHandoverGroups.js";
import { applyOverviewCardCorners } from "./overviewCardCorners.js";
import { overviewConnectorObstacles, overviewProtectedMapAreas, overviewRightLabelBoxes, overlapsOverviewArea } from "./overviewProtectedMapAreas.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { countConnectorObstacleHits, routeOverviewConnectors, routeOverviewPerimeter } from "./overviewConnectorGeometry.js";
import { PERIMETER_LAYOUT, MIXED_PERIMETER_LAYOUT, adaptivePerimeterLayout, overviewPerimeterLayout, overviewPerimeterObstacles } from "./overviewPerimeterLayout.js";
import { LOT_NUMBER_LAYOUT, numberOverviewLots, placeOverviewLotNumbers, renderOverviewLotMarkers } from "./overviewLotNumbers.js";
import { useEffect } from "react";
import { localizeRuntime, t } from "../i18n/language.js";
import { readArtworkCoverage } from "./overviewArtworkCoverage.js";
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
    let scope = "all";
    let previewLayer = null;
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
      if (ratio === null) return item.baseScale;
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
      const smallest = Math.min(...items.map(item => item.baseScale));
      const largest = Math.max(...items.map(item => item.baseScale));
      const dense = denseRouting();
      const minimum = dense ? 0.20 : overviewDiagonalLimit(stage) > 0 ? 0.26 : MIN_AUTO_SCALE;
      // Search from the natural card size, not the previously arranged size.
      // A small inventory may grow again after arranging a large inventory.
      const ceiling = Math.max(1, 1 / largest);
      const floor = Math.min(ceiling, minimum / smallest);
      const targets = [1, .94, .90, .86, .82, .78, .74, .70, .66, .60, .54, .48,
        .44, .42, .40, .38, .36, .34, .32, .30, .28, .26, .24, .22, .20];
      const ratios = [ceiling, 1, ...targets.map(scale => scale / largest), floor];
      return [...new Set(ratios.filter(ratio => ratio >= floor - .00001 && ratio <= ceiling + .00001))]
        .sort((a,b) => b-a);
    }

    function denseRouting() {
      return items.length >= 12;
    }

    function gapCandidates() {
      const preferred = clamp(ui.gap, denseRouting() ? 6 : 0, 120);
      const candidates = [preferred, 32, 24, 20, 16, 14, 12, 10, 8, 6, 4, 2, 0]
        .filter((gap) => gap <= preferred + 0.001 && (!denseRouting() || gap >= 6));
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
        
        const byHorizontalPosition = [...items].sort((a, b) => a.anchor.x - b.anchor.x || a.anchor.y - b.anchor.y);
        const middle = Math.ceil(items.length / 2);
        const byX = [0, -1, 1, -2, 2].map(offset => ({
          left: byHorizontalPosition.slice(0, middle + offset),
          right: byHorizontalPosition.slice(middle + offset),
        }));
        const alternate = primarySplit(mode === "smart" ? "balanced" : "smart", ratio, gapPx);
        return denseRouting() ? [...byX, primary, alternate] : [primary, alternate, ...byX];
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

    function packLanes(list, ratio, bounds, gapPx, slope = 0) {
      if (!list.length) return [];
      const safe = safeArea(bounds);
      const sorted = [...list].sort((a, b) => (a.anchor.y - b.anchor.y) + slope * (a.anchor.x - b.anchor.x) || a.code.localeCompare(b.code));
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

    function placeColumn(column, x, ratio, gap, bounds, minTop, maxBottom, targetCenter, layout) {
      let height = 0;
      const cards = column.map(item => {
        const size = sized(item, ratio);
        const box = { item, ...size, x: x * bounds.width - size.width / 2, y: height };
        height += size.height + gap;
        return box;
      });
      if (!cards.length) return true;
      height -= gap;
      const maxStart = maxBottom - height;
      if (maxStart < minTop) return false;
      const preferred = clamp(targetCenter - height / 2, minTop, maxStart);
      const protectedAreas = overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds);
      const blocked = protectedAreas.flatMap(area =>
        cards.filter(card => card.x < area.x + area.width + 1 && card.x + card.width > area.x - 1)
          .map(card => [area.y - card.y - card.height - 1, area.y + area.height - card.y + 1]));
      const starts = [preferred, ...blocked.flat()]
        .filter(start => start >= minTop && start <= maxStart && !blocked.some(([a, b]) => start > a && start < b))
        .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
      if (!starts.length) {
        if (!overviewDiagonalLimit(stage)) return false;
        // Let the column resume below a legend or amenity label.
        let y = minTop;
        const positions = [];
        for (const card of cards) {
          const obstacles = protectedAreas.filter(area => card.x < area.x + area.width + 1
            && card.x + card.width > area.x - 1).sort((a, b) => a.y - b.y);
          for (const area of obstacles) {
            if (y + card.height > area.y - 1 && y < area.y + area.height + 1) y = area.y + area.height + 1;
          }
          if (y + card.height > maxBottom) return false;
          positions.push({ code: card.item.code, y: (y + card.height / 2) / bounds.height });
          y += card.height + gap;
        }
        for (const point of positions) layout[point.code] = { x, y: point.y };
        return true;
      }
      for (const card of cards) {
        layout[card.item.code] = { x, y: (starts[0] + card.y + card.height / 2) / bounds.height };
      }
      return true;
    }

    function placeSide(list, side, mode, ratio, gapPx, bounds, layout, slope = 0) {
      if (!list.length) return { feasible: true, lanes: 0 };
      const safe = safeArea(bounds);
      const lanes = packLanes(list, ratio, bounds, gapPx, slope);
      const xs = laneXPositions(lanes, side, ratio, bounds, mode === "compact");
      if (!xs) return { feasible: false, reason: t(side === "left" ? "Left side needs more horizontal room" : "Right side needs more horizontal room") };
      for (let laneIndex = 0; laneIndex < lanes.length; laneIndex += 1) {
        const lane = lanes[laneIndex];
        const totalHeight = loadOf(lane, ratio, gapPx);
        if (totalHeight > safe.heightPx + 0.5) return { feasible: false, reason: "Cards exceed usable PDF height" };
        const anchorMean = lane.reduce((sum, item) => sum + item.anchor.y, 0) / Math.max(1, lane.length);
        const center = safe.topPx + safe.heightPx / 2;
        const targetCenterPx = mode === "smart" ? (anchorMean * bounds.height + center) / 2 : center;
        if (!placeColumn(lane, xs[laneIndex], ratio, gapPx, bounds, safe.topPx, bounds.height - safe.bottomPx, targetCenterPx, layout)) {
          return { feasible: false, reason: "Keep map information visible" };
        }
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

    function layoutBoxes(layout, ratio, bounds) {
      const boxes = items.map(item => cardBox(item, layout[item.code], ratio, bounds)).filter(Boolean);
      const safe = safeArea(bounds);
      const protectedAreas = overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds);
      if (boxes.length !== items.length || boxes.some((box, index) => (
        box.x < -0.5 || box.y < safe.topPx - 0.5
        || box.x + box.width > bounds.width + 0.5 || box.y + box.height > bounds.height + 0.5
        || protectedAreas.some(area => overlapsOverviewArea(box, area))
        || boxes.slice(0, index).some(other => overlapsOverviewArea(box, other))
      ))) return null;
      return boxes;
    }

    function connectorRoutes(layout, ratio, bounds, budget, perimeter = false, adaptive = budget === undefined) {
      const boxes = layoutBoxes(layout, ratio, bounds);
      if (!boxes) return null;
      const connectors = items.filter(item => item.anchor.resolved && layout[item.code]).map(item => ({
        code: item.code,
        b: { x: item.anchor.x * bounds.width, y: item.anchor.y * bounds.height },
      }));
      const safe = safeArea(bounds);
      const frame = { x: 0, y: safe.topPx, width: bounds.width, height: safe.heightPx };
      if (connectors.length !== items.length) return null;
      if (perimeter && perimeter === MIXED_PERIMETER_LAYOUT) return routeOverviewPerimeter(connectors, {
        boxes, frame, avoid: overviewConnectorObstacles(stage.dataset.overviewProjectId, { ...bounds, x: 0, y: 0 }), maxObstacleHits: 0,
      });
      if (perimeter) return routeOverviewPerimeter(connectors, {
        boxes, frame, avoid: overviewPerimeterObstacles({ width: bounds.width, height: bounds.height }),
      });
      return routeOverviewConnectors(connectors, {
        boxes, frame, strict: true, adaptive, budget: budget ?? 850, clearance: 4,
        avoid: overviewConnectorObstacles(stage.dataset.overviewProjectId, { ...bounds, x: 0, y: 0 }),
      });
    }

    // Spread the cards over a single column before testing packed/multi-lane
    // layouts: crowded lot endpoints benefit from separate approach corridors.
    function spreadLayout(mode, ratio, gap, bounds, groups, inset = EDGE_PAD_PX, slope = 0, skipLabels = false) {
      const safe = safeArea(bounds);
      const protectedAreas = overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds);
      const layout = {};
      for (const [side, list] of [["left", groups.left], ["right", groups.right]]) {
        if (!list.length) continue;
        const column = [...list].sort((a,b) => a.anchor.y - b.anchor.y
          + slope * (side === "left" ? 1 : -1) * (a.anchor.x - b.anchor.x) * bounds.width / bounds.height || a.code.localeCompare(b.code));
        const width = Math.max(...column.map(item => sized(item, ratio).width));
        const height = Math.max(...column.map(item => sized(item, ratio).height));
        const x = side === "left" ? inset + width / 2 : bounds.width - inset - width / 2;
        const top = safe.topPx + height / 2, bottom = bounds.height - height / 2;
        const step = (bottom-top) / Math.max(1, column.length-1);
        if (column.length > 1 && step < height + gap) return null;
        const blocked = skipLabels ? protectedAreas
          .filter(area => x - width/2 < area.x + area.width + 1 && x + width/2 > area.x - 1)
          .map(area => [area.y - height/2 - 1, area.y + area.height + height/2 + 1])
          .sort((a,b) => a[0]-b[0]) : [];
        const forward = y => {
          for (const [lo,hi] of blocked) if (y > lo && y < hi) y = hi;
          return y;
        };
        const backward = y => {
          for (const [lo,hi] of [...blocked].reverse()) if (y > lo && y < hi) y = lo;
          return y;
        };
        // Compute the latest feasible slot from the bottom, then distribute
        // evenly from the top while skipping any protected label intervals.
        const latest = [];
        let next = bottom;
        for (let i=column.length-1;i>=0;i--) {
          latest[i] = backward(next);
          next = latest[i] - height - gap;
        }
        let previous = top - height - gap;
        for (let i=0;i<column.length;i++) {
          const target = column.length === 1 ? (top+bottom)/2 : top+step*i;
          const earliest = forward(previous+height+gap);
          if (earliest > latest[i]+.001) return null;
          const preferred = forward(clamp(target,earliest,latest[i]));
          const y = preferred <= latest[i] ? preferred : backward(latest[i]);
          if (y < earliest-.001 || y > bottom+.001) return null;
          layout[column[i].code] = { x: x/bounds.width, y: y/bounds.height };
          previous = y;
        }
      }
      return sideContractSatisfied(mode, layout, ratio, bounds) && layoutBoxes(layout, ratio, bounds) ? layout : null;
    }

    function solveSpread(mode, bounds, ratios, gap, limit = 3) {
      // Budget routing per size so a crowded large-card candidate cannot
      // exhaust the search before smaller (but still readable) sizes are tried.
      for (const ratio of ratios) {
        const groups = candidateSplits(mode, ratio, gap);
        let tries = 0;
        const visited = new Set();
        candidates: for (const slope of [0, -0.18, 0.18]) for (const skipLabels of [true,false])
          for (const inset of [EDGE_PAD_PX, 3, 1]) for (const split of groups.slice(0, 5)) {
          const layout = spreadLayout(mode, ratio, gap, bounds, split, inset, slope, skipLabels);
          if (!layout) continue;
          const key = JSON.stringify(items.map(item => layout[item.code]));
          if (visited.has(key)) continue;
          visited.add(key);
          if (++tries > limit) break candidates;
          const routes = connectorRoutes(layout, ratio, bounds, 420, false, true);
          if (!routes || routes.length !== items.length) continue;
          const lanes = Number(split.left.length > 0) + Number(split.right.length > 0);
          return { feasible: true, mode, layout, ratio, gap, lanes,
            score: layoutScore(routes, bounds, ratio, gap, lanes, Math.abs(split.left.length - split.right.length)) };
        }
      }
      return null;
    }

    function solve(mode, attemptLimit = 1050) {
      const bounds = pdfBounds();
      if (!bounds) return { feasible: false, reason: "PDF bounds are not ready" };
      let lastReason = "No safe geometry found";
      const sizes = scaleRatios();
      const gaps = gapCandidates();
      if (items.some(item => !item.anchor.resolved)) return { feasible: false, reason: "All lots need a map position" };
      if (denseRouting()) {
        const spread = solveSpread(mode, bounds, sizes, gaps.at(-1), attemptLimit <= 42 ? 2 : 6);
        if (spread) return spread;
        attemptLimit = Math.min(attemptLimit, 72);
      }
      const airyGap = Math.min(120, Math.max(gaps[0] + 8, 30));
      const quickGaps = [...new Set([
        mode === "compact" ? gaps[0] : airyGap,
        gaps[0], gaps.find(gap => gap <= 24), gaps.find(gap => gap <= 16), gaps.find(gap => gap <= 8), gaps.at(-1),
      ].filter(Number.isFinite))];
      let routeAttempts = 0;
      let best = null;
      let firstFeasibleAttempt = 0;
      const visited = new Set();
      const phases = [[quickGaps, 1024, mode !== "left" && mode !== "right"],
        [quickGaps, 12, false], [gaps, 24, false]];
      searchLayout: for (const [availableGaps, splitCount, singleLane] of phases) {
        for (const ratio of sizes) {
          for (const gapPx of availableGaps) {
            const splits = candidateSplits(mode, ratio, gapPx);
            for (const groups of splits.slice(0, splitCount)) for (const slope of denseRouting() ? [0, -0.18, 0.18] : [0]) {
              const layout = {};
              const left = placeSide(groups.left, "left", mode, ratio, gapPx, bounds, layout, slope);
              if (!left.feasible) { lastReason = left.reason; continue; }
              const right = placeSide(groups.right, "right", mode, ratio, gapPx, bounds, layout, -slope);
              if (!right.feasible) { lastReason = right.reason; continue; }
              if (singleLane && (left.lanes > 1 || right.lanes > 1)) continue;
              if (!sideContractSatisfied(mode, layout, ratio, bounds)) {
                lastReason = t(mode === "left" ? "Left side cannot fit all cards" : "Right side cannot fit all cards");
                continue;
              }
              const signature = JSON.stringify([ratio, items.map(item => layout[item.code])]);
              if (visited.has(signature)) continue;
              visited.add(signature);
              const extraAttempts = denseRouting() ? 32 : items.length <= 10 && mode !== "compact" && best?.gap < ui.gap ? 56 : 16;
              if (++routeAttempts > attemptLimit || (best && routeAttempts > firstFeasibleAttempt + extraAttempts)) break searchLayout;
              const routes = connectorRoutes(layout, ratio, bounds, 420);
              if (routes?.length !== items.length) { lastReason = "Connectors touch or cross"; continue; }
              const lanes = left.lanes + right.lanes;
              const imbalance = Math.abs(groups.left.length - groups.right.length);
              const score = layoutScore(routes, bounds, ratio, gapPx, lanes, imbalance)
                + (denseRouting() ? Math.max(0, 18 - gapPx) / 12 + imbalance * 0.12 + Math.max(0, lanes - 2) : 0);
              if (!best) firstFeasibleAttempt = routeAttempts;
              if (!best || score < best.score) best = { feasible: true, mode, layout, ratio, gap: gapPx, lanes, score };
            }
          }
        }
      }
      if (best) return best;
      if (!denseRouting()) {
        const spread = solveSpread(mode, bounds, sizes, gaps.at(-1), 2);
        if (spread) return spread;
      }
      if (mode === "left" || mode === "right") {
        return { feasible: false, mode, reason: t(mode === "left" ? "{{1}} cards cannot fit on the left" : "{{1}} cards cannot fit on the right", items.length) };
      }
      return { feasible: false, mode, reason: lastReason };
    }

    function supportsCorners() {
      const bounds = pdfBounds();
      return bounds && items.length >= 5 && items.length <= (overviewDiagonalLimit(stage) ? 14 : 12)
        && overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds).length > 0;
    }

    function solveCorners() {
      const bounds = pdfBounds();
      if (!supportsCorners() || items.some(item => !item.anchor.resolved)) {
        return { feasible: false, reason: "All lots need a map position" };
      }
      const safe = safeArea(bounds);
      const gaps = [Math.max(14, ui.gap), ...gapCandidates().filter(gap => gap >= 10)];
      const closest = [...items].sort((a, b) => b.anchor.y - a.anchor.y).slice(0, 6);
      const cornerGroups = closest.flatMap(left => [
        [left, null], [null, left],
        ...closest.filter(right => right !== left).map(right => [left, right]),
      ]);
      for (const ratio of scaleRatios()) {
        const maxWidth = Math.max(...items.map(item => sized(item, ratio).width));
        const maxHeight = Math.max(...items.map(item => sized(item, ratio).height));
        if (maxWidth + EDGE_PAD_PX * 2 > bounds.width * 0.18) continue;
        const bottomTop = bounds.height - EDGE_PAD_PX - maxHeight;
        const sideTop = safe.topPx + EDGE_PAD_PX;
        for (const gap of new Set(gaps)) {
          let best = null;
          for (const corners of cornerGroups) {
            const sides = items.filter(item => !corners.includes(item)).sort((a, b) => a.anchor.x - b.anchor.x);
            for (const leftCount of new Set([Math.floor(sides.length / 2), Math.ceil(sides.length / 2)])) {
              const columns = [sides.slice(0, leftCount), sides.slice(leftCount)];
              const layout = {};
              const fits = columns.every((column, index) => {
                const inset = (EDGE_PAD_PX + Math.max(...column.map(item => sized(item, ratio).width)) / 2) / bounds.width;
                const maxBottom = corners[index] ? bottomTop - gap : bounds.height - EDGE_PAD_PX;
                return placeColumn(column.sort((a, b) => a.anchor.y - b.anchor.y), index ? 1 - inset : inset,
                  ratio, gap, bounds, sideTop, maxBottom, (sideTop + maxBottom) / 2, layout);
              });
              if (!fits) continue;
              corners.forEach((item, index) => {
                if (!item) return;
                layout[item.code] = { x: index ? 0.91 : 0.09, y: (bottomTop + maxHeight / 2) / bounds.height };
              });
              const routes = connectorRoutes(layout, ratio, bounds, 850);
              if (routes?.length !== items.length) continue;
              const score = layoutScore(routes, bounds, ratio, gap, 3, Math.abs(leftCount * 2 - sides.length));
              if (!best || score < best.score) best = {
                feasible: true, mode: "corners", layout, ratio, gap, lanes: 3, score,
                cornerCount: corners.filter(Boolean).length,
              };
            }
          }
          if (best) return best;
        }
      }
      return { feasible: false, reason: "No corner layout keeps the map information visible" };
    }

    function supportsMixedPerimeter() {
      return items.length >= 12;
    }

    function solveMixedPerimeter() {
      const bounds = pdfBounds();
      if (!bounds || items.some(item => !item.anchor.resolved)) return { feasible: false };
      const safe = safeArea(bounds);
      const protectedAreas = overviewProtectedMapAreas(stage.dataset.overviewProjectId,bounds);
      const avoid = overviewConnectorObstacles(stage.dataset.overviewProjectId,{...bounds,x:0,y:0});
      const gaps = [...new Set([Math.max(8,ui.gap),8,6])];
      let attempts = 0;
      for (const ratio of scaleRatios()) {
        const visited = new Set();
        for (const inset of [EDGE_PAD_PX,6,3]) for (const gap of gaps) {
          for (const penalty of [0,.12,.4]) {
            const layout = adaptivePerimeterLayout(items,bounds,safe.topPx,protectedAreas,item=>sized(item,ratio),gap,inset,penalty,avoid);
            if (!layout || !layoutBoxes(layout,ratio,bounds)) continue;
            const key = JSON.stringify(items.map(item=>layout[item.code]));
            if (visited.has(key)) continue;
            visited.add(key);
            if (++attempts > 36) return { feasible:false, reason:"No safe layout found" };
            const routes = connectorRoutes(layout,ratio,bounds,undefined,MIXED_PERIMETER_LAYOUT);
            if (routes?.length === items.length) return { feasible:true, mode:MIXED_PERIMETER_LAYOUT, layout,ratio,gap,lanes:4 };
          }
        }
      }
      return { feasible:false, reason:"No safe layout found" };
    }

    function supportsPerimeter() {
      return items.length === 14 && overviewDiagonalLimit(stage) > 0;
    }

    function solvePerimeter() {
      const bounds = pdfBounds();
      const layout = bounds && overviewPerimeterLayout(items);
      if (!layout) return { feasible: false, reason: "All lots need a map position" };
      const ratio = Math.min(...items.map(item => {
        const size = sized(item, 1);
        return Math.min(bounds.width * 0.054 / size.width, bounds.height * 0.096 / size.height);
      }));
      for (const factor of [1, 0.95, 0.9]) {
        const adjusted = Math.round(items[0].baseScale * ratio * factor * 100) / 100 / items[0].baseScale;
        if (items.some(item => arrangedScale(item, adjusted) < 0.2)) continue;
        const routes = connectorRoutes(layout, adjusted, bounds, undefined, true);
        if (routes?.length === items.length) return { feasible: true, layout, ratio: adjusted };
      }
      return { feasible: false, reason: "No safe layout found" };
    }

    function numberedMarkers(layout, ratio, bounds) {
      const boxes = layoutBoxes(layout, ratio, bounds);
      if (!boxes || items.some(item => !item.anchor.resolved)) return null;
      const saved = readJson(overviewCardLayoutKey(stage), {});
      const lots = numberOverviewLots(items.map(item => ({
        code: item.code, b: { x: item.anchor.x * bounds.width, y: item.anchor.y * bounds.height },
      })), saved);
      const safe = safeArea(bounds);
      const frame = { x: 0, y: safe.topPx, width: bounds.width, height: safe.heightPx };
      return placeOverviewLotNumbers(lots, frame, [...boxes, ...overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds)]);
    }

    function solveLotNumbers() {
      const bounds = pdfBounds();
      if (!bounds || items.some(item => !item.anchor.resolved)) return { feasible: false, reason: "All lots need a map position" };
      const saved = readJson(overviewCardLayoutKey(stage), {});
      if (items.every(item => saved[item.code]?.connectorLayout === LOT_NUMBER_LAYOUT)) {
        const current = Object.fromEntries(items.map(item => {
          const size = sized(item, 1);
          return [item.code, {
            x: (item.card.offsetLeft + size.width / 2 - bounds.x) / bounds.width,
            y: (item.card.offsetTop + size.height / 2 - bounds.y) / bounds.height,
          }];
        }));
        if (numberedMarkers(current, 1, bounds)?.length === items.length) return { feasible: true, layout: current, ratio: 1 };
      }
      const ordered = numberOverviewLots(items.map(item => ({ code: item.code, b: item.anchor })), saved)
        .sort((a, b) => a.number - b.number);
      const rows = Math.ceil(ordered.length / 2);
      const safe = safeArea(bounds).top;
      const start = Math.max(safe + 0.052, 0.32);
      const end = 0.944;
      const step = (end - start) / Math.max(rows - 1, 1);
      const layout = Object.fromEntries(ordered.map(({ code }, index) => {
        const left = index < rows;
        return [code, { x: left ? 0.052 : 0.948, y: start + (index % rows) * step }];
      }));
      const ratio = Math.min(...items.map(item => {
        const size = sized(item, 1);
        return Math.min(bounds.width * 0.087 / size.width, bounds.height * Math.min(step * 0.88, 0.10) / size.height);
      }));
      const adjusted = Math.floor(items[0].baseScale * ratio * 100) / 100 / items[0].baseScale;
      const markers = numberedMarkers(layout, adjusted, bounds);
      if (markers?.length === items.length && items.every(item => arrangedScale(item, adjusted) >= 0.2)) {
        return { feasible: true, layout, ratio: adjusted };
      }
      // For larger inventories, two columns may no longer fit. Reuse the
      // obstacle-aware lane packer instead of shrinking labels below the floor.
      for (const ratio of scaleRatios()) {
        for (const gap of gapCandidates()) {
          for (const groups of candidateSplits("balanced", ratio, gap).slice(0, 5)) {
            const multiLane = {};
            const left = placeSide(groups.left, "left", "compact", ratio, gap, bounds, multiLane);
            const right = placeSide(groups.right, "right", "compact", ratio, gap, bounds, multiLane);
            if (left.feasible && right.feasible && numberedMarkers(multiLane, ratio, bounds)?.length === items.length) {
              return { feasible: true, layout: multiLane, ratio };
            }
          }
        }
      }
      return { feasible: false, reason: "No safe layout found" };
    }

    function solutionFor(mode) {
      if (!solutions.has(mode)) {
        const solution = mode === LOT_NUMBER_LAYOUT ? solveLotNumbers()
          : mode === MIXED_PERIMETER_LAYOUT ? solveMixedPerimeter() : mode === PERIMETER_LAYOUT ? solvePerimeter() : mode === "corners" ? solveCorners() : solve(mode);
        solutions.set(mode, solution);
      }
      return solutions.get(mode);
    }

    function layoutScore(routes, bounds, ratio, gap, lanes, imbalance) {
      const wireCost = routes.reduce((total, route) => total + route.segments.reduce(
        (length, { a, b }) => length + Math.hypot(a.x - b.x, a.y - b.y), 0)
        + Math.max(0, route.segments.length - 1) * 24, 0);
      const labelHits = overviewDiagonalLimit(stage)
        ? countConnectorObstacleHits(routes, overviewRightLabelBoxes({ ...bounds, x: 0, y: 0 })) : 0;
      return labelHits * 1.5 + wireCost / Math.max(routes.length, 1) / bounds.width
        + (1 - (ratio ?? 1)) * 0.9 + Math.max(0, ui.gap - gap) / 180 - Math.min(22, Math.max(0, gap - ui.gap)) / 260 + lanes * 0.12 + imbalance * 0.018;
    }

    function findSolution(preferred) {
      solutions.clear();
      // Dense inventory: maximize readable card size around all four edges first.
      if (supportsMixedPerimeter() && solutionFor(MIXED_PERIMETER_LAYOUT).feasible) return MIXED_PERIMETER_LAYOUT;
      const modes = [preferred, ...MODES.filter(mode => mode !== preferred)];
      const first = modes.filter(mode => !denseRouting() || MODES.slice(0, 3).includes(mode)).find(mode => {
        if (denseRouting() && mode !== preferred) solutions.set(mode, solve(mode, 42));
        return solutionFor(mode)?.feasible;
      });
      if (!first) {
        if (solutionFor(LOT_NUMBER_LAYOUT).feasible) return LOT_NUMBER_LAYOUT;
        return supportsCorners() && solutionFor("corners").feasible ? "corners" : undefined;
      }
      let best = first;
      if (denseRouting()) return best;
      for (const mode of MODES.slice(0, 3)) {
        if (solutions.has(mode)) continue;
        const candidate = solve(mode, 42);
        if (candidate.feasible) {
          solutions.set(mode, candidate);
          if (candidate.score < solutions.get(best).score) best = mode;
        }
      }
      const existing = solutions.get(best);
      if (!denseRouting() && supportsCorners() && existing.gap < ui.gap) {
        const corners = solutionFor("corners");
        if (corners.feasible && corners.gap > existing.gap && corners.ratio >= existing.ratio * 0.95) return "corners";
      }
      return best;
    }

    function solveAffected() {
      const bounds = pdfBounds();
      const affected = new Set([
        ...readArtworkCoverage(stage).connectors,
        ...items.filter(item => item.card.classList.contains("pf-card-selected")).map(item => item.code),
      ]);
      if (!bounds || !affected.size) return { reason: "Select a card or fix a missing connector to rearrange this area" };
      if (items.some(item => affected.has(item.code) && !item.anchor.resolved)) {
        return { reason: "Place the missing connector endpoints first" };
      }

      const original = Object.fromEntries(items.map(item => {
        const { width, height } = sized(item, null);
        return [item.code, {
          x: (item.card.offsetLeft + width / 2 - bounds.x) / bounds.width,
          y: (item.card.offsetTop + height / 2 - bounds.y) / bounds.height,
        }];
      }));
      const step = Math.max(8, ui.gap);
      const offsets = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, 1], [-1, 1], [1, -1]];
      const targets = [...affected].filter(code => Object.hasOwn(original, code));
      const groups = targets.length === 1 ? [targets] : [...targets.map(code => [code]), targets];
      let best = null;
      let attempts = 0;
      searchLocal: for (const [dx, dy] of offsets) {
        for (const codes of dx || dy ? groups : [[]]) {
          if (++attempts > 65) break searchLocal;
          const layout = { ...original };
          for (const code of codes) {
            const { x, y } = original[code];
            layout[code] = { x: x + dx * step / bounds.width, y: y + dy * step / bounds.height };
          }
          const routes = connectorRoutes(layout, null, bounds, 500);
          if (!routes) continue;
          const movement = Math.hypot(dx, dy) * step * codes.length;
          const score = layoutScore(routes, bounds, null, ui.gap, 0, 0) + movement / bounds.width;
          if (!best || score < best.score) best = { feasible: true, mode: "smart", layout, ratio: null, affected, score };
        }
      }
      return best || { reason: "No safe local layout. Try rearranging all cards." };
    }

    function modeLabel(mode) {
      if (mode === LOT_NUMBER_LAYOUT) return "Lot numbers";
      if (mode === PERIMETER_LAYOUT || mode === MIXED_PERIMETER_LAYOUT) return "Connector lines";
      return mode === "corners" ? "Lower corners"
        : mode === "smart" ? "Smart L/R"
        : mode === "balanced" ? "Balanced"
          : mode === "compact" ? "Compact"
            : mode === "left" ? "All left" : "All right";
    }

    function syncModeButtons() {
      overlay?.querySelectorAll("[data-arrange-mode]").forEach((button) => {
        const solution = solutions.get(button.dataset.arrangeMode);
        button.disabled = solution?.feasible === false;
        button.setAttribute("aria-disabled", String(button.disabled));
        button.title = t(solution?.reason || "Preview this layout");
        const small = button.querySelector("small");
        if (small) small.dataset.baseText ||= small.textContent;
        if (small) small.textContent = !solution || solution.feasible
          ? `${small.dataset.baseText}${solution?.gap < ui.gap ? " · " + t("Auto gap {{1}} px", solution.gap) : ""}`
          : t("Not feasible · {{1}}", t(solution.reason || "insufficient space"));
      });
    }

    function renderEmptyState() {
      if (!canvas) return;
      const reasons = MODES
        .map((mode) => solutions.get(mode)?.reason)
        .filter(Boolean);
      const reason = selectedSolution?.reason || reasons[0] || "No safe geometry found";
      canvas.innerHTML = `<div style="height:100%;display:grid;place-items:center;padding:32px;text-align:center;color:#666;font-size:13px;line-height:1.5"><div><strong style="display:block;color:#222;margin-bottom:6px">${t("No safe layout found")}</strong><span data-arrange-reason></span></div></div>`;
      canvas.querySelector("[data-arrange-reason]").textContent = t(reason);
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
      reservedLabel.textContent = t("Reserved banner area");
      reserved.appendChild(reservedLabel);
      canvas.appendChild(reserved);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.classList.add("pf-arrange-preview-lines");
      svg.setAttribute("viewBox", `0 0 ${bounds.width} ${bounds.height}`);
      svg.setAttribute("preserveAspectRatio", "none");
      canvas.appendChild(svg);

      const numbered = selectedMode === LOT_NUMBER_LAYOUT;
      const markers = numbered ? numberedMarkers(selectedSolution.layout, selectedSolution.ratio, bounds) : null;
      if (markers) renderOverviewLotMarkers(svg, markers);
      const labels = new Map(markers?.map(marker => [marker.code, marker.label]));
      const routes = numbered ? null
        : connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds, undefined, selectedMode === MIXED_PERIMETER_LAYOUT ? MIXED_PERIMETER_LAYOUT : selectedMode === PERIMETER_LAYOUT);
      const routeByCode = new Map((routes || []).map(route => [route.code, route.points]));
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
          if (event.button !== 0 || chip.disabled) return;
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

      overlay.querySelectorAll("[data-arrange-mode]").forEach((button) => {
        const active = button.dataset.arrangeMode === selectedMode;
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
      });
      const label = overlay.querySelector("[data-arrange-mode-label]");
      if (label) label.textContent = selectedSolution.affected ? t("Affected area") : t(modeLabel(selectedMode));
      const conflicts = numbered ? markers?.length !== items.length : routes?.length !== items.length;
      const sideOk = sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds);
      const hint = overlay.querySelector("[data-arrange-hint]");
      hint.textContent = t(numbered ? "Match the number on each card to its lot. Drag a card to adjust the layout."
        : "Auto Arrange keeps cards below the header and checks each connector from card to lot. Preferred gap is reduced automatically when needed. All left/right stay strict.");
      const gapControl = overlay.querySelector(".pf-arrange-gap-control");
      gapControl.hidden = numbered;
      const footer = overlay.querySelector("footer>span");
      const percent = Math.round((items[0]?.baseScale || 1) * selectedSolution.ratio * 100);
      const gapText = selectedSolution.gap < ui.gap ? t("Auto gap {{1}} px", selectedSolution.gap) : t("{{1}} px gap", selectedSolution.gap);
      if (footer) {
        const coverage = numbered ? t("{{1}}/{{2}} numbered lots", markers?.length || 0, items.length)
          : t("{{1}}/{{2}} preview connectors", routes?.length || 0, items.length);
        footer.textContent = selectedSolution.affected
          ? `${coverage} · ${t("{{1}} cards can move", selectedSolution.affected.size)}`
          : numbered || selectedMode === PERIMETER_LAYOUT ? coverage
          : [coverage, gapText, (selectedMode === "corners" ? t("{{1}} cards in lower corners", selectedSolution.cornerCount) : t(selectedSolution.lanes === 1 ? "{{1}} lane" : "{{1}} lanes", selectedSolution.lanes)), Math.abs(selectedSolution.ratio - 1) > 0.001 ? t("Auto fit {{1}}%", percent) : ""].filter(Boolean).join(" · ");
      }
      const apply = overlay.querySelector("[data-arrange-apply]");
      if (apply) {
        apply.disabled = conflicts || !sideOk;
        apply.textContent = t(!sideOk ? "Keep cards on selected side" : conflicts ? (numbered ? "No safe layout found" : "Resolve connector conflict") : "Apply layout");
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
      if (!items.length || (selectedMode !== PERIMETER_LAYOUT && selectedMode !== MIXED_PERIMETER_LAYOUT && selectedMode !== LOT_NUMBER_LAYOUT && Math.abs(ratio - 1) < 0.001 && currentGroup() !== ALL_OVERVIEW_GROUP)) return;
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
      if (!selectedSolution?.feasible || (overlay && activeLayer() !== previewLayer)) return;
      if (items.some(item => readJson(`${overviewCardLayoutKey(stage)}:connector-routes`, {})[item.code]?.locked)) {
        window.alert("Mở khóa dây nối trước khi áp dụng Auto Arrange / Unlock connectors before applying Auto Arrange.");
        return;
      }
      const bounds = pdfBounds();
      if (!bounds) return;
      if (!sideContractSatisfied(selectedMode, selectedSolution.layout, selectedSolution.ratio, bounds)) return;
      const numbered = selectedMode === LOT_NUMBER_LAYOUT;
      const markers = numbered ? numberedMarkers(selectedSolution.layout, selectedSolution.ratio, bounds) : null;
      const routes = numbered ? null
        : connectorRoutes(selectedSolution.layout, selectedSolution.ratio, bounds, undefined, selectedMode === MIXED_PERIMETER_LAYOUT ? MIXED_PERIMETER_LAYOUT : selectedMode === PERIMETER_LAYOUT);
      if (numbered ? markers?.length !== items.length : routes?.length !== items.length) return;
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
          if (selectedMode === PERIMETER_LAYOUT || selectedMode === MIXED_PERIMETER_LAYOUT) layout[item.code].connectorLayout = selectedMode;
          else layout[item.code].connectorLayout = "orthogonal";
        }
        delete layout[item.code].width;
        delete layout[item.code].height;
      });
      localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(layout));
      if (!numbered && !selectedSolution.affected) {
        const key = `${overviewCardLayoutKey(stage)}:connector-routes`;
        const preferences = readJson(key, {});
        items.forEach(item => { if (preferences[item.code]?.mode !== "manual") delete preferences[item.code]; });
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
      previewLayer = null;
    }

    function updatePreview() {
      overlay.querySelectorAll("[data-arrange-scope]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.arrangeScope === scope));
      });
      overlay.querySelector("[data-arrange-full-options]").hidden = scope === "affected";
      if (scope === "affected") {
        selectedMode = "smart";
        selectedSolution = solveAffected();
        if (selectedSolution.feasible) { renderSelected(); return; }
      } else {
        const mode = findSolution("smart");
        syncModeButtons();
        if (mode) { selectMode(mode); return; }
        selectedSolution = null;
      }
      renderEmptyState();
      overlay.querySelector(".pf-arrange-gap-control").hidden = false;
      overlay.querySelector("footer>span").textContent = "";
      const apply = overlay.querySelector("[data-arrange-apply]");
      apply.disabled = true;
      apply.textContent = t("No feasible layout");
    }

    function openPreview() {
      if (disposed || !syncStage()) return;
      items = captureItems();
      if (!items.length) return;
      closePreview();
      scope = "all";
      previewLayer = activeLayer();
      overlay = document.createElement("div");
      overlay.className = "pf-arrange-preview-overlay";
      overlay.innerHTML = `
        <section class="pf-arrange-preview-panel" role="dialog" aria-modal="true" data-ui-label="Arrange preview">
          <header><div><span data-ui-text="AUTO ARRANGE"></span><strong data-ui-text="Choose a layout solution"></strong></div><button type="button" data-arrange-close data-ui-label="Close">×</button></header>
          <div class="pf-arrange-preview-body">
            <div class="pf-arrange-preview-map-wrap">
              <div class="pf-arrange-preview-map-head"><span data-ui-text="Layout preview"></span><b data-arrange-mode-label>${t("Smart L/R")}</b></div>
              <div class="pf-arrange-preview-map"></div>
              <small data-arrange-hint></small>
            </div>
            <aside class="pf-arrange-preview-modes">
              <div class="pf-arrange-scope" role="group" aria-label="${t("Arrange scope")}">
                <button type="button" data-arrange-scope="affected">${t("Rearrange affected area")}</button>
                <button type="button" data-arrange-scope="all">${t("Rearrange all")}</button>
              </div>
              <div class="pf-arrange-full-options" data-arrange-full-options>
              <label class="pf-arrange-gap-control"><span data-ui-text="Preferred gap"></span><input data-arrange-gap type="number" min="${denseRouting() ? 6 : 0}" max="120" step="1" value="${denseRouting() ? Math.max(6, ui.gap) : ui.gap}"><b>px</b></label>
              <button type="button" data-arrange-mode="smart"><strong data-ui-text="Smart L/R"></strong><small data-ui-text="Follow lot side first, then solve conflicts"></small></button>
              <button type="button" data-arrange-mode="balanced"><strong data-ui-text="Balanced"></strong><small data-ui-text="Balance visual load across both sides"></small></button>
              <button type="button" data-arrange-mode="compact"><strong data-ui-text="Compact"></strong><small data-ui-text="Balanced with tighter lane spacing"></small></button>
              <button type="button" data-arrange-mode="left"><strong data-ui-text="All left"></strong><small data-ui-text="Every card must stay completely on the left"></small></button>
              <button type="button" data-arrange-mode="right"><strong data-ui-text="All right"></strong><small data-ui-text="Every card must stay completely on the right"></small></button>
              </div>
            </aside>
          </div>
          <footer><span>${t("{{1}} cards · finding solutions", items.length)}</span><div><button type="button" data-arrange-cancel data-ui-text="Cancel"></button><button type="button" class="primary" data-arrange-apply data-ui-text="Apply layout"></button></div></footer>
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
        overlay.querySelector("[data-arrange-mode]").before(button);
      }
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
        if (!event.target.matches("[data-arrange-gap]")) return;
        ui.gap = clamp(event.target.value, denseRouting() ? 6 : 0, 120);
        localStorage.setItem(ARRANGE_UI_KEY, JSON.stringify(ui));
        updatePreview();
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

