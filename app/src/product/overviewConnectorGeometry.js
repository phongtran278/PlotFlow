export function connectorStartPoint(left, top, width, height, anchorX, anchorY) {
  const centerX = left + width / 2;
  const centerY = top + height / 2;
  const dx = anchorX - centerX;
  const dy = anchorY - centerY;
  const denominator = Math.max(
    Math.abs(dx) / Math.max(width / 2, 0.0001),
    Math.abs(dy) / Math.max(height / 2, 0.0001),
    0.0001,
  );
  const edgeX = centerX + dx / denominator;
  const edgeY = centerY + dy / denominator;
  const distance = Math.hypot(edgeX - centerX, edgeY - centerY);
  const inset = distance > 0.0001 ? Math.min(8 / distance, 0.75) : 0;
  return { x: edgeX + (centerX - edgeX) * inset, y: edgeY + (centerY - edgeY) * inset };
}

const EPSILON = 1e-7;
const samePoint = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) <= EPSILON;
const orientation = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function containsPoint(a, b, point, orientationValue) {
  return Math.abs(orientationValue) <= EPSILON
    && point.x >= Math.min(a.x, b.x) - EPSILON && point.x <= Math.max(a.x, b.x) + EPSILON
    && point.y >= Math.min(a.y, b.y) - EPSILON && point.y <= Math.max(a.y, b.y) + EPSILON;
}

export function connectorsConflict(first, second) {
  const { a, b } = first;
  const { a: c, b: d } = second;
  const ac = orientation(a, b, c);
  const ad = orientation(a, b, d);
  const ca = orientation(c, d, a);
  const cb = orientation(c, d, b);
  const opposite = (x, y) => (x < -EPSILON && y > EPSILON) || (x > EPSILON && y < -EPSILON);
  if (opposite(ac, ad) && opposite(ca, cb)) return true;
  if (containsPoint(a, b, c, ac) || containsPoint(c, d, a, ca)) return true;
  // Two connectors can end at the same lot point without sharing a segment.
  return !samePoint(b, d) && (containsPoint(a, b, d, ad) || containsPoint(c, d, b, cb));
}

export function connectorPathSegments(points) {
  return points.slice(1).flatMap((b, index) => {
    const a = points[index];
    return samePoint(a, b) ? [] : [{ a, b }];
  });
}

function distanceToSegment(point, { a, b }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length)) : 0;
  return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
}

const axial = ({ a, b }) => a.x === b.x || a.y === b.y;

function tooClose(first, second, clearance) {
  const firstLeft = Math.min(first.a.x, first.b.x);
  const firstRight = Math.max(first.a.x, first.b.x);
  const secondLeft = Math.min(second.a.x, second.b.x);
  const secondRight = Math.max(second.a.x, second.b.x);
  const firstTop = Math.min(first.a.y, first.b.y);
  const firstBottom = Math.max(first.a.y, first.b.y);
  const secondTop = Math.min(second.a.y, second.b.y);
  const secondBottom = Math.max(second.a.y, second.b.y);
  const dx = Math.max(0, firstLeft - secondRight, secondLeft - firstRight);
  const dy = Math.max(0, firstTop - secondBottom, secondTop - firstBottom);
  if (dx * dx + dy * dy >= clearance * clearance) return false;
  if (axial(first) && axial(second)) return true;
  return connectorsConflict(first, second) || Math.min(
    distanceToSegment(first.a, second), distanceToSegment(first.b, second),
    distanceToSegment(second.a, first), distanceToSegment(second.b, first),
  ) < clearance;
}

function touchesBox(segment, box, padding) {
  const { a, b } = segment;
  const left = box.x - padding;
  const right = box.x + box.width + padding;
  const top = box.y - padding;
  const bottom = box.y + box.height + padding;
  if (Math.min(a.x, b.x) > right || Math.max(a.x, b.x) < left
    || Math.min(a.y, b.y) > bottom || Math.max(a.y, b.y) < top) return false;
  if (axial(segment)) return true;
  const inside = ({ x, y }) => x >= left && x <= right && y >= top && y <= bottom;
  if (inside(a) || inside(b)) return true;
  const corners = [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }];
  return corners.some((corner, i) => tooClose(segment, { a: corner, b: corners[(i + 1) % 4] }, EPSILON));
}

