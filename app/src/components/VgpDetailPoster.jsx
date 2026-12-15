import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { resolveUnitsAgainstIndex, normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { detectLotShapeFromImageData } from "../floorplan/autoLotShape.js";
import { pinAssets } from "../data/assetCatalog.js";
import {
  VGP_ARCH_DEFAULT_HOUSE,
  VGP_DEFAULT_AMENITY_IDS,
  VGP_DETAIL_AMENITY_CATALOG,
  VGP_DETAIL_BACKGROUNDS,
  VGP_DETAIL_HOUSES,
  VGP_DETAIL_TAGS,
  defaultVgpBgForUnit,
  loadVgpArchMap,
  readVgpUnitSettings,
  writeVgpUnitSettings,
} from "./vgpDetailCatalog.js";
import "./VgpDetailPoster.css";

const manifestCache = new Map();
const autoMapCropCache = new Map();

function loadManifest(url) {
  if (!manifestCache.has(url)) {
    const promise = fetch(url, { cache: "force-cache" })
      .then((r) => {
        if (!r.ok) throw new Error("Manifest unavailable");
        return r.json();
      })
      .catch((err) => {
        manifestCache.delete(url);
        throw err;
      });
    manifestCache.set(url, promise);
  }
  return manifestCache.get(url);
}

function preprocessLotCrop(imageData, textBox) {
  const { data, width: w, height: h } = imageData;
  const out = new Uint8ClampedArray(data);
  if (!textBox) return { data: out, width: w, height: h };
  const [tx0, ty0, tx1, ty1] = textBox;
  const tw = tx1 - tx0;
  const th = ty1 - ty0;
  if (!(tw > 1 && th > 1)) return { data: out, width: w, height: h };

  const padX = tw <= th ? tw * 0.28 : tw * 0.04;
  const padY = th < tw ? th * 0.28 : th * 0.04;
  const ix0 = Math.max(1, Math.floor(tx0 + padX));
  const iy0 = Math.max(1, Math.floor(ty0 + padY));
  const ix1 = Math.min(w - 2, Math.ceil(tx1 - padX));
  const iy1 = Math.min(h - 2, Math.ceil(ty1 - padY));

  const rs = [];
  const gs = [];
  const bs = [];
  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (0.2126 * r + 0.7152 * g + 0.0722 * b > 105) {
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
    }
  }
  if (rs.length < 8) return { data: out, width: w, height: h };
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length * 0.65);
  const fr = rs[mid];
  const fg = gs[mid];
  const fb = bs[mid];

  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      out[i] = fr;
      out[i + 1] = fg;
      out[i + 2] = fb;
    }
  }
  if (0.2126 * fr + 0.7152 * fg + 0.0722 * fb < 225) {
    for (let i = 0; i < out.length; i += 4) {
      if (Math.hypot(out[i] - fr, out[i + 1] - fg, out[i + 2] - fb) < 42) {
        out[i] = 248;
        out[i + 1] = 248;
        out[i + 2] = 248;
      }
    }
  }
  return { data: out, width: w, height: h };
}

