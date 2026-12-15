import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { readPosterValue } from "../project/InventoryPoster.js";
import { resolveUnitsAgainstIndex, normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import "./VgpDetailPoster.css";

const VGP_DETAIL_SETTINGS_DOMAIN = "vgp-detail-settings";
const ASSET_BASE = "/detail/vinhomes-green-paradise/vinh-tien";

export const VGP_DETAIL_BACKGROUNDS = [
  {
    id: "khu-duong-tl-gan-san-golf",
    label: "Đường TL gần sân Golf",
    src: `${ASSET_BASE}/backgrounds/bg-khu-duong-tl-gan-san-golf.webp`,
  },
  {
    id: "khu-biet-thu",
    label: "Khu Biệt Thự",
    src: `${ASSET_BASE}/backgrounds/bg-khu-biet-thu.webp`,
  },
  {
    id: "khu-song-xanh-1",
    label: "Khu Sóng Xanh 1",
    src: `${ASSET_BASE}/backgrounds/bg-khu-song-xanh-1.webp`,
  },
  {
    id: "khu-song-xanh-2",
    label: "Khu Sóng Xanh 2",
    src: `${ASSET_BASE}/backgrounds/bg-khu-song-xanh-2.webp`,
  },
];

export const VGP_DETAIL_TAGS = [
  { id: "qcdt", label: "Quỹ căn đặc thù", src: `${ASSET_BASE}/tags/qcdt.webp` },
  { id: "cktt", label: "Cam kết tiền thuê", src: `${ASSET_BASE}/tags/cktt.webp` },
  { id: "qcnocs", label: "Quỹ căn nhà ở có sẵn", src: `${ASSET_BASE}/tags/qcnocs.webp` },
  { id: "vos", label: "VOS", src: `${ASSET_BASE}/tags/vos.webp` },
  { id: "none", label: "Ẩn tag", src: "" },
];

export const VGP_DETAIL_POLICIES = [
  { id: "csbh-5-chi", label: "CSBH · 5 chỉ", src: `${ASSET_BASE}/policies/csbh-5-chi.webp` },
  { id: "csbh-10-chi", label: "CSBH · 10 chỉ", src: `${ASSET_BASE}/policies/csbh-10-chi.webp` },
  { id: "csbh-cktt", label: "CSBH · Cam kết tiền thuê", src: `${ASSET_BASE}/policies/csbh-cktt.webp` },
  { id: "none", label: "Ẩn CSBH", src: "" },
];

export const VGP_DETAIL_AMENITY_CATALOG = [
  { id: "vin-wonders", label: "VINWONDERS", metric: "122ha", src: `${ASSET_BASE}/amenities/vin-wonders.webp` },
  { id: "bo-doi-san-golf", label: "BỘ ĐÔI SÂN GOLF 18 LỖ", metric: "155ha", src: `${ASSET_BASE}/amenities/bo-oi-san-golf-18-lo.webp` },
  { id: "ga-metro-1", label: "GA METRO DEPOT", metric: "", src: `${ASSET_BASE}/amenities/ga-metro-1.webp` },
  { id: "ga-metro-2", label: "GA METRO 2", metric: "", src: `${ASSET_BASE}/amenities/ga-metro-2.webp` },
  { id: "nha-hat-song-xanh", label: "NHÀ HÁT SÓNG XANH", metric: "", src: `${ASSET_BASE}/amenities/nha-hat-song-xanh.webp` },
  { id: "vin-school", label: "VIN SCHOOL", metric: "", src: `${ASSET_BASE}/amenities/vin-school.webp` },
  { id: "cau-than-tien", label: "CẦU THẦN TIÊN", metric: "", src: `${ASSET_BASE}/amenities/cau-than-tien.webp` },
  { id: "cau-vuot-bien-cg", label: "CẦU VƯỢT BIỂN CẦN GIỜ", metric: "", src: `${ASSET_BASE}/amenities/cau-vuot-bien-cg.webp` },
  { id: "cau-vuot-bien-cg-2", label: "CẦU VƯỢT BIỂN CG 2", metric: "", src: `${ASSET_BASE}/amenities/cau-vuot-bien-cg-2.webp` },
  { id: "vinmec-cg-2", label: "VINMEC CẦN GIỜ", metric: "", src: `${ASSET_BASE}/amenities/vinmec-cg-2.webp` },
  { id: "cv-welcome-park", label: "CV WELCOME PARK", metric: "", src: `${ASSET_BASE}/amenities/cv-welcome-park.webp` },
  { id: "cv-welcome-park-2", label: "CV WELCOME PARK 2", metric: "", src: `${ASSET_BASE}/amenities/cv-welcome-park-2.webp` },
  { id: "cv-duong-lanh", label: "CV DƯỠNG LÀNH", metric: "", src: `${ASSET_BASE}/amenities/cv-duong-lanh.webp` },
  { id: "cv-nang-tien", label: "CV NẮNG TIÊN", metric: "", src: `${ASSET_BASE}/amenities/cv-nang-tien.webp` },
  { id: "cv-suc-khoe", label: "CV SỨC KHOẺ", metric: "", src: `${ASSET_BASE}/amenities/cv-suc-khoe.webp` },
  { id: "cv-tien-canh", label: "CV TIÊN CẢNH", metric: "", src: `${ASSET_BASE}/amenities/cv-tien-canh.webp` },
  { id: "cv-vuon-dia-dang", label: "CV VƯỜN ĐỊA ĐÀNG", metric: "", src: `${ASSET_BASE}/amenities/cv-vuon-ia-ang.webp` },
  { id: "cum-khach-san", label: "CỤM KHÁCH SẠN", metric: "", src: `${ASSET_BASE}/amenities/cum-khach-san.webp` },
  { id: "ks-mini-2", label: "KHÁCH SẠN MINI", metric: "", src: `${ASSET_BASE}/amenities/ks-mini-2.webp` },
  { id: "forest-highway", label: "FOREST HIGHWAY", metric: "", src: `${ASSET_BASE}/amenities/forest-highway-masterplan-rendering.webp` },
  { id: "view-5", label: "TRUNG TÂM HỘI NGHỊ", metric: "", src: `${ASSET_BASE}/amenities/view-5.webp` },
];

const DEFAULT_AMENITY_IDS = [
  "vin-wonders",
  "bo-doi-san-golf",
  "ga-metro-1",
  "nha-hat-song-xanh",
  "vin-school",
  "cau-than-tien",
];

export const VGP_DETAIL_HOUSES = [
  { id: "lk-ch01-1", arch: "LK-CH01", label: "LK CH01 · Cổ điển có mái", src: `${ASSET_BASE}/houses/lk-ch01-1.webp` },
  { id: "lk-ch02-1", arch: "LK-CH02", label: "LK CH02 · Cổ điển không mái", src: `${ASSET_BASE}/houses/lk-ch02-1.webp` },
  { id: "lk-ch03-1", arch: "LK-CH03", label: "LK CH03 · Cổ điển không mái", src: `${ASSET_BASE}/houses/lk-ch03-1.webp` },
  { id: "lk-ch04-1", arch: "LK-CH04", label: "LK CH04 · Cổ điển không mái", src: `${ASSET_BASE}/houses/lk-ch04-1.webp` },
  { id: "lk-ch06-1", arch: "LK-CH06", label: "LK CH06 · Cổ điển có mái (1)", src: `${ASSET_BASE}/houses/lk-ch06-1.webp` },
  { id: "lk-ch06-2", arch: "LK-CH06", label: "LK CH06 · Cổ điển có mái (2)", src: `${ASSET_BASE}/houses/lk-ch06-2.webp` },
  { id: "lk-ch07-1", arch: "LK-CH07", label: "LK CH07 · Tân cổ điển không mái (1)", src: `${ASSET_BASE}/houses/lk-ch07-1.webp` },
  { id: "lk-ch07-2", arch: "LK-CH07", label: "LK CH07 · Tân cổ điển không mái (2)", src: `${ASSET_BASE}/houses/lk-ch07-2.webp` },
  { id: "lk-ch08-1", arch: "LK-CH08", label: "LK CH08 · Cổ điển có mái", src: `${ASSET_BASE}/houses/lk-ch08-1.webp` },
  { id: "lk-ch22-1", arch: "LK-CH22", label: "LK CH22 · Tân cổ điển không mái (1)", src: `${ASSET_BASE}/houses/lk-ch22-1.webp` },
  { id: "lk-ch22-2", arch: "LK-CH22", label: "LK CH22 · Tân cổ điển không mái (2)", src: `${ASSET_BASE}/houses/lk-ch22-2.webp` },
  { id: "lk-ch27-1", arch: "LK-CH27", label: "LK CH27 · Tân cổ điển không mái", src: `${ASSET_BASE}/houses/lk-ch27-1.webp` },
  { id: "lk-ch31-1", arch: "LK-CH31", label: "LK CH31 · Nhật Bản điểm nhấn", src: `${ASSET_BASE}/houses/lk-ch31-1.webp` },
  { id: "bt-ch01-1", arch: "BT-CH01", label: "BT CH01 · Cổ điển có mái (1)", src: `${ASSET_BASE}/houses/bt-ch01-1.webp` },
  { id: "bt-ch01-2", arch: "BT-CH01", label: "BT CH01 · Cổ điển có mái (2)", src: `${ASSET_BASE}/houses/bt-ch01-2.webp` },
  { id: "bt-ch03-1", arch: "BT-CH03", label: "BT CH03 · Cổ điển không mái", src: `${ASSET_BASE}/houses/bt-ch03-1.webp` },
  { id: "bt-pctt-1", arch: "BT-CH22", label: "BT · Phối cảnh tổng thể 1", src: `${ASSET_BASE}/houses/bt-pctt-1.webp` },
  { id: "bt-pctt-2", arch: "BT-CH27", label: "BT · Phối cảnh tổng thể 2", src: `${ASSET_BASE}/houses/bt-pctt-2.webp` },
];

const ARCH_DEFAULT_HOUSE = {
  "LK-CH01": "lk-ch01-1",
  "LK-CH02": "lk-ch02-1",
  "LK-CH03": "lk-ch03-1",
  "LK-CH04": "lk-ch04-1",
  "LK-CH06": "lk-ch06-1",
  "LK-CH07": "lk-ch07-1",
  "LK-CH08": "lk-ch08-1",
  "LK-CH22": "lk-ch22-1",
  "LK-CH27": "lk-ch27-1",
  "LK-CH31": "lk-ch31-1",
  "BT-CH01": "bt-ch01-1",
  "BT-CH02": "bt-ch03-1",
  "BT-CH03": "bt-ch03-1",
  "BT-CH08": "bt-ch01-2",
  "BT-CH22": "bt-pctt-1",
  "BT-CH27": "bt-pctt-2",
};

let archMapPromise;
function loadArchMap() {
  if (!archMapPromise) {
    archMapPromise = fetch(`${ASSET_BASE}/architecture-map.json`, { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return archMapPromise;
}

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

async function renderAutoMasterplanCrop(unitCode, masterplan) {
  const code = normalizeUnitCode(unitCode);
  if (!code || !masterplan?.manifestUrl) return null;
  const cacheKey = `${masterplan.sourceId || masterplan.manifestUrl}::${code}`;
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
    const halfW = 68;
    const halfH = Math.round(halfW * (414 / 574));
    const left = Math.max(0, Math.min(width - halfW * 2, x - halfW));
    const top = Math.max(0, Math.min(height - halfH * 2, y - halfH));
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

    const result = {
      src: canvas.toDataURL("image/jpeg", 0.9),
      anchorX: ((x - left) / cropW) * 100,
      anchorY: ((y - top) / cropH) * 100,
    };
    canvas.width = 0;
    canvas.height = 0;
    autoMapCropCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

function readUnitSettings(posterCode) {
  const storage = getActiveProjectStorage();
  const all = storage.readJson(VGP_DETAIL_SETTINGS_DOMAIN, { fallback: {} }) || {};
  return readPosterValue(all, posterCode) || {};
}

function writeUnitSettings(posterCode, patch) {
  if (!posterCode) return;
  const storage = getActiveProjectStorage();
  const all = storage.readJson(VGP_DETAIL_SETTINGS_DOMAIN, { fallback: {} }) || {};
  const next = { ...all, [posterCode]: { ...(all[posterCode] || {}), ...patch } };
  storage.writeJson(VGP_DETAIL_SETTINGS_DOMAIN, next);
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

function defaultBgForUnit(unitCode) {
  const code = normalizeUnitCode(unitCode);
  if (code.startsWith("SX")) return "khu-song-xanh-1";
  if (code.startsWith("TL") || code.startsWith("VT47")) return "khu-duong-tl-gan-san-golf";
  return "khu-biet-thu";
}

export default function VgpDetailPoster({
  unit = {},
  assets = {},
  previewZoom = 1,
  exportMode = false,
  quickControlsTarget = null,
  masterplan = null,
}) {
  const posterCode = unit?.posterCode || unit?.unitCode || "";
  const unitCode = unit?.unitCode || "VT47-06";
  const [settings, setSettings] = useState(() => readUnitSettings(posterCode));
  const [autoMap, setAutoMap] = useState(null);
  const [archMap, setArchMap] = useState({});

  useEffect(() => {
    setSettings(readUnitSettings(posterCode));
  }, [posterCode]);

  useEffect(() => {
    let alive = true;
    loadArchMap().then((map) => {
      if (alive && map && typeof map === "object") setArchMap(map);
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (assets?.floorplanImage || !masterplan?.manifestUrl || !unitCode) {
      setAutoMap(null);
      return undefined;
    }
    let alive = true;
    renderAutoMasterplanCrop(unitCode, masterplan).then((crop) => {
      if (alive) setAutoMap(crop);
    });
    return () => { alive = false; };
  }, [unitCode, assets?.floorplanImage, masterplan]);

  const bgId = settings.bgId || defaultBgForUnit(unitCode);
  const tagId = settings.tagId || "qcdt";
  const policyId = settings.policyId || (tagId === "cktt" ? "csbh-cktt" : "csbh-5-chi");
  const amenityIds = Array.isArray(settings.amenityIds) && settings.amenityIds.length === 6
    ? settings.amenityIds
    : DEFAULT_AMENITY_IDS;

  const normalizedCode = normalizeUnitCode(unitCode);
  const mappedArchCode = archMap[normalizedCode] || archMap[normalizedCode.replace(/^TD-/, "TĐ-")] || "";
  const autoHouseId = ARCH_DEFAULT_HOUSE[mappedArchCode] || (normalizedCode.startsWith("BT") ? "bt-ch01-1" : "lk-ch01-1");
  const manualHouseId = settings.houseId || "";
  const activeHouse = VGP_DETAIL_HOUSES.find((h) => h.id === (manualHouseId || autoHouseId)) || VGP_DETAIL_HOUSES[0];

  const activeBg = VGP_DETAIL_BACKGROUNDS.find((item) => item.id === bgId) || VGP_DETAIL_BACKGROUNDS[0];
  const activeTag = VGP_DETAIL_TAGS.find((item) => item.id === tagId) || VGP_DETAIL_TAGS[0];
  const activePolicy = VGP_DETAIL_POLICIES.find((item) => item.id === policyId) || VGP_DETAIL_POLICIES[0];
  const activeAmenities = amenityIds.map(
    (id, index) => VGP_DETAIL_AMENITY_CATALOG.find((a) => a.id === id)
      || VGP_DETAIL_AMENITY_CATALOG.find((a) => a.id === DEFAULT_AMENITY_IDS[index])
      || VGP_DETAIL_AMENITY_CATALOG[0]
  );

  function updateSetting(patch) {
    setSettings((prev) => ({ ...prev, ...patch }));
    writeUnitSettings(posterCode, patch);
  }

  function updateAmenitySlot(slotIndex, nextId) {
    const next = [...amenityIds];
    next[slotIndex] = nextId;
    updateSetting({ amenityIds: next });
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
  const resolvedHouseSrc = (!manualHouseId && assets?.houseImage && !String(assets.houseImage).startsWith("data:image/svg+xml"))
    ? assets.houseImage
    : activeHouse.src;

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
                <img className="pf-vgp-detail-bg" src={activeBg.src} alt={activeBg.label} />

                {activeTag.src && (
                  <img className="pf-vgp-detail-tag-img" src={activeTag.src} alt={activeTag.label} />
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
                        <img className="pf-vgp-detail-amenity-img" src={item.src} alt={item.label} />
                        {item.metric && <span className="pf-vgp-detail-amenity-metric">{item.metric}</span>}
                        <div className="pf-vgp-detail-amenity-label">{item.label}</div>
                      </div>
                    ))}
                  </div>

                  <div className="pf-vgp-detail-map-card">
                    {mapSrc ? (
                      <>
                        <img className="pf-vgp-detail-map-img" src={mapSrc} alt={`Mặt bằng ${unitCode}`} />
                        <div
                          className="pf-vgp-detail-map-pin"
                          style={{ left: `${mapAnchorX}%`, top: `${mapAnchorY}%` }}
                        >
                          <span className="pf-vgp-detail-map-pill">{unitCode}</span>
                          <span className="pf-vgp-detail-map-arrow" />
                        </div>
                      </>
                    ) : (
                      <div className="pf-vgp-detail-map-empty">
                        <strong>MẶT BẰNG PHÂN LÔ · {unitCode}</strong>
                        <span>Đang tải vị trí từ bản đồ Vịnh Tiên 32.000px...</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pf-vgp-detail-house-band">
                  <img className="pf-vgp-detail-house-img" src={resolvedHouseSrc} alt={`Mẫu nhà ${unitCode}`} />
                  <div className="pf-vgp-detail-house-fade" aria-hidden="true" />
                </div>

                {activePolicy.src && (
                  <img className="pf-vgp-detail-policy-img" src={activePolicy.src} alt={activePolicy.label} />
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {!exportMode && quickControlsTarget && createPortal(
        <div className="pf-vgp-detail-controls">
          <div className="pf-vgp-detail-controls-title">
            Mẫu nhà {mappedArchCode ? `· Tự khớp ${mappedArchCode}` : "(18 phối cảnh)"}
          </div>
          <select
            className="pf-vgp-detail-amenity-select"
            aria-label="Chọn mẫu nhà Vịnh Tiên"
            value={manualHouseId}
            onChange={(e) => updateSetting({ houseId: e.target.value })}
          >
            <option value="">
              Tự động theo bản đồ kiến trúc ({mappedArchCode || "mặc định"})
            </option>
            {VGP_DETAIL_HOUSES.map((h) => (
              <option key={h.id} value={h.id}>{h.label}</option>
            ))}
          </select>

          <div className="pf-vgp-detail-controls-title">Nền phối cảnh 3D (Vịnh Tiên)</div>
          <div className="pf-vgp-detail-bg-grid">
            {VGP_DETAIL_BACKGROUNDS.map((bg) => (
              <button
                key={bg.id}
                type="button"
                className={`pf-vgp-detail-bg-btn ${bg.id === activeBg.id ? "active" : ""}`}
                onClick={() => updateSetting({ bgId: bg.id })}
              >
                <img className="pf-vgp-detail-bg-thumb" src={bg.src} alt={bg.label} loading="lazy" />
                <span>{bg.label}</span>
              </button>
            ))}
          </div>

          <div className="pf-vgp-detail-controls-title">Tag góc trái</div>
          <div className="pf-vgp-detail-chip-row">
            {VGP_DETAIL_TAGS.map((tag) => (
              <button
                key={tag.id}
                type="button"
                className={`pf-vgp-detail-chip ${tag.id === activeTag.id ? "active" : ""}`}
                onClick={() => updateSetting({
                  tagId: tag.id,
                  ...(tag.id === "cktt" ? { policyId: "csbh-cktt" } : {}),
                })}
              >
                {tag.label}
              </button>
            ))}
          </div>

          <div className="pf-vgp-detail-controls-title">Chính sách bán hàng (Đáy poster)</div>
          <div className="pf-vgp-detail-chip-row">
            {VGP_DETAIL_POLICIES.map((pol) => (
              <button
                key={pol.id}
                type="button"
                className={`pf-vgp-detail-chip ${pol.id === activePolicy.id ? "active" : ""}`}
                onClick={() => updateSetting({ policyId: pol.id })}
              >
                {pol.label}
              </button>
            ))}
          </div>

          <div className="pf-vgp-detail-controls-title">6 Tiện ích nổi bật (21 ảnh)</div>
          <div className="pf-vgp-detail-amenity-pickers">
            {amenityIds.map((selectedId, idx) => (
              <select
                key={idx}
                className="pf-vgp-detail-amenity-select"
                aria-label={`Tiện ích ${idx + 1}`}
                value={selectedId}
                onChange={(e) => updateAmenitySlot(idx, e.target.value)}
              >
                {VGP_DETAIL_AMENITY_CATALOG.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </select>
            ))}
          </div>
        </div>,
        quickControlsTarget
      )}
    </>
  );
}
