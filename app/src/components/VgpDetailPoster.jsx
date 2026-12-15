import { useEffect, useState } from "react";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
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
} from "./vgpDetailCatalog.js";
import "./VgpDetailPoster.css";

function firstNonEmpty(...values) {
  for (const v of values) {
    const s = String(v ?? "").trim();
    if (s && s !== "—") return s;
  }
  return "";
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

export default function VgpDetailPoster({
  unit = {},
  assets = {},
  previewZoom = 1,
  exportMode = false,
  lotOverlay = null,
  onEditFloorplan = null,
  vgpSettings = null,
}) {
  const posterCode = unit?.posterCode || unit?.unitCode || "";
  const unitCode = unit?.unitCode || "VT47-06";
  const [localSettings, setLocalSettings] = useState(() => readVgpUnitSettings(posterCode));
  const [archMap, setArchMap] = useState({});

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

  const unitType = firstNonEmpty(unit?.unitType, unit?.type, unit?.overview?.unitType, unit?.overview?.type, "LIỀN KỀ").toUpperCase();
  const handover = firstNonEmpty(unit?.handoverRaw, unit?.overview?.handoverRaw, unit?.handover, "THÔ KHÔNG THANG").toUpperCase();
  const landArea = formatAreaDisplay(firstNonEmpty(unit?.landArea, unit?.overview?.land, unit?.overview?.landArea));
  const floorArea = formatAreaDisplay(firstNonEmpty(unit?.constructionArea, unit?.floorArea, unit?.overview?.floor, unit?.overview?.floorArea));

  const pricePure = formatPriceDisplay(firstNonEmpty(unit?.priceOriginal, unit?.overview?.priceBeforeVat, unit?.priceStandard, unit?.overview?.priceStandard));
  const priceEarly = formatPriceDisplay(firstNonEmpty(unit?.priceEarly, unit?.price, unit?.overview?.priceEarly));
  const priceStandard = formatPriceDisplay(firstNonEmpty(unit?.priceStandard, unit?.overview?.priceStandard, unit?.priceOriginal));
  const priceHtls18 = formatPriceDisplay(firstNonEmpty(unit?.priceHtls18, unit?.priceLoan18, unit?.priceLoan, unit?.priceVay, unit?.overview?.priceAllIn, unit?.priceStandard));
  const priceHtls24 = formatPriceDisplay(firstNonEmpty(unit?.priceHtls24, unit?.priceLoan24, unit?.priceLoan, unit?.priceVay, unit?.overview?.priceAllIn, unit?.priceStandard));

  const resolvedHouseSrc = (!manualHouseId && assets?.houseImage && !String(assets.houseImage).startsWith("data:image/svg+xml"))
    ? assets.houseImage
    : activeHouse.src;

  return (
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

                <div className="pf-vgp-detail-map-card">
                  {assets?.floorplanImage ? (
                    <img className="pf-vgp-detail-map-img" src={assets.floorplanImage} alt={`Mặt bằng ${unitCode}`} />
                  ) : (
                    <div className="pf-vgp-detail-map-empty">
                      <strong>MẶT BẰNG PHÂN LÔ · {unitCode}</strong>
                      <span>Đang tải vị trí từ bản đồ Vịnh Tiên 32.000px...</span>
                    </div>
                  )}
                  {lotOverlay?.shape?.points?.length >= 3 && (
                    <svg className="poster-lot-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                      <polygon
                        points={lotOverlay.shape.points.map((p) => `${p.x * 100},${p.y * 100}`).join(" ")}
                        fill={lotOverlay.style?.fill || "#d91e36"}
                        fillOpacity={lotOverlay.style?.opacity ?? 0.32}
                        stroke={lotOverlay.style?.stroke === "none" ? "none" : (lotOverlay.style?.stroke || "none")}
                        strokeWidth={lotOverlay.style?.strokeWidth || 0}
                        style={{ mixBlendMode: lotOverlay.style?.blendMode || "multiply" }}
                      />
                    </svg>
                  )}
                  {lotOverlay?.pin?.visible && assets?.pin2D && (
                    <img
                      className="poster-pin-2d"
                      src={assets.pin2D}
                      alt="2D pin"
                      style={{
                        left: `${lotOverlay.pin.x * 100}%`,
                        top: `${lotOverlay.pin.y * 100}%`,
                        transform: `translate(-50%, -100%) rotate(${lotOverlay.pin.rotation || 0}deg) scale(${lotOverlay.pin.scale || 1})`,
                      }}
                    />
                  )}
                  {!exportMode && onEditFloorplan && (
                    <button
                      type="button"
                      className="pf-vgp-detail-map-edit-btn"
                      onClick={(e) => { e.stopPropagation(); onEditFloorplan(); }}
                    >
                      Mở bản đồ lô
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
  );
}