function withoutTip(segments, distance) {
  for (let i = segments.length - 1; i >= 0; i -= 1) {
    const { a, b } = segments[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > distance) {
      return [...segments.slice(0, i), { a, b: {
        x: b.x + (a.x - b.x) * distance / length,
        y: b.y + (a.y - b.y) * distance / length,
      } }];
    }
    distance -= length;
  }
  return [];
}

function cardPorts(a, b, card) {
  if (!card) return [a];
  const { x, y, width, height } = card;
  const innerX = Math.min(width / 4, 5);
  const innerY = Math.min(height / 4, 5);
  const px = Math.min(x + width - innerX, Math.max(x + innerX, b.x));
  const py = Math.min(y + height - innerY, Math.max(y + innerY, b.y));
  return [
    { x, y: py }, { x: x + width, y: py }, { x: px, y }, { x: px, y: y + height },
    { x, y: y + height / 2 }, { x: x + width, y: y + height / 2 },
    { x: x + width / 2, y }, { x: x + width / 2, y: y + height },
  ].sort((first, second) => Math.abs(first.x - b.x) + Math.abs(first.y - b.y)
    - Math.abs(second.x - b.x) - Math.abs(second.y - b.y));
}

const DEFAULT_CLEARANCE = 7;
const CARD_GAP = 3;

function candidatePaths({ code, a, b }, boxes, frame, clearance, detours = false, straight = false) {
  const card = boxes.find(box => box.code === code);
  const obstacles = boxes.filter(box => box !== card);
  const choices = [];
  const seen = new Set();
  const withinFrame = ({ x, y }) => !frame || (x >= frame.x - EPSILON && y >= frame.y - EPSILON
    && x <= frame.x + frame.width + EPSILON && y <= frame.y + frame.height + EPSILON);
  function push(points) {
    const segments = connectorPathSegments(points);
    if (!segments.length || segments.some(segment => obstacles.some(box => touchesBox(segment, box, CARD_GAP))
      || (card && touchesBox(segment, card, -EPSILON)))) return;
    const vertices = [segments[0].a, ...segments.map(segment => segment.b)];
    if (!vertices.every(withinFrame)) return;
    const key = vertices.map(p => `${p.x},${p.y}`).join(" ");
    if (seen.has(key)) return;
    seen.add(key);
    const length = segments.reduce((sum, segment) => sum + Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y), 0);
    choices.push({ code, points: vertices, segments, trunk: withoutTip(segments, clearance * 2), length });
  }

  for (const port of cardPorts(a, b, card)) {
    if (straight || port.x === b.x || port.y === b.y) push([port, b]);
    if (port.x !== b.x && port.y !== b.y) {
      push([port, { x: b.x, y: port.y }, b]);
      push([port, { x: port.x, y: b.y }, b]);
    }
    const xs = new Set();
    const ys = new Set();
    for (const fraction of [0.5, 0.25, 0.75, 0.1, 0.9]) {
      xs.add(port.x + (b.x - port.x) * fraction);
      ys.add(port.y + (b.y - port.y) * fraction);
    }
    for (const distance of [clearance + 1, clearance * 3]) {
      xs.add(Math.min(port.x, b.x) - distance);
      xs.add(Math.max(port.x, b.x) + distance);
      ys.add(Math.min(port.y, b.y) - distance);
      ys.add(Math.max(port.y, b.y) + distance);
    }
    for (const box of obstacles) {
      if (Math.max(port.y, b.y) >= box.y - CARD_GAP && Math.min(port.y, b.y) <= box.y + box.height + CARD_GAP) {
        xs.add(box.x - CARD_GAP - 1);
        xs.add(box.x + box.width + CARD_GAP + 1);
      }
      if (Math.max(port.x, b.x) >= box.x - CARD_GAP && Math.min(port.x, b.x) <= box.x + box.width + CARD_GAP) {
        ys.add(box.y - CARD_GAP - 1);
        ys.add(box.y + box.height + CARD_GAP + 1);
      }
    }
    for (const x of xs) {
      if (x !== port.x && x !== b.x && port.y !== b.y) push([port, { x, y: port.y }, { x, y: b.y }, b]);
    }
    for (const y of ys) {
      if (y !== port.y && y !== b.y && port.x !== b.x) push([port, { x: port.x, y }, { x: b.x, y }, b]);
    }
    if (detours) {
      const lanesX = [...xs].sort((x, y) => Math.abs(x - b.x) - Math.abs(y - b.x)).slice(0, 8);
      const lanesY = [...ys].sort((x, y) => Math.abs(x - b.y) - Math.abs(y - b.y)).slice(0, 8);
      for (const x of lanesX) {
        for (const y of lanesY) {
          push([port, { x, y: port.y }, { x, y }, { x: b.x, y }, b]);
          push([port, { x: port.x, y }, { x, y }, { x, y: b.y }, b]);
        }
      }
    }
  }
  return choices.sort((first, second) => first.length - second.length
    + (first.segments.length - second.segments.length) * clearance);
}

