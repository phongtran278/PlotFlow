import { formatRoadWidth } from "../core/sales/roadWidth.js";
import {
  DETAIL_PRICE_CONFIG_EVENT,
  readDetailPriceConfig,
  resolveConfiguredPriceRows,
} from "../core/sales/detailPriceConfig.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useState } from "react";
import { readPriceStyle } from "./priceDesignSettings.js";

function sourceText(value) {
  if (value === undefined || value === null) return "—";
  const text = String(value).replace(/\u200B/g, "").trim();
  if (!text) return "—";
  return text.replace(/,/g, ".");
}

function show(value, suffix = "") {
  const text = sourceText(value);
  return text === "—" ? text : `${text}${suffix}`;
}

export function formatPriceBillions(value) {
  if (value === undefined || value === null) return "—";
  const raw = String(value).replace(/\u200B/g, "").trim();
  if (!raw) return "—";

  const compact = raw
    .replace(/\s+/g, "")
    .replace(/(?:VND|VNĐ|Đ|₫|TỶ|TY)/gi, "");

  const groupedVnd = /^\d{1,3}(?:[.,]\d{3}){2,}$/.test(compact);
  const plainVnd = /^\d+$/.test(compact) && compact.length >= 7;

  if (groupedVnd || plainVnd) {
    const digits = compact.replace(/[^\d]/g, "");
    try {
      const amount = BigInt(digits);
      const billions = amount / 1000000000n;
      const thousandths = (amount % 1000000000n) / 1000000n;
      return `${billions}.${String(thousandths).padStart(3, "0")}`;
    } catch {
      return "—";
    }
  }

  const decimal = compact.replace(",", ".");
  const match = decimal.match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return "—";

  const integer = match[1].replace(/^0+(?=\d)/, "") || "0";
  const fraction = String(match[2] || "").padEnd(3, "0").slice(0, 3);
  return `${integer}.${fraction}`;
}

export function formatUnitPrice(value) {
  const price = formatPriceBillions(value);
  return price === "—" ? price : `${price} tỷ`;
}

function normalizeText(value = "") {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Đđ]/g, "D")
    .toUpperCase();
}

export function canonicalUnitType(value) {
  const raw = sourceText(value);
  if (raw === "—") return raw;
  const normalized = normalizeText(raw).replace(/[^A-Z0-9]/g, "");
  if (["K", "LK", "LIENKE", "NHAPHOLIENKE", "NHALIENKE"].includes(normalized)) return "LIỀN KỀ";
  if (["SL", "SONGLAP"].includes(normalized)) return "SONG LẬP";
  if (["DL", "DONLAP"].includes(normalized)) return "ĐƠN LẬP";
  return raw.toLocaleUpperCase("vi-VN");
}

export function composeArchitectureLabel(typeValue, labelValue) {
  const type = canonicalUnitType(typeValue);
  const raw = sourceText(labelValue);
  if (raw === "—") return type;
  const canonicalType = type === "—" ? "" : type;
  const typeNorm = normalizeText(canonicalType).replace(/[^A-Z0-9]/g, "");
  const aliases = new Set([typeNorm]);
  if (canonicalType === "LIỀN KỀ") ["K","LK","LIENKE"].forEach((x) => aliases.add(x));
  if (canonicalType === "SONG LẬP") ["SL","SONGLAP"].forEach((x) => aliases.add(x));
  if (canonicalType === "ĐƠN LẬP") ["DL","DONLAP"].forEach((x) => aliases.add(x));

  const parts = raw.split(/\s*[-–—]\s*/).map((part) => part.trim()).filter(Boolean);
  const cleaned = parts.filter((part, index) => {
    const key = normalizeText(part).replace(/[^A-Z0-9]/g, "");
    if (!aliases.has(key)) return true;
    return index > 0 && !parts.slice(0, index).some((prev) => aliases.has(normalizeText(prev).replace(/[^A-Z0-9]/g, "")));
  });
  const unique = [];
  cleaned.forEach((part) => {
    const key = normalizeText(part).replace(/[^A-Z0-9]/g, "");
    if (!unique.some((item) => normalizeText(item).replace(/[^A-Z0-9]/g, "") === key)) unique.push(part);
  });
  return [canonicalType, ...unique].filter(Boolean).join(" — ");
}

