import { useEffect, useState } from "react";
import {
  DETAIL_PRICE_CONFIG_EVENT,
  readDetailPriceConfig,
  readSheetFieldValue,
  resetDetailPriceConfig,
  writeDetailPriceConfig,
} from "../core/sales/detailPriceConfig.js";
import { formatPriceBillions } from "./UnitInfoCard.jsx";
import PriceLayoutPreview from "./PriceLayoutPreview.jsx";
import "./PriceConfigPanel.css";

export default function PriceConfigPanel({
  unit,
  pricePreviewCount = 0,
  onChangePricePreviewCount,
  disabled = false,
}) {
  const [config, setConfig] = useState(() => readDetailPriceConfig());
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setConfig(readDetailPriceConfig());
    window.addEventListener(DETAIL_PRICE_CONFIG_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(DETAIL_PRICE_CONFIG_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const enabledCount = config.items.filter((item) => item.enabled).length;

  function commit(nextItems, customized = true) {
    const saved = writeDetailPriceConfig({ customized, items: nextItems });
    setConfig(saved);
    if (pricePreviewCount > 0 && onChangePricePreviewCount) {
      onChangePricePreviewCount(0);
    }
  }

  function toggleItem(id) {
    const target = config.items.find((item) => item.id === id);
    if (!target) return;
    if (!target.enabled && enabledCount >= 6) return;
    commit(config.items.map((item) => (item.id === id ? { ...item, enabled: !item.enabled } : item)));
  }

  function moveItem(index, delta) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= config.items.length) return;
    const next = [...config.items];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    commit(next);
  }

  function updateItem(id, patch) {
    commit(config.items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function addManualPrice() {
    const id = `manual-${Date.now().toString(36)}`;
    const nextItem = {
      id,
      source: "manual",
      label: "GIÁ ĐẶC BIỆT",
      manualValue: "",
      enabled: enabledCount < 6,
    };
    commit([...config.items, nextItem]);
  }

  function removeItem(id) {
    commit(config.items.filter((item) => item.id !== id));
  }

  function handleReset() {
    const fresh = resetDetailPriceConfig();
    setConfig(fresh);
  }

  return (
    <div className="pf-price-config">
      <PriceLayoutPreview
        count={pricePreviewCount}
        onChange={onChangePricePreviewCount}
        disabled={disabled}
      />
      <details
        className="pf-price-config-details"
        open={open}
        onToggle={(event) => setOpen(event.currentTarget.open)}
      >
        <summary className="pf-price-config-summary">
          <span>Bố cục &amp; thứ tự giá</span>
          <em>{config.customized ? `${enabledCount} giá · Tùy chỉnh` : "Auto từ Sheet"}</em>
        </summary>

        <div className="pf-price-config-body">
          <ul className="pf-price-config-list">
            {config.items.map((item, index) => {
              const sheetPreview = item.source === "sheet"
                ? formatPriceBillions(readSheetFieldValue(unit, item.field))
                : "";
              return (
                <li key={item.id} className={`pf-price-config-row ${item.enabled ? "is-enabled" : "is-disabled"}`}>
                  <div className="pf-price-config-row-top">
                    <label className="pf-price-config-check">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        disabled={disabled || (!item.enabled && enabledCount >= 6)}
                        onChange={() => toggleItem(item.id)}
                      />
                      <span className="pf-price-config-tag">
                        {item.source === "manual" ? "Thủ công" : "Sheet"}
                      </span>
                    </label>
                    <input
                      type="text"
                      className="pf-price-config-label-input"
                      value={item.label}
                      disabled={disabled}
                      aria-label="Nhãn mức giá"
                      onChange={(event) => updateItem(item.id, { label: event.target.value })}
                    />
                    <div className="pf-price-config-order">
                      <button
                        type="button"
                        disabled={disabled || index === 0}
                        title="Đưa lên trên"
                        aria-label="Đưa lên trên"
                        onClick={() => moveItem(index, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={disabled || index === config.items.length - 1}
                        title="Đưa xuống dưới"
                        aria-label="Đưa xuống dưới"
                        onClick={() => moveItem(index, 1)}
                      >
                        ↓
                      </button>
                      {item.source === "manual" && (
                        <button
                          type="button"
                          className="is-remove"
                          disabled={disabled}
                          title="Xóa mức giá thủ công"
                          aria-label="Xóa mức giá thủ công"
                          onClick={() => removeItem(item.id)}
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                  {item.source === "manual" ? (
                    <div className="pf-price-config-manual-val">
                      <input
                        type="text"
                        value={item.manualValue ?? ""}
                        disabled={disabled}
                        placeholder="Nhập giá (vd: 7.250 hoặc 7250000000)"
                        aria-label="Giá trị thủ công"
                        onChange={(event) => updateItem(item.id, { manualValue: event.target.value })}
                      />
                    </div>
                  ) : (
                    <div className="pf-price-config-preview">
                      <span>{sheetPreview && sheetPreview !== "—" ? `${sheetPreview} tỷ` : "Trống ở căn này"}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="pf-price-config-actions">
            <button type="button" disabled={disabled} onClick={addManualPrice}>
              + Thêm giá thủ công
            </button>
            {config.customized && (
              <button type="button" className="is-reset" disabled={disabled} onClick={handleReset}>
                ↺ Mặc định
              </button>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
