import { connectorsConflict } from "./overviewConnectorGeometry.js";
import { overlapsOverviewArea } from "./overviewProtectedMapAreas.js";

export const LOT_NUMBER_LAYOUT = "lot-numbers";
const SVG_NS = "http://www.w3.org/2000/svg";

export function numberOverviewLots(lots, saved = {}) {
  const ordered = [...lots].sort((a, b) => a.b.y - b.b.y || a.b.x - b.b.x || a.code.localeCompare(b.code));
  const assigned = new Map();
  const used = new Set();
  for (const { code } of ordered) {
    const number = saved[code]?.lotNumber;
    if (Number.isInteger(number) && number > 0 && !used.has(number)) {
      assigned.set(code, number);
      used.add(number);
    }
  }
  let next = 1;
  return ordered.map(lot => {
    if (!assigned.has(lot.code)) {
      while (used.has(next)) next++;
      assigned.set(lot.code, next++);
    }
    return { ...lot, number: assigned.get(lot.code) };
  });
}

export function placeOverviewLotNumbers(lots, frame, obstacles) {
  const radius = frame.width * 0.0087;
  const crowded = (lot, other) => Math.hypot(lot.b.x - other.b.x, lot.b.y - other.b.y) < radius * 2.4;
  const ordered = [...lots].sort((a, b) => lots.filter(other => crowded(b, other)).length
    - lots.filter(other => crowded(a, other)).length || a.number - b.number);
  const markers = [];
  for (const lot of ordered) {
    const distances = lots.some(other => other !== lot && crowded(lot, other)) ? [1.45, 2.45, 3.65, 5, 6.5] : [0, 1.45, 2.45, 3.65, 5, 6.5];
    const options = distances.flatMap(distance => Array.from({ length: distance ? 24 : 1 }, (_, index) => {
      const angle = -Math.PI / 2 + index * Math.PI / 12;
      return { x: lot.b.x + Math.cos(angle) * distance * radius, y: lot.b.y + Math.sin(angle) * distance * radius };
    }));
    const point = options.find(point => {
      if (point.x - radius < frame.x || point.y - radius < frame.y
        || point.x + radius > frame.x + frame.width || point.y + radius > frame.y + frame.height) return false;
      const box = { x: point.x - radius, y: point.y - radius, width: radius * 2, height: radius * 2 };
      return !obstacles.some(area => overlapsOverviewArea(box, area))
        && lots.every(other => other === lot || Math.hypot(point.x - other.b.x, point.y - other.b.y) > radius * 1.15)
        && markers.every(other => Math.hypot(point.x - other.x, point.y - other.y) >= radius * 2.3
          && (point.x === lot.b.x && point.y === lot.b.y || other.x === other.b.x && other.y === other.b.y
            || !connectorsConflict({ a: point, b: lot.b }, { a: other, b: other.b })));
    });
    if (!point) continue;
    markers.push({ ...lot, ...point, radius, label: String(lot.number).padStart(2, "0") });
  }
  return markers;
}

export function overviewLotSvg(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

export function renderOverviewLotMarkers(svg, markers) {
  for (const { code, x, y, b, radius, label } of markers) {
    const group = overviewLotSvg("g", { class: "pf-numbered-lot", "data-unit-code": code, "data-lot-number": label });
    if (x !== b.x || y !== b.y) {
      group.append(
        overviewLotSvg("line", { x1: b.x, y1: b.y, x2: x, y2: y, stroke: "#193c39", "stroke-width": radius * 0.14 }),
        overviewLotSvg("circle", { cx: b.x, cy: b.y, r: radius * 0.25, fill: "#105f55", stroke: "#fff", "stroke-width": radius * 0.13 }),
      );
    }
    const text = overviewLotSvg("text", {
      x, y: y + radius * 0.33, "font-size": radius, "font-family": "Arial, sans-serif",
      "font-weight": 700, "text-anchor": "middle", fill: "#fff",
    });
    text.textContent = label;
    group.append(overviewLotSvg("circle", { cx: x, cy: y, r: radius, fill: "#105f55", stroke: "#fff", "stroke-width": radius * 0.14 }), text);
    svg.append(group);
  }
}
