import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import "./OverviewWorkspace.css";
import "./OverviewHandoverTabs.css";

const OVERVIEW_RENDER_MODE = "raster";

function uniqueUnitCount(list = []) {
  const keys = list.map((item, index) => String(item?.code || item?.id || index)).filter(Boolean);
  return new Set(keys).size;
}

export default function OverviewWorkspace({
  project,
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
  const overviewConfigured = Boolean(project?.profile?.overview?.configured && project.masterplan);
  const showMasterplan = overviewConfigured && !guest;
  const countForGroup = (group) => uniqueUnitCount(
    sellUnits.filter((item) => canonicalHandoverGroup(item.handover) === group),
  );

  return (
    <main className="pf-overview">
      <header className="pf-overview-intro">
        <div className="pf-overview-intro-copy">
          <h1>{project.name}</h1>
          {salesSource && sellUnits.length > 0 && (
            <small className="pf-overview-source" role="status">
              {salesStatus === "error" && "Đang dùng bản đã lưu · "}
              {salesSource === "sheet" ? "Google Sheet" : "Excel"}
            </small>
          )}
        </div>

        {overviewConfigured && (
          <div className="pf-overview-header-tools">
            <nav className="pf-overview-handover-tabs" aria-label="Tiêu chuẩn bàn giao">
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
                    <span>{group}</span>
                    <small>{countForGroup(group)} căn</small>
                  </button>
                );
              })}
            </nav>
            <div className="pf-overview-header-actions" aria-label="Overview view controls" />
          </div>
        )}
      </header>

      <div className={`pf-overview-editor-shell ${overviewConfigured ? "" : "is-wireframe"}`}>
        {overviewConfigured && (
          <aside className="pf-overview-control-rail" aria-label="Overview editor controls">
            <div className="pf-overview-control-row pf-overview-control-row-primary" data-overview-control-row="primary">
              <div className="pf-overview-primary-tools" data-overview-primary-tools />
            </div>
            <div className="pf-overview-control-row pf-overview-control-row-canvas" data-overview-control-row="canvas">
              <div className="pf-overview-canvas-tools" data-overview-canvas-tools />
            </div>
            <div className="pf-overview-side" aria-label="Overview layers" />
          </aside>
        )}

        <div className="pf-overview-layout pf-overview-layout-wide">
          <section className="pf-masterplan-card pf-masterplan-card-compact">
            <div
              className={`pf-masterplan-stage ${showMasterplan ? "has-real-pdf has-callouts" : "is-project-wireframe"}`}
              data-overview-group={overviewConfigured ? overviewGroup : ""}
              data-overview-project-id={project?.id || ""}
              data-overview-render-mode={showMasterplan ? OVERVIEW_RENDER_MODE : "wireframe"}
              data-overview-raster-source={showMasterplan ? "prepared-masterplan-page-1" : ""}
            >
              {!guest && !overviewConfigured && (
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
              {(guest || overviewConfigured) && sellUnits.length === 0 && (
                <div className="pf-overview-coming"><strong>{salesStatus === "loading" ? "Đang tải danh sách căn…" : "Chưa có danh sách căn"}</strong>{salesStatus !== "loading" && <span>{guest ? "Kết nối Google Sheet trong Detail để xem danh sách căn." : "Kết nối Google Sheet hoặc nhập Excel để xem các căn."}</span>}{salesStatus !== "loading" && onManageSource && <button type="button" onClick={onManageSource}>Quản lý nguồn dữ liệu</button>}</div>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
