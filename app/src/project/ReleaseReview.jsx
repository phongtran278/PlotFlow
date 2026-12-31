import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { workspaceProjectId } from "./WorkspaceRecords.js";
import "./ReleaseReview.css";

const stages = [
  ["building", "Đang làm"],
  ["testing", "Đang thử"],
  ["review", "Chờ duyệt"],
  ["changes", "Cần sửa"],
  ["approved", "Đã duyệt"],
  ["production", "Đã lên production"],
];
const stageLabel = Object.fromEntries(stages);
const screens = { detail: "Chi tiết", overview: "Tổng quan", project: "Trang dự án" };
const initialItems = [
  {
    id: "policy-export", title: "Ảnh chính sách bán hàng khi xuất poster", status: "review", screen: "detail", notes: "",
    checks: [
      { label: "Màn Chi tiết dùng ảnh WebP nhẹ để xem trước", done: true },
      { label: "Xuất PNG lấy đúng ảnh gốc đã tải lên", done: true },
      { label: "Chữ nhỏ và đường kẻ đủ nét với ảnh chính sách thật", done: false },
      { label: "File xuất 2× đủ gọn để gửi đi", done: false },
    ],
  },
  {
    id: "price-layout", title: "Bố cục thử 1–6 giá", status: "testing", screen: "detail", notes: "",
    checks: [
      { label: "Chọn được từ 1 đến 6 mức giá và thấy đúng số ô", done: false },
      { label: "Bố cục giá dễ đọc và vừa khung poster", done: false },
    ],
  },
  {
    id: "sheet-tabs", title: "Hai giỏ dùng chung một file Google Sheets", status: "production", screen: "detail", notes: "",
    checks: [
      { label: "Mỗi giỏ đọc đúng tab và hiển thị tên tab đang dùng", done: true },
      { label: "Chuyển qua lại giữa hai giỏ và vẫn thấy đúng số căn", done: true },
    ],
  },
  {
    id: "shared-prices", title: "Giá trên poster Giỏ hàng chung", status: "production", screen: "detail", notes: "",
    checks: [
      { label: "Căn có dữ liệu hiển thị giá trước VAT và bốn giá thanh toán", done: true },
    ],
  },
];
const timestamps = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const countDone = item => item.checks.filter(check => check.done).length;
const emptyItem = () => ({ id: crypto.randomUUID(), title: "", status: "building", screen: "detail", checks: [], notes: "" });
const projectPath = "/projects/" + workspaceProjectId;
const endpoint = "/v1/projects/" + workspaceProjectId + "/release-review";

async function requestReview(body) {
  const response = await fetch(endpoint, {
    credentials: "same-origin", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000),
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 409) throw new Error("Bảng vừa được cập nhật ở nơi khác. Giữ lại nội dung cần dùng, rồi bấm Bỏ thay đổi và Tải mới.");
  if (response.status === 403) throw new Error("Phiên hiện tại không có quyền quản trị bảng duyệt.");
  if (response.status === 413) throw new Error("Bảng đã đạt giới hạn dung lượng. Hãy rút gọn ghi chú.");
  if (!response.ok) throw new Error("Chưa thể tải hoặc lưu bảng duyệt. Vui lòng thử lại.");
  return response.json();
}

