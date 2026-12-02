import { useRef, useState } from "react";
import { canUseArtworkWorkflow, readArtworkProfile, saveArtworkAction } from "./CloudProjectState.js";
import "./ArtworkProfile.css";

const BADGES = {
  first_approval: ["Căn đầu tay", "Artwork đầu tiên được đồng đội duyệt"],
  price_refresh: ["Bắt giá kịp", "Bản cập nhật giá được đồng đội duyệt"],
  first_pass_five: ["Qua tay là chuẩn", "5 artwork khác nhau được duyệt ngay vòng đầu"],
};
const ACTIONS = { submit: "Gửi duyệt", approve: "Duyệt artwork", return: "Trả về sửa" };
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
const stamp = (actor, at) => `${actor.name} · ${date.format(new Date(at))}`;

async function artworkSnapshot(canvas) {
  if (!canvas || canvas.querySelector(".poster-house-loading")) {
    throw new Error("Hãy chờ artwork hiển thị đủ rồi thử lại.");
  }
  const copy = canvas.cloneNode(true);
  copy.querySelectorAll("button, [role=button], .selection-box").forEach(node => node.remove());
  const prices = Array.from(copy.querySelectorAll(".price-box"), node =>
    node.querySelector(".price-value")?.textContent.trim().replace(/\s+/g, " ").replace(/(\d),(?=\d)/g, "$1.") || ""
  );
  if (prices.length !== 5) throw new Error("Chưa đọc được đủ 5 ô giá trên artwork.");
  // Read visible artwork content and element geometry without preview zoom or selection state.
  const parts = [copy.textContent.trim().replace(/\s+/g, " "), ...Array.from(copy.querySelectorAll(
    "img, svg, svg *, .poster-slot, .poster-overlay-slot, .unit-info-card"
  ), node => [node.tagName, node.getAttribute("src"), node.getAttribute("style"), node.getAttribute("d"), node.getAttribute("points")])];
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  const revision = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return { revision, prices };
}

export default function ArtworkProfile({ projectId, unit, canvasRef }) {
  const dialog = useRef(null);
  const [data, setData] = useState(null);
  const [current, setCurrent] = useState(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  if (!canUseArtworkWorkflow(projectId)) return null;
  const code = unit?.trim().toUpperCase();
  const readSnapshot = () => artworkSnapshot(canvasRef?.current?.querySelector(".poster-canvas"));
  async function open() {
    setData(null);
    setCurrent(null);
    setMessage("");
    dialog.current?.showModal();
    setPending(true);
    try {
      setData(await readArtworkProfile(projectId, code));
      if (code) setCurrent(await readSnapshot());
    } catch (error) { setMessage(error.message); }
    finally { setPending(false); }
  }
  async function run(action) {
    setPending(true);
    setMessage("");
    try {
      const snapshot = await readSnapshot();
      setCurrent(snapshot);
      setData(await saveArtworkAction(projectId, { ...snapshot, unit: code, action }));
      setMessage("Đã cập nhật trạng thái trên cloud.");
    } catch (error) { setMessage(error.message); }
    finally { setPending(false); }
  }
  const artwork = data?.artwork;
  const approved = artwork?.approved;
  const sent = artwork?.pending;
  const returned = artwork?.returned;
  const readyToReview = current && sent?.revision === current.revision;
  const canEdit = ["editor", "admin"].includes(data?.actor?.role);
  const changed = current && approved && approved.revision !== current.revision;
  const priceChanged = changed && approved.prices.some((price, index) => price !== current.prices[index]);
  return <div className="pf-artwork-profile">
    <button type="button" onClick={open} disabled={pending}>{code ? "Duyệt artwork" : "Hồ sơ"}</button>
    <dialog ref={dialog} aria-label={code ? `Duyệt artwork ${code}` : "Hồ sơ thành viên"}>
      <header><h2>{code ? `Artwork ${code}` : "Hồ sơ thành viên"}</h2><button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>×</button></header>
      {pending && <p role="status">Đang xử lý…</p>}
      {message && <p role="status">{message}</p>}
      {data && !code && <>
        <p className="pf-profile-person"><span aria-hidden="true">{data.actor.name.slice(0, 1).toUpperCase()}</span><strong>{data.actor.name}</strong></p>
        <p>Vai trò · {({ editor: "Chỉnh sửa", admin: "Quản trị", viewer: "Chỉ xem" })[data.actor.role]}</p>
        <h3>Badge</h3>
        {data.badges.length ? <ul>{data.badges.map(id => <li key={id}><strong>{BADGES[id]?.[0]}</strong> · {BADGES[id]?.[1]}</li>)}</ul> : <p>Badge sẽ xuất hiện khi artwork của bạn được đồng đội duyệt.</p>}
        <h3>Đóng góp gần đây</h3>
        {data.contributions.length ? <ul>{data.contributions.map((entry, i) => <li key={i}>{ACTIONS[entry.action]} · {entry.unit} · {date.format(new Date(entry.at))}</li>)}</ul> : <p>Chưa có lượt gửi hoặc duyệt artwork.</p>}
      </>}
      {data && code && <>
        <p><strong>{readyToReview ? "Đang chờ duyệt" : changed ? (priceChanged ? "Cần duyệt lại · Giá đã thay đổi" : "Cần duyệt lại · Artwork đã thay đổi") : sent ? "Bản gửi duyệt khác bản đang xem" : returned && !approved ? "Đã trả về sửa" : approved ? "Đã duyệt" : "Chưa duyệt"}</strong></p>
        {sent && <p>Gửi duyệt · {stamp(sent.actor, sent.at)}</p>}
        {returned && <p>Trả về sửa · {stamp(returned.returnedBy, returned.returnedAt)}</p>}
        {approved && <p>Duyệt gần nhất · {stamp(approved.approvedBy, approved.approvedAt)}</p>}
        {(sent || returned || approved) && <p>Cập nhật bản gửi · {stamp((sent || returned || approved).actor, (sent || returned || approved).at)}</p>}
        {priceChanged && <ul>{current.prices.map((price, i) => price !== approved.prices[i] && <li key={i}>Ô giá {i + 1} · {approved.prices[i] || "—"} → {price || "—"}</li>)}</ul>}
        {canEdit && current && <footer>
          {readyToReview ? <>
            <button type="button" disabled={pending} onClick={() => run("approve")}>Duyệt artwork</button>
            <button type="button" disabled={pending} onClick={() => run("return")}>Trả về sửa</button>
          </> : (changed || !approved || sent) && returned?.revision !== current.revision && <button type="button" disabled={pending} onClick={() => run("submit")}>Gửi bản này để duyệt</button>}
        </footer>}
      </>}
    </dialog>
  </div>;
}
