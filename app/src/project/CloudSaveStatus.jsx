import { workspaceSessionRedirect } from "./workspaceSessionRoute.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useRef, useState } from "react";
import "./CloudSaveStatus.css";
import { canUseArtworkWorkflow, getCloudConflictReview, resetLocalCloudConflict, readCloudRecoveryDrafts, useLatestCloudVersion as applyLatestCloudVersion, previewLatestDraftRecovery, recoverLatestDraft, usesManualDesignSave } from "./CloudProjectState.js";

const messages = {
  reconnecting: {
    get label() { return uiText("Đang kết nối lại…"); },
    get title() { return uiText("Đang kết nối lại…"); },
    get detail() { return uiText("PlotFlow đang thử tải lại bản cloud. Chưa có thao tác ghi dữ liệu."); },
  },
  connected: {
    get label() { return uiText("Đã kết nối cloud"); },
    get title() { return uiText("Đã kết nối cloud"); },
    get detail() { return uiText("Đã tải và đối chiếu bản cloud. Bản nháp chưa lưu vẫn cần bấm Lưu."); },
  },
  saved: { get label() { return uiText("Đã lưu"); }, get title() { return uiText("Đã lưu lên máy chủ"); }, get detail() { return uiText("Máy chủ đã xác nhận lưu phiên bản mới."); } },
  recovering: {
    get label() { return uiText("Đang đồng bộ"); },
    get title() { return uiText("Đang lưu chỉnh sửa chưa đồng bộ"); },
    get detail() { return uiText("PlotFlow đã đối chiếu bản trong trình duyệt với bản cloud và đang lưu các chỉnh sửa có thể khôi phục."); },
  },
  version_conflict: {
    get label() { return uiText("Có thay đổi ở phiên khác"); },
    get title() { return uiText("Có thay đổi từ phiên làm việc khác"); },
    get detail() { return uiText("Thay đổi trong cửa sổ này CHƯA được lưu. PlotFlow đã dừng tự động lưu để tránh ghi đè dữ liệu mới. Giữ nguyên cửa sổ và kiểm tra thay đổi trước khi tải lại."); },
  },
  save_error: {
    get label() { return uiText("Lưu cloud thất bại"); },
    get title() { return uiText("Không lưu được dữ liệu"); },
    get detail() { return uiText("Đã dừng tự động lưu. Giữ nguyên cửa sổ để bảo toàn chỉnh sửa và kiểm tra kết nối."); },
  },
  missing_write_version: {
    get label() { return uiText("Chưa xác nhận đã lưu"); },
    get title() { return uiText("Không xác minh được phiên bản sau khi lưu"); },
    get detail() { return uiText("Đã dừng tự động lưu để tránh ghi đè. Kiểm tra kết nối trước khi tiếp tục."); },
  },
  load_error: {
    get label() { return uiText("Chưa tải được bản cloud"); },
    get title() { return uiText("Không tải được dữ liệu từ máy chủ"); },
    get detail() { return uiText("Chế độ lưu cloud đang tạm dừng. Đừng xem thay đổi tại đây là đã đồng bộ."); },
  },
  recovery_archived: {
    get label() { return uiText("Đã đồng bộ"); },
    get title() { return uiText("Đang dùng bản cloud"); },
    get detail() { return uiText("Bản nháp trước đó được giữ trên trình duyệt này và có thể tải xuống."); },
  },
  manual_migration_required: {
    get label() { return uiText("Cần đối chiếu bản lưu"); },
    get title() { return uiText("Bản trên máy khác bản đã lưu"); },
    get detail() { return uiText("PlotFlow đang giữ cả hai bản. Chỉnh sửa trên máy này chưa được lưu lên hệ thống."); },
  },
};

