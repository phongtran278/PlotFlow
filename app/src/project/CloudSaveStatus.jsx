import { useEffect, useRef, useState } from "react";
import "./CloudSaveStatus.css";
import { getCloudConflictReview, resetLocalCloudConflict, readCloudRecoveryDrafts, useLatestCloudVersion } from "./CloudProjectState.js";

const messages = {
  saved: { label: "Đã lưu", title: "Đã lưu lên máy chủ", detail: "Máy chủ đã xác nhận lưu phiên bản mới." },
  recovering: {
    label: "Đang đồng bộ",
    title: "Đang lưu chỉnh sửa chưa đồng bộ",
    detail: "PlotFlow đã đối chiếu bản trong trình duyệt với bản cloud và đang lưu các chỉnh sửa có thể khôi phục.",
  },
  version_conflict: {
    label: "Có thay đổi ở phiên khác",
    title: "Có thay đổi từ phiên làm việc khác",
    detail: "Thay đổi trong cửa sổ này CHƯA được lưu. PlotFlow đã dừng tự động lưu để tránh ghi đè dữ liệu mới. Giữ nguyên cửa sổ và kiểm tra thay đổi trước khi tải lại.",
  },
  save_error: {
    label: "Lưu cloud thất bại",
    title: "Không lưu được dữ liệu",
    detail: "Đã dừng tự động lưu. Giữ nguyên cửa sổ để bảo toàn chỉnh sửa và kiểm tra kết nối.",
  },
  missing_write_version: {
    label: "Chưa xác nhận đã lưu",
    title: "Không xác minh được phiên bản sau khi lưu",
    detail: "Đã dừng tự động lưu để tránh ghi đè. Kiểm tra kết nối trước khi tiếp tục.",
  },
  load_error: {
    label: "Chưa tải được bản cloud",
    title: "Không tải được dữ liệu từ máy chủ",
    detail: "Chế độ lưu cloud đang tạm dừng. Đừng xem thay đổi tại đây là đã đồng bộ.",
  },
  recovery_archived: {
    label: "Đã đồng bộ",
    title: "Đang dùng bản cloud",
    detail: "Bản nháp trước đó được giữ trên trình duyệt này và có thể tải xuống.",
  },
  manual_migration_required: {
    label: "Cần đối chiếu bản lưu",
    title: "Bản trên máy khác bản đã lưu",
    detail: "PlotFlow đang giữ cả hai bản. Chỉnh sửa trên máy này chưa được lưu lên hệ thống.",
  },
};

const loadDiagnostics = {
  transport_config: "Cấu hình kết nối máy chủ chưa hợp lệ.",
  authentication_required: "Phiên đăng nhập State API chưa được xác thực (401).",
  access_denied: "Tài khoản hoặc nguồn truy cập chưa được cấp quyền (403).",
  endpoint_not_found: "Không tìm thấy endpoint State API (404).",
  storage_unavailable: "State API không đọc được dữ liệu lưu trữ (502).",
  service_unavailable: "State API hoặc cấu hình xác thực chưa sẵn sàng (503).",
  network_or_access: "Trình duyệt không kết nối được State API; cần kiểm tra mạng, CORS hoặc Cloudflare Access.",
  timeout: "State API phản hồi quá thời gian chờ.",
  invalid_snapshot: "Phản hồi dữ liệu không đúng định dạng dự án.",
  local_cache_unavailable: "Trình duyệt không áp dụng được bản lưu. Hãy kiểm tra quyền lưu dữ liệu của trang.",
  missing_read_version: "Phản hồi thiếu phiên bản ETag hợp lệ.",
  http_error: "State API trả về lỗi HTTP.",
  unknown: "Chưa xác định được nguyên nhân.",
};

const reviewLabels = new Map([
  ["plotflow-design-assignments-r1", "Ảnh nhà và tiện ích"],
  ["plotflow-lot-overlays-r1-v9", "Vùng tô lô"],
  ["plotflow-floorplan-overrides-v6", "Khung bản đồ lô"],
  ["plotflow-manual-floorplans-v1", "Ảnh bản đồ lô"],
  ["plotflow-unit-pin-layouts-v1", "Vị trí và kích thước ghim"],
  ["plotflow-campaign-badges-by-unit-v2", "Nhãn khuyến mãi"],
  ["plotflow-quick-text-overrides-v1", "Nội dung chỉnh tay"],
  ["plotflow-policy-images-r2", "Ảnh chính sách bán hàng"],
  ["plotflow-layout-round1-v9", "Bố cục poster"],
  ["plotflow-grid-round1-v9", "Lưới căn chỉnh poster"],
  ["plotflow-overview-precision-arrange-v3", "Sắp xếp thẻ căn"],
  ["plotflow-overview-group-style-v1", "Kiểu hiển thị nhóm căn"],
  ["plotflow-sheet-history-r1", "Nguồn Google Sheet gần đây"],
  ["phongflow-overview-card-layout-v2", "Vị trí thẻ căn trên Overview"],
  ["phongflow-overview-anchor-layout-v2", "Điểm nối trên Overview"],
  ["phongflow-overview-pen-shapes-v1", "Nét vẽ trên Overview"],
  ["phongflow-overview-pen-style-v4", "Kiểu nét vẽ trên Overview"],
]);