function routesConflict(first, second, gap) {
  const a = first.points.at(-1);
  const b = second.points.at(-1);
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  const minimum = Math.min(gap, distance * 0.8);
  if (minimum <= EPSILON) return true;
  const close = (left, right, spacing) => left.some(s => right.some(t => tooClose(s, t, spacing)));
  if (close(first.segments, second.segments, minimum)) return true;
  return minimum < gap && (close(first.trunk, second.segments, gap) || close(first.segments, second.trunk, gap));
}

// In dense single-lane layouts, route the two stacks independently. A turn
// corridor outside the lots lets adjacent wires bend in order, without crossing.
function routeCardStacks(connectors, boxes, frame) {
  if (!frame || connectors.length < 2 || boxes.length !== connectors.length) return null;
  const middle = frame.x + frame.width / 2;
  const byCode = new Map(connectors.map(connector => [connector.code, connector]));
  if (boxes.some(box => !byCode.has(box.code))) return null;
  const left = boxes.filter(box => box.x + box.width / 2 <= middle);
  const right = boxes.filter(box => box.x + box.width / 2 > middle);
  if (left.length && right.length &&
    Math.max(...left.map(box => byCode.get(box.code).b.x)) >= Math.min(...right.map(box => byCode.get(box.code).b.x))) return null;

  const routes = [];
  for (const [stack, direction] of [[left, 1], [right, -1]]) {
    if (!stack.length) continue;
    const entries = stack.map(box => {
      const { b } = byCode.get(box.code);
      return { box, b, x: direction === 1 ? box.x + box.width : box.x, y: box.y + box.height / 2 };
    }).sort((a, b) => a.y - b.y);
    if (entries.some((entry, index) => index && entry.b.y <= entries[index - 1].b.y)) return null;

    const start = Math.max(...entries.map(entry => entry.x * direction)) + CARD_GAP + 1;
    const end = Math.min(...entries.map(entry => entry.b.x * direction)) - CARD_GAP - 1;
    const pitch = Math.min(DEFAULT_CLEARANCE, (end - start) / (entries.length + 1));
    if (pitch < 0.8) return null;

    for (const [index, { box, b, x, y }] of entries.entries()) {
      const turn = (start + pitch * (y < b.y ? entries.length - index : index + 1)) * direction;
      const points = [{ x, y }, { x: turn, y }, { x: turn, y: b.y }, b];
      const segments = connectorPathSegments(points);
      if (!segments.length || points.some(point => point.x < frame.x - EPSILON || point.y < frame.y - EPSILON
        || point.x > frame.x + frame.width + EPSILON || point.y > frame.y + frame.height + EPSILON)
        || segments.some(segment => boxes.some(other => other !== box && touchesBox(segment, other, CARD_GAP))
          || routes.some(route => {
            const end = route.points.at(-1);
            const minimum = Math.max(EPSILON, Math.min(0.75, Math.abs(end.y - b.y) * 0.8));
            return route.segments.some(previous => tooClose(segment, previous, minimum));
          }))) return null;
      const vertices = [segments[0].a, ...segments.map(segment => segment.b)];
      routes.push({ code: box.code, points: vertices, segments, trunk: withoutTip(segments, DEFAULT_CLEARANCE * 2) });
    }
  }
  return routes;
}