const loadDiagnostics = {
  get transport_config() { return uiText("Cấu hình kết nối máy chủ chưa hợp lệ."); },
  get authentication_required() { return uiText("Phiên đăng nhập State API chưa được xác thực (401)."); },
  get access_denied() { return uiText("Tài khoản hoặc nguồn truy cập chưa được cấp quyền (403)."); },
  get endpoint_not_found() { return uiText("Không tìm thấy endpoint State API (404)."); },
  get storage_unavailable() { return uiText("State API không đọc được dữ liệu lưu trữ (502)."); },
  get service_unavailable() { return uiText("State API hoặc cấu hình xác thực chưa sẵn sàng (503)."); },
  get network_or_access() { return uiText("Trình duyệt không kết nối được State API; cần kiểm tra mạng, CORS hoặc Cloudflare Access."); },
  get timeout() { return uiText("State API phản hồi quá thời gian chờ."); },
  get invalid_snapshot() { return uiText("Phản hồi dữ liệu không đúng định dạng dự án."); },
  get local_cache_unavailable() { return uiText("Trình duyệt không áp dụng được bản lưu. Hãy kiểm tra quyền lưu dữ liệu của trang."); },
  get missing_read_version() { return uiText("Phản hồi thiếu phiên bản ETag hợp lệ."); },
  get http_error() { return uiText("State API trả về lỗi HTTP."); },
  get unknown() { return uiText("Chưa xác định được nguyên nhân."); },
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
  get different() { return uiText("Hai bản khác nhau"); },
  get local_only() { return uiText("Chỉ có trên máy này"); },
  get remote_only() { return uiText("Chỉ có trong bản đã lưu"); },
};

