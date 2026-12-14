import { InventorySourceButton, InventorySourceDialog } from "./InventorySourceDialog.jsx";
import { PFSelect } from "../design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { useEffect, useRef, useState } from "react";
import { fetchInventorySheet } from "../core/sales/projectInventoryImport.js";
import { normalizeUnitCode } from "../floorplan/unitCode.js";
import InventoryTabs from "./InventoryTabs.jsx";
import "./ProjectInventoryWorkspace.css";

async function inventoryRequest(path, options) {
  const response = await fetch(path, { cache: "no-store", ...options });
  const data = await response.json().catch(() => null);
  if (response.ok && Array.isArray(data?.rows) && response.headers.has("ETag")) {
    return { ...data, etag: response.headers.get("ETag") };
  }
  if (response.status === 401 || response.status === 403) throw new Error("Tài khoản này chưa có quyền truy cập giỏ của dự án.");
  if (response.status === 412) throw new Error("Giỏ vừa được cập nhật. Tải lại giỏ trước khi nạp Sheet.");
  if (data?.error === "duplicate_unit_code") {
    throw new Error(`Mã ${data.unitCode} đã xuất hiện ở vịnh khác trong dự án. Kiểm tra mã và vịnh trước khi nạp lại.`);
  }
  if (response.status === 413) throw new Error("Dữ liệu Sheet vượt giới hạn của một lần nạp.");
  throw new Error("Chưa đọc hoặc lưu được giỏ hàng. Thử tải lại giỏ.");
}

function displayPrice(value, currency) {
  return value ? `${BigInt(value).toLocaleString("vi-VN")} ${currency}` : "—";
}

