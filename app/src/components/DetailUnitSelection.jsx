import { useMemo, useState } from "react";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";

const ALL_UNITS = "";
const MAIN_GROUPS = ["Xây thô", "Hoàn thiện", "Giãn xây"];

export default function DetailUnitSelection({
  units, currentCode, selectedCodes, onSelectionChange, onOpen, disabled,
}) {
  const [group, setGroup] = useState(ALL_UNITS);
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
  const visibleUnits = activeGroup === ALL_UNITS ? units : groups.get(activeGroup);
  const groupCodes = visibleUnits.map((unit) => unit.unitCode);
  const allVisibleSelected = groupCodes.length > 0 && groupCodes.every((code) => selectedCodes.has(code));

  if (!units.length) return null;

  return (
    <section className="detail-unit-selection" aria-label="Chọn căn để xem và xuất">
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
        <button type="button" disabled={disabled || !groupCodes.length}
          onClick={() => onSelectionChange(groupCodes, !allVisibleSelected)}>
          {activeGroup ? (allVisibleSelected ? "Bỏ chọn nhóm này" : "Chọn cả nhóm") : (allVisibleSelected ? "Bỏ chọn tất cả" : "Chọn toàn bộ")}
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
              <button type="button" aria-label={`Mở căn ${unit.unitCode}`} aria-current={unit.unitCode === currentCode ? "true" : undefined}
                onClick={() => onOpen(unit.unitCode)} disabled={disabled}>
                {unit.unitCode === currentCode ? "Đang xem" : "Mở"}
              </button>
            </li>
          ))}
        </ul>
      ) : <p>Nhóm này chưa có căn. Chọn nhóm khác để xem.</p>}
      <p role="status">Đã chọn {selectedCodes.size}/{units.length} căn để xuất</p>
    </section>
  );
}
