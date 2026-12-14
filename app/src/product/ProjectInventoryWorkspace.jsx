import { InventorySourceButton, InventorySourceDialog } from "./InventorySourceDialog.jsx";
import { PFSelect } from "../design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { useEffect, useMemo, useRef, useState } from "react";
import PosterCanvas from "../components/PosterCanvas";
import { getAssetsForUnit } from "./detailPosterExport.jsx";
import { posterUnitCode } from "../project/InventoryPoster.js";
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
  const posterUnit = useMemo(() => {
    if (!selected) return null;
    const { unit, offer } = selected;
    return {
      unitCode: unit.unitCode,
      posterCode: posterUnitCode(inventory.id, unit.unitCode),
      handover: offer?.handover || "",
      landArea: unit.landArea,
      constructionArea: unit.constructionArea,
      floors: unit.floors,
      architectureCode: unit.architectureCode,
      priceOriginal: offer?.prices?.priceStandard || "",
      priceAllIn: offer?.prices?.priceEarly || "",
    };
  }, [selected, inventory.id]);
  const posterAssets = useMemo(() => getAssetsForUnit(posterUnit), [posterUnit]);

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
        <div className="pf-overview-editor-shell is-wireframe">
          <div className="pf-overview-layout pf-overview-layout-wide">
            <section className="pf-masterplan-card pf-masterplan-card-compact">
              <div className="pf-masterplan-stage is-project-wireframe" data-overview-render-mode="wireframe">
                <div className="pf-overview-wireframe" aria-label={`${project.name} · ${zone.label}`}>
                  <div className="pf-overview-wireframe-plan" aria-hidden="true">
                    <span className="pf-overview-wireframe-x" />
                    <b>MASTERPLAN / SITE PLAN · {zone.label.toUpperCase()}</b>
                  </div>
                  <div className="pf-overview-wireframe-caption pf-inventory-summary">
                    <strong>{rows.length.toLocaleString("vi-VN")} căn · {zone.label} · Giỏ {inventory.label}</strong>
                    <span>{loading ? "Đang tải giỏ hàng…" : error || message || (snapshot?.sheetUrl ? "Đã kết nối Google Sheet. Masterplan sẽ hiển thị tại đây khi cấu hình." : "Kết nối Google Sheet hoặc mở danh sách căn của giỏ này.")}</span>
                    <div className="pf-inventory-stage-actions">
                      <button className="pf-inventory-action" type="button" onClick={() => onMode("detail")}>
                        {rows.length ? "Mở danh sách căn" : "Mở giỏ hàng"}
                      </button>
                      {workspaceDesignEnabled && snapshot && <InventorySourceButton />}
                      <button className="pf-inventory-action" type="button" disabled={loading || importing} onClick={reloadInventory}>Tải lại giỏ</button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="pf-inventory-detail">
          <aside className="pf-inventory-sidebar" aria-label="Nguồn dữ liệu và danh sách căn">
            {workspaceDesignEnabled ? snapshot && <InventorySourceButton /> : sheetForm}
            <button className="pf-inventory-action" type="button" onClick={reloadInventory} disabled={loading || importing}>Tải lại giỏ</button>
            {loading && <p role="status">Đang tải giỏ hàng…</p>}
            {error && <p role="alert">{error}</p>}
            {message && <p role="status">{message}</p>}
            {rows.length > 0 && <>
              <div className="unit-list-header"><span>Danh sách căn</span><strong>{visible.length}</strong></div>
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
            </>}
          </aside>
          <section className="pf-inventory-detail-main" aria-label="Chi tiết căn">
            <div className="detail-workspace-setup pf-inventory-unit-card">
              {selected ? <>
                <h2>{selected.unit.unitCode}</h2>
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
              </> : <p>{rows.length ? "Chọn một căn trong danh sách." : "Giỏ này chưa có căn."}</p>}
            </div>
            {posterUnit && (
              <div className="pf-inventory-poster-stage">
                <div className="pf-inventory-poster-frame">
                  <PosterCanvas
                    key={posterUnit.unitCode}
                    projectId={project.id}
                    unit={posterUnit}
                    assets={posterAssets}
                    previewZoom={0.38}
                    isEditing={false}
                  />
                </div>
              </div>
            )}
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
