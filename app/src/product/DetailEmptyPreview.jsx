import "./EmptyWorkspaceEnhancer.css";

export default function DetailEmptyPreview({ guest = false, onConnect }) {
  return (
    <section className="pf-empty-detail" aria-label="Detail workspace">
      <div className="pf-empty-index" aria-hidden="true">
        <span>DETAIL / READY</span>
        <div className="pf-empty-gridline"><i /><i /><i /></div>
        <strong>Your composition<br />starts here.</strong>
      </div>
      <div className="pf-empty-copy">
        <span>DETAIL WORKSPACE</span>
        <h2>Connect data.<br /><em>Shape the story.</em></h2>
        <p>{guest
          ? onConnect
            ? "Kết nối Google Sheet để chọn căn, tinh chỉnh artwork và xuất bản thiết kế."
            : "Dự án này chưa có nguồn Google Sheet."
          : "Bring in a Google Sheet or Excel file, choose a unit, then refine the artwork with PlotFlow’s layout, floorplan and highlight tools."}</p>
        <div className="pf-empty-steps">
          <b>01</b><span>{guest ? "Kết nối Google Sheet" : "Connect project data"}</span>
          <b>02</b><span>{guest ? "Chọn căn làm việc" : "Select a unit"}</span>
          <b>03</b><span>{guest ? "Tinh chỉnh và xuất thiết kế" : "Refine & export"}</span>
        </div>
        {guest
          ? onConnect && <button className="pf-public-primary pf-guest-connect" type="button" onClick={onConnect}>Kết nối Google Sheet <span aria-hidden="true">→</span></button>
          : <div className="pf-empty-note"><strong>Ready</strong><span>This preview disappears automatically as soon as live unit data is connected.</span></div>}
      </div>
    </section>
  );
}
