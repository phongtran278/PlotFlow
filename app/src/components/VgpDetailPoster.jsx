import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { readPosterValue } from "../project/InventoryPoster.js";
import { resolveUnitsAgainstIndex, normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import "./VgpDetailPoster.css";

const VGP_DETAIL_SETTINGS_DOMAIN = "vgp-detail-settings";

export const VGP_DETAIL_BACKGROUNDS = [
  {
    id: "khu-duong-tl-gan-san-golf",
    label: "Đường TL gần sân Golf",
    src: "/detail/vinhomes-green-paradise/vinh-tien/backgrounds/bg-khu-duong-tl-gan-san-golf.webp",
  },
  {
    id: "khu-biet-thu",
    label: "Khu Biệt Thự",
    src: "/detail/vinhomes-green-paradise/vinh-tien/backgrounds/bg-khu-biet-thu.webp",
  },
  {
    id: "khu-song-xanh-1",
    label: "Khu Sóng Xanh 1",
    src: "/detail/vinhomes-green-paradise/vinh-tien/backgrounds/bg-khu-song-xanh-1.webp",
  },
  {
    id: "khu-song-xanh-2",
    label: "Khu Sóng Xanh 2",
    src: "/detail/vinhomes-green-paradise/vinh-tien/backgrounds/bg-khu-song-xanh-2.webp",
  },
];

export const VGP_DETAIL_BADGES = [
  { id: "quy-can-dac-thu", label: "Quỹ căn đặc thù", kicker: "QUỸ CĂN", main: "ĐẶC THÙ" },
  { id: "cam-ket-tien-thue", label: "Cam kết tiền thuê", kicker: "CAM KẾT", main: "TIỀN THUÊ" },
  { id: "none", label: "Ẩn badge", kicker: "", main: "" },
];

const DEFAULT_AMENITIES = [
  { id: "vinwonders", label: "VINWONDERS", metric: "122ha" },
  { id: "golf", label: "BỘ ĐÔI SÂN GOLF 18 LỖ", metric: "155ha" },
  { id: "metro", label: "GA METRO DEPOT", metric: "" },
  { id: "lagoon", label: "BIỂN HỒ LAGOON", metric: "800ha" },
  { id: "vinschool", label: "VIN SCHOOL", metric: "" },
  { id: "bridge", label: "CẦU THẦN TIÊN", metric: "" },
];

const BASE_POLICIES = [
  { title: "CHIẾT KHẤU TTS", value: "7,5%", sub: "" },
  { title: "HTLS 0%", value: "18-36 THÁNG", sub: "(ÁP DỤNG CÓ ĐIỀU KIỆN)" },
  { title: "HỖ TRỢ VAY", value: "70%", sub: "" },
  { title: "VOUCHER VINCLUB", value: "0,3 - 0,4 - 0,5", sub: "VÀNG - BẠCH KIM - KIM CƯƠNG" },
  { title: "QUÀ TẶNG VÀNG", value: "5 CHỈ", sub: "" },
  { title: "VOUCHER ĐẶC QUYỀN THANH TOÁN", value: "30%", sub: "" },
];

const RENTAL_COMMITMENT_POLICY = {
  title: "CAM KẾT TIỀN THUÊ",
  value: "6%/NĂM",
  sub: "X 3 NĂM · THEO DS 89 CĂN",
};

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
  return raw.toUpperCase().replace(/\bTY\b/g, "TỶ");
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

  useEffect(() => {
    setSettings(readUnitSettings(posterCode));
  }, [posterCode]);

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
  const badgeId = settings.badgeId || "quy-can-dac-thu";
  const showRentalPolicy = Boolean(settings.showRentalPolicy || badgeId === "cam-ket-tien-thue");

  const activeBg = VGP_DETAIL_BACKGROUNDS.find((item) => item.id === bgId) || VGP_DETAIL_BACKGROUNDS[0];
  const activeBadge = VGP_DETAIL_BADGES.find((item) => item.id === badgeId) || VGP_DETAIL_BADGES[0];

  const policies = useMemo(
    () => (showRentalPolicy ? [...BASE_POLICIES, RENTAL_COMMITMENT_POLICY] : BASE_POLICIES),
    [showRentalPolicy]
  );

  function updateSetting(patch) {
    setSettings((prev) => ({ ...prev, ...patch }));
    writeUnitSettings(posterCode, patch);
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
  const hasRealHouseImage = Boolean(assets?.houseImage && !String(assets.houseImage).startsWith("data:image/svg+xml"));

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

            {activeBadge.id !== "none" && (
              <div className="pf-vgp-detail-badge">
                <span className="pf-vgp-detail-badge-kicker">{activeBadge.kicker}</span>
                <span className="pf-vgp-detail-badge-main">{activeBadge.main}</span>
              </div>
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
                {DEFAULT_AMENITIES.map((item) => (
                  <div key={item.id} className="pf-vgp-detail-amenity-card">
                    <div className="pf-vgp-detail-amenity-placeholder">
                      {item.metric && <span className="pf-vgp-detail-amenity-metric">{item.metric}</span>}
                      <span className="pf-vgp-detail-amenity-slot">ẢNH TIỆN ÍCH</span>
                    </div>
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
              {hasRealHouseImage ? (
                <img className="pf-vgp-detail-house-img" src={assets.houseImage} alt={`Mẫu nhà ${unitCode}`} />
              ) : (
                <div className="pf-vgp-detail-house-placeholder">
                  <strong>PHỐI CẢNH MẪU NHÀ</strong>
                  <span>Chờ nạp bộ ảnh mẫu nhà Vịnh Tiên (tự động gắn theo mã/loại căn)</span>
                </div>
              )}
              <div className="pf-vgp-detail-house-fade" aria-hidden="true" />
            </div>

            <div
              className="pf-vgp-detail-policy-bar"
              style={{ gridTemplateColumns: `repeat(${policies.length}, 1fr)` }}
            >
              {policies.map((item) => (
                <div key={item.title} className="pf-vgp-detail-policy-item">
                  <span className="pf-vgp-detail-policy-title">{item.title}</span>
                  <strong className="pf-vgp-detail-policy-value">{item.value}</strong>
                  {item.sub && <span className="pf-vgp-detail-policy-sub">{item.sub}</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
          </div>
        </section>
      </div>

      {!exportMode && quickControlsTarget && createPortal(
        <div className="pf-vgp-detail-controls">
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

          <div className="pf-vgp-detail-controls-title">Badge góc trái &amp; Chính sách</div>
          <div className="pf-vgp-detail-chip-row">
            {VGP_DETAIL_BADGES.map((badge) => (
              <button
                key={badge.id}
                type="button"
                className={`pf-vgp-detail-chip ${badge.id === activeBadge.id ? "active" : ""}`}
                onClick={() => updateSetting({
                  badgeId: badge.id,
                  showRentalPolicy: badge.id === "cam-ket-tien-thue" ? true : settings.showRentalPolicy,
                })}
              >
                {badge.label}
              </button>
            ))}
          </div>
          <div className="pf-vgp-detail-chip-row">
            <button
              type="button"
              className={`pf-vgp-detail-chip ${showRentalPolicy ? "active" : ""}`}
              onClick={() => updateSetting({ showRentalPolicy: !showRentalPolicy })}
            >
              {showRentalPolicy ? "✓ Hiện Cam kết tiền thuê (7 cột)" : "+ Thêm Cam kết tiền thuê (7 cột)"}
            </button>
          </div>
        </div>,
        quickControlsTarget
      )}
    </>
  );
}
