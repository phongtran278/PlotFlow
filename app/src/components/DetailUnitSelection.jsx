import { t as uiText } from "../i18n/language.js";
import { useMemo, useState } from "react";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";

import { PFSelect } from "../design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";

const ALL_UNITS = "";
function searchKey(value) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const MAIN_GROUPS = ["Xây thô", "Hoàn thiện", "Giãn xây"];

export default function DetailUnitSelection({
  units, currentCode, selectedCodes = new Set(), onSelectionChange, onOpen, disabled, showHandover = true,
}) {
  const [group, setGroup] = useState(ALL_UNITS);
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const byGroup = new Map(MAIN_GROUPS.map((name) => [name, []]));
    for (const unit of units) {
      const name = canonicalHandoverGroup(unit.handover) || "Chưa rõ bàn giao";
      if (!byGroup.has(name)) byGroup.set(name, []);
      byGroup.get(name).push(unit);
    }
    return byGroup;
  }, [units]);
  const activeGroup = showHandover && groups.has(group) ? group : ALL_UNITS;
  const groupUnits = activeGroup === ALL_UNITS ? units : groups.get(activeGroup);
  const search = searchKey(query);
  const visibleUnits = search ? groupUnits.filter((unit) => searchKey(unit.unitCode).includes(search)) : groupUnits;
  const visibleCodes = visibleUnits.map((unit) => unit.unitCode);
  const allVisibleSelected = visibleCodes.length > 0 && visibleCodes.every((code) => selectedCodes.has(code));
  const bulkLabel = search ? (allVisibleSelected ? uiText("Bỏ chọn kết quả") : uiText("Chọn kết quả"))
    : activeGroup ? (allVisibleSelected ? uiText("Bỏ chọn nhóm này") : uiText("Chọn cả nhóm"))
      : (allVisibleSelected ? uiText("Bỏ chọn tất cả") : uiText("Chọn toàn bộ"));

  if (!units.length) return null;

  const groupOptions = <>
    <option value={ALL_UNITS}>{uiText("Tất cả ·") + " "}{units.length}{" " + uiText("căn")}</option>
    {Array.from(groups, ([name, members]) => (
      <option key={name} value={name}>{uiText(name)} · {members.length}{" " + uiText("căn")}</option>
    ))}
  </>;

  return (
    <section className="detail-unit-selection" aria-label={!onSelectionChange ? uiText("Tìm mã căn") : onOpen ? uiText("Chọn căn để xem và xuất") : uiText("Danh sách căn trong Sheet")}>
      <label className="detail-unit-group">
        <span>{uiText("Tìm mã căn")}</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder={onSelectionChange ? uiText("Ví dụ TL6-23") : uiText("Tìm mã căn")} disabled={disabled} />
      </label>
      {showHandover && (workspaceDesignEnabled
        ? <PFSelect className="pf-animated-select" label={uiText("Handover group")} value={activeGroup}
            onChange={event => setGroup(event.target.value)} disabled={disabled}>
            {groupOptions}
          </PFSelect>
        : <label className="detail-unit-group">
            <span>{uiText("Handover group")}</span>
            <select value={activeGroup} onChange={event => setGroup(event.target.value)} disabled={disabled}>{groupOptions}</select>
          </label>)}
      {onSelectionChange && <div className="detail-unit-selection-actions">
        <button type="button" disabled={disabled || !visibleCodes.length}
          onClick={() => onSelectionChange(visibleCodes, !allVisibleSelected)}>
          {bulkLabel}
        </button>
        <button type="button" disabled={disabled || !selectedCodes.size}
          onClick={() => onSelectionChange([...selectedCodes], false)}>{uiText("Bỏ mọi lựa chọn")}</button>
      </div>}
      {visibleUnits.length ? (
        <ul className="detail-unit-selection-list" aria-label={uiText("Căn trong nhóm")}>
          {visibleUnits.map((unit) => (
            <li key={unit.rowId ?? unit.unitCode}>
              {onSelectionChange ? <>
              <label>
                <input type="checkbox" checked={selectedCodes.has(unit.unitCode)} disabled={disabled}
                  onChange={(event) => onSelectionChange([unit.unitCode], event.target.checked)} />
                <span>{unit.unitCode}</span>
              </label>
              {onOpen && (
                <button type="button" aria-label={uiText("Mở căn {{1}}", unit.unitCode)} aria-current={unit.unitCode === currentCode ? "true" : undefined}
                  onClick={() => onOpen(unit.unitCode)} disabled={disabled}>
                  {unit.unitCode === currentCode ? uiText("Đang xem") : uiText("Mở")}
                </button>
              )}
              </> : <button type="button" className="pf-unit-open" disabled={disabled}
                aria-current={unit.rowId === currentCode ? "true" : undefined}
                onClick={() => onOpen(unit.rowId)}>
                <strong>{unit.unitCode}</strong><span>{unit.context}</span>
                {unit.rowId === currentCode && <small>{uiText("Đang xem")}</small>}
              </button>}
            </li>
          ))}
        </ul>
      ) : <p>{search ? uiText("Không tìm thấy mã căn trong nhóm đang xem.") : uiText("Nhóm này chưa có căn.")}</p>}
      {onSelectionChange && <p role="status">{uiText("Đã chọn") + " "}{selectedCodes.size}/{units.length}{" " + uiText("căn") + " "}{onOpen ? uiText("để xuất") : uiText("để mở")}</p>}
    </section>
  );
}
