export function connectorStartPoint(left, top, width, height, anchorX, anchorY, lineInset = 8) {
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
  const inset = distance > 0.0001 ? Math.min(lineInset / distance, 0.75) : 0;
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

function isDiagonal({ a, b }) {
  return a.x !== b.x && a.y !== b.y;
}

function pointSegmentDistanceSquared(point, { a, b }) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const fraction = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy)));
  return (point.x - a.x - dx * fraction) ** 2 + (point.y - a.y - dy * fraction) ** 2;
}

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
  const limit = clearance * clearance;
  if (dx * dx + dy * dy >= limit) return false;
  if (!isDiagonal(first) && !isDiagonal(second)) return true;
  return connectorsConflict(first, second)
    || pointSegmentDistanceSquared(first.a, second) < limit
    || pointSegmentDistanceSquared(first.b, second) < limit
    || pointSegmentDistanceSquared(second.a, first) < limit
    || pointSegmentDistanceSquared(second.b, first) < limit;
}

function touchesBox(segment, box, padding) {
  const { a, b } = segment;
  const left = box.x - padding;
  const right = box.x + box.width + padding;
  const top = box.y - padding;
  const bottom = box.y + box.height + padding;
  if (Math.min(a.x, b.x) > right || Math.max(a.x, b.x) < left
    || Math.min(a.y, b.y) > bottom || Math.max(a.y, b.y) < top) return false;
  if (!isDiagonal(segment)) return true;
  const low = Math.max(0, Math.min((left - a.x) / (b.x - a.x), (right - a.x) / (b.x - a.x)));
  const high = Math.min(1, Math.max((left - a.x) / (b.x - a.x), (right - a.x) / (b.x - a.x)));
  const y1 = a.y + low * (b.y - a.y);
  const y2 = a.y + high * (b.y - a.y);
  return Math.min(y1, y2) <= bottom && Math.max(y1, y2) >= top;
}

export function countConnectorObstacleHits(routes, obstacles) {
  return routes.reduce((count, route) => count
    + obstacles.filter(box => route.segments.some(segment => touchesBox(segment, box, CARD_GAP))).length, 0);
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

function candidatePaths({ code, a, b }, boxes, frame, clearance, detours = false, straightOnly = false, allowDiagonal = false, landmarks = [], allowMixed = false) {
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
    if (allowDiagonal || port.x === b.x || port.y === b.y) push([port, b]);
    if (straightOnly) continue;
    if (allowMixed && port.x !== b.x && port.y !== b.y) {
      for (const fraction of [0.12, 0.24, 0.5, 0.75]) {
        const x = port.x + (b.x - port.x) * fraction;
        const y = port.y + (b.y - port.y) * fraction;
        push([port, { x, y: port.y }, b]);
        push([port, { x, y: b.y }, b]);
        push([port, { x: port.x, y }, b]);
        push([port, { x: b.x, y }, b]);
      }
    }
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
    for (const box of [...obstacles, ...landmarks]) {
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
function routeCardStacks(connectors, boxes, frame, clearance = null) {
  if (!frame || connectors.length < 2) return null;
  const middle = frame.x + frame.width / 2;
  const byCode = new Map(connectors.map(connector => [connector.code, connector]));
  const cards = boxes.filter(box => box.code);
  if (cards.length !== connectors.length || cards.some(box => !byCode.has(box.code))) return null;
  const left = cards.filter(box => box.x + box.width / 2 <= middle);
  const right = cards.filter(box => box.x + box.width / 2 > middle);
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
    if (pitch < (clearance ?? 0.8)) return null;

    for (const [index, { box, b, x, y }] of entries.entries()) {
      const turn = (start + pitch * (y < b.y ? entries.length - index : index + 1)) * direction;
      const points = y === b.y ? [{ x, y }, b] : [{ x, y }, { x: turn, y }, { x: turn, y: b.y }, b];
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
      const route = { code: box.code, points: vertices, segments, trunk: withoutTip(segments, DEFAULT_CLEARANCE * 2) };
      if (clearance !== null && routes.some(other => routesConflict(route, other, clearance))) return null;
      routes.push(route);
    }
  }
  return routes;
}

// The caller guarantees the frame, anchors and stationary cards have not moved.
export function rerouteMovedOverviewCard(connector, previousRoutes, { boxes, frame, diagonalLimit = 0 }) {
  const movedBox = boxes.find(box => box.code === connector.code);
  if (!movedBox) return null;
  const stationary = previousRoutes.filter(route => route.code !== connector.code);
  if (stationary.some(route => route.segments.some(segment => touchesBox(segment, movedBox, CARD_GAP)))) return null;
  const allowDiagonal = stationary.filter(route => route.segments.some(isDiagonal)).length < diagonalLimit;
  const candidates = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, false, false, allowDiagonal);
  for (const gap of [DEFAULT_CLEARANCE, 5, 3]) {
    const route = candidates.find(path => stationary.every(other => !routesConflict(path, other, gap)));
    if (route) return [...stationary, route];
  }
  return null;
}

export function alternateOverviewConnector(connector, routes, { boxes, frame, diagonalLimit = 0 }, mode, variant = 0) {
  const stationary = routes.filter(route => route.code !== connector.code);
  const allowDiagonal = mode === "straight" && stationary.filter(route => route.segments.some(isDiagonal)).length < diagonalLimit;
  const candidates = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, false, mode === "straight", allowDiagonal)
    .filter(route => mode === "straight" ? route.segments.length === 1 : route.segments.length > 1);
  for (const gap of [DEFAULT_CLEARANCE, 5, 3]) {
    const safe = candidates.filter(route => stationary.every(other => !routesConflict(route, other, gap)));
    if (safe.length) return safe[variant % safe.length];
  }
  return null;
}

