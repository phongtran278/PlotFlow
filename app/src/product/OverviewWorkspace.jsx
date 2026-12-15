import { FreestyleUnitButton } from "./FreestyleUnitDialog.jsx";
import { useRef } from "react";
import { PFSelect } from "../design-system/PlotFlowControls.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { InventorySourceButton } from "./InventorySourceDialog.jsx";
import OverviewArtworkCoverage from "./OverviewArtworkCoverage.jsx";
import { overviewUnitsForGroup } from "./overviewHandoverGroups.js";
import { t } from "../i18n/language.js";
import InventoryTabs from "./InventoryTabs.jsx";
import GuestOverviewPreview from "./GuestOverviewPreview.jsx";
import "./OverviewWorkspace.css";
import "./OverviewHandoverTabs.css";

const OVERVIEW_RENDER_MODE = "raster";

function uniqueUnitCount(list = []) {
  const keys = list.map((item, index) => String(item?.code || item?.id || index)).filter(Boolean);
  return new Set(keys).size;
}

export default function OverviewWorkspace({
  project,
  inventories,
  inventoryId,
  onInventory,
  zones = [],
  zoneId = "",
  onZone,
  overviewGroups,
  overviewGroup,
  onOverviewGroup,
  sellUnits,
  salesStatus,
  salesSource,
  onManageSource,
  visibleSellUnits,
  guest = false,
}) {
  const stageRef = useRef(null);
  const overviewConfigured = Boolean(project?.profile?.overview?.configured && project.masterplan);
  const activeZone = zones.find((item) => item.id === zoneId) || null;
  const zoneMasterplan = activeZone?.masterplan || project?.profile?.overview?.masterplan || null;
  const hasRaster = overviewConfigured || Boolean(zoneMasterplan?.tileBase);
  const showControlRail = hasRaster || (!guest && Boolean(project?.profile?.sharedWorkspace));
  const countForGroup = (group) => {
    if (!sellUnits.length) return group === overviewGroup ? uniqueUnitCount(visibleSellUnits) : 0;
    return uniqueUnitCount(overviewUnitsForGroup(sellUnits, group));
  };

  const hierarchical = workspaceDesignEnabled && !guest && showControlRail && (inventories.length > 1 || zones.length > 0);
  const inventoryLabel = inventories.find(item => item.id === inventoryId)?.label;

  return (
    <main className={guest ? "pf-overview pf-guest-overview" : "pf-overview"}>
      <header className={hierarchical ? "pf-overview-intro pf-overview-hierarchy" : inventories.length > 1 ? "pf-overview-intro has-inventories" : "pf-overview-intro"}>
        <div className="pf-overview-intro-copy">
          <h1>{project.name}</h1>
          {salesSource && sellUnits.length > 0 && (
            <small className="pf-overview-source" role="status">
              {salesStatus === "error" && "Đang dùng bản đã lưu · "}
              {salesSource === "sheet" ? "Google Sheet" : "Excel"}
            </small>
          )}
        </div>

        {hierarchical ? <>
          <div className="pf-overview-inventory-context">
            {zones.length > 0 && (
              <PFSelect className="pf-animated-select" label={t("Phân khu / Vịnh")}
                value={zoneId} onChange={event => onZone?.(event.target.value)} disabled={salesStatus === "loading"}>
                {zones.map(zone => <option key={zone.id} value={zone.id}>{zone.label}</option>)}
              </PFSelect>
            )}
            <div className="pf-overview-inventory-parent">
              <span>{t("Giỏ hàng")}</span>
              <InventoryTabs inventories={inventories} inventoryId={inventoryId} onInventory={onInventory} disabled={salesStatus === "loading"} />
            </div>
            <PFSelect className="pf-animated-select" label={t("Tiêu chuẩn bàn giao trong giỏ {{1}}", t(inventoryLabel || ""))}
              value={overviewGroup} onChange={event => onOverviewGroup(event.target.value)} disabled={salesStatus === "loading"}>
              {overviewGroups.map(group => <option key={group} value={group}>{t(group)} · {countForGroup(group)} {t("căn")}</option>)}
            </PFSelect>
            {onManageSource && <InventorySourceButton disabled={salesStatus === "loading"} />}
            {onManageSource && inventoryId === "common" && project.id === "vinhomes-saigon-park" && <FreestyleUnitButton />}
          </div>
          <div className="pf-overview-header-actions" aria-label="Overview view controls" />
        </> : <>
        <InventoryTabs inventories={inventories} inventoryId={inventoryId} onInventory={onInventory} disabled={salesStatus === "loading"} />

        {!guest && overviewConfigured && (
          <div className="pf-overview-header-tools">
            <nav className="pf-overview-handover-tabs" aria-label={t("Tiêu chuẩn bàn giao")}>
              {overviewGroups.map((group) => {
                const active = group === overviewGroup;
                return (
                  <button
                    key={group}
                    type="button"
                    className={active ? "is-active" : ""}
                    aria-pressed={active}
                    onClick={() => onOverviewGroup(group)}
                  >
                    <span>{t(group)}</span>
                    <small>{countForGroup(group)} {t("căn")}</small>
                  </button>
                );
              })}
            </nav>
            <div className="pf-overview-header-actions" aria-label="Overview view controls" />
          </div>
        )}
        </>}
      </header>

      {guest ? <GuestOverviewPreview onManageSource={onManageSource} /> : (
      <div className={`pf-overview-editor-shell ${showControlRail ? "" : "is-wireframe"}`}>
        {showControlRail && (
          <aside className="pf-overview-control-rail" aria-label="Overview editor controls">
            <div className="pf-overview-control-row pf-overview-control-row-primary" data-overview-control-row="primary">
              <div className="pf-overview-primary-tools" data-overview-primary-tools />
            </div>
            <div className="pf-overview-control-row pf-overview-control-row-canvas" data-overview-control-row="canvas">
              <div className="pf-overview-canvas-tools" data-overview-canvas-tools />
            </div>
            <OverviewArtworkCoverage key={`${project.id}:${inventoryId}:${overviewGroup}`}
              stageRef={stageRef} units={visibleSellUnits} />
            <div className="pf-overview-side" aria-label="Overview layers" />
          </aside>
        )}

        <div className="pf-overview-layout pf-overview-layout-wide">
          <section className="pf-masterplan-card pf-masterplan-card-compact">
            <div
              ref={stageRef}
              className={`pf-masterplan-stage ${hasRaster ? "has-real-pdf has-callouts" : showControlRail ? "has-real-pdf has-callouts is-project-wireframe" : "is-project-wireframe"}`}
              style={zoneMasterplan?.baseWidth && zoneMasterplan?.baseHeight ? { aspectRatio: `${zoneMasterplan.baseWidth} / ${zoneMasterplan.baseHeight}` } : undefined}
              data-overview-inventory={inventoryId}
              data-overview-group={showControlRail ? overviewGroup : ""}
              data-overview-project-id={project?.id || ""}
              data-overview-auto-shape={overviewConfigured && project?.profile?.overview?.autoShape ? "true" : "false"}
              data-overview-diagonal-limit={overviewConfigured ? String(project?.profile?.overview?.diagonalLimits?.[inventoryId]?.[overviewGroup] ?? 0) : "0"}
              data-overview-render-mode={hasRaster ? OVERVIEW_RENDER_MODE : "wireframe"}
              data-overview-raster-source={hasRaster ? (zoneMasterplan?.sourceId || "prepared-masterplan-page-1") : ""}
              data-overview-tile-base={zoneMasterplan?.tileBase || ""}
              data-overview-tile-size={zoneMasterplan?.tileSize ? String(zoneMasterplan.tileSize) : ""}
              data-overview-tile-version={zoneMasterplan?.tileVersion || ""}
              data-overview-base-width={zoneMasterplan?.baseWidth ? String(zoneMasterplan.baseWidth) : ""}
              data-overview-base-height={zoneMasterplan?.baseHeight ? String(zoneMasterplan.baseHeight) : ""}
              data-overview-levels={zoneMasterplan?.levelWidths?.length ? zoneMasterplan.levelWidths.join(",") : ""}
              data-overview-manifest-url={zoneMasterplan?.manifestUrl || ""}
              data-overview-frame-url={zoneMasterplan?.frames?.[inventoryId] || ""}
              data-overview-frame-header-ratio={zoneMasterplan?.frames?.[inventoryId] && zoneMasterplan?.frameHeaderRatio ? String(zoneMasterplan.frameHeaderRatio) : ""}
              data-overview-sold-mode={inventories.find((item) => item.id === inventoryId)?.soldMode ? "true" : ""}
            >
              {!hasRaster && (
                <div className="pf-overview-wireframe" aria-label="Overview chưa được cấu hình cho dự án này">
                  <div className="pf-overview-wireframe-plan" aria-hidden="true">
                    <span className="pf-overview-wireframe-x" />
                    <b>MASTERPLAN / SITE PLAN</b>
                  </div>
                  <div className="pf-overview-wireframe-caption">
                    <strong>Overview structure</strong>
                    <span>Project-specific masterplan, groups, units and interactions will be configured here.</span>
                  </div>
                </div>
              )}

              {hasRaster && sellUnits.length > 0 && visibleSellUnits.length === 0 && (
                <div className="pf-overview-coming"><strong>{overviewGroup}</strong><span>Nhóm này chưa có căn. Hãy chọn nhóm khác hoặc kiểm tra nguồn dữ liệu.</span></div>
              )}
              {hasRaster && sellUnits.length === 0 && (
                <div className="pf-overview-coming"><strong>{t(salesStatus === "loading" ? "Đang tải danh sách căn…" : "Chưa có danh sách căn")}</strong>{salesStatus !== "loading" && <span>{t("Kết nối Google Sheet của giỏ này để xem danh sách căn.")}</span>}{salesStatus !== "loading" && onManageSource && <button type="button" onClick={onManageSource}>{t("Quản lý nguồn dữ liệu")}</button>}</div>
              )}
            </div>
          </section>
        </div>
      </div>
      )}
    </main>
  );
}
