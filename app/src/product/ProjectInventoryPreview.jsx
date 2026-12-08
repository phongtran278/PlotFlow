import { useState } from "react";
import { useProjectContext } from "../project/ProjectContext.jsx";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { importProjectInventory } from "../core/sales/projectInventoryImport.js";
import { projectOverviewPreviewUrl } from "../project/ProjectMedia.js";
import { normalizeUnitCode } from "../floorplan/unitCode.js";

const STORAGE_DOMAIN = "inventory-preview";
function showPrice(value, priceUnit) {
  if (value == null || String(value).trim() === "") return "—";
  const digits = String(value).trim();
  return /^[0-9]+$/.test(digits)
    ? `${BigInt(digits).toLocaleString("vi-VN")} ${priceUnit}`
    : digits;
}

export default function ProjectInventoryPreview() {
  const { project, projectId, profile, storage } = useProjectContext();
  const [units, setUnits] = useState(() => {
    const saved = storage.readJson(STORAGE_DOMAIN);
    return saved?.projectId === projectId && Array.isArray(saved.units) ? saved.units : [];
  });
  const [selectedCode, setSelectedCode] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { priceFields, priceUnit } = profile.inventoryPreview;
  const masterplan = projectOverviewPreviewUrl(project);
  const selected = units.find((unit) => unit.unitCode === selectedCode);
  const groups = [...new Set(units.map((unit) => canonicalHandoverGroup(unit.handover)).filter(Boolean))];
  const normalizedQuery = normalizeUnitCode(query);
  const visibleUnits = units.filter((unit) => unit.unitCode.includes(normalizedQuery)
    && (!group || canonicalHandoverGroup(unit.handover) === group));

  async function importFile(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const next = await importProjectInventory(await file.text(), project);
      storage.writeJson(STORAGE_DOMAIN, { projectId, units: next });
      setUnits(next);
      setGroup("");
      setQuery("");
      const persisted = storage.readJson(STORAGE_DOMAIN);
      const saved = JSON.stringify(persisted) === JSON.stringify({ projectId, units: next });
      setMessage(`Đã nạp ${next.length} căn.${saved ? "" : " Dữ liệu chỉ có trong phiên này."}`);
    } catch (cause) {
      setError(cause.message || "Không đọc được CSV.");
    } finally {
      setBusy(false);
    }
  }

  function clearInventory() {
    storage.remove(STORAGE_DOMAIN);
    setUnits([]);
    setSelectedCode("");
    setGroup("");
    setQuery("");
    setError("");
    setMessage(storage.readJson(STORAGE_DOMAIN)
      ? "Giỏ hàng đã được xóa khỏi phiên này. Trình duyệt chưa xóa được bản lưu."
      : "Đã xóa giỏ hàng preview trên trình duyệt này.");
  }

  return (
    <main className="pf-inventory-preview" data-project-id={projectId} data-tone={project.tone}>
      <header>
        <p>PlotFlow · {project.location}</p>
        <h1>{project.name}</h1>
        <p>Preview dữ liệu · Lưu trên trình duyệt này</p>
      </header>

      <section className="pf-inventory-panel" aria-labelledby="inventory-overview">
        <div className="pf-inventory-row">
          <h2 id="inventory-overview">Overview · Giỏ hàng</h2>
          <label>
            Chọn CSV
            <input type="file" accept=".csv,text/csv" onChange={importFile} disabled={busy} />
          </label>
          {units.length > 0 && <button type="button" onClick={clearInventory} disabled={busy}>Xóa giỏ preview</button>}
        </div>
        {masterplan && <img className="pf-inventory-masterplan" src={masterplan} alt={`Mặt bằng tổng thể ${project.name}`} />}
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {units.length === 0 ? (
          <p>Chọn CSV UTF-8 có cột <code>projectId</code> và <code>unitCode</code>. Dùng mã dự án <code>{projectId}</code> trên từng dòng.</p>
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
                    <th scope="col">Mã căn</th><th scope="col">Phân khu</th><th scope="col">Loại hình</th><th scope="col">Bàn giao</th>
                    {priceFields.map(({ field, label }) => <th scope="col" key={field}>{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visibleUnits.map((unit) => (
                    <tr key={unit.unitCode}>
                      <th scope="row"><button type="button" aria-pressed={unit.unitCode === selectedCode} onClick={() => setSelectedCode(unit.unitCode)}>{unit.unitCode}</button></th>
                      <td>{unit.zone || "—"}</td><td>{unit.overview.type || "—"}</td><td>{unit.overview.handover || "—"}</td>
                      {priceFields.map(({ field }) => <td key={field}>{showPrice(unit[field], priceUnit)}</td>)}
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
              <div key={field}><dt>{label}</dt><dd>{showPrice(selected[field], priceUnit)}</dd></div>
            ))}
          </dl>
        ) : <p>Chọn mã căn trong Overview để xem chi tiết.</p>}
        <p>Chờ mặt bằng và mẫu poster được duyệt để định vị và dựng artwork.</p>
      </section>
    </main>
  );
}