export function routeOverviewConnectors(connectors, options = {}) {
  const { avoid = [], boxes = [], frame, diagonalLimit = 0 } = options;
  if (options.strict) {
    return solveConnectorRoutes(connectors, { ...options, boxes: [...boxes, ...avoid], partial: false, diagonalLimit: 0 });
  }
  if (!avoid.length) return solveConnectorRoutes(connectors, options);

  const protectedBoxes = [...boxes, ...avoid];
  const clear = solveConnectorRoutes(connectors, { ...options, boxes: protectedBoxes, partial: false });
  if (clear) return clear;

  const routes = solveConnectorRoutes(connectors, options);
  if (!routes) return null;
  const result = [...routes];
  for (const [index, route] of result.entries()) {
    const hits = countConnectorObstacleHits([route], avoid);
    if (!hits) continue;
    const stationary = result.filter(other => other !== route);
    const connector = connectors.find(entry => entry.code === route.code);
    const allowDiagonal = stationary.filter(other => other.segments.some(isDiagonal)).length < diagonalLimit;
    const candidates = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, true, false, allowDiagonal, avoid)
      .map(path => ({ path, hits: countConnectorObstacleHits([path], avoid) }))
      .filter(candidate => candidate.hits < hits)
      .sort((a, b) => a.hits - b.hits);
    const replacement = candidates.find(({ path }) => stationary.every(other => !routesConflict(path, other, 3)));
    if (replacement) result[index] = replacement.path;
  }
  return result;
}