const reviewStates = {
  different: "Hai bản khác nhau",
  local_only: "Chỉ có trên máy này",
  remote_only: "Chỉ có trong bản đã lưu",
};

export default function CloudSaveStatus({ compact = false }) {
  const dialog = useRef(null);
  const [state, setState] = useState(null);
  const [review, setReview] = useState(null);
  const [backupMessage, setBackupMessage] = useState("");
  const [switching, setSwitching] = useState(false);
  const backedUpLocal = useRef(null);
  const status = state?.status;
  const diagnostic = status === "load_error" ? loadDiagnostics[state?.diagnostic] :
    status === "manual_migration_required" ? ({
      overlapping_edits: "Một hoặc nhiều mục đã được sửa ở cả hai bản.",
      merge_unavailable: "Bản cloud có thay đổi cần kiểm tra trước khi tiếp tục lưu.",
      no_confirmed_base: "Chưa đủ thông tin để biết mục nào mới hơn.",
    })[state?.diagnostic] : null;
  useEffect(() => {
    const handler = (event) => {
      if (event.detail?.transport !== "state-api") return;
      setState(event.detail || null);
    };
    window.addEventListener("plotflow-cloud-state-status", handler);
    if (window.__plotflowCloudStateStatus?.transport === "state-api") {
      setState(window.__plotflowCloudStateStatus);
    }
    return () => window.removeEventListener("plotflow-cloud-state-status", handler);
  }, []);
  function showConflictReview() {
    try {
      backedUpLocal.current = null;
      setBackupMessage("");
      const comparison = getCloudConflictReview()?.comparison;
      if (comparison) setReview(comparison);
      else setBackupMessage("Chưa có bản đã lưu để so sánh.");
    } catch {
      setBackupMessage("Không đọc được bản trong trình duyệt. Hãy giữ nguyên cửa sổ.");
    }
  }
  function downloadConflictBackup() {
    backedUpLocal.current = null;
    setReview(null);
    try {
      const snapshot = getCloudConflictReview();
      if (!snapshot) { setBackupMessage("Chưa có bản cloud đã xác minh để đối chiếu."); return; }
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "plotflow-conflict-" + snapshot.capturedAt.replace(/[:.]/g, "-") + ".json";
      document.body.appendChild(a);
      try { a.click(); } finally { a.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 30000); }
      // Hold the local snapshot only in memory to reject changes since backup.
      backedUpLocal.current = snapshot.local.storage;
      setReview(snapshot.comparison);
      setBackupMessage("Hãy kiểm tra tệp sao lưu trong thư mục Tải xuống trước khi thay bản trên máy này.");
    } catch {
      setBackupMessage("Không tạo được bản sao lưu. Giữ nguyên dữ liệu và thử lại.");
    }
  }
  function resetLocal() {
    if (!backedUpLocal.current) return;
    if (!window.confirm("Dùng bản đã lưu trên hệ thống? Thao tác này thay thiết lập của dự án trên trình duyệt này. Hãy kiểm tra tệp sao lưu và đóng các tab PlotFlow khác trước khi tiếp tục.")) return;
    try {
      const result = resetLocalCloudConflict(backedUpLocal.current);
      if (result === "reset") {
        backedUpLocal.current = null;
        window.location.reload();
      } else {
        backedUpLocal.current = null;
        setReview(null);
        setBackupMessage(result === "backup_stale" ? "Dữ liệu cục bộ đã thay đổi sau khi sao lưu. Hãy sao lưu lại." : "Chưa thể reset an toàn. Giữ file sao lưu, không xóa thủ công.");
      }
    } catch {
      backedUpLocal.current = null;
      setReview(null);
      setBackupMessage("Không thể kiểm tra dữ liệu cục bộ. Giữ nguyên file sao lưu.");
    }
  }
  async function switchToCloud() {
    setSwitching(true);
    try {
      if (await useLatestCloudVersion()) {
        setReview(null);
        setBackupMessage("");
      } else {
        setBackupMessage("Chưa chuyển được sang bản cloud. Hãy giữ bản nháp và thử lại.");
      }
    } catch {
      setBackupMessage("Chưa tải hoặc sao lưu được bản nháp. Giữ nguyên dữ liệu và thử lại.");
    } finally {
      setSwitching(false);
    }
  }

  function downloadRecoveryDrafts() {
    const drafts = readCloudRecoveryDrafts();
    if (!drafts.length) return;
    const blob = new Blob([JSON.stringify({ version: 1, projectId: "vinhomes-saigon-park", drafts }, null, 2)],
      { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "plotflow-ban-nhap-da-giu.json";
    try { a.click(); } finally { window.setTimeout(() => URL.revokeObjectURL(url), 30000); }
  }

  const message = messages[status];
  if (!message) return null;
  const informational = ["saved", "recovering", "recovery_archived"].includes(status);
  const hasRecoveryDrafts = readCloudRecoveryDrafts().length > 0;
  const canSwitchInPlace = window.location.hostname === "plotflow-ui-staging.phongtran7076.workers.dev";
  const details = <div role={compact ? undefined : informational ? "status" : "alert"} style={{
    ...(!compact && { position: "fixed", bottom: 20, right: 20, zIndex: 2147483000 }),
    maxWidth: 430, padding: "16px 18px", background: "#ffffff",
    border: informational ? "2px solid #16803d" : "2px solid #ad3838", borderRadius: 12, color: "#272727",
    boxShadow: "0 12px 34px rgba(0,0,0,.20)", fontFamily: "system-ui, sans-serif",
  }}>
    <strong style={{ display: "block", marginBottom: 8, fontSize: 16 }}>{message.title}</strong>
    <span style={{ fontSize: 13, lineHeight: 1.5 }}>{message.detail}</span>
    {diagnostic && <p style={{ margin: "8px 0 0", fontSize: 12, lineHeight: 1.5 }}>{diagnostic}</p>}
    {state?.conflicts?.length > 0 && <ul aria-label="Các căn cần đối chiếu">
      {state.conflicts.map(({ unitCode, section }) => <li key={unitCode + section}><strong>{unitCode}</strong> · {section}</li>)}
    </ul>}
    {status === "manual_migration_required" && <div className="cloud-conflict-actions">
      {review && <section aria-label="Các mục khác nhau">
        <h3>Các mục khác nhau</h3>
        <ul className="cloud-conflict-items">
          {review.filter(item => item.status !== "same").map(item => (
            <li key={item.key}>
              <strong>{reviewLabels.get(item.key) ?? "Thiết lập khác"}</strong>
              <span>{reviewStates[item.status]}</span>
            </li>
          ))}
        </ul>
      </section>}
      <div className="cloud-conflict-buttons">
        {!review && <button type="button" onClick={showConflictReview}>Xem mục khác nhau</button>}
        <button type="button" onClick={downloadConflictBackup}>Tải bản sao lưu</button>
        {canSwitchInPlace && <button type="button" disabled={switching} onClick={switchToCloud}>
          {switching ? "Đang chuyển…" : "Dùng bản cloud và giữ bản nháp"}
        </button>}
      </div>
      {backupMessage && <p role="status">{backupMessage}</p>}
      {!canSwitchInPlace && backedUpLocal.current && <button className="cloud-conflict-replace" type="button" onClick={resetLocal}>
        Dùng bản đã lưu trên hệ thống
      </button>}
    </div>}
    {hasRecoveryDrafts && <div className="cloud-conflict-actions">
      <button type="button" onClick={downloadRecoveryDrafts}>Tải bản nháp đã giữ</button>
    </div>}
  </div>;
  if (!compact) return details;

  return (
    <div className="cloud-save-indicator">
      <span className="cloud-save-announcement" role={informational ? "status" : "alert"}>{message.title}</span>
      <button
        type="button"
        className={informational ? "is-saved" : ""}
        aria-haspopup="dialog"
        aria-label={message.title}
        title={message.title}
        onClick={() => dialog.current?.showModal()}
      >
        <span aria-hidden="true">{status === "saved" ? "✓" : informational ? "↻" : "!"}</span>
        <span className="cloud-save-indicator-label">{message.label}</span>
      </button>
      <dialog ref={dialog} className="cloud-save-dialog" aria-label={message.title}>
        <button type="button" className="cloud-save-close" aria-label="Đóng trạng thái lưu" onClick={() => dialog.current?.close()}>×</button>
        {details}
      </dialog>
    </div>
  );
}
