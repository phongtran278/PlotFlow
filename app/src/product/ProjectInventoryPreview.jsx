import { useState } from "react";
import { useProjectContext } from "../project/ProjectContext.jsx";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { createInventorySnapshot, inventoryUnits, replaceInventory, resolveInventoryScope } from "../core/sales/projectInventory.js";
import { importProjectInventory } from "../core/sales/projectInventoryImport.js";
import { projectOverviewPreviewUrl } from "../project/ProjectMedia.js";
import { normalizeUnitCode } from "../floorplan/unitCode.js";

const STORAGE_DOMAIN = "inventory-preview";
const STORAGE_OPTIONS = { version: 2 };

function readSnapshot(storage, projectId) {
  const saved = storage.readJson(STORAGE_DOMAIN, STORAGE_OPTIONS);
  return saved?.projectId === projectId && saved.units && saved.inventories ? saved : null;
}

function showPrice(value, priceUnit) {
  if (value == null || String(value).trim() === "") return "—";
  const digits = String(value).trim();
  return /^[0-9]+$/.test(digits)
    ? `${BigInt(digits).toLocaleString("vi-VN")} ${priceUnit}`
    : digits;
}

export default function ProjectInventoryPreview() {
  const { project, projectId, profile, storage } = useProjectContext();
  const { zones, priceFields, priceUnit } = profile.inventoryPreview;
  const [scope, setScope] = useState(() => resolveInventoryScope(project, zones[0].id, zones[0].inventories[0].id));
  const [snapshot, setSnapshot] = useState(() => readSnapshot(storage, projectId) || createInventorySnapshot(projectId));
  const [sessionOnly, setSessionOnly] = useState(false);
  const [selectedCode, setSelectedCode] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { zone, inventory } = scope;
  const units = inventoryUnits(snapshot, scope);
  const masterplan = projectOverviewPreviewUrl(project, zone.id);
  const selected = units.find((unit) => unit.unitCode === selectedCode);
  const groups = [...new Set(units.map((unit) => canonicalHandoverGroup(unit.handover)).filter(Boolean))];
  const normalizedQuery = normalizeUnitCode(query);
  const visibleUnits = units.filter((unit) => unit.unitCode.includes(normalizedQuery)
    && (!group || canonicalHandoverGroup(unit.handover) === group));

  function resetSelection() {
    setSelectedCode("");
    setGroup("");
    setQuery("");
    setError("");
    setMessage("");
  }

  function selectScope(nextZone, nextInventory) {
    const next = resolveInventoryScope(project, nextZone, nextInventory);
    if (!next || (nextZone === zone.id && nextInventory === inventory.id)) return;
    setScope(next);
    if (!sessionOnly) setSnapshot(readSnapshot(storage, projectId) || snapshot);
    resetSelection();
  }

  function saveInventory(rows) {
    const current = sessionOnly ? snapshot : readSnapshot(storage, projectId) || snapshot;
    const next = replaceInventory(current, scope, rows);
    storage.writeJson(STORAGE_DOMAIN, next, STORAGE_OPTIONS);
    const saved = JSON.stringify(readSnapshot(storage, projectId)) === JSON.stringify(next);
    setSnapshot(next);
    setSessionOnly(!saved);
    return saved;
  }

  async function importFile(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const rows = await importProjectInventory(await file.text(), project, zone.id, inventory.id);
      const saved = saveInventory(rows);
      resetSelection();
      setMessage(`Đã nạp ${rows.length} căn vào Giỏ ${inventory.label}.${saved ? "" : " Dữ liệu chỉ có trong phiên này."}`);
    } catch (cause) {
      setError(cause.message || "Không đọc được CSV.");
    } finally {
      setBusy(false);
    }
  }

  function clearInventory() {
    const saved = saveInventory([]);
    resetSelection();
    setMessage(saved ? "Đã xóa các căn khỏi giỏ này." : "Đã xóa trong phiên này. Trình duyệt chưa cập nhật được bản lưu.");
  }

  return (
    <main className="pf-inventory-preview" data-project-id={projectId} data-tone={project.tone}>
      <header>
        <p>PlotFlow · {project.location}</p>
        <h1>{project.name}</h1>
        <p>Preview dữ liệu · Lưu trên trình duyệt này</p>
      </header>

      <nav className="pf-inventory-panel pf-inventory-navigation" aria-label="Chọn vịnh và giỏ hàng">
        <div role="group" aria-label="Vịnh">
          {zones.map(item => (
            <button key={item.id} type="button" aria-pressed={zone.id === item.id} disabled={busy}
              onClick={() => selectScope(item.id, item.inventories[0].id)}>{item.label}</button>
          ))}
        </div>
        <div role="group" aria-label={`Giỏ hàng · ${zone.label}`}>
          {zone.inventories.map(item => (
            <button key={item.id} type="button" aria-pressed={inventory.id === item.id} disabled={busy}
              onClick={() => selectScope(zone.id, item.id)}>{item.label}</button>
          ))}
        </div>
      </nav>

      <section className="pf-inventory-panel" aria-labelledby="inventory-overview">
        <div className="pf-inventory-row">
          <h2 id="inventory-overview">Overview · {zone.label} · Giỏ {inventory.label}</h2>
          <label>
            Chọn CSV
            <input type="file" accept=".csv,text/csv" onChange={importFile} disabled={busy} />
          </label>
          {units.length > 0 && <button type="button" onClick={clearInventory} disabled={busy}>Xóa dữ liệu giỏ này</button>}
        </div>
        {masterplan && <img className="pf-inventory-masterplan" src={masterplan} alt={`Mặt bằng ${zone.label}`} />}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {units.length === 0 ? (
          <p>Chọn CSV UTF-8 với <code>projectId={projectId}</code>, <code>zoneId={zone.id}</code>,
            <code> inventoryId={inventory.id}</code> và <code>unitCode</code> cho từng căn.</p>
        ) : (
          <>
            <div className="pf-inventory-row">
              <label>Mã căn<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm theo mã căn" /></label>
              <label>Bàn giao
                <select value={group} onChange={(event) => setGroup(event.target.value)}>
                  <option value="">Tất cả</option>
                  {groups.map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <p>{visibleUnits.length}/{units.length} căn</p>
            </div>
            <div className="pf-inventory-table" tabIndex={0} role="region" aria-label="Danh sách căn">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Mã căn</th><th scope="col">Loại hình</th><th scope="col">Bàn giao</th>
                    {priceFields.map(({ field, label }) => <th scope="col" key={field}>{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleUnits.map((unit) => (
                    <tr key={unit.unitCode}>
                      <th scope="row"><button type="button" aria-pressed={unit.unitCode === selectedCode} onClick={() => setSelectedCode(unit.unitCode)}>{unit.unitCode}</button></th>
                      <td>{unit.type || "—"}</td><td>{unit.handover || "—"}</td>
                      {priceFields.map(({ field }) => <td key={field}>{showPrice(unit.prices[field], priceUnit)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <section className="pf-inventory-panel" aria-labelledby="inventory-detail">
        <h2 id="inventory-detail">Detail · {selected?.unitCode || "Thông tin căn"}</h2>
        {selected ? (
          <dl>
            <div><dt>Loại hình</dt><dd>{selected.type || "—"}</dd></div>
            <div><dt>Diện tích đất (m²)</dt><dd>{selected.landArea || "—"}</dd></div>
            <div><dt>Diện tích xây dựng (m²)</dt><dd>{selected.constructionArea || "—"}</dd></div>
            <div><dt>Số tầng</dt><dd>{selected.floors || "—"}</dd></div>
            {priceFields.map(({ field, label }) => (
              <div key={field}><dt>{label}</dt><dd>{showPrice(selected.prices[field], priceUnit)}</dd></div>
            ))}
            {selected.policyReference && <div><dt>Chính sách</dt><dd>{selected.policyReference}</dd></div>}
          </dl>
        ) : <p>Chọn mã căn trong Overview để xem chi tiết.</p>}
        <p>Chờ mặt bằng và mẫu poster được duyệt để định vị và dựng artwork.</p>
      </section>
    </main>
  );
}