// The caller guarantees the frame, anchors and stationary cards have not moved.
export function rerouteMovedOverviewCard(connector, previousRoutes, { boxes, frame, straight = false }) {
  const movedBox = boxes.find(box => box.code === connector.code);
  if (!movedBox) return null;
  const stationary = previousRoutes.filter(route => route.code !== connector.code);
  if (stationary.some(route => route.segments.some(segment => touchesBox(segment, movedBox, CARD_GAP)))) return null;
  const candidates = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, false, straight);
  for (const gap of [DEFAULT_CLEARANCE, 5, 3]) {
    const route = candidates.find(path => stationary.every(other => !routesConflict(path, other, gap)));
    if (route) return [...stationary, route];
  }
  return null;
}

export function alternateOverviewConnector(connector, routes, { boxes, frame }, mode, variant = 0) {
  const stationary = routes.filter(route => route.code !== connector.code);
  const candidates = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, false, mode === "straight")
    .filter(route => mode === "straight" ? route.segments.length === 1 : route.segments.length > 1);
  for (const gap of [DEFAULT_CLEARANCE, 5, 3]) {
    const safe = candidates.filter(route => stationary.every(other => !routesConflict(route, other, gap)));
    if (safe.length) return safe[variant % safe.length];
  }
  return null;
}

export function routeOverviewConnectors(connectors, {
  clearance = DEFAULT_CLEARANCE, budget = 850, frame = null, boxes = [], partial = false, detours = false, straight = false,
} = {}) {
  const orderedStacks = routeCardStacks(connectors, boxes, frame);
  if (orderedStacks) {
    if (straight) {
      const byCode = new Map(connectors.map(connector => [connector.code, connector]));
      for (const [index, route] of orderedStacks.entries()) {
        if (route.segments.length > 1) {
          const direct = alternateOverviewConnector(byCode.get(route.code), orderedStacks, { boxes, frame }, "straight");
          if (direct && direct.length < route.segments.reduce((total, { a, b }) => total + Math.hypot(a.x - b.x, a.y - b.y), 0)) orderedStacks[index] = direct;
        }
      }
    }
    return orderedStacks;
  }
  const choices = connectors.map(connector => candidatePaths(connector, boxes, frame, clearance, detours, straight));
  const allRoutable = choices.every(paths => paths.length);
  const order = connectors.map((_, index) => index).sort((a, b) => choices[a].length - choices[b].length);

  let best = [];
  const placed = [];
  function search(index, gap, remaining, allowSkipping) {
    if (placed.length === connectors.length) return true;
    if (allowSkipping && placed.length > best.length) best = [...placed];
    if (index === order.length || remaining.count <= 0) return false;
    for (const path of choices[order[index]]) {
      if (remaining.count-- <= 0) return false;
      if (placed.some(other => routesConflict(path, other, gap))) continue;
      placed.push(path);
      if (search(index + 1, gap, remaining, allowSkipping)) return true;
      placed.pop();
    }
    return allowSkipping && search(index + 1, gap, remaining, true);
  }

  const gaps = new Set([clearance, Math.min(5, clearance), Math.min(3, clearance)]);
  // Match the Auto Arrange preview before spending the search budget on layouts
  // that omit connectors. A missing path must not hide an available full solution.
  if (allRoutable) {
    for (const gap of gaps) {
      if (search(0, gap, { count: budget }, false)) return placed;
    }
  }
  if (!partial) return null;
  for (const gap of gaps) {
    if (search(0, gap, { count: budget }, true)) return placed;
  }
  return best;
}