function InventoryScope({ project, zone, inventory, mode, onMode }) {
  const path = `/v1/projects/${project.id}/inventories/${zone.id}/${inventory.id}`;
  const { priceFields, priceUnit } = project.profile.inventoryWorkspace;
  const [snapshot, setSnapshot] = useState(null);
  const [sheetUrl, setSheetUrl] = useState("");
  const [selectedCode, setSelectedCode] = useState("");
  const [exportScale, setExportScale] = useState(3);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [reload, setReload] = useState(0);
  const request = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    inventoryRequest(path, { signal: controller.signal }).then(result => {
      if (controller.signal.aborted) return;
      setSnapshot(result);
      setSheetUrl(result.sheetUrl);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(cause.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [path, reload]);

  useEffect(() => () => request.current?.abort(), [request]);

  function reloadInventory() {
    setError("");
    setMessage("");
    setLoading(true);
    setReload(value => value + 1);
  }

  async function submitSheet(event) {
    event.preventDefault();
    if (!snapshot?.canWrite || loading || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setImporting(true);
    setError("");
    setMessage("");
    try {
      const payload = await fetchInventorySheet(sheetUrl, project, zone.id, inventory.id, controller.signal);
      const result = await inventoryRequest(path, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "If-Match": snapshot.etag },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSnapshot(result);
      setSheetUrl(result.sheetUrl);
      setMessage(`Đã lưu ${result.rows.length.toLocaleString("vi-VN")} căn vào giỏ ${inventory.label}.`);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setImporting(false);
    }
  }

  const rows = snapshot?.rows ?? [];
  const selected = rows.find(({ unit }) => unit.unitCode === selectedCode);
  const visible = rows.filter(({ unit }) => unit.unitCode.includes(normalizeUnitCode(query)));

  const sheetForm = snapshot && (
    <form className="sheet-connect" onSubmit={submitSheet}>
      <div className="sheet-connect-form">
        <label htmlFor="detail-sheet-url">Link Google Sheet</label>
        <div className="sheet-connect-row">
          <input id="detail-sheet-url" type="url" value={sheetUrl} placeholder="Dán link tab Google Sheet" required
            readOnly={!snapshot.canWrite} disabled={loading || importing} onChange={event => setSheetUrl(event.target.value)} />
          {snapshot.canWrite && <button type="submit" disabled={loading || importing}>
            {importing ? "Đang nạp…" : "Nạp Sheet"}
          </button>}
        </div>
      </div>
    </form>
  );

  return (
    <div className="pf-inventory-content">
      {workspaceDesignEnabled && snapshot && <InventorySourceDialog scope={zone.label + " · " + inventory.label}>
        {sheetForm}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
      </InventorySourceDialog>}
      {mode === "overview" ? (
        <div className="pf-inventory-overview-wrap">
          <div className="pf-inventory-commandbar" aria-label="Thanh công cụ tổng quan (minh họa)">
            <button type="button" className="pf-cmd-pill is-accent" disabled>✦ Tự sắp xếp</button>
            <div className="pf-cmd-group">
              <button type="button" disabled>Chọn</button>
              <button type="button" disabled>Di chuyển</button>
              <button type="button" disabled>Tô lô</button>
              <button type="button" disabled>Đường căn</button>
            </div>
            <div className="pf-cmd-group">
              <button type="button" disabled>−</button>
              <span>100%</span>
              <button type="button" disabled>+</button>
            </div>
            <button type="button" className="pf-cmd-pill is-primary" disabled>Xuất ▾</button>
          </div>
          <div className="pf-inventory-overview-shell">
            <aside className="pf-inventory-overview-rail" aria-label="Bảng điều khiển tổng quan">
              <section className="pf-inventory-panel pf-inventory-summary">
                <div className="pf-inventory-panel-head">
                  <span>GIỎ HÀNG HIỆN TẠI</span>
                  <strong>{rows.length.toLocaleString("vi-VN")} căn</strong>
                </div>
                <p className="pf-inventory-panel-meta">{zone.label} · Giỏ {inventory.label}</p>
                {loading && <p role="status">Đang tải giỏ hàng…</p>}
                {error && <p role="alert">{error}</p>}
                {message && <p role="status">{message}</p>}
                <div className="pf-inventory-rail-actions">
                  <button className="pf-inventory-action" type="button" onClick={() => onMode("detail")}>
                    {rows.length ? "Mở danh sách căn" : "Mở giỏ hàng"}
                  </button>
                  {workspaceDesignEnabled && snapshot && <InventorySourceButton />}
                  <button className="pf-inventory-action" type="button" disabled={loading || importing} onClick={reloadInventory}>Tải lại giỏ</button>
                </div>
              </section>
              <section className="pf-inventory-panel">
                <div className="pf-inventory-panel-head">
                  <span>LAYERS (MINH HỌA)</span>
                  <small>Chờ Masterplan</small>
                </div>
                <ul className="pf-inventory-layer-list">
                  <li><span>Bản đồ nền · {zone.label}</span><em>Chờ PDF</em></li>
                  <li><span>Khung / Header giỏ {inventory.label}</span><em>Chờ Frame</em></li>
                  <li><span>Callout mã căn & giá</span><em>{rows.length} căn</em></li>
                </ul>
              </section>
            </aside>
            <div className="pf-overview-layout pf-overview-layout-wide">
              <section className="pf-masterplan-card pf-masterplan-card-compact">
                <div className="pf-masterplan-stage is-project-wireframe" data-overview-render-mode="wireframe">
                  <div className="pf-overview-wireframe" aria-label={`${project.name} · ${zone.label}`}>
                    <div className="pf-overview-wireframe-plan" aria-hidden="true">
                      <span className="pf-overview-wireframe-x" />
                      <b>MASTERPLAN / SITE PLAN · {zone.label.toUpperCase()}</b>
                    </div>
                    <div className="pf-overview-wireframe-caption">
                      <strong>Khung bản đồ tổng thể · {zone.label} · Giỏ {inventory.label}</strong>
                      <span>Bản đồ PDF và lớp Frame đè theo giỏ sẽ hiển thị tại đây khi sẵn sàng.</span>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      ) : (
        <div className="pf-inventory-detail">
          <aside className="pf-inventory-sidebar" aria-label="Nguồn dữ liệu, chọn căn và xuất ảnh">
            <div className="pf-inventory-sidebar-actions">
              {workspaceDesignEnabled ? snapshot && <InventorySourceButton /> : sheetForm}
              <button className="pf-inventory-action" type="button" onClick={reloadInventory} disabled={loading || importing}>Tải lại giỏ</button>
            </div>
            {loading && <p role="status">Đang tải giỏ hàng…</p>}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
            <div className="pf-inventory-sidebar-section">
              <div className="unit-list-header"><span>DANH SÁCH CĂN</span><strong>{visible.length}</strong></div>
              {rows.length > 0 ? <>
                <input className="pf-inventory-search" type="search" value={query} aria-label="Tìm theo mã căn"
                  placeholder="Tìm theo mã căn" onChange={event => setQuery(event.target.value)} />
                <div className="pf-inventory-units">
                  {visible.map(({ unit }) => (
                    <button key={unit.unitCode} type="button" className={`unit-select ${selectedCode === unit.unitCode ? "active" : ""}`}
                      aria-pressed={selectedCode === unit.unitCode} onClick={() => setSelectedCode(unit.unitCode)}>
                      <strong>{unit.unitCode}</strong><span>{unit.type}</span>
                    </button>
                  ))}
                </div>
              </> : <p className="pf-inventory-empty-note">Chưa nạp dữ liệu căn.</p>}
            </div>
            <div className="pf-inventory-export-box">
              <div className="unit-list-header">
                <span>XUẤT ẢNH (MINH HỌA)</span>
                <strong>{1080 * exportScale}×{1920 * exportScale}</strong>
              </div>
              <div className="pf-inventory-scale-picker">
                {[1, 2, 3, 4, 5].map(scale => (
                  <button key={scale} type="button" className={exportScale === scale ? "active" : ""}
                    onClick={() => setExportScale(scale)}>{scale}×</button>
                ))}
              </div>
              <button type="button" className="pf-inventory-export-primary" disabled>
                Xuất PNG · {selected?.unit.unitCode || "căn đang xem"}
              </button>
              <button type="button" className="pf-inventory-action" disabled>Xuất ZIP căn đã chọn</button>
            </div>
          </aside>
          <section className="pf-inventory-detail-main" aria-label="Chi tiết căn và khung artwork">
            <div className="pf-inventory-artwork-stage">
              <header className="pf-inventory-stage-bar">
                <strong>{selected?.unit.unitCode || `${zone.label} · Khung Artwork`}</strong>
                <span>Tỷ lệ 1080×1920 · Minh họa bố cục</span>
              </header>
              <div className="pf-artwork-wireframe-wrap">
                <div className="pf-artwork-wireframe" aria-label="Khung minh họa Artwork Chi tiết">
                  <div className="pf-aw-top">
                    <span className="pf-aw-pill">LOGO DỰ ÁN</span>
                    <span className="pf-aw-pill">NHÃN CHIẾN DỊCH</span>
                  </div>
                  <div className="pf-aw-block pf-aw-house">
                    <b>ẢNH MẪU NHÀ</b>
                    <small>{selected?.unit.architectureCode || selected?.unit.type || "Placeholder hình phối cảnh mẫu nhà"}</small>
                  </div>
                  <div className="pf-aw-block pf-aw-map">
                    <b>MẶT BẰNG VỊ TRÍ LÔ · {zone.label.toUpperCase()}</b>
                    <small>{selected ? `Mã căn ${selected.unit.unitCode}` : "Placeholder cắt vị trí từ Masterplan PDF"}</small>
                  </div>
                  <div className="pf-aw-info">
                    <div className="pf-aw-info-head">
                      <strong>{selected?.unit.unitCode || "MÃ CĂN MẪU"}</strong>
                      <span>{selected?.offer.handover || "Tiêu chuẩn bàn giao"}</span>
                    </div>
                    <div className="pf-aw-specs">
                      <span>Đất: {selected?.unit.landArea ? `${selected.unit.landArea} m²` : "—"}</span>
                      <span>XD: {selected?.unit.constructionArea ? `${selected.unit.constructionArea} m²` : "—"}</span>
                      <span>Tầng: {selected?.unit.floors || "—"}</span>
                    </div>
                    <div className="pf-aw-prices">
                      {priceFields.map(({ field, label }) => (
                        <div key={field}>
                          <span>{label}</span>
                          <strong>{selected ? displayPrice(selected.offer.prices[field], priceUnit) : "—"}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="pf-aw-amenities">
                    <div className="pf-aw-block"><b>TIỆN ÍCH 01</b></div>
                    <div className="pf-aw-block"><b>TIỆN ÍCH 02</b></div>
                  </div>
                </div>
              </div>
            </div>
            <aside className="pf-inventory-design-dock" aria-label="Tùy chỉnh mẫu nhà và thông số căn">
              <div className="pf-inventory-panel-head">
                <span>DESIGN ASSIGNMENT</span>
                <strong>{selected?.unit.unitCode || "Chưa chọn"}</strong>
              </div>
              <div className="pf-inventory-chip-list">
                {[
                  ["MẪU NHÀ", selected?.unit.architectureCode || "Chờ bộ ảnh mẫu nhà"],
                  ["TIỆN ÍCH 01", "Chờ bộ ảnh tiện ích"],
                  ["TIỆN ÍCH 02", "Chờ bộ ảnh tiện ích"],
                  ["LOGO DỰ ÁN", project.name],
                  ["NHÃN CHIẾN DỊCH", "Chưa cấu hình"],
                ].map(([label, value]) => (
                  <button key={label} type="button" className="pf-inventory-asset-chip" disabled>
                    <span>{label}</span>
                    <strong>{value}</strong>
                  </button>
                ))}
              </div>
              <div className="pf-inventory-unit-specs">
                <div className="pf-inventory-panel-head">
                  <span>THÔNG SỐ CĂN</span>
                </div>
                {selected ? (
                  <dl>
                    {[
                      ["Loại hình", selected.unit.type],
                      ["Diện tích đất (m²)", selected.unit.landArea],
                      ["Diện tích xây dựng (m²)", selected.unit.constructionArea],
                      ["Số tầng", selected.unit.floors],
                      ["Tiêu chuẩn bàn giao", selected.offer.handover],
                      ["Mã kiến trúc", selected.unit.architectureCode],
                      ...priceFields.map(({ field, label }) => [label, displayPrice(selected.offer.prices[field], priceUnit)]),
                      ["Chính sách", selected.offer.policyReference],
                    ].map(([label, value]) => (
                      <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
                    ))}
                  </dl>
                ) : (
                  <p className="pf-inventory-empty-note">{rows.length ? "Chọn một căn trong danh sách." : "Giỏ này chưa có căn."}</p>
                )}
              </div>
            </aside>
          </section>
        </div>
      )}
    </div>
  );
}

export default function ProjectInventoryWorkspace({ project, mode, onMode }) {
  const { zones } = project.profile.inventoryWorkspace;
  const [scope, setScope] = useState({ zoneId: zones[0].id, inventoryId: zones[0].inventories[0].id });
  const zone = zones.find(({ id }) => id === scope.zoneId);
  const inventory = zone.inventories.find(({ id }) => id === scope.inventoryId);
  return (
    <main className="pf-overview pf-project-inventory">
      <header className="pf-overview-intro pf-overview-hierarchy">
        <div className="pf-overview-intro-copy">
          <h1>{project.name}</h1>
          <small className="pf-overview-source">{zone.label} · Giỏ {inventory.label}</small>
        </div>
        <div className="pf-overview-inventory-context">
          <div className="pf-overview-inventory-parent">
            <span>Giỏ hàng</span>
            <InventoryTabs inventories={zone.inventories} inventoryId={inventory.id}
              onInventory={inventoryId => setScope({ zoneId: zone.id, inventoryId })} />
          </div>
          <PFSelect className="pf-animated-select" label="Phân khu / Vịnh" value={zone.id} onChange={event => {
            const next = zones.find(({ id }) => id === event.target.value);
            setScope({ zoneId: next.id, inventoryId: next.inventories[0].id });
          }}>
            {zones.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
          </PFSelect>
        </div>
      </header>
      <InventoryScope key={`${project.id}/${zone.id}/${inventory.id}`} zone={zone}
        project={project} inventory={inventory} mode={mode} onMode={onMode} />
    </main>
  );
}
