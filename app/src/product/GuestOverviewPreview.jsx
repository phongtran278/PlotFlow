import "./EmptyWorkspaceEnhancer.css";
import "./GuestOverviewPreview.css";

export default function GuestOverviewPreview({ onManageSource }) {
  return (
    <section className="pf-empty-detail pf-guest-overview-preview" aria-labelledby="guest-overview-title">
      <figure className="pf-overview-preview-plan" aria-hidden="true">
        <figcaption>MASTERPLAN SKETCH</figcaption>
        <div className="pf-overview-preview-blocks"><i /><i /><i /><i /><i /><i /></div>
      </figure>
      <div className="pf-empty-copy">
        <span>OVERVIEW</span>
        <h2 id="guest-overview-title">See the <em>whole project.</em></h2>
        <p>{onManageSource
          ? "Kết nối Google Sheet để xem vị trí và tình trạng các căn theo từng nhóm bàn giao."
          : "Dự án này chưa được cấu hình bản đồ tổng quan và nguồn dữ liệu căn."}</p>
        {onManageSource &&
          <button className="pf-public-primary" type="button" onClick={onManageSource}>
            Đi tới ô Google Sheet <span aria-hidden="true">→</span>
          </button>}
      </div>
    </section>
  );
}
