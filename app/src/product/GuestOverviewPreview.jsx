import Button from "../components/Button.jsx";
import { t } from "../i18n/language.js";
import "./EmptyWorkspaceEnhancer.css";
import "./GuestOverviewPreview.css";

export default function GuestOverviewPreview({ onManageSource, mapUrl, mapLabel, summary, actionLabel }) {
  return (
    <section className="pf-empty-detail pf-guest-overview-preview" aria-labelledby="guest-overview-title">
      {mapUrl ? <img className="pf-overview-preview-image" src={mapUrl} alt={mapLabel} /> : (
      <figure className="pf-overview-preview-plan" aria-hidden="true">
        <figcaption>{t("MASTERPLAN SKETCH")}</figcaption>
        <div className="pf-overview-preview-blocks"><i /><i /><i /><i /><i /><i /></div>
      </figure>)}
      <div className="pf-empty-copy">
        <span>{t("Overview").toUpperCase()}</span>
        <h2 id="guest-overview-title">{t("See the")} <em>{t("whole project.")}</em></h2>
        <p>{summary ?? t(onManageSource
          ? "Kết nối Google Sheet để xem mặt bằng và thông tin các căn trong dự án."
          : "Dự án này chưa được cấu hình bản đồ tổng quan và nguồn dữ liệu căn.")}</p>
        {onManageSource && (actionLabel
          ? <Button variant="primary" className="pf-public-primary" onClick={onManageSource}>
              {actionLabel} <span aria-hidden="true">→</span>
            </Button>
          : <button className="pf-public-primary" type="button" onClick={onManageSource}>
              {t("Đi tới ô Google Sheet")} <span aria-hidden="true">→</span>
            </button>)}
      </div>
    </section>
  );
}
