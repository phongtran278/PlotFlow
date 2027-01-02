import saigonParkPin3d from "./pin3dCoordinates.vinhomes-saigon-park.json" with { type: "json" };

const DEFAULT_PIN_TIP_ANCHOR = [0.4871, 0.8667];

const PROJECT_DATASETS = {
  "vinhomes-saigon-park": saigonParkPin3d,
};

function stripInventoryPrefix(value) {
  return String(value || "").trim().replace(/^(?:PFCO|PFEX)-/i, "");
}

function foldVietnameseKey(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[_.]/g, "-")
    .replace(/-+/g, "-")
    .trim();
}

function stripLeadingZerosInUnitNumber(key) {
  const idx = key.lastIndexOf("-");
  if (idx === -1) return key;
  const prefix = key.slice(0, idx);
  const num = key.slice(idx + 1).replace(/^0+(?=\d)/, "");
  return `${prefix}-${num}`;
}

const INDEX_CACHE = new Map();

function getProjectIndex(projectId) {
  const id = projectId || "vinhomes-saigon-park";
  if (INDEX_CACHE.has(id)) return INDEX_CACHE.get(id);
  const dataset = PROJECT_DATASETS[id];
  if (!dataset || !dataset.units) {
    INDEX_CACHE.set(id, null);
    return null;
  }

  const exact = dataset.units;
  const folded = new Map();
  const compact = new Map();

  for (const [code, coords] of Object.entries(exact)) {
    const f = foldVietnameseKey(code);
    if (!folded.has(f)) folded.set(f, { code, coords });
    const nz = stripLeadingZerosInUnitNumber(f);
    if (!folded.has(nz)) folded.set(nz, { code, coords });
    const c = nz.replace(/-/g, "");
    if (!compact.has(c)) compact.set(c, { code, coords });
  }

  const index = {
    dataset,
    exact,
    folded,
    compact,
    tipAnchor: Array.isArray(dataset.pinTipAnchor) && dataset.pinTipAnchor.length === 2
      ? dataset.pinTipAnchor
      : DEFAULT_PIN_TIP_ANCHOR,
  };
  INDEX_CACHE.set(id, index);
  return index;
}

/**
 * Look up the calibrated 3D rooftop target (artboard 1080x1920 px) for a unit code.
 */
export function lookupAutoPin3dTarget(unitCode, projectId = "vinhomes-saigon-park") {
  const index = getProjectIndex(projectId);
  if (!index) return null;

  const raw = stripInventoryPrefix(unitCode);
  if (!raw) return null;

  if (Object.hasOwn(index.exact, raw)) {
    const [x, y] = index.exact[raw];
    return { x, y, matchedCode: raw, tipAnchor: index.tipAnchor };
  }

  const upper = raw.toUpperCase().replace(/\s+/g, "");
  if (Object.hasOwn(index.exact, upper)) {
    const [x, y] = index.exact[upper];
    return { x, y, matchedCode: upper, tipAnchor: index.tipAnchor };
  }

  const f = foldVietnameseKey(raw);
  const byFolded = index.folded.get(f) || index.folded.get(stripLeadingZerosInUnitNumber(f));
  if (byFolded) {
    const [x, y] = byFolded.coords;
    return { x, y, matchedCode: byFolded.code, tipAnchor: index.tipAnchor };
  }

  const c = stripLeadingZerosInUnitNumber(f).replace(/-/g, "");
  const byCompact = index.compact.get(c);
  if (byCompact) {
    const [x, y] = byCompact.coords;
    return { x, y, matchedCode: byCompact.code, tipAnchor: index.tipAnchor };
  }

  return null;
}

/**
 * Compute the offset of the red 3D pin's tip inside a (w x h) box rendered with
 * `object-fit: contain` (pin3D.png is 1:1 square).
 */
export function pinTipOffsetInBox(w, h, tipAnchor = DEFAULT_PIN_TIP_ANCHOR) {
  const [ax, ay] = tipAnchor;
  const renderedSize = Math.min(w, h);
  const padX = (w - renderedSize) / 2;
  const padY = (h - renderedSize) / 2;
  return {
    dx: padX + ax * renderedSize,
    dy: padY + ay * renderedSize,
  };
}

/**
 * Convert a rooftop target { x, y } into a { x, y, w, h } pin box so the pin tip
 * touches (target.x, target.y).
 */
export function computePinRectForTarget(target, basePin) {
  const w = Number(basePin?.w) || 62;
  const h = Number(basePin?.h) || 86;
  const { dx, dy } = pinTipOffsetInBox(w, h, target.tipAnchor);
  return {
    ...basePin,
    x: Math.round(target.x - dx),
    y: Math.round(target.y - dy),
    w,
    h,
  };
}

/**
 * Resize a pin box to (nextW x nextH) while keeping the red pin's pixel tip
 * stationary on the exact same artboard coordinate.
 */
export function scalePinAroundTip(pin, nextW, nextH, tipAnchor = DEFAULT_PIN_TIP_ANCHOR) {
  const prevW = Number(pin?.w) || 62;
  const prevH = Number(pin?.h) || 86;
  const prevTip = pinTipOffsetInBox(prevW, prevH, tipAnchor);
  const nextTip = pinTipOffsetInBox(nextW, nextH, tipAnchor);
  return {
    ...pin,
    x: Math.round((Number(pin?.x) || 0) + prevTip.dx - nextTip.dx),
    y: Math.round((Number(pin?.y) || 0) + prevTip.dy - nextTip.dy),
    w: nextW,
    h: nextH,
  };
}

/**
 * Resolve the automatic 3D pin layout for a unit if it exists in the calibrated map.
 */
export function resolveAutoUnitPin(unitCode, basePin, projectId = "vinhomes-saigon-park") {
  const target = lookupAutoPin3dTarget(unitCode, projectId);
  if (!target) return null;
  return { ...computePinRectForTarget(target, basePin), source: "auto" };
}

/**
 * Return all calibrated 3D rooftop pin coordinates for preview-only grid visualization.
 */
export function listAutoPin3dTargets(projectId = "vinhomes-saigon-park") {
  const index = getProjectIndex(projectId);
  if (!index) return [];
  if (index.list) return index.list;
  index.list = Object.entries(index.exact).map(([code, [x, y]]) => {
    const dash = code.indexOf("-");
    return { code, x, y, street: dash > 0 ? code.slice(0, dash) : code };
  });
  return index.list;
}
