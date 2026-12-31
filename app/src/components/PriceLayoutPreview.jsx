import { useLanguage } from "../i18n/LanguageSwitch.jsx";

import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";

export default function PriceLayoutPreview({ count, onChange, custom = false, disabled = false }) {
  const isVietnamese = useLanguage() === "vi";

  return (
    <label className={workspaceDesignEnabled ? "price-layout-preview pf-animated-select" : "price-layout-preview"}>
      <span>{custom ? "Bố cục giá" : isVietnamese ? "Demo bố cục giá" : "Price layout demo"}</span>
      <select disabled={disabled} value={count} onChange={(event) => onChange(Number(event.target.value))}>
        {!custom && <option value={0}>{isVietnamese ? "Giá từ Google Sheet" : "Prices from Google Sheet"}</option>}
        {[1, 2, 3, 4, 5, 6].map((option) => (
          <option key={option} value={option}>
            {isVietnamese ? `${option} phương án giá` : `${option} price ${option === 1 ? "option" : "options"}`}
          </option>
        ))}
      </select>
      {!custom && count > 0 && <small>{isVietnamese
        ? "Chọn Giá từ Google Sheet để duyệt hoặc lưu phiên bản."
        : "Select Prices from Google Sheet to review or save a version."}</small>}
    </label>
  );
}