function solveConnectorRoutes(connectors, {
  clearance = DEFAULT_CLEARANCE, budget = 850, frame = null, boxes = [], partial = false, detours = false, diagonalLimit = 0, strict = false,
} = {}) {
  const orderedStacks = strict
    ? [clearance, Math.min(5, clearance), Math.min(4, clearance)].map(gap => routeCardStacks(connectors, boxes, frame, gap)).find(Boolean)
    : routeCardStacks(connectors, boxes, frame);
  const byCode = new Map(connectors.map(connector => [connector.code, connector]));
  function simplify(routes, ordered = false) {
    if (!ordered && !diagonalLimit) return routes;
    const result = [...routes];
    for (const [index, route] of result.entries()) {
      if (route.segments.length < (ordered ? 2 : 3)) continue;
      const direct = alternateOverviewConnector(byCode.get(route.code), result, { boxes, frame, diagonalLimit }, "straight");
      if (direct) result[index] = direct;
    }
    return result;
  }
  if (orderedStacks) return strict ? orderedStacks : simplify(orderedStacks, true);
  const choices = connectors.map(connector => candidatePaths(connector, boxes, frame, clearance, detours));
  const allRoutable = choices.every(paths => paths.length);
  const order = connectors.map((_, index) => index).sort((a, b) => choices[a].length - choices[b].length);

  let best = [];
  const placed = [];
  function search(index, gap, remaining, allowSkipping, availableDiagonals = 0) {
    if (placed.length === connectors.length) return true;
    if (allowSkipping && placed.length > best.length) best = [...placed];
    if (index === order.length || remaining.count <= 0) return false;
    for (const path of choices[order[index]]) {
      if (remaining.count-- <= 0) return false;
      const diagonal = Number(path.segments.some(isDiagonal));
      if (diagonal > availableDiagonals || placed.some(other => routesConflict(path, other, gap))) continue;
      placed.push(path);
      if (search(index + 1, gap, remaining, allowSkipping, availableDiagonals - diagonal)) return true;
      placed.pop();
    }
    return allowSkipping && search(index + 1, gap, remaining, true, availableDiagonals);
  }

  const gaps = new Set(strict ? [clearance, Math.min(5, clearance), Math.min(4, clearance)] : [clearance, Math.min(5, clearance), Math.min(3, clearance)]);
  // Match the Auto Arrange preview before spending the search budget on layouts
  // that omit connectors. A missing path must not hide an available full solution.
  if (allRoutable) {
    for (const gap of gaps) {
      if (search(0, gap, { count: budget }, false)) return simplify(placed);
    }
  }
  if (diagonalLimit) {
    for (const index of order) {
      choices[index].push(...candidatePaths(connectors[index], boxes, frame, clearance, false, true, true)
        .filter(route => route.segments.some(isDiagonal)));
      choices[index].sort((a, b) => a.length - b.length
        + (a.segments.length - b.segments.length) * clearance
        + (Number(a.segments.some(isDiagonal)) - Number(b.segments.some(isDiagonal))) * clearance * 2);
    }
    for (const gap of gaps) {
      if (search(0, gap, { count: budget }, false, diagonalLimit)) return placed;
    }
  }
  if (!partial) return null;
  for (const gap of gaps) {
    if (search(0, gap, { count: budget }, true, diagonalLimit)) return placed;
  }
  return best;
}

// Keep perimeter leaders simple and permit adjacent lots to share a narrow
// approach, provided their leaders never intersect.
export function routeOverviewPerimeter(connectors, { boxes, frame, avoid }) {
  const choices = connectors.map(connector => {
    const card = boxes.find(box => box.code === connector.code);
    if (!card) return [];
    const { b, code } = connector;
    const a = connectorStartPoint(card.x, card.y, card.width, card.height, b.x, b.y, 0);
    const straight = { code, points: [a, b], segments: [{ a, b }] };
    const paths = candidatePaths(connector, boxes, frame, DEFAULT_CLEARANCE, false, false, true, avoid, true)
      .filter(path => path.segments.length <= 3);
    if (boxes.every(box => box === card || !touchesBox(straight.segments[0], box, CARD_GAP))) paths.unshift(straight);
    return paths.map(path => {
      const hits = countConnectorObstacleHits([path], avoid);
      const length = path.length ?? Math.hypot(b.x - a.x, b.y - a.y);
      return { path, score: hits * frame.width * 2 + (path.segments.length - 1) * frame.width * 0.2 + length * 0.1, hits };
    }).sort((a, b) => a.score - b.score).slice(0, 48);
  }).sort((a, b) => a.length - b.length);

  for (const allowedHits of [0, 1, 2, 3]) {
    const placed = [];
    let remaining = 1800;
    function search(available, hits) {
      if (!available.length) return true;
      const [first, ...rest] = available;
      for (const candidate of first) {
        if (--remaining < 0) return false;
        if (candidate.hits > hits) continue;
        const budget = hits - candidate.hits;
        const next = rest.map(paths => paths.filter(other => other.hits <= budget
          && other.path.segments.every(a => candidate.path.segments.every(b => !connectorsConflict(a, b)))));
        if (next.some(paths => !paths.length)) continue;
        next.sort((a, b) => a.length - b.length);
        placed.push(candidate.path);
        if (search(next, budget)) return true;
        placed.pop();
      }
      return false;
    }
    const available = choices.map(paths => paths.filter(candidate => candidate.hits <= allowedHits))
      .sort((a, b) => a.length - b.length);
    if (search(available, allowedHits)) return placed;
  }
  return null;
}