async function detectAutoLotPolygon(page, match, x, y, tileVersion) {
  try {
    const level = page.tiles.levels.at(-1);
    const width = Number(page.width);
    const height = Number(page.height);
    const halfW = 16;
    const halfH = 13;
    const left = Math.max(0, x - halfW);
    const top = Math.max(0, y - halfH);
    const crop = {
      x: left,
      y: top,
      w: Math.min(width, x + halfW) - left,
      h: Math.min(height, y + halfH) - top,
    };
    const sx = level.width / width;
    const sy = level.height / height;
    const px0 = crop.x * sx;
    const py0 = crop.y * sy;
    const px1 = (crop.x + crop.w) * sx;
    const py1 = (crop.y + crop.h) * sy;
    const tileSize = Number(level.tileSize || page.tiles.tileSize || 1024);
    const minCol = Math.max(0, Math.floor(px0 / tileSize));
    const maxCol = Math.min(level.cols - 1, Math.floor((px1 - 0.001) / tileSize));
    const minRow = Math.max(0, Math.floor(py0 / tileSize));
    const maxRow = Math.min(level.rows - 1, Math.floor((py1 - 0.001) / tileSize));

    const outW = 720;
    const outH = Math.max(64, Math.round(outW * (crop.h / crop.w)));
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);

    const query = tileVersion ? `?v=${encodeURIComponent(tileVersion)}` : "";
    const scaleX = outW / Math.max(1, px1 - px0);
    const scaleY = outH / Math.max(1, py1 - py0);
    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const resp = await fetch(`${page.tiles.base}/${level.width}/${col}_${row}.webp${query}`, { cache: "force-cache" });
        if (!resp.ok) continue;
        const bitmap = await createImageBitmap(await resp.blob());
        try {
          ctx.drawImage(bitmap, (col * tileSize - px0) * scaleX, (row * tileSize - py0) * scaleY, bitmap.width * scaleX, bitmap.height * scaleY);
        } finally {
          bitmap.close?.();
        }
      }
    }
    const raw = ctx.getImageData(0, 0, outW, outH);
    canvas.width = 0;
    canvas.height = 0;
    const anchor = { x: (x - crop.x) / crop.w, y: (y - crop.y) / crop.h };
    const textBox = match?.bbox
      ? [
          ((Number(match.bbox.x0) - crop.x) / crop.w) * outW,
          ((Number(match.bbox.y0) - crop.y) / crop.h) * outH,
          ((Number(match.bbox.x1) - crop.x) / crop.w) * outW,
          ((Number(match.bbox.y1) - crop.y) / crop.h) * outH,
        ]
      : [
          ((Number(match.x) - crop.x) / crop.w) * outW,
          ((height - Number(match.y) - Number(match.height) - crop.y) / crop.h) * outH,
          ((Number(match.x) + Number(match.width) - crop.x) / crop.w) * outW,
          ((height - Number(match.y) - crop.y) / crop.h) * outH,
        ];
    let result = await detectLotShapeFromImageData(preprocessLotCrop(raw, textBox), anchor);
    if (!result?.accepted) result = await detectLotShapeFromImageData(raw, anchor);
    if (!result?.accepted || !result?.shape?.points?.length) return null;
    // Return points in page-point coordinates so any zoom/pan crop maps them cleanly
    return result.shape.points.map((p) => ({
      x: crop.x + p.x * crop.w,
      y: crop.y + p.y * crop.h,
    }));
  } catch {
    return null;
  }
}