export default function ReleaseReview() {
  const dialog = useRef(null);
  const heading = useId();
  const [board, setBoard] = useState(null);
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState(null);
  const [checkText, setCheckText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const items = board?.items ?? initialItems;
  const saved = items.find(item => item.id === draft?.id);
  const dirty = Boolean(draft && (!saved || JSON.stringify(saved) !== JSON.stringify(draft)));
  const visible = items.filter(item => filter === "all" || item.status === filter);

  async function load() {
    setBusy(true);
    setMessage("");
    try {
      const next = await requestReview();
      setBoard(next);
      setDraft((next.items ?? initialItems)[0] || null);
      setCheckText("");
      setFilter("all");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  function open() {
    dialog.current.showModal();
    if (!board || !dirty) void load();
  }

  function select(item) {
    if (dirty) {
      setMessage("Lưu hoặc bỏ thay đổi đang sửa trước khi chuyển mục.");
      return;
    }
    setDraft(item);
    setCheckText("");
    setMessage("");
  }

  function changeFilter(next) {
    if (dirty) return select(draft);
    setFilter(next);
    select(items.find(item => next === "all" || item.status === next) || null);
  }

  function toggleCheck(index, done) {
    const checks = draft.checks.map((check, i) => i === index ? { ...check, done } : check);
    const status = !done && ["approved", "production"].includes(draft.status) ? "changes" : draft.status;
    setDraft({ ...draft, checks, status });
  }

  function addCheck() {
    const label = checkText.trim();
    if (!label || draft.checks.length >= 8) return;
    const status = ["approved", "production"].includes(draft.status) ? "changes" : draft.status;
    setDraft({ ...draft, status, checks: [...draft.checks, { label, done: false }] });
    setCheckText("");
  }

  async function save(next = draft) {
    if (!next?.title.trim() || !next.checks.length || busy || !board) return;
    setBusy(true);
    setMessage("");
    try {
      const updated = { ...next, title: next.title.trim() };
      const nextItems = saved ? items.map(item => item.id === updated.id ? updated : item) : [...items, updated];
      const result = await requestReview({ revision: board.revision, items: nextItems });
      setBoard(result);
      setDraft(result.items.find(item => item.id === next.id) || null);
      setFilter(filter === "all" || filter === next.status ? filter : "all");
      setMessage("Đã lưu bảng duyệt.");
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  const allDone = Boolean(draft?.checks.length && draft.checks.every(check => check.done));

  return <>
    <button type="button" onClick={open} aria-haspopup="dialog">Duyệt bản thử</button>
    {createPortal(<dialog ref={dialog} className="pf-release-review" aria-labelledby={heading}>
      <header className="pf-release-header">
        <div><p>PlotFlow · Staging</p><h2 id={heading}>Duyệt bản thử</h2></div>
        <button className="pf-release-close" type="button" onClick={() => dialog.current.close()} aria-label="Đóng bảng duyệt">×</button>
      </header>
      {board && <>
        <nav aria-label="Lọc theo tiến độ" className="pf-release-stats">
          {[["all", "Tất cả"], ...stages].map(([id, label]) =>
            <button type="button" key={id} aria-pressed={filter === id} data-status={id} disabled={busy} onClick={() => changeFilter(id)}>
              <span>{label}</span><strong>{id === "all" ? items.length : items.filter(item => item.status === id).length}</strong>
            </button>
          )}
        </nav>
        <div className="pf-release-main">
          <section className="pf-release-list" aria-label="Tính năng">
            <div className="pf-release-list-head"><h3>Tính năng</h3><button type="button" disabled={busy || items.length >= 60} onClick={() => select(emptyItem())}>+ Thêm mục</button></div>
            {visible.length ? visible.map(item =>
              <button type="button" className="pf-release-row" aria-pressed={draft?.id === item.id} disabled={busy} key={item.id} onClick={() => select(item)}>
                <strong>{item.title}</strong>
                <span><small className="pf-release-chip" data-status={item.status}>{stageLabel[item.status]}</small><small>{countDone(item)}/{item.checks.length} mục</small></span>
              </button>
            ) : <p>Chưa có tính năng ở trạng thái này.</p>}
          </section>
          {draft && <form className="pf-release-detail" onSubmit={event => { event.preventDefault(); void save(); }}>
            <h3>{saved ? saved.title : "Tính năng mới"}</h3>
            {!saved && <label>Tên tính năng<input autoComplete="off" required maxLength={120} value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} /></label>}
            <div className="pf-release-fields">
              <label>Trạng thái<select value={draft.status} disabled={busy} onChange={event => setDraft({ ...draft, status: event.target.value })}>
                {stages.map(([id, label]) => <option key={id} value={id} disabled={["approved", "production"].includes(id) && !allDone}>{label}</option>)}
              </select></label>
              <label>Màn kiểm tra<select value={draft.screen} disabled={busy} onChange={event => setDraft({ ...draft, screen: event.target.value })}>
                {Object.entries(screens).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select></label>
            </div>
            <a className="pf-release-test-link" href={projectPath + (draft.screen === "project" ? "" : "/" + draft.screen)} target="_blank" rel="noopener">Mở màn kiểm tra ↗</a>
            <fieldset className="pf-release-checks" disabled={busy}>
              <legend>Checklist · {countDone(draft)}/{draft.checks.length}</legend>
              {draft.checks.map((check, index) => <label key={index}>
                <input type="checkbox" checked={check.done} onChange={event => toggleCheck(index, event.target.checked)} />
                <span>{check.label}</span>
              </label>)}
              {draft.checks.length < 8 && <div className="pf-release-add-check">
                <input aria-label="Mục kiểm tra mới" placeholder="Thêm mục kiểm tra" maxLength={160} value={checkText} onChange={event => setCheckText(event.target.value)} onKeyDown={event => {
                  if (event.key === "Enter") { event.preventDefault(); addCheck(); }
                }} />
                <button type="button" onClick={addCheck} disabled={!checkText.trim()}>Thêm</button>
              </div>}
            </fieldset>
            <label>Góp ý<textarea rows={3} maxLength={1500} value={draft.notes} disabled={busy} onChange={event => setDraft({ ...draft, notes: event.target.value })} /></label>
            <div className="pf-release-actions">
              <button type="button" disabled={!dirty || busy} onClick={() => { setDraft(saved || visible[0] || null); setCheckText(""); setMessage(""); }}>Bỏ thay đổi</button>
              <button type="submit" disabled={!dirty || busy || !draft.title.trim() || !draft.checks.length}>Lưu</button>
              {allDone && !["approved", "production"].includes(draft.status) && <button className="pf-release-primary" type="button" disabled={busy || !draft.title.trim()} onClick={() => save({ ...draft, status: "approved" })}>Duyệt tính năng</button>}
            </div>
          </form>}
        </div>
      </>}
      <footer className="pf-release-footer">
        <span role="status">{busy ? "Đang xử lý…" : message || (board?.updatedAt ? "Cập nhật " + timestamps.format(new Date(board.updatedAt)) + " · " + board.updatedBy : "")}</span>
        <button type="button" disabled={busy || dirty} onClick={load}>Tải mới</button>
      </footer>
    </dialog>, document.body)}
  </>;
}
