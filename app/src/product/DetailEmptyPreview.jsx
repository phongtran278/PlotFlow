import { t } from "../i18n/language.js";
import "./EmptyWorkspaceEnhancer.css";

export default function DetailEmptyPreview({ guest = false, onConnect, summary, steps }) {
  return (
    <section className="pf-empty-detail" aria-label={t("Detail workspace")}>
      <div className="pf-empty-index" aria-hidden="true">
        <span>{t("DETAIL / READY")}</span>
        <div className="pf-empty-gridline"><i /><i /><i /></div>
        <strong>{t("Your composition")}<br />{t("starts here.")}</strong>
      </div>
      <div className="pf-empty-copy">
        <span>{t("DETAIL WORKSPACE")}</span>
        <h2>{t("Connect data.")}<br /><em>{t("Shape the story.")}</em></h2>
        <p>{summary ?? t(guest
          ? onConnect
            ? "Kết nối Google Sheet để chọn căn, tinh chỉnh artwork và xuất bản thiết kế."
            : "Dự án này chưa có nguồn Google Sheet."
          : "Bring in a Google Sheet or Excel file, choose a unit, then refine the artwork with PlotFlow’s layout, floorplan and highlight tools.")}</p>
        {steps ?? <div className="pf-empty-steps">
          <b>01</b><span>{t(guest ? "Kết nối Google Sheet" : "Connect project data")}</span>
          <b>02</b><span>{t(guest ? "Chọn căn làm việc" : "Select a unit")}</span>
          <b>03</b><span>{t(guest ? "Tinh chỉnh và xuất thiết kế" : "Refine & export")}</span>
        </div>}
        {guest
          ? onConnect && <button className="pf-public-primary pf-guest-connect" type="button" onClick={onConnect}>{t("Kết nối Google Sheet")} <span aria-hidden="true">→</span></button>
          : <div className="pf-empty-note"><strong>{t("Ready")}</strong><span>{t("This preview disappears automatically as soon as live unit data is connected.")}</span></div>}
      </div>
    </section>
  );
}