async function renderAutoMasterplanCrop(unitCode, masterplan, mapView = {}) {
  const code = normalizeUnitCode(unitCode);
  if (!code || !masterplan?.manifestUrl) return null;
  const zoom = Math.max(60, Math.min(240, Number(mapView.zoom) || 100));
  const offsetX = Number(mapView.offsetX) || 0;
  const offsetY = Number(mapView.offsetY) || 0;
  const cacheKey = `${masterplan.sourceId || masterplan.manifestUrl}::${code}::${zoom}::${offsetX}::${offsetY}`;
  if (autoMapCropCache.has(cacheKey)) return autoMapCropCache.get(cacheKey);

  try {
    const manifest = await loadManifest(masterplan.manifestUrl);
    const page = manifest?.pages?.["1"];
    if (!page?.tiles?.base) return null;
    const matches = resolveUnitsAgainstIndex([{ unitCode: code }], manifest.index)[code]?.matches || [];
    const match = matches[0];
    if (!match) return null;

    const width = Number(page.width);
    const height = Number(page.height);
    const x = match.bbox
      ? (Number(match.bbox.x0) + Number(match.bbox.x1)) / 2
      : Number(match.x) + Number(match.width) / 2;
    const y = match.bbox
      ? (Number(match.bbox.y0) + Number(match.bbox.y1)) / 2
      : height - Number(match.y) - Number(match.height) / 2;

    const level = page.tiles.levels.find((l) => l.width >= 21000) || page.tiles.levels.at(-1);
    const halfW = 68 * (100 / zoom);
    const halfH = halfW * (414 / 574);
    const centerX = x - offsetX;
    const centerY = y - offsetY;
    const left = Math.max(0, Math.min(width - halfW * 2, centerX - halfW));
    const top = Math.max(0, Math.min(height - halfH * 2, centerY - halfH));
    const cropW = Math.min(width - left, halfW * 2);
    const cropH = Math.min(height - top, halfH * 2);

    const sx = level.width / width;
    const sy = level.height / height;
    const px0 = left * sx;
    const py0 = top * sy;
    const px1 = (left + cropW) * sx;
    const py1 = (top + cropH) * sy;
    const tileSize = Number(level.tileSize || page.tiles.tileSize || 1024);
    const minCol = Math.max(0, Math.floor(px0 / tileSize));
    const maxCol = Math.min(level.cols - 1, Math.floor((px1 - 0.001) / tileSize));
    const minRow = Math.max(0, Math.floor(py0 / tileSize));
    const maxRow = Math.min(level.rows - 1, Math.floor((py1 - 0.001) / tileSize));

    const outW = 1148;
    const outH = 828;
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#eaf4fb";
    ctx.fillRect(0, 0, outW, outH);

    const query = masterplan.tileVersion ? `?v=${encodeURIComponent(masterplan.tileVersion)}` : "";
    const scaleX = outW / Math.max(1, px1 - px0);
    const scaleY = outH / Math.max(1, py1 - py0);

    for (let row = minRow; row <= maxRow; row += 1) {
      for (let col = minCol; col <= maxCol; col += 1) {
        const resp = await fetch(`${page.tiles.base}/${level.width}/${col}_${row}.webp${query}`, { cache: "force-cache" });
        if (!resp.ok) continue;
        const bitmap = await createImageBitmap(await resp.blob());
        try {
          const dx = (col * tileSize - px0) * scaleX;
          const dy = (row * tileSize - py0) * scaleY;
          ctx.drawImage(bitmap, dx, dy, bitmap.width * scaleX, bitmap.height * scaleY);
        } finally {
          bitmap.close?.();
        }
      }
    }

    const polyCacheKey = `poly::${masterplan.sourceId || masterplan.manifestUrl}::${code}`;
    let pagePoly = autoMapCropCache.get(polyCacheKey);
    if (pagePoly === undefined) {
      pagePoly = await detectAutoLotPolygon(page, match, x, y, masterplan.tileVersion);
      autoMapCropCache.set(polyCacheKey, pagePoly);
    }

    const polygon = Array.isArray(pagePoly)
      ? pagePoly.map((pt) => ({
          x: ((pt.x - left) / cropW) * 100,
          y: ((pt.y - top) / cropH) * 100,
        }))
      : null;

    const result = {
      src: canvas.toDataURL("image/jpeg", 0.9),
      anchorX: ((x - left) / cropW) * 100,
      anchorY: ((y - top) / cropH) * 100,
      polygon,
    };
    canvas.width = 0;
    canvas.height = 0;
    autoMapCropCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

function formatPriceDisplay(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "—") return "—";
  return raw.replace(/\./g, ",").toUpperCase().replace(/\bTY\b/g, "TỶ");
}

function formatAreaDisplay(value) {
  const raw = String(value || "").trim();
  if (!raw || raw === "—") return "—";
  return /m2|m²/i.test(raw) ? raw.toUpperCase() : `${raw} M2`;
}

function RedChevronSvg() {
  return (
    <svg className="pf-vgp-detail-map-chevron" viewBox="0 0 28 36" aria-hidden="true">
      <polygon points="2,0 14,9 14,35" fill="#e01e26" />
      <polygon points="26,0 14,9 14,35" fill="#9c0d13" />
    </svg>
  );
}

export default function VgpDetailPoster({
  unit = {},
  assets = {},
  previewZoom = 1,
  exportMode = false,
  masterplan = null,
  vgpSettings = null,
  onUpdateVgpSettings = null,
}) {
  const posterCode = unit?.posterCode || unit?.unitCode || "";
  const unitCode = unit?.unitCode || "VT47-06";
  const [localSettings, setLocalSettings] = useState(() => readVgpUnitSettings(posterCode));
  const [autoMap, setAutoMap] = useState(null);
  const [archMap, setArchMap] = useState({});
  const [mapEditorOpen, setMapEditorOpen] = useState(false);
  const [draftMapView, setDraftMapView] = useState(null);
  const [draftAutoMap, setDraftAutoMap] = useState(null);
  const dragRef = useRef(null);

  const settings = vgpSettings || localSettings;

  useEffect(() => {
    const sync = () => setLocalSettings(readVgpUnitSettings(posterCode));
    sync();
    window.addEventListener("plotflow-vgp-detail-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("plotflow-vgp-detail-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [posterCode]);

  useEffect(() => {
    let alive = true;
    loadVgpArchMap().then((map) => {
      if (alive && map && typeof map === "object") setArchMap(map);
    });
    return () => { alive = false; };
  }, []);

  const mapView = settings.mapView || {};
  const mapZoom = Number(mapView.zoom) || 100;
  const mapOffsetX = Number(mapView.offsetX) || 0;
  const mapOffsetY = Number(mapView.offsetY) || 0;
  const highlightEnabled = mapView.highlight !== false;
  const pinMode = mapView.pinMode || "pill";
  const pinScale = Number(mapView.pinScale) || 1;

  useEffect(() => {
    if (assets?.floorplanImage || !masterplan?.manifestUrl || !unitCode) {
      setAutoMap(null);
      return undefined;
    }
    let alive = true;
    renderAutoMasterplanCrop(unitCode, masterplan, { zoom: mapZoom, offsetX: mapOffsetX, offsetY: mapOffsetY }).then((crop) => {
      if (alive) setAutoMap(crop);
    });
    return () => { alive = false; };
  }, [unitCode, assets?.floorplanImage, masterplan, mapZoom, mapOffsetX, mapOffsetY]);

  useEffect(() => {
    if (!mapEditorOpen || !draftMapView || !masterplan?.manifestUrl || !unitCode) return undefined;
    let alive = true;
    renderAutoMasterplanCrop(unitCode, masterplan, draftMapView).then((crop) => {
      if (alive) setDraftAutoMap(crop);
    });
    return () => { alive = false; };
  }, [mapEditorOpen, draftMapView?.zoom, draftMapView?.offsetX, draftMapView?.offsetY, masterplan, unitCode]);

  const bgId = settings.bgId || defaultVgpBgForUnit(unitCode);
  const tagId = settings.tagId || "qcdt";
  const amenityIds = Array.isArray(settings.amenityIds) && settings.amenityIds.length === 6
    ? settings.amenityIds
    : VGP_DEFAULT_AMENITY_IDS;

  const normalizedCode = normalizeUnitCode(unitCode);
  const mappedArchCode = archMap[normalizedCode] || archMap[normalizedCode.replace(/^TD-/, "TĐ-")] || "";
  const autoHouseId = VGP_ARCH_DEFAULT_HOUSE[mappedArchCode] || (normalizedCode.startsWith("BT") ? "bt-ch01-1" : "lk-ch01-1");
  const manualHouseId = settings.houseId || "";
  const activeHouse = VGP_DETAIL_HOUSES.find((h) => h.id === (manualHouseId || autoHouseId)) || VGP_DETAIL_HOUSES[0];

  const activeBg = VGP_DETAIL_BACKGROUNDS.find((item) => item.id === bgId) || VGP_DETAIL_BACKGROUNDS[0];
  const activeTag = VGP_DETAIL_TAGS.find((item) => item.id === tagId) || VGP_DETAIL_TAGS[0];
  const activeAmenities = amenityIds.map(
    (id, index) => VGP_DETAIL_AMENITY_CATALOG.find((a) => a.id === id)
      || VGP_DETAIL_AMENITY_CATALOG.find((a) => a.id === VGP_DEFAULT_AMENITY_IDS[index])
      || VGP_DETAIL_AMENITY_CATALOG[0]
  );

  function persistSettings(patch) {
    if (onUpdateVgpSettings) {
      onUpdateVgpSettings(patch);
    } else {
      setLocalSettings((prev) => ({ ...prev, ...patch }));
      writeVgpUnitSettings(posterCode, patch);
    }
  }

  function openMapEditor() {
    setDraftMapView({
      zoom: mapZoom,
      offsetX: mapOffsetX,
      offsetY: mapOffsetY,
      highlight: highlightEnabled,
      pinMode,
      pinScale,
    });
    setDraftAutoMap(autoMap);
    setMapEditorOpen(true);
  }

  function saveMapEditor() {
    if (draftMapView) persistSettings({ mapView: draftMapView });
    setMapEditorOpen(false);
  }

  function onStagePointerDown(e) {
    if (!draftMapView) return;
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: draftMapView.offsetX || 0,
      oy: draftMapView.offsetY || 0,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onStagePointerMove(e) {
    if (!dragRef.current || !draftMapView) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const spanW = 136 * (100 / (draftMapView.zoom || 100));
    const dx = ((e.clientX - dragRef.current.x) / Math.max(1, rect.width)) * spanW;
    const dy = ((e.clientY - dragRef.current.y) / Math.max(1, rect.height)) * (spanW * (414 / 574));
    setDraftMapView((prev) => ({
      ...prev,
      offsetX: Math.round((dragRef.current.ox + dx) * 10) / 10,
      offsetY: Math.round((dragRef.current.oy + dy) * 10) / 10,
    }));
  }

  function onStagePointerUp() {
    dragRef.current = null;
  }

  const unitType = String(unit?.unitType || unit?.overview?.unitType || "LIỀN KỀ").toUpperCase();
  const handover = String(unit?.handoverRaw || unit?.overview?.handoverRaw || unit?.handover || "THÔ KHÔNG THANG").toUpperCase();
  const landArea = formatAreaDisplay(unit?.landArea || unit?.overview?.landArea);
  const floorArea = formatAreaDisplay(unit?.floorArea || unit?.overview?.floorArea);

  const pricePure = formatPriceDisplay(unit?.priceStandard || unit?.priceOriginal || unit?.overview?.priceStandard);
  const priceEarly = formatPriceDisplay(unit?.priceEarly || unit?.price || unit?.overview?.priceEarly);
  const priceStandard = formatPriceDisplay(unit?.priceStandard || unit?.overview?.priceStandard);
  const priceHtls18 = formatPriceDisplay(unit?.priceHtls18 || unit?.priceVay || unit?.priceStandard);
  const priceHtls24 = formatPriceDisplay(unit?.priceHtls24 || unit?.priceVay || unit?.priceStandard);

  const mapSrc = assets?.floorplanImage || autoMap?.src || "";
  const mapAnchorX = assets?.floorplanImage ? 50 : (autoMap?.anchorX ?? 50);
  const mapAnchorY = assets?.floorplanImage ? 50 : (autoMap?.anchorY ?? 50);
  const mapPolygon = !assets?.floorplanImage && highlightEnabled ? autoMap?.polygon : null;
  const resolvedHouseSrc = (!manualHouseId && assets?.houseImage && !String(assets.houseImage).startsWith("data:image/svg+xml"))
    ? assets.houseImage
    : activeHouse.src;

  function renderMapPin(mode, ax, ay, scale) {
    if (mode === "none") return null;
    if (mode === "pin2d") {
      return (
        <img
          className="pf-vgp-detail-map-pin2d"
          src={pinAssets.pin2D}
          alt="2D pin"
          style={{
            left: `${ax}%`,
            top: `${ay}%`,
            transform: `translate(-50%, -100%) scale(${scale})`,
          }}
        />
      );
    }
    return (
      <div
        className="pf-vgp-detail-map-pin"
        style={{
          left: `${ax}%`,
          top: `${ay}%`,
          transform: `translate(-50%, -100%) scale(${scale})`,
        }}
      >
        <span className="pf-vgp-detail-map-pill">{unitCode}</span>
        <RedChevronSvg />
      </div>
    );
  }

  return (
    <>
      <div className="layout-studio">
        <section className="studio-center">
          <div className="studio-canvas-scroll">
            <div
              className="poster-viewport studio-poster-viewport"
              style={exportMode
                ? { "--studio-zoom": 1 }
                : { "--studio-zoom": `var(--detail-preview-zoom, ${previewZoom})` }}
            >
              <div className="poster-canvas pf-vgp-detail-poster">
                <img className="pf-vgp-detail-bg" src={activeBg.src} alt={activeBg.name} />

                {activeTag.src && (
                  <img className="pf-vgp-detail-tag-img" src={activeTag.src} alt={activeTag.name} />
                )}

                <div className="pf-vgp-detail-row-top">
                  <div className="pf-vgp-detail-info-card">
                    <div className="pf-vgp-detail-code-pill">{unitCode}</div>
                    <div className="pf-vgp-detail-spec-row">
                      <span className="pf-vgp-detail-spec-label">LOẠI HÌNH:</span>
                      <span className="pf-vgp-detail-spec-value">{unitType}</span>
                    </div>
                    <div className="pf-vgp-detail-spec-row">
                      <span className="pf-vgp-detail-spec-label">TCBG:</span>
                      <span className="pf-vgp-detail-spec-value">{handover}</span>
                    </div>
                    <div className="pf-vgp-detail-spec-row">
                      <span className="pf-vgp-detail-spec-label">DIỆN TÍCH ĐẤT:</span>
                      <span className="pf-vgp-detail-spec-value">{landArea}</span>
                    </div>
                    <div className="pf-vgp-detail-spec-row">
                      <span className="pf-vgp-detail-spec-label">DIỆN TÍCH XÂY DỰNG:</span>
                      <span className="pf-vgp-detail-spec-value">{floorArea}</span>
                    </div>
                  </div>

                  <div className="pf-vgp-detail-price-card">
                    <div className="pf-vgp-detail-price-primary">
                      <div className="pf-vgp-detail-price-cell">
                        <span className="pf-vgp-detail-price-title">GIÁ THUẦN</span>
                        <span className="pf-vgp-detail-price-note">(CHƯA BAO GỒM VAT &amp; KPBT)</span>
                        <strong className="pf-vgp-detail-price-big">{pricePure}</strong>
                      </div>
                      <div className="pf-vgp-detail-price-cell">
                        <span className="pf-vgp-detail-price-title">GIÁ THANH TOÁN SỚM</span>
                        <span className="pf-vgp-detail-price-note">(CHƯA BAO GỒM VAT &amp; KPBT)</span>
                        <strong className="pf-vgp-detail-price-big">{priceEarly}</strong>
                      </div>
                    </div>
                    <div className="pf-vgp-detail-price-secondary">
                      <div className="pf-vgp-detail-price-subgrid">
                        <div className="pf-vgp-detail-price-subcell">
                          <span className="pf-vgp-detail-price-sublabel">GIÁ TT CHUẨN</span>
                          <strong className="pf-vgp-detail-price-subval">{priceStandard}</strong>
                        </div>
                        <div className="pf-vgp-detail-price-subcell">
                          <span className="pf-vgp-detail-price-sublabel">GIÁ HTLS 70% - 18TH</span>
                          <strong className="pf-vgp-detail-price-subval">{priceHtls18}</strong>
                        </div>
                        <div className="pf-vgp-detail-price-subcell">
                          <span className="pf-vgp-detail-price-sublabel">GIÁ HTLS 70% - 24TH</span>
                          <strong className="pf-vgp-detail-price-subval">{priceHtls24}</strong>
                        </div>
                      </div>
                      <div className="pf-vgp-detail-price-foot">(GIÁ CHƯA BAO GỒM VAT &amp; KPBT)</div>
                    </div>
                  </div>
                </div>

                <div className="pf-vgp-detail-row-mid">
                  <div className="pf-vgp-detail-amenities">
                    {activeAmenities.map((item, idx) => (
                      <div key={`${item.id}-${idx}`} className="pf-vgp-detail-amenity-card">
                        <img className="pf-vgp-detail-amenity-img" src={item.src} alt={item.name} />
                        {item.metric && <span className="pf-vgp-detail-amenity-metric">{item.metric}</span>}
                        <div className="pf-vgp-detail-amenity-label">{item.name}</div>
                      </div>
                    ))}
                  </div>

                  <div className="pf-vgp-detail-map-card poster-floorplan">
                    {mapSrc ? (
                      <>
                        <img className="pf-vgp-detail-map-img" src={mapSrc} alt={`Mặt bằng ${unitCode}`} />
                        {mapPolygon?.length >= 3 && (
                          <svg className="poster-lot-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                            <polygon
                              points={mapPolygon.map((p) => `${p.x},${p.y}`).join(" ")}
                              fill="#d91e36"
                              fillOpacity="0.42"
                              stroke="#b51218"
                              strokeWidth="0.35"
                              style={{ mixBlendMode: "multiply" }}
                            />
                          </svg>
                        )}
                        {renderMapPin(pinMode, mapAnchorX, mapAnchorY, pinScale)}
                      </>
                    ) : (
                      <div className="pf-vgp-detail-map-empty">
                        <strong>MẶT BẰNG PHÂN LÔ · {unitCode}</strong>
                        <span>Đang tải vị trí từ bản đồ Vịnh Tiên 32.000px...</span>
                      </div>
                    )}
                    {!exportMode && masterplan?.manifestUrl && (
                      <button
                        type="button"
                        className="floorplan-edit-view"
                        onClick={(e) => { e.stopPropagation(); openMapEditor(); }}
                      >
                        <strong>Mở bản đồ lô</strong>
                      </button>
                    )}
                  </div>
                </div>

                <div className="pf-vgp-detail-house-band">
                  <img className="pf-vgp-detail-house-img" src={resolvedHouseSrc} alt={`Mẫu nhà ${unitCode}`} />
                  <div className="pf-vgp-detail-house-fade" aria-hidden="true" />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {mapEditorOpen && draftMapView && createPortal(
        <div className="pf-vgp-map-modal-backdrop" onClick={() => setMapEditorOpen(false)}>
          <div className="pf-vgp-map-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pf-vgp-map-modal-head">
              <strong>Bản đồ phân lô · {unitCode}</strong>
              <button type="button" className="pf-vgp-map-btn" onClick={() => setMapEditorOpen(false)}>Đóng</button>
            </div>
            <div className="pf-vgp-map-modal-body">
              <div
                className="pf-vgp-map-stage"
                onPointerDown={onStagePointerDown}
                onPointerMove={onStagePointerMove}
                onPointerUp={onStagePointerUp}
                onPointerCancel={onStagePointerUp}
              >
                {draftAutoMap?.src && (
                  <img className="pf-vgp-detail-map-img" src={draftAutoMap.src} alt={`Chỉnh bản đồ ${unitCode}`} draggable={false} />
                )}
                {draftMapView.highlight && draftAutoMap?.polygon?.length >= 3 && (
                  <svg className="poster-lot-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <polygon
                      points={draftAutoMap.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill="#d91e36"
                      fillOpacity="0.42"
                      stroke="#b51218"
                      strokeWidth="0.35"
                      style={{ mixBlendMode: "multiply" }}
                    />
                  </svg>
                )}
                {draftAutoMap && renderMapPin(draftMapView.pinMode, draftAutoMap.anchorX, draftAutoMap.anchorY, draftMapView.pinScale)}
              </div>

              <div className="pf-vgp-map-tools">
                <div className="pf-vgp-map-tool-group">
                  <label><span>Thu phóng bản đồ</span><span>{draftMapView.zoom}%</span></label>
                  <input
                    type="range"
                    min="60"
                    max="240"
                    step="5"
                    value={draftMapView.zoom}
                    onChange={(e) => setDraftMapView((prev) => ({ ...prev, zoom: Number(e.target.value) }))}
                  />
                  <span style={{ fontSize: 11, color: "#627370" }}>Kéo trực tiếp trên bản đồ để dịch chuyển vùng nhìn.</span>
                </div>

                <div className="pf-vgp-map-tool-group">
                  <label><span>Tô lô tự động (Auto Highlight)</span></label>
                  <div className="pf-vgp-map-tool-row">
                    <button
                      type="button"
                      className={`pf-vgp-map-btn ${draftMapView.highlight ? "active" : ""}`}
                      onClick={() => setDraftMapView((prev) => ({ ...prev, highlight: !prev.highlight }))}
                    >
                      {draftMapView.highlight ? "✓ Đang bật tô lô" : "Đang tắt tô lô"}
                    </button>
                  </div>
                </div>

                <div className="pf-vgp-map-tool-group">
                  <label><span>Kiểu ghim vị trí (Pin)</span></label>
                  <div className="pf-vgp-map-tool-row">
                    {[
                      ["pill", "Thẻ mã + Mũi tên"],
                      ["pin2d", "Pin 2D đỏ"],
                      ["none", "Ẩn pin"],
                    ].map(([mode, text]) => (
                      <button
                        key={mode}
                        type="button"
                        className={`pf-vgp-map-btn ${draftMapView.pinMode === mode ? "active" : ""}`}
                        onClick={() => setDraftMapView((prev) => ({ ...prev, pinMode: mode }))}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                  <label><span>Cỡ ghim</span><span>{Math.round(draftMapView.pinScale * 100)}%</span></label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.6"
                    step="0.05"
                    value={draftMapView.pinScale}
                    onChange={(e) => setDraftMapView((prev) => ({ ...prev, pinScale: Number(e.target.value) }))}
                  />
                </div>
              </div>
            </div>
            <div className="pf-vgp-map-modal-foot">
              <button
                type="button"
                className="pf-vgp-map-btn"
                onClick={() => setDraftMapView({ zoom: 100, offsetX: 0, offsetY: 0, highlight: true, pinMode: "pill", pinScale: 1 })}
              >
                Đặt lại mặc định
              </button>
              <button type="button" className="pf-vgp-map-btn primary" onClick={saveMapEditor}>
                Lưu bản đồ lô
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
