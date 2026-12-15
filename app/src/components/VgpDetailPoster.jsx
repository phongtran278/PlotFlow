import { useEffect, useState } from "react";
import { FLOORPLAN_FRAME_WIDTH, FLOORPLAN_FRAME_HEIGHT } from "../floorplan/floorplanGeometry.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import {
  VGP_ARCH_DEFAULT_HOUSE,
  VGP_DEFAULT_AMENITY_IDS,
  VGP_DETAIL_AMENITY_CATALOG,
  VGP_DETAIL_BACKGROUNDS,
  VGP_DETAIL_HOUSES,
  VGP_DETAIL_TAGS,
  resolveVgpPolicy,
  VGP_TOP_IMAGE_HEIGHT,
  defaultVgpBgForUnit,
  loadVgpArchMap,
  readVgpUnitSettings,
} from "./vgpDetailCatalog.js";
import PolicyImageOverlay from "./PolicyImageOverlay.jsx";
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
  onEditAmenity = null,
  vgpSettings = null,
  legacyPolicyImage = null,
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
  const policy = resolveVgpPolicy(settings.policyId);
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
            <div className="poster-canvas pf-vgp-detail-poster" style={{ "--vgp-top-image-height": `${VGP_TOP_IMAGE_HEIGHT}px` }}>
              <img className="pf-vgp-detail-bg" src={activeBg.src} alt={activeBg.name} />

              {activeTag.src && (
                <img className="pf-vgp-detail-tag-img" src={activeTag.src} alt={activeTag.name} />
              )}

              <div className="pf-vgp-detail-row-top">
                <div className="pf-vgp-detail-info-card">
                  <div className="pf-vgp-detail-code-pill">{unitCode}</div>
                  <div className="pf-vgp-detail-spec-row">
                    <span className="pf-vgp-detail-spec-label">LOẠI HÌNH:</span>
                    <span className="pf-vgp-detail-spec-value pf-vgp-detail-type">{unitType}</span>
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
                      {!exportMode && onEditAmenity && (
                        <button className="pf-vgp-amenity-edit" type="button" aria-label={`Đổi tiện ích ${idx + 1} · ${item.name}`}
                          onClick={() => onEditAmenity(idx)}><span>0{idx + 1}</span></button>
                      )}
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
                  {assets?.floorplanImage && lotOverlay && (
                    <svg className="pf-vgp-detail-map-overlay"
                      viewBox={`0 0 ${FLOORPLAN_FRAME_WIDTH} ${FLOORPLAN_FRAME_HEIGHT}`}
                      preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                      {lotOverlay.shape?.points?.length >= 3 && (
                        <polygon
                          points={lotOverlay.shape.points.map(p => `${p.x * FLOORPLAN_FRAME_WIDTH},${p.y * FLOORPLAN_FRAME_HEIGHT}`).join(" ")}
                          fill="#d91e36"
                          fillOpacity="0.66"
                          stroke="#ffdd57"
                          strokeWidth="2" strokeLinejoin="round"
                        />
                      )}
                      {lotOverlay.pin?.visible && assets.pin2D && (
                        <image className="pf-vgp-detail-map-pin" href={assets.pin2D}
                          width="52" height="68.25" x="-26" y="-65"
                          transform={`translate(${lotOverlay.pin.x * FLOORPLAN_FRAME_WIDTH} ${lotOverlay.pin.y * FLOORPLAN_FRAME_HEIGHT}) rotate(${lotOverlay.pin.rotation || 0}) scale(${lotOverlay.pin.scale || 1})`} />
                      )}
                      {lotOverlay.pin?.visible && (
                        <g transform={`translate(${Math.max(52, Math.min(FLOORPLAN_FRAME_WIDTH - 52, lotOverlay.pin.x * FLOORPLAN_FRAME_WIDTH))} ${Math.max(14, Math.min(FLOORPLAN_FRAME_HEIGHT - 14, lotOverlay.pin.y * FLOORPLAN_FRAME_HEIGHT - 65 * (lotOverlay.pin.scale || 1) - 14))})`}>
                          <rect x="-48" y="-11" width="96" height="22" rx="5" fill="#bd172b" stroke="#ffdd57" strokeWidth="2" />
                          <text textAnchor="middle" y="5" fill="white" fontSize="15" fontWeight="700">{unitCode}</text>
                        </g>
                      )}
                    </svg>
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

              <div className="pf-vgp-detail-house-band" style={{ "--house-offset": `${settings.houseY ?? 0}px`, "--house-scale": (settings.houseZoom ?? 100) / 100 }}>
                <img className="pf-vgp-detail-house-img" src={resolvedHouseSrc} alt={`Mẫu nhà ${unitCode}`} />
              </div>
              {(policy || settings.policyId == null) && <PolicyImageOverlay handover={unit.handover} exportImage={legacyPolicyImage} fullBleed
                vgpPolicy={policy} vgpLayout={settings} hideControls={!policy || exportMode || !onEditAmenity} />}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
