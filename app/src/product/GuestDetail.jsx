import { t } from "../i18n/language.js";
import DetailEmptyPreview from "./DetailEmptyPreview.jsx";
import "./GuestDetail.css";

export default function GuestDetail({ onConnect, sidebar, children }) {
  return (
    <div className="plotflow-shell pf-guest-detail">
      <aside className="unit-sidebar">
        <div><h1>PlotFlow</h1><p>{t("Đời lắm Phong Trần · Plot smarter.")}</p></div>
        {sidebar ?? <div className="sheet-connect">
          <div className="sheet-connect-form">
            <label htmlFor="guest-sheet-url">{t("Link Google Sheet")}</label>
            <div className="sheet-connect-row">
              <input id="guest-sheet-url" type="url" placeholder={t("Dán link Google Sheet")}
                readOnly disabled={!onConnect} onClick={onConnect}
                onPaste={event => {
                  event.preventDefault();
                  onConnect?.();
                }}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onConnect?.();
                  }
                }} />
              <button type="button" onClick={onConnect} disabled={!onConnect}>{t("Kết nối")}</button>
            </div>
          </div>
          <div className="connection-status" role="status">
            <div className="status-line"><span className="status-dot" /><strong>{t("Chưa có nguồn dữ liệu")}</strong></div>
            <p>{t(onConnect ? "Đăng nhập Google để kết nối giỏ hàng." : "Dự án này chưa có nguồn Google Sheet.")}</p>
          </div>
        </div>}
      </aside>
      <main className="component-stage">
        {children ?? <DetailEmptyPreview guest onConnect={onConnect} />}
      </main>
    </div>
  );
}
