import { useState } from "react";
import { createPortal } from "react-dom";
import { PFButton, PFSelect, PFTextField } from "../design-system/PlotFlowControls.jsx";
import { normalizeUnitCode } from "../floorplan/unitCode.js";
import { canonicalHandoverGroup, normalizeProjectSalesRow } from "../core/sales/overviewRow.js";
import { findCatalogAsset } from "../data/assetCatalog";
import { t } from "../i18n/language.js";
import "./FreestyleUnitDialog.css";

const dialogId = "pf-freestyle-unit";
const types = ["Liền kề", "Shophouse", "Biệt thự song lập", "Biệt thự đơn lập"];
const groups = ["Xây thô", "Giãn xây", "Hoàn thiện"];
const emptyPrice = () => ({ label: "", value: "", note: "" });

export function FreestyleUnitButton({ disabled }) {
  return <PFButton variant="secondary" aria-haspopup="dialog" aria-controls={dialogId} disabled={disabled}
    onClick={() => document.getElementById(dialogId)?.showModal()}>{t("Nhập căn")}</PFButton>;
}

export function FreestyleUnitDialog({ units, houses, amenities, onSave, onRemove }) {
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const options = {
    houseModel: houses,
    amenity1: amenities,
    amenity2: amenities,
  };

  function lookup(event) {
    event.preventDefault();
    const code = normalizeUnitCode(query);
    setError("");
    setDraft(null);
    if (!code || code.length > 32 || !/^[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(code)) {
      setNotice("Nhập mã căn theo định dạng chữ và số, ví dụ TL11-07.");
      return;
    }
    const source = units.find(unit => normalizeUnitCode(unit.unitCode) === code);
    const assetValue = field => findCatalogAsset(
      options[field], source?.[field] || (field === "houseModel" ? source?.architectureCode : ""),
    )?.id || "";
    setDraft({
      unitCode: code,
      type: source?.type || "",
      handover: canonicalHandoverGroup(source?.handover),
      landArea: source?.landArea ?? "",
      constructionArea: source?.constructionArea ?? "",
      houseModel: assetValue("houseModel"),
      amenity1: assetValue("amenity1"),
      amenity2: assetValue("amenity2"),
      prices: source?.freestylePrices || [],
    });
    setNotice(source?.freestyle ? "Đã tải bản nhập tay đã lưu."
      : source ? "Đã điền thông tin có sẵn từ hồ sơ căn. Bạn có thể bổ sung hoặc sửa."
        : "Chưa có hồ sơ cho mã này. Bạn có thể nhập thông tin và chấm vị trí sau.");
  }

  function patch(field, value) {
    setDraft(current => ({ ...current, [field]: value }));
  }

  function save(event) {
    event.preventDefault();
    const areaFields = ["landArea", "constructionArea"];
    const areas = areaFields.map(field => String(draft[field]).trim().replace(/\s*m[²2]$/i, "").replace(",", "."));
    if (areas.some(value => value && (!/^\d+(\.\d+)?$/.test(value) || Number(value) <= 0))) {
      setError("Diện tích phải là số lớn hơn 0, đơn vị m².");
      return;
    }
    const prices = draft.prices.map(({ label, value, note }) => ({
      label: label.trim(),
      value: value.trim().replace(",", "."),
      note: note.trim(),
    }));
    if (prices.some(price => !price.label || !/^\d+(\.\d{1,3})?$/.test(price.value) || Number(price.value) <= 0 || Number(price.value) >= 1000)) {
      setError("Mỗi mức giá cần có tên và giá tính theo tỷ đồng, tối đa 3 chữ số thập phân.");
      return;
    }
    const row = normalizeProjectSalesRow({
      ...draft, ...Object.fromEntries(areaFields.map((field, i) => [field, areas[i]])),
    });
    try {
      onSave({
        ...row,
        freestyle: true,
        freestylePrices: prices,
        overview: { ...row.overview, freestyle: true },
      });
      setError("");
      setNotice(`Đã lưu ${draft.unitCode}. Căn đã có trong Giỏ hàng chung và có thể chọn để chấm trên Tổng quan.`);
    } catch {
      setError("Trình duyệt chưa lưu được bản nhập tay. Hãy thử lại.");
    }
  }

  return createPortal(<dialog className="pf-freestyle-dialog" id={dialogId} aria-labelledby={dialogId + "-title"}>
    <header>
      <div><p>Giỏ hàng chung</p><h2 id={dialogId + "-title"}>Nhập căn</h2></div>
      <form method="dialog"><PFButton type="submit" variant="quiet">Đóng</PFButton></form>
    </header>
    <p className="pf-freestyle-note">Bản thử trên trình duyệt này. Dữ liệu Google Sheet vẫn được giữ riêng.</p>
    <form className="pf-freestyle-lookup" onSubmit={lookup}>
      <PFTextField label="Mã căn" value={query} placeholder="Ví dụ TL11-07" required maxLength={32}
        onChange={event => { setQuery(event.target.value); setDraft(null); setNotice(""); setError(""); }} />
      <PFButton type="submit" variant="primary">Tra mã</PFButton>
    </form>
    {notice && <p className="pf-freestyle-notice" role="status">{notice}</p>}
    {draft && <form className="pf-freestyle-fields" onSubmit={save}>
      <fieldset><legend>Thông số căn</legend>
        <div className="pf-freestyle-grid">
          <PFTextField label="Diện tích đất (m²)" inputMode="decimal" value={draft.landArea} onChange={e => patch("landArea", e.target.value)} />
          <PFTextField label="Diện tích sàn (m²)" inputMode="decimal" value={draft.constructionArea} onChange={e => patch("constructionArea", e.target.value)} />
          <PFSelect className="pf-animated-select" label="Loại hình" value={draft.type} onChange={e => patch("type", e.target.value)}>
            <option value="">Chọn loại hình</option>
            {[...new Set([...types, draft.type].filter(Boolean))].map(value => <option key={value}>{value}</option>)}
          </PFSelect>
          <PFSelect className="pf-animated-select" label="Tiêu chuẩn bàn giao" value={draft.handover} onChange={e => patch("handover", e.target.value)}>
            <option value="">Chọn tiêu chuẩn</option>
            {[...new Set([...groups, draft.handover].filter(Boolean))].map(value => <option key={value}>{value}</option>)}
          </PFSelect>
        </div>
      </fieldset>
      <fieldset><legend>Mẫu nhà và tiện ích</legend>
        <div className="pf-freestyle-grid">
          {[["houseModel", "Mẫu nhà"], ["amenity1", "Tiện ích 01"], ["amenity2", "Tiện ích 02"]].map(([field, label]) =>
            <PFSelect key={field} className="pf-animated-select" label={label} value={draft[field]} onChange={e => patch(field, e.target.value)}>
              <option value="">Để trống</option>
              {options[field].map(asset => <option key={asset.id} value={asset.id}>{asset.name || asset.id}</option>)}
            </PFSelect>)}
        </div>
      </fieldset>
      <fieldset><legend>Giá trên poster</legend>
        <p className="pf-freestyle-note">{draft.prices.length ? `Bố cục ${draft.prices.length} giá` : "Không hiển thị giá"}</p>
        {draft.prices.map((price, index) => <div className="pf-freestyle-price" key={index}>
          <PFTextField label={`Phương án ${index + 1}`} value={price.label} required maxLength={42} onChange={e => patch("prices", draft.prices.map((row, i) => i === index ? { ...row, label: e.target.value } : row))} />
          <PFTextField label="Giá (tỷ đồng)" value={price.value} required inputMode="decimal" onChange={e => patch("prices", draft.prices.map((row, i) => i === index ? { ...row, value: e.target.value } : row))} />
          <PFSelect className="pf-animated-select" label="VAT / KPBT" value={price.note} onChange={e => patch("prices", draft.prices.map((row, i) => i === index ? { ...row, note: e.target.value } : row))}>
            <option value="">Không ghi chú</option><option>Chưa VAT / KPBT</option><option>Đã VAT</option><option>All-in</option>
          </PFSelect>
          <PFButton variant="quiet" aria-label={`Bỏ mức giá ${index + 1}`} onClick={() => patch("prices", draft.prices.filter((_, i) => i !== index))}>Bỏ</PFButton>
        </div>)}
        <PFButton variant="secondary" disabled={draft.prices.length >= 6} onClick={() => patch("prices", [...draft.prices, emptyPrice()])}>Thêm mức giá</PFButton>
      </fieldset>
      {error && <p className="pf-freestyle-error" role="alert">{error}</p>}
      <footer>
        {units.some(unit => unit.freestyle && unit.unitCode === draft.unitCode) && <PFButton variant="quiet" onClick={() => {
          if (!window.confirm(`Bỏ bản nhập tay ${draft.unitCode} trên trình duyệt này?`)) return;
          try {
            onRemove(draft.unitCode);
            setDraft(null);
            setNotice("Đã bỏ bản nhập tay.");
          } catch {
            setError("Không bỏ được bản nhập tay. Hãy thử lại.");
          }
        }}>Bỏ bản nhập tay</PFButton>}
        <PFButton type="submit" variant="primary">Lưu căn</PFButton>
      </footer>
    </form>}
  </dialog>, document.body);
}
