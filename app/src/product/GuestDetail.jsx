import DetailEmptyPreview from "./DetailEmptyPreview.jsx";
import "./GuestDetail.css";

export default function GuestDetail({ onConnect }) {
  return (
    <div className="plotflow-shell pf-guest-detail">
      <aside className="unit-sidebar">
        <div><h1>PlotFlow</h1><p>Đời lắm Phong Trần · Plot smarter.</p></div>
        <div className="sheet-connect">
          <div className="sheet-connect-form">
            <label htmlFor="guest-sheet-url">Link Google Sheet</label>
            <div className="sheet-connect-row">
              <input id="guest-sheet-url" type="url" placeholder="Dán link Google Sheet"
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
              <button type="button" onClick={onConnect} disabled={!onConnect}>Kết nối</button>
            </div>
          </div>
          <div className="connection-status" role="status">
            <div className="status-line"><span className="status-dot" /><strong>Chưa có nguồn dữ liệu</strong></div>
            <p>{onConnect ? "Đăng nhập Google để kết nối giỏ hàng." : "Dự án này chưa có nguồn Google Sheet."}</p>
          </div>
        </div>
      </aside>
      <main className="component-stage">
        <DetailEmptyPreview guest onConnect={onConnect} />
      </main>
    </div>
  );
}
