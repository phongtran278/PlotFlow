import { useRef } from "react";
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
  overviewGroups,
  overviewGroup,
  onOverviewGroup,
  sellUnits,
  salesStatus,
  salesSource,
  onManageSource,
  visibleSellUnits,
  guest = false,
  preview,
}) {
  const stageRef = useRef(null);
  const previewMode = Boolean(preview);
  const overviewConfigured = Boolean(project?.profile?.overview?.configured && project.masterplan);
  const countForGroup = (group) => {
    if (!sellUnits.length) return group === overviewGroup ? uniqueUnitCount(visibleSellUnits) : 0;
    return uniqueUnitCount(overviewUnitsForGroup(sellUnits, group));
  };

  return (
    <main className={guest || previewMode ? "pf-overview pf-guest-overview" : "pf-overview"}>
      <header className={inventories.length > 1 ? "pf-overview-intro has-inventories" : "pf-overview-intro"}>
        <div className="pf-overview-intro-copy">
          <h1>{project.name}</h1>
          {preview?.context && <small className="pf-overview-source">{preview.context}</small>}
          {salesSource && sellUnits.length > 0 && (
            <small className="pf-overview-source" role="status">
              {salesStatus === "error" && "Đang dùng bản đã lưu · "}
              {salesSource === "sheet" ? "Google Sheet" : "Excel"}
            </small>
          )}
        </div>

        <InventoryTabs inventories={inventories} inventoryId={inventoryId} onInventory={onInventory} disabled={salesStatus === "loading"} />

        {((!guest && overviewConfigured) || (previewMode && overviewGroups.length > 1)) && (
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
      </header>

      {guest || previewMode ? <GuestOverviewPreview onManageSource={onManageSource}
        mapUrl={preview?.mapUrl} mapLabel={preview?.mapLabel} summary={preview?.summary} actionLabel={preview?.actionLabel} /> : (
      <div className={`pf-overview-editor-shell ${overviewConfigured ? "" : "is-wireframe"}`}>
        {overviewConfigured && (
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
              className={`pf-masterplan-stage ${overviewConfigured ? "has-real-pdf has-callouts" : "is-project-wireframe"}`}
              data-overview-inventory={inventoryId}
              data-overview-group={overviewConfigured ? overviewGroup : ""}
              data-overview-project-id={project?.id || ""}
              data-overview-render-mode={overviewConfigured ? OVERVIEW_RENDER_MODE : "wireframe"}
              data-overview-raster-source={overviewConfigured ? "prepared-masterplan-page-1" : ""}
            >
              {!overviewConfigured && (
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

              {overviewConfigured && sellUnits.length > 0 && visibleSellUnits.length === 0 && (
                <div className="pf-overview-coming"><strong>{overviewGroup}</strong><span>Nhóm này chưa có căn. Hãy chọn nhóm khác hoặc kiểm tra nguồn dữ liệu.</span></div>
              )}
              {overviewConfigured && sellUnits.length === 0 && (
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