export default function CloudSaveStatus({ compact = false }) {
  const dialog = useRef(null);
  const [state, setState] = useState(null);
  const [review, setReview] = useState(null);
  const [draftReview, setDraftReview] = useState(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [switching, setSwitching] = useState(false);
  const backedUpLocal = useRef(null);
  const status = state?.status;
  const diagnostic = status === "load_error" || status === "save_error" ? loadDiagnostics[state?.diagnostic] :
    status === "manual_migration_required" ? ({
      overlapping_edits: uiText("Một hoặc nhiều mục đã được sửa ở cả hai bản."),
      merge_unavailable: uiText("Bản cloud có thay đổi cần kiểm tra trước khi tiếp tục lưu."),
      no_confirmed_base: uiText("Chưa đủ thông tin để biết mục nào mới hơn."),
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
      else setBackupMessage(uiText("Chưa có bản đã lưu để so sánh."));
    } catch {
      setBackupMessage(uiText("Không đọc được bản trong trình duyệt. Hãy giữ nguyên cửa sổ."));
    }
  }
  function downloadConflictBackup() {
    backedUpLocal.current = null;
    setReview(null);
    try {
      const snapshot = getCloudConflictReview();
      if (!snapshot) { setBackupMessage(uiText("Chưa có bản cloud đã xác minh để đối chiếu.")); return; }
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
      setBackupMessage(uiText("Hãy kiểm tra tệp sao lưu trong thư mục Tải xuống trước khi thay bản trên máy này."));
    } catch {
      setBackupMessage(uiText("Không tạo được bản sao lưu. Giữ nguyên dữ liệu và thử lại."));
    }
  }
  function resetLocal() {
    if (!backedUpLocal.current) return;
    if (!window.confirm(uiText("Dùng bản đã lưu trên hệ thống? Thao tác này thay thiết lập của dự án trên trình duyệt này. Hãy kiểm tra tệp sao lưu và đóng các tab PlotFlow khác trước khi tiếp tục."))) return;
    try {
      const result = resetLocalCloudConflict(backedUpLocal.current);
      if (result === "reset") {
        backedUpLocal.current = null;
        window.location.reload();
      } else {
        backedUpLocal.current = null;
        setReview(null);
        setBackupMessage(result === "backup_stale" ? uiText("Dữ liệu cục bộ đã thay đổi sau khi sao lưu. Hãy sao lưu lại.") : uiText("Chưa thể reset an toàn. Giữ file sao lưu, không xóa thủ công."));
      }
    } catch {
      backedUpLocal.current = null;
      setReview(null);
      setBackupMessage(uiText("Không thể kiểm tra dữ liệu cục bộ. Giữ nguyên file sao lưu."));
    }
  }
  async function switchToCloud() {
    setSwitching(true);
    try {
      if (await applyLatestCloudVersion()) {
        setReview(null);
        setBackupMessage("");
      } else {
        setBackupMessage(uiText("Chưa chuyển được sang bản cloud. Hãy giữ bản nháp và thử lại."));
      }
    } catch {
      setBackupMessage(uiText("Chưa tải hoặc sao lưu được bản nháp. Giữ nguyên dữ liệu và thử lại."));
    } finally {
      setSwitching(false);
    }
  }

  function reviewRecoveryDraft() {
    try {
      const plan = previewLatestDraftRecovery();
      setDraftReview(plan);
      setDraftMessage(plan ? "" : uiText("Mở lại quyền lưu cloud để khôi phục bản nháp."));
    } catch {
      setDraftMessage(uiText("Chưa đọc được bản nháp. Hãy giữ bản sao lưu."));
    }
  }

  async function restoreMissingDraftEntries() {
    if (switching || !draftReview?.restored.length) return;
    setSwitching(true);
    try {
      const outcome = await recoverLatestDraft(draftReview);
      if (outcome === "saved") {
        setDraftReview(previewLatestDraftRecovery());
        setDraftMessage(uiText("Đã khôi phục {{1}} mục và lưu lên cloud.", draftReview.restored.length));
      } else {
        setDraftReview(null);
        setDraftMessage(uiText(outcome === "local" ? "Đã khôi phục trên máy. Cloud chưa xác nhận lưu."
          : outcome === "too-large" ? "Dữ liệu khôi phục vượt dung lượng bản lưu cloud."
            : "Bản đang dùng vừa thay đổi. Hãy xem lại bản nháp trước khi khôi phục."));
      }
    } catch {
      setDraftMessage(uiText("Chưa khôi phục được. Hãy giữ bản sao lưu."));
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

  const sessionExpired = state?.diagnostic === "authentication_required";
  const accessDenied = state?.diagnostic === "access_denied";
  const message = sessionExpired ? { ...messages[status],
    label: uiText("Sign in again"), title: uiText("Your PlotFlow session has expired"),
  } : accessDenied ? { ...messages[status],
    label: uiText("Account access required"), title: uiText("Account access required"),
  } : messages[status];
  if (!message || (status === "saved" && usesManualDesignSave())) return null;
  const informational = ["saved", "recovering", "recovery_archived", "reconnecting", "connected"].includes(status);
  const hasRecoveryDrafts = readCloudRecoveryDrafts().length > 0;
  const canSwitchInPlace = canUseArtworkWorkflow("vinhomes-saigon-park");
  const details = <div role={compact ? undefined : informational ? "status" : "alert"} style={{
    ...(!compact && { position: "fixed", bottom: 20, right: 20, zIndex: 2147483000 }),
    maxWidth: 430, padding: "16px 18px", background: "#ffffff",
    border: status === "reconnecting" ? "2px solid #788392" : informational ? "2px solid #16803d" : "2px solid #ad3838", borderRadius: 12, color: "#272727",
    boxShadow: "0 12px 34px rgba(0,0,0,.20)", fontFamily: "system-ui, sans-serif",
  }}>
    <strong style={{ display: "block", marginBottom: 8, fontSize: 16 }}>{message.title}</strong>
    <span style={{ fontSize: 13, lineHeight: 1.5 }}>{message.detail}</span>
    {diagnostic && <p style={{ margin: "8px 0 0", fontSize: 12, lineHeight: 1.5 }}>{diagnostic}</p>}
    {sessionExpired && import.meta.env.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1" &&
      <div className="cloud-conflict-buttons">
        <button type="button" onClick={() => location.assign(workspaceSessionRedirect("authentication_required", location))}>
          {uiText("Sign in again")}
        </button>
      </div>}
    {state?.conflicts?.length > 0 && <ul aria-label={uiText("Các căn cần đối chiếu")}>
      {state.conflicts.map(({ unitCode, section }) => <li key={unitCode + section}><strong>{unitCode}</strong> · {uiText(section)}</li>)}
    </ul>}
    {status === "version_conflict" && usesManualDesignSave() && <div className="cloud-conflict-buttons">
      <button type="button" disabled={switching} onClick={switchToCloud}>
        {switching ? uiText("Đang chuyển…") : uiText("Dùng bản cloud và giữ bản nháp")}
      </button>
      {backupMessage && <p role="status">{backupMessage}</p>}
    </div>}
    {status === "manual_migration_required" && <div className="cloud-conflict-actions">
      {review && <section aria-label={uiText("Các mục khác nhau")}>
        <h3>{uiText("Các mục khác nhau")}</h3>
        <ul className="cloud-conflict-items">
          {review.filter(item => item.status !== "same").map(item => (
            <li key={item.key}>
              <strong>{uiText(reviewLabels.get(item.key) ?? "Thiết lập khác")}</strong>
              <span>{reviewStates[item.status]}</span>
            </li>
          ))}
        </ul>
      </section>}
      <div className="cloud-conflict-buttons">
        {!review && <button type="button" onClick={showConflictReview}>{uiText("Xem mục khác nhau")}</button>}
        <button type="button" onClick={downloadConflictBackup}>{uiText("Tải bản sao lưu")}</button>
        {canSwitchInPlace && <button type="button" disabled={switching} onClick={switchToCloud}>
          {switching ? uiText("Đang chuyển…") : uiText("Dùng bản cloud và giữ bản nháp")}
        </button>}
      </div>
      {backupMessage && <p role="status">{backupMessage}</p>}
      {!canSwitchInPlace && backedUpLocal.current && <button className="cloud-conflict-replace" type="button" onClick={resetLocal}>{uiText("Dùng bản đã lưu trên hệ thống")}</button>}
    </div>}
    {hasRecoveryDrafts && <div className="cloud-conflict-actions">
      <div className="cloud-conflict-buttons">
        <button type="button" disabled={switching} onClick={reviewRecoveryDraft}>{uiText("Xem mục có thể khôi phục")}</button>
        <button type="button" onClick={downloadRecoveryDrafts}>{uiText("Tải bản nháp đã giữ")}</button>
      </div>
      {draftReview && <section aria-label={uiText("Đối chiếu bản nháp đã giữ")}>
        <p>{uiText("Có thể khôi phục {{1}} mục còn thiếu.", draftReview.restored.length)}</p>
        {draftReview.restored.length > 0 && <>
          <ul className="cloud-conflict-items">{draftReview.restored.map(({ code, label }) =>
            <li key={code + label}><strong>{code}</strong> · {uiText(label)}</li>)}</ul>
          <button type="button" disabled={switching} onClick={restoreMissingDraftEntries}>{uiText("Khôi phục các mục còn thiếu")}</button>
        </>}
        {draftReview.conflicts.length > 0 && <details>
          <summary>{uiText("{{1}} mục đã có bản cloud khác", draftReview.conflicts.length)}</summary>
          <ul className="cloud-conflict-items">{draftReview.conflicts.map(({ code, label }) =>
            <li key={code + label}><strong>{code}</strong> · {uiText(label)}</li>)}</ul>
        </details>}
      </section>}
      {draftMessage && <p role="status">{draftMessage}</p>}
    </div>}
  </div>;
  if (!compact) return details;

  return (
    <div className="cloud-save-indicator">
      <span className="cloud-save-announcement" role={informational ? "status" : "alert"}>{message.title}</span>
      <button
        type="button"
        className={status === "reconnecting" ? "is-reconnecting" : informational ? "is-saved" : ""}
        aria-haspopup="dialog"
        aria-label={message.title}
        title={message.title}
        onClick={() => dialog.current?.showModal()}
      >
        <span aria-hidden="true">{["saved", "connected"].includes(status) ? "✓" : informational ? "↻" : "!"}</span>
        <span className="cloud-save-indicator-label">{message.label}</span>
      </button>
      <dialog ref={dialog} className="cloud-save-dialog" aria-label={message.title}>
        <button type="button" className="cloud-save-close" aria-label={uiText("Đóng trạng thái lưu")} onClick={() => dialog.current?.close()}>×</button>
        {details}
      </dialog>
    </div>
  );
}