export function displayUnitType(unit) {
  const source = `${unit?.type || ""} ${unit?.sourceFeature || ""}`.trim();
  if (!source) return "—";
  const normalized = normalizeText(sourceText(source)).replace(/[^A-Z0-9]+/g, " ").trim();
  const base = canonicalUnitType(unit?.type);
  const isTownhouse = base === "LIỀN KỀ" || /^(?:(?:NHA PHO |NHA )?LIEN ?KE|LK|K)(?: |$)/.test(normalized);
  const shortBase = isTownhouse ? "LK" : base;

  if (normalized.includes("SHOPHOUSE")) return `${base} - SHOPHOUSE`;
  if (/\bGOC\b/.test(normalized)) return `${shortBase} - CĂN GÓC`;
  if (/\bXE\s*KHE\b/.test(normalized)) return `${shortBase} - XẺ KHE`;
  return base;
}

const DEMO_PRICES = ["7.358", "7.328", "6.874", "7.539", "7.872", "8.120"];
const PRICE_NOTE = "*Lưu ý: Giá chưa bao gồm VAT & KPBT - đã trừ chiết khấu";

export default function UnitInfoCard({ unit = {}, pricePreviewCount = 0, onChangeFloors = null, roadWidthEditor = false, onChangeRoadWidth = null }) {
  const [floorError, setFloorError] = useState("");
  const [priceStyle, setPriceStyle] = useState(() => readPriceStyle(unit?.unitCode));
  const [priceConfig, setPriceConfig] = useState(() => readDetailPriceConfig());

  useEffect(() => {
    const sync = () => {
      setPriceStyle(readPriceStyle(unit?.unitCode));
      setPriceConfig(readDetailPriceConfig());
    };
    sync();
    window.addEventListener("plotflow-price-style-updated", sync);
    window.addEventListener(DETAIL_PRICE_CONFIG_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("plotflow-price-style-updated", sync);
      window.removeEventListener(DETAIL_PRICE_CONFIG_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [unit?.unitCode]);
  const floorValue = String(unit.floors ?? "").trim();
  const floorOptions = [...new Set(["", ...Array.from({ length: 10 }, (_, index) => String(index + 1)), floorValue])];
  function updateFloors(event) {
    try {
      onChangeFloors(event.target.value);
      setFloorError("");
    } catch (error) {
      setFloorError(error.message || uiText("Không lưu được hồ sơ trên trình duyệt. Vui lòng thử lại."));
    }
  }
  const specs = [
    { label: "LOẠI HÌNH", value: displayUnitType(unit) },
    { label: "SỐ TẦNG", value: show(unit.floors) },
    { label: "TCBG", value: show(unit.handover) },
    { label: "DT ĐẤT", value: show(unit.landArea, "M²") },
    { label: "DTXD", value: show(unit.constructionArea, "M²") },
    { label: "LỘ GIỚI", value: unit.roadWidthState ? formatRoadWidth(unit.roadWidth) : show(unit.roadWidth, "M") },
  ];
  const prices = pricePreviewCount
    ? DEMO_PRICES.slice(0, pricePreviewCount).map((value, index) => ({
        key: index,
        label: `PTTT ${index + 1}`,
        value,
      }))
    : unit.freestyle
      ? (unit.freestylePrices || []).map((price, index) => ({
          key: index, value: price.value, label: [price.label, price.note].filter(Boolean).join(" · "),
        }))
      : resolveConfiguredPriceRows(unit, priceConfig);
  const bottomPriceLimit = pricePreviewCount || unit.freestyle || priceConfig.customized ? 4 : 2;
  const priceLayout = prices.length <= bottomPriceLimit ? "bottom" : prices.length === 6 ? "grid" : "stack";
  const singlePrice = prices.length === 1;

  return (
    <section className="unit-info-card" data-price-layout={priceLayout} data-single-price={singlePrice ? "" : undefined} data-price-preview={pricePreviewCount || undefined} lang="vi" style={{
      ...(priceLayout === "bottom" && { "--pf-price-count": prices.length }),
      "--pf-price-bg": priceStyle.background,
      "--pf-price-label-color": priceStyle.labelColor,
      "--pf-price-value-color": priceStyle.valueColor,
      "--pf-price-suffix-color": priceStyle.suffixColor,
      "--pf-price-label-size": `${priceStyle.labelSize}px`,
      "--pf-price-value-size": `${priceStyle.valueSize}px`,
      "--pf-price-suffix-size": `${priceStyle.suffixSize}px`,
      "--pf-price-label-weight": priceStyle.labelWeight,
      "--pf-price-value-weight": priceStyle.valueWeight,
      "--pf-price-suffix-weight": priceStyle.suffixWeight,
      "--pf-price-radius": `${priceStyle.radius}px`,
      "--pf-price-gap": `${priceStyle.gap}px`,
      "--pf-price-align": priceStyle.align,
      "--pf-price-label-style": priceStyle.labelItalic ? "italic" : "normal",
      "--pf-price-value-style": priceStyle.valueItalic ? "italic" : "normal",
      "--pf-price-suffix-style": priceStyle.suffixItalic ? "italic" : "normal",
      "--pf-price-label-tracking": `${priceStyle.labelLetterSpacing}px`,
      "--pf-price-value-tracking": `${priceStyle.valueLetterSpacing}px`,
      "--pf-price-suffix-tracking": `${priceStyle.suffixLetterSpacing}px`,
      "--pf-price-label-line": priceStyle.labelLineHeight,
      "--pf-price-value-line": priceStyle.valueLineHeight,
      "--pf-price-suffix-line": priceStyle.suffixLineHeight,
      "--pf-price-padding-x": `${priceStyle.paddingX}px`,
      "--pf-price-padding-y": `${priceStyle.paddingY}px`,
      "--pf-price-row-gap": `${priceStyle.rowGap}px`,
      "--pf-price-min-height": `${priceStyle.minHeight}px`,
    }}>
      <div className="unit-code-box"><strong>{sourceText(unit.unitCode)}</strong></div>

      <div className="unit-spec-tabs" aria-label="Thông số căn">
        {specs.map(({ label, value }) => (
          <div className="spec-tab-row" data-compact-type={label === "LOẠI HÌNH" && value.startsWith("LK - ") ? "" : undefined} key={label}>
            <span className="spec-tab-label">{label}:</span>
            {label === "SỐ TẦNG" && onChangeFloors ? (
              <span className="spec-floor-picker">
                <select className="spec-tab-value" aria-label={uiText("Số tầng")} value={floorValue}
                  onPointerDown={event => event.stopPropagation()} onChange={updateFloors}>
                  {floorOptions.map(option => <option key={option} value={option} disabled={!option}>{option || "—"}</option>)}
                </select>
                <span aria-hidden="true">⌄</span>
                {floorError && <small role="alert">{floorError}</small>}
              </span>
            ) : label === "LỘ GIỚI" && unit.roadWidthState && roadWidthEditor ? (
              <span className="spec-road-wrap">
                <strong className="spec-tab-value">{value}</strong>
                <RoadWidthMode state={unit.roadWidthState} onChange={onChangeRoadWidth} />
              </span>
            ) : <strong className="spec-tab-value">{value.toLocaleUpperCase("vi-VN")}</strong>}
          </div>
        ))}
      </div>

      {(!unit.freestyle || prices.length > 0) && <div className="price-grid">
        {prices.map(({ key, label, value }) => <PriceBox key={key} field={key} label={label} value={value} />)}
      </div>}

      {(!unit.freestyle || pricePreviewCount > 0) && <div className="unit-note">
        {pricePreviewCount && !singlePrice ? "GIÁ MINH HỌA · DEMO BỐ CỤC" : PRICE_NOTE}
        {singlePrice && pricePreviewCount > 0 && <strong>GIÁ MINH HỌA</strong>}
      </div>}
    </section>
  );
}

function PriceBox({ field, label, value }) {
  const text = formatPriceBillions(value);
  return (
    <div className="price-box" data-price-field={field}>
      <span className="price-label">{label}</span>
      <div className="price-value">
        <strong>{text}</strong>
        {text !== "—" && <span>tỷ</span>}
      </div>
    </div>
  );
}

function RoadWidthMode({ state, onChange }) {
  const [error, setError] = useState("");
  const labels = { auto: "Auto", manual: "Manual", full: "Full" };
  const tips = {
    auto: state.needsReview ? uiText("Chưa có dữ liệu lộ giới đã xác minh.") : uiText("Tự động chọn lộ giới lớn nhất."),
    manual: uiText("Sử dụng lộ giới nhập thủ công."),
    full: uiText("Hiển thị tất cả lộ giới tiếp giáp."),
  };
  const icons = { auto: "✦", manual: "✎", full: "▱" };
  return <span className="spec-road-mode" title={tips[state.mode]} onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
    <span aria-hidden="true">{icons[state.mode]} {labels[state.mode]}{state.needsReview ? " !" : ""}</span>
    {onChange && <select aria-label={uiText("Chế độ lộ giới")} value={state.mode} onChange={e => {
      try { onChange({ mode: e.target.value, manual: state.manual || state.roads[0] }); setError(""); }
      catch (err) { setError(err.message); }
    }}>
      {Object.entries(labels).map(([key, label]) => <option key={key} value={key} disabled={key === "full" && state.roads.length < 2}>{label}</option>)}
    </select>}
    {onChange && <span aria-hidden="true">⌄</span>}
    {error && <small role="alert">{error}</small>}
  </span>;
}
