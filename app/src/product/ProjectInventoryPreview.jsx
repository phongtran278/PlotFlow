import { useLayoutEffect, useState } from "react";
import { useLanguage } from "../i18n/LanguageSwitch.jsx";
import { t } from "../i18n/language.js";
import DetailEmptyPreview from "./DetailEmptyPreview.jsx";
import GuestDetail from "./GuestDetail.jsx";
import InventoryTabs from "./InventoryTabs.jsx";
import OverviewWorkspace from "./OverviewWorkspace.jsx";
import WorkspaceNav from "./WorkspaceNav.jsx";
import { ALL_OVERVIEW_GROUP, overviewUnitsForGroup } from "./overviewHandoverGroups.js";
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
  useLanguage();
  const { project, projectId, profile, storage } = useProjectContext();
  const { zones, priceFields, priceUnit } = profile.inventoryPreview;
  const initialUrl = new URLSearchParams(location.search);
  const [scope, setScope] = useState(() => resolveInventoryScope(project, initialUrl.get("zone"), initialUrl.get("inventory"))
    || resolveInventoryScope(project, zones[0].id, zones[0].inventories[0].id));
  const [mode, setMode] = useState(() => initialUrl.get("view") === "detail" ? "detail" : "overview");
  const [snapshot, setSnapshot] = useState(() => readSnapshot(storage, projectId) || createInventorySnapshot(projectId));
  const [sessionOnly, setSessionOnly] = useState(false);
  const [selectedCode, setSelectedCode] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState(ALL_OVERVIEW_GROUP);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { zone, inventory } = scope;
  const units = inventoryUnits(snapshot, scope);
  const masterplan = projectOverviewPreviewUrl(project, zone.id);
  const selected = units.find((unit) => unit.unitCode === selectedCode);
  const groups = [ALL_OVERVIEW_GROUP, ...new Set(units.map(unit => canonicalHandoverGroup(unit.handover)).filter(Boolean))];
  const salesUnits = units.map(unit => ({ ...unit, code: unit.unitCode }));
  const overviewGroup = groups.includes(group) ? group : ALL_OVERVIEW_GROUP;
  const normalizedQuery = normalizeUnitCode(query);
  const visibleUnits = units.filter(unit => unit.unitCode.includes(normalizedQuery));

  useLayoutEffect(() => {
    const className = `pf-product-${mode}`;
    document.body.classList.add(className);
    return () => document.body.classList.remove(className);
  }, [mode]);

  function writeView(nextMode, nextScope) {
    const url = new URL(location.href);
    url.searchParams.set("view", nextMode);
    url.searchParams.set("zone", nextScope.zone.id);
    url.searchParams.set("inventory", nextScope.inventory.id);
    history.replaceState(history.state, "", url);
  }

  function openMode(nextMode) {
    if (nextMode === mode) return;
    setMode(nextMode);
    writeView(nextMode, scope);
  }

  function resetSelection() {
    setSelectedCode("");
    setGroup(ALL_OVERVIEW_GROUP);
    setQuery("");
    setError("");
    setMessage("");
  }

  function selectScope(nextZone, nextInventory) {
    const next = resolveInventoryScope(project, nextZone, nextInventory);
    if (!next || (nextZone === zone.id && nextInventory === inventory.id)) return;
    setScope(next);
    writeView(mode, next);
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

  function selectInventory(id) {
    selectScope(zone.id, id);
  }

  const scopeLabel = `${zone.label} · Giỏ ${inventory.label}`;
  const sourceControls = (
    <>
      <InventoryTabs inventories={zone.inventories} inventoryId={inventory.id} onInventory={selectInventory} disabled={busy} />
      <div className="sheet-connect">
        <div className="sheet-connect-form">
          <label htmlFor="preview-csv">{t("Chọn CSV")}</label>
          <input id="preview-csv" type="file" accept=".csv,text/csv" onChange={importFile} disabled={busy} />
        </div>
        <div className={`connection-status ${units.length ? "connected" : ""}`} role="status">
          <div className="status-line"><span className="status-dot" /><strong>{scopeLabel}</strong></div>
          {message && <small>{message}</small>}
          {!message && <small>{units.length ? `${units.length} căn · Lưu trên trình duyệt này` : t("Chưa có nguồn dữ liệu")}</small>}
        </div>
        {error && <p role="alert">{error}</p>}
        {units.length > 0 && <div className="sheet-connect-actions"><button className="refresh-button" type="button"
          onClick={clearInventory} disabled={busy}>Xóa dữ liệu giỏ này</button></div>}
      </div>
      {units.length > 0 && <>
        <div className="unit-list-header"><span>{t("Danh sách căn")}</span><strong>{visibleUnits.length}</strong></div>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)}
          aria-label={t("Tìm theo mã căn")} placeholder={t("Tìm theo mã căn")} />
        <div className="unit-selector">
          {visibleUnits.map(unit => (
            <button key={unit.unitCode} type="button" className={`unit-select ${unit.unitCode === selectedCode ? "active" : ""}`}
              aria-pressed={unit.unitCode === selectedCode} onClick={() => setSelectedCode(unit.unitCode)}>
              <span className="unit-main"><strong>{unit.unitCode}</strong></span>
              <span>{showPrice(unit.prices[priceFields[0]?.field], priceUnit)}</span>
            </button>
          ))}
        </div>
      </>}
    </>
  );

  return (
    <div className="pf-product-root pf-project-staging" data-project-id={projectId}>
      <WorkspaceNav screen="project" mode={mode} project={project} onMode={openMode} onExitWorkspace={() => openMode("overview")} preview
        contextControl={<select className="pf-preview-zone" aria-label={t("Chọn vịnh")} value={zone.id} disabled={busy}
          onChange={event => {
            const next = zones.find(item => item.id === event.target.value);
            if (next) selectScope(next.id, next.inventories[0].id);
          }}>
          {zones.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>} />
      {mode === "overview" ? (
        <OverviewWorkspace project={project} inventories={zone.inventories} inventoryId={inventory.id} onInventory={selectInventory}
          overviewGroups={groups} overviewGroup={overviewGroup} onOverviewGroup={setGroup} sellUnits={salesUnits}
          visibleSellUnits={overviewUnitsForGroup(salesUnits, overviewGroup)} salesStatus={busy ? "loading" : undefined}
          onManageSource={() => openMode("detail")}
          preview={{ context: scopeLabel, mapUrl: masterplan, mapLabel: `Mặt bằng ${zone.label}`,
            summary: units.length
              ? `${overviewUnitsForGroup(salesUnits, overviewGroup).length} căn · ${scopeLabel}${masterplan ? "" : " · Chờ mặt bằng Cần Giờ"}`
              : "Mở Chi tiết để nạp dữ liệu giỏ. Mặt bằng hiển thị khi có bản Cần Giờ đã duyệt.",
            actionLabel: units.length ? "Xem danh sách căn" : "Nạp dữ liệu giỏ" }} />
      ) : (
        <div className="pf-product-workspace is-visible">
          <GuestDetail sidebar={<div className="pf-preview-sidebar-content">{sourceControls}</div>}>
            {selected ? (
              <section className="detail-workspace-setup pf-preview-unit" aria-labelledby="preview-unit-title">
                <h2 id="preview-unit-title">{selected.unitCode}</h2>
                <p>{scopeLabel}</p>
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
                <p>Chờ mặt bằng và mẫu poster Cần Giờ để dựng artwork.</p>
              </section>
            ) : <DetailEmptyPreview guest steps={false} summary={units.length ? "Chọn căn trong danh sách để xem chi tiết." : "Nạp CSV của giỏ đang mở để chọn căn."} />}
          </GuestDetail>
        </div>
      )}
    </div>
  );
}
