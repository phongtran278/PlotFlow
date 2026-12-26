import { overviewConnectorObstacles, overviewProtectedMapAreas, overviewRightLabelBoxes, overlapsOverviewArea } from "./overviewProtectedMapAreas.js";
import { countConnectorObstacleHits, routeDenseOverviewGrid, routeOverviewConnectors, routeOverviewPerimeter } from "./overviewConnectorGeometry.js";
import { PERIMETER_LAYOUT, MIXED_PERIMETER_LAYOUT, DENSE_GRID_LAYOUT, assignOverviewSlots, adaptivePerimeterLayout, overviewPerimeterLayout, overviewPerimeterObstacles } from "./overviewPerimeterLayout.js";
import { LOT_NUMBER_LAYOUT, numberOverviewLots, placeOverviewLotNumbers } from "./overviewLotNumbers.js";

const EDGE_PAD_PX = 14;
export const CENTER_PAD_PX = 18;
const LANE_GAP_PX = 16;
const MIN_AUTO_SCALE = 0.42;
export const MODES = ["smart", "balanced", "compact", "left", "right"];

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

export function createOverviewArrangeSolver({ items, bounds, topPx, projectId, combined, diagonalLimit, gapPreference, saved, affectedCodes = [] }) {
  const solutions = new Map();
  const safeArea = () => ({
    topPx,
    bottomPx: 0,
    top: topPx / bounds.height,
    bottom: 0,
    heightPx: Math.max(1, bounds.height - topPx),
  });

  function arrangedScale(item, ratio) {
    if (ratio === null) return item.baseScale;
    return combined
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
    const minimum = dense ? 0.20 : diagonalLimit > 0 ? 0.26 : MIN_AUTO_SCALE;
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
    const preferred = clamp(gapPreference, denseRouting() ? 6 : 0, 120);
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
    const protectedAreas = overviewProtectedMapAreas(projectId, bounds);
    const blocked = protectedAreas.flatMap(area =>
      cards.filter(card => card.x < area.x + area.width + 1 && card.x + card.width > area.x - 1)
        .map(card => [area.y - card.y - card.height - 1, area.y + area.height - card.y + 1]));
    const starts = [preferred, ...blocked.flat()]
      .filter(start => start >= minTop && start <= maxStart && !blocked.some(([a, b]) => start > a && start < b))
      .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    if (!starts.length) {
      if (!diagonalLimit) return false;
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
    if (!xs) return { feasible: false, reason: side === "left" ? "Left side needs more horizontal room" : "Right side needs more horizontal room" };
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
    const protectedAreas = overviewProtectedMapAreas(projectId, bounds);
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
    if (perimeter === DENSE_GRID_LAYOUT) return routeDenseOverviewGrid(connectors, {
      boxes, frame, avoid: overviewConnectorObstacles(projectId, { ...bounds, x: 0, y: 0 }),
    });
    if (perimeter === MIXED_PERIMETER_LAYOUT) return routeOverviewPerimeter(connectors, {
      boxes, frame, avoid: overviewConnectorObstacles(projectId, { ...bounds, x: 0, y: 0 }), maxObstacleHits: 0,
    });
    if (perimeter) return routeOverviewPerimeter(connectors, {
      boxes, frame, avoid: overviewPerimeterObstacles({ width: bounds.width, height: bounds.height }),
    });
    return routeOverviewConnectors(connectors, {
      boxes, frame, strict: true, adaptive, budget: budget ?? 850, clearance: 4,
      avoid: overviewConnectorObstacles(projectId, { ...bounds, x: 0, y: 0 }),
    });
  }

  // Spread the cards over a single column before testing packed/multi-lane
  // layouts: crowded lot endpoints benefit from separate approach corridors.
  function spreadLayout(mode, ratio, gap, bounds, groups, inset = EDGE_PAD_PX, slope = 0, skipLabels = false) {
    const safe = safeArea(bounds);
    const protectedAreas = overviewProtectedMapAreas(projectId, bounds);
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
              lastReason = mode === "left" ? "Left side cannot fit all cards" : "Right side cannot fit all cards";
              continue;
            }
            const signature = JSON.stringify([ratio, items.map(item => layout[item.code])]);
            if (visited.has(signature)) continue;
            visited.add(signature);
            const extraAttempts = denseRouting() ? 32 : items.length <= 10 && mode !== "compact" && best?.gap < gapPreference ? 56 : 16;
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
      return { feasible: false, mode, reason: mode === "left" ? "{{1}} cards cannot fit on the left" : "{{1}} cards cannot fit on the right" };
    }
    return { feasible: false, mode, reason: lastReason };
  }

  function supportsCorners() {
    return bounds && items.length >= 5 && items.length <= (diagonalLimit ? 14 : 12)
      && overviewProtectedMapAreas(projectId, bounds).length > 0;
  }

  function solveCorners() {
    if (!supportsCorners() || items.some(item => !item.anchor.resolved)) {
      return { feasible: false, reason: "All lots need a map position" };
    }
    const safe = safeArea(bounds);
    const gaps = [Math.max(14, gapPreference), ...gapCandidates().filter(gap => gap >= 10)];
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
    return items.length >= 5;
  }

  function solveMixedPerimeter() {
    if (!bounds || items.some(item => !item.anchor.resolved)) return { feasible: false, reason: "All lots need a map position" };
    const protectedAreas = overviewProtectedMapAreas(projectId, bounds);
    const avoid = overviewConnectorObstacles(projectId, { ...bounds, x: 0, y: 0 });
    const preferredGap = Math.max(6, gapPreference);
    const variants = [[preferredGap, 14, 0], [8, 6, 0], [6, 3, 0], [6, 1, 0],
      [8, 14, 0], [6, 6, .12], [6, 14, .12], [8, 6, .4], [8, 3, .4]];
    const seen = new Set();
    let attempts = 0;
    const scale = Math.max(...items.map(item => item.baseScale));
    const ratios = [...new Set([...scaleRatios(), .40 / scale, .38 / scale, .36 / scale, .34 / scale])].sort((a,b) => b-a);
    for (const ratio of ratios) {
      if (Math.min(...items.map(item => arrangedScale(item, ratio))) < .34) break;
      for (const [gap, inset, penalty] of variants) {
        const layout = adaptivePerimeterLayout(items, bounds, topPx, protectedAreas,
          item => sized(item, ratio), gap, inset, penalty, avoid);
        if (!layout || !layoutBoxes(layout, ratio, bounds)) continue;
        const key = JSON.stringify([ratio, items.map(item => layout[item.code])]);
        if (seen.has(key)) continue;
        seen.add(key);
        if (++attempts > 36) return { feasible: false, reason: "No readable connector layout fits this group" };
        const routes = connectorRoutes(layout, ratio, bounds, undefined, MIXED_PERIMETER_LAYOUT);
        if (routes?.length === items.length) return { feasible: true, layout, ratio, gap, lanes: 4, routes };
      }
    }
    return { feasible: false, reason: "No readable connector layout fits this group" };
  }

  function supportsPerimeter() {
    return items.length === 14 && diagonalLimit > 0;
  }

  function solvePerimeter() {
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
    const lots = numberOverviewLots(items.map(item => ({
      code: item.code, b: { x: item.anchor.x * bounds.width, y: item.anchor.y * bounds.height },
    })), saved);
    const safe = safeArea(bounds);
    const frame = { x: 0, y: safe.topPx, width: bounds.width, height: safe.heightPx };
    return placeOverviewLotNumbers(lots, frame, [...boxes, ...overviewProtectedMapAreas(projectId, bounds)]);
  }

  function* gridLayouts(guard, variants, shifts, ratios = scaleRatios()) {
    const { width, height } = bounds;
    const protectedAreas = overviewProtectedMapAreas(projectId, bounds);
    const obstacles = [...protectedAreas, ...items.map(({ anchor }) => ({
      x: anchor.x * width - guard, y: anchor.y * height - guard,
      width: guard * 2, height: guard * 2,
    }))];
    for (const ratio of ratios) {
      const w = Math.max(...items.map(item => sized(item, ratio).width));
      const h = Math.max(...items.map(item => sized(item, ratio).height));
      for (const [gap, inset] of variants) {
        const dx = w + gap, dy = h + gap;
        const columns = Math.floor((width - inset * 2 + gap) / dx);
        const rows = Math.floor((height - topPx - inset * 2 + gap) / dy);
        if (columns < 1 || rows < 1 || columns * rows < items.length) continue;
        const extraX = width - inset * 2 - (columns * dx - gap);
        const extraY = height - topPx - inset * 2 - (rows * dy - gap);
        for (const [fx, fy] of shifts) {
          const slots = Array.from({ length: columns * rows }, (_, index) => ({
            x: inset + extraX * fx + index % columns * dx,
            y: topPx + inset + extraY * fy + Math.floor(index / columns) * dy,
            width: w, height: h,
          })).filter(box => !obstacles.some(area => overlapsOverviewArea(box, area)));
          if (slots.length >= items.length) yield { ratio, w, h, slots, gap, columns };
        }
      }
    }
  }

  function solveNumberedGrid() {
    const { width, height } = bounds;
    const ordered = numberOverviewLots(items.map(({ code, anchor }) => ({ code, b: anchor })), saved)
      .sort((a, b) => a.number - b.number);
    const variants = [8, 6, 4, 3].flatMap(gap => [6, 3, 1].map(inset => [gap, inset]));
    const shifts = [0, .25, .5, .75, 1].flatMap(x => [0, .5, 1].map(y => [x, y]));
    for (const { ratio, w, h, slots } of gridLayouts(width * .024, variants, shifts)) {
      const edgeDistance = box => Math.min(box.x, width - box.x - w, box.y - topPx, height - box.y - h);
      const positions = slots.sort((a, b) => edgeDistance(a) - edgeDistance(b))
        .slice(0, items.length).sort((a, b) => a.x - b.x || a.y - b.y);
      const layout = Object.fromEntries(ordered.map(({ code }, index) => [code, {
        x: (positions[index].x + w / 2) / width, y: (positions[index].y + h / 2) / height,
      }]));
      const markers = numberedMarkers(layout, ratio, bounds);
      if (markers?.length === items.length) return { feasible: true, layout, ratio, markers };
    }
    return null;
  }

  function solveDenseWires(mode) {
    if (!denseRouting() || items.some(item => !item.anchor.resolved)) return null;
    const sizes = scaleRatios().filter(ratio => items.every(item => arrangedScale(item, ratio) >= .34 - 1e-6));
    const variants = [[4, 3], [6, 3], [3, 1], [4, 1], [3, 3], [6, 1]];
    const shifts = [[.75, 1], [.75, 0], [.5, .5], [0, 0], [1, 1], [.25, 1],
      ...[0, .25, .5, .75, 1].flatMap(x => [0, .5, 1].map(y => [x, y]))];
    let attempts = 0;
    const seen = new Set();
    const attemptsBySize = new Map();
    for (const { ratio, w, h, slots, gap, columns } of gridLayouts(4, variants, shifts, sizes)) {
      const layout = assignOverviewSlots(items, slots.map(slot => ({
        x: slot.x + w / 2, y: slot.y + h / 2,
      })), bounds);
      if (!layout) continue;
      const left = Object.values(layout).filter(point => point.x < .5).length;
      if (mode === "smart" && Math.min(left, items.length - left) < items.length / 3) continue;
      const sizeKey = items.map(item => arrangedScale(item, ratio).toFixed(5)).join(",");
      const sizeAttempts = attemptsBySize.get(sizeKey) ?? 0;
      // Reserve attempts for lower scales instead of spending the entire budget on one size.
      if (sizeAttempts >= 4) continue;
      const key = JSON.stringify([sizeKey, layout]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (++attempts > 28) break;
      attemptsBySize.set(sizeKey, sizeAttempts + 1);
      const routes = connectorRoutes(layout, ratio, bounds, undefined, DENSE_GRID_LAYOUT);
      if (routes?.length === items.length) return { feasible: true, layout, ratio, routes, gap, lanes: columns, routing: DENSE_GRID_LAYOUT };
    }
    return null;
  }

  function solveLotNumbers() {
    if (!bounds || items.some(item => !item.anchor.resolved)) return { feasible: false, reason: "All lots need a map position" };
    if (items.every(item => saved[item.code]?.connectorLayout === LOT_NUMBER_LAYOUT)) {
      const current = Object.fromEntries(items.map(item => {
        const size = sized(item, 1);
        return [item.code, {
          x: (item.left + size.width / 2 - bounds.x) / bounds.width,
          y: (item.top + size.height / 2 - bounds.y) / bounds.height,
        }];
      }));
      if (numberedMarkers(current, 1, bounds)?.length === items.length) return { feasible: true, layout: current, ratio: 1 };
    }
    const grid = solveNumberedGrid();
    if (grid) return grid;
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

  function solveReadableWires() {
    const perimeter = solveMixedPerimeter();
    return perimeter.feasible ? perimeter : solveDenseWires(MIXED_PERIMETER_LAYOUT) ?? perimeter;
  }

  function solutionFor(mode) {
    if (!solutions.has(mode)) {
      const solution = mode === LOT_NUMBER_LAYOUT ? solveLotNumbers()
        : mode === MIXED_PERIMETER_LAYOUT ? solveReadableWires() : mode === PERIMETER_LAYOUT ? solvePerimeter() : mode === "corners" ? solveCorners() : mode === "smart" ? solveDenseWires(mode) ?? solve(mode) : solve(mode);
      solutions.set(mode, solution);
    }
    return solutions.get(mode);
  }

  function layoutScore(routes, bounds, ratio, gap, lanes, imbalance) {
    const wireCost = routes.reduce((total, route) => total + route.segments.reduce(
      (length, { a, b }) => length + Math.hypot(a.x - b.x, a.y - b.y), 0)
      + Math.max(0, route.segments.length - 1) * 24, 0);
    const labelHits = diagonalLimit
      ? countConnectorObstacleHits(routes, overviewRightLabelBoxes({ ...bounds, x: 0, y: 0 })) : 0;
    return labelHits * 1.5 + wireCost / Math.max(routes.length, 1) / bounds.width
      + (1 - (ratio ?? 1)) * 0.9 + Math.max(0, gapPreference - gap) / 180 - Math.min(22, Math.max(0, gap - gapPreference)) / 260 + lanes * 0.12 + imbalance * 0.018;
  }

  function validateSolution(mode, solution) {
    if (!solution?.feasible) return solution;
    if (mode === LOT_NUMBER_LAYOUT) {
      const markers = solution.markers ?? numberedMarkers(solution.layout, solution.ratio, bounds);
      return markers?.length === items.length ? { ...solution, markers }
        : { feasible: false, reason: "No safe layout found" };
    }

    const routes = solution.routes ?? connectorRoutes(solution.layout, solution.ratio, bounds, undefined,
      solution.routing ?? (mode === MIXED_PERIMETER_LAYOUT ? mode : mode === PERIMETER_LAYOUT));
    return routes?.length === items.length ? { ...solution, routes }
      : { feasible: false, reason: "Connectors touch or cross" };
  }

  function findSolution() {
    if (items.some(item => !item.anchor.resolved)) {
      return { solution: { feasible: false, reason: "All lots need a map position" } };
    }
    // Prefer full wires at a readable size. On a tight map, try numbers before shrinking further.
    const modes = [
      ...(supportsMixedPerimeter() ? [MIXED_PERIMETER_LAYOUT] : []),
      ...(items.length >= 5 ? [LOT_NUMBER_LAYOUT] : []),
      ...MODES.slice(0, 3),
      ...(supportsCorners() ? ["corners"] : []),
    ];
    for (const mode of modes) {
      const candidate = MODES.includes(mode) ? solve(mode, 64) : solutionFor(mode);
      const solution = validateSolution(mode, candidate);
      if (solution?.feasible) return { mode, solution };
    }
    return { solution: { feasible: false, reason: "No safe layout found" } };
  }

  function resolve(mode) {
    if (mode === "automatic") return findSolution();
    if (mode === "initial-wires") mode = supportsMixedPerimeter() ? MIXED_PERIMETER_LAYOUT : "smart";
    const candidate = mode === "affected" ? solveAffected() : solutionFor(mode);
    const solution = validateSolution(mode, candidate);
    return { mode: mode === "affected" ? "smart" : mode, solution };
  }

  function solveAffected() {
    const affected = new Set(affectedCodes);
    if (!bounds || !affected.size) return { reason: "Select a card or fix a missing connector to rearrange this area" };
    if (items.some(item => affected.has(item.code) && !item.anchor.resolved)) {
      return { reason: "Place the missing connector endpoints first" };
    }

    const original = Object.fromEntries(items.map(item => {
      const { width, height } = sized(item, null);
      return [item.code, {
        x: (item.left + width / 2 - bounds.x) / bounds.width,
        y: (item.top + height / 2 - bounds.y) / bounds.height,
      }];
    }));
    const step = Math.max(8, gapPreference);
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
        const score = layoutScore(routes, bounds, null, gapPreference, 0, 0) + movement / bounds.width;
        if (!best || score < best.score) best = { feasible: true, mode: "smart", layout, ratio: null, affected, score };
      }
    }
    return best || { reason: "No safe local layout. Try rearranging all cards." };
  }


  return { arrangedScale, sized, denseRouting, supportsCorners, supportsMixedPerimeter, supportsPerimeter,
    sideContractSatisfied, numberedMarkers, connectorRoutes, scaleRatios, layoutBoxes, resolve };
}
