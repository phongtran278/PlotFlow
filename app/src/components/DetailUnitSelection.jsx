import { useMemo, useState } from "react";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";

const ALL_UNITS = "";
function searchKey(value) {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const MAIN_GROUPS = ["Xây thô", "Hoàn thiện", "Giãn xây"];

export default function DetailUnitSelection({
  units, currentCode, selectedCodes, onSelectionChange, onOpen, disabled,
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
  const activeGroup = groups.has(group) ? group : ALL_UNITS;
  const groupUnits = activeGroup === ALL_UNITS ? units : groups.get(activeGroup);
  const search = searchKey(query);
  const visibleUnits = search ? groupUnits.filter((unit) => searchKey(unit.unitCode).includes(search)) : groupUnits;
  const visibleCodes = visibleUnits.map((unit) => unit.unitCode);
  const allVisibleSelected = visibleCodes.length > 0 && visibleCodes.every((code) => selectedCodes.has(code));
  const bulkLabel = search ? (allVisibleSelected ? "Bỏ chọn kết quả" : "Chọn kết quả")
    : activeGroup ? (allVisibleSelected ? "Bỏ chọn nhóm này" : "Chọn cả nhóm")
      : (allVisibleSelected ? "Bỏ chọn tất cả" : "Chọn toàn bộ");

  if (!units.length) return null;

  return (
    <section className="detail-unit-selection" aria-label={onOpen ? "Chọn căn để xem và xuất" : "Danh sách căn trong Sheet"}>
      <label className="detail-unit-group">
        <span>Tìm mã căn</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder="Ví dụ TL6-23" disabled={disabled} />
      </label>
      <label className="detail-unit-group">
        <span>Nhóm bàn giao</span>
        <select value={activeGroup} onChange={(event) => setGroup(event.target.value)} disabled={disabled}>
          <option value={ALL_UNITS}>Tất cả · {units.length} căn</option>
          {Array.from(groups, ([name, members]) => (
            <option key={name} value={name}>{name} · {members.length} căn</option>
          ))}
        </select>
      </label>
      <div className="detail-unit-selection-actions">
        <button type="button" disabled={disabled || !visibleCodes.length}
          onClick={() => onSelectionChange(visibleCodes, !allVisibleSelected)}>
          {bulkLabel}
        </button>
        <button type="button" disabled={disabled || !selectedCodes.size}
          onClick={() => onSelectionChange([...selectedCodes], false)}>Bỏ mọi lựa chọn</button>
      </div>
      {visibleUnits.length ? (
        <ul className="detail-unit-selection-list" aria-label="Căn trong nhóm">
          {visibleUnits.map((unit) => (
            <li key={unit.unitCode}>
              <label>
                <input type="checkbox" checked={selectedCodes.has(unit.unitCode)} disabled={disabled}
                  onChange={(event) => onSelectionChange([unit.unitCode], event.target.checked)} />
                <span>{unit.unitCode}</span>
              </label>
              {onOpen && (
                <button type="button" aria-label={`Mở căn ${unit.unitCode}`} aria-current={unit.unitCode === currentCode ? "true" : undefined}
                  onClick={() => onOpen(unit.unitCode)} disabled={disabled}>
                  {unit.unitCode === currentCode ? "Đang xem" : "Mở"}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : <p>{search ? "Không tìm thấy mã căn trong nhóm đang xem." : "Nhóm này chưa có căn."}</p>}
      <p role="status">Đã chọn {selectedCodes.size}/{units.length} căn {onOpen ? "để xuất" : "để mở"}</p>
    </section>
  );
}
