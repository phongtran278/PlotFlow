import { displayPosterCode, posterInventory, posterRecordCode } from "./InventoryPoster.js";
import { getLanguage, t as uiText } from "../i18n/language.js";
import { useRef, useState } from "react";
import { canUseArtworkWorkflow, readArtworkProfile, saveArtworkAction } from "./CloudProjectState.js";
import "./ArtworkProfile.css";

const BADGES = {
  first_approval: ["Căn đầu tay", "Artwork đầu tiên được đồng đội duyệt"],
  price_refresh: ["Bắt giá kịp", "Bản cập nhật giá được đồng đội duyệt"],
  first_pass_five: ["Qua tay là chuẩn", "5 artwork khác nhau được duyệt ngay vòng đầu"],
};
const ACTIONS = { get submit() { return uiText("Gửi duyệt"); }, get approve() { return uiText("Duyệt artwork"); }, get return() { return uiText("Trả về sửa"); } };
const formatDate = (at) => new Intl.DateTimeFormat(getLanguage() === "vi" ? "vi-VN" : "en", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(at));
const stamp = (actor, at) => `${actor.name} · ${formatDate(at)}`;

export async function artworkSnapshot(canvas) {
  if (!canvas || canvas.querySelector(".poster-house-loading")) {
    throw new Error(uiText("Hãy chờ artwork hiển thị đủ rồi thử lại."));
  }
  if (canvas.querySelector("[data-price-preview]")) {
    throw new Error(getLanguage() === "vi"
      ? "Chọn Giá từ Google Sheet để duyệt hoặc lưu phiên bản."
      : "Select Prices from Google Sheet to review or save a version.");
  }
  const copy = canvas.cloneNode(true);
  copy.querySelectorAll("button, [role=button], .selection-box").forEach(node => node.remove());
  const prices = Array.from(copy.querySelectorAll(".price-box"), node =>
    node.querySelector(".price-value")?.textContent.trim().replace(/\s+/g, " ").replace(/(\d),(?=\d)/g, "$1.") || ""
  );
  if (prices.length === 4 && !copy.querySelector("[data-price-field=priceOriginal]")) prices.unshift("—");
  if (prices.length !== 5) throw new Error(uiText("Chưa đọc được đủ 5 ô giá trên artwork."));
  // Read visible artwork content and element geometry without preview zoom or selection state.
  const parts = [copy.textContent.trim().replace(/\s+/g, " "), ...Array.from(copy.querySelectorAll(
    "img, svg, svg *, .poster-slot, .poster-overlay-slot, .unit-info-card, .poster-floorplan-compass[style]"
  ), node => [node.tagName, node.getAttribute("src"), node.getAttribute("style"), node.getAttribute("d"), node.getAttribute("points")])];
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(parts)));
  const revision = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  return { revision, prices };
}

export default function ArtworkProfile({ projectId, unit, inventoryId, canvasRef, accountLabel, disabled = false }) {
  const dialog = useRef(null);
  const [data, setData] = useState(null);
  const [current, setCurrent] = useState(null);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  if (!canUseArtworkWorkflow(projectId)) return null;
  const code = unit?.trim().toUpperCase();
  const recordCode = code ? posterRecordCode(inventoryId, code) : "";
  const readSnapshot = () => artworkSnapshot(canvasRef?.current?.querySelector(".poster-canvas"));
  async function open() {
    setData(null);
    setCurrent(null);
    setMessage("");
    dialog.current?.showModal();
    setPending(true);
    try {
      setData(await readArtworkProfile(projectId, recordCode));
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
      setData(await saveArtworkAction(projectId, { ...snapshot, unit: recordCode, action }));
      setMessage(uiText("Đã cập nhật trạng thái trên cloud."));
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
    <button type="button" aria-haspopup="dialog" onClick={open} disabled={pending || disabled}>{code ? uiText("Review poster") : accountLabel || uiText("Hồ sơ")}</button>
    <dialog ref={dialog} aria-label={code ? uiText("Review poster {{1}}", code) : uiText("Hồ sơ thành viên")}>
      <header><h2>{code ? uiText("Review poster {{1}}", code) : uiText("Hồ sơ thành viên")}</h2><button type="button" aria-label={uiText("Đóng")} onClick={() => dialog.current?.close()}>×</button></header>
      {pending && <p role="status">{uiText("Đang xử lý…")}</p>}
      {message && <p role="status">{uiText(message)}</p>}
      {data && !code && <>
        <p className="pf-profile-person"><span aria-hidden="true">{data.actor.name.slice(0, 1).toUpperCase()}</span><strong>{data.actor.name}</strong></p>
        <p>{uiText("Vai trò")} · {({ editor: uiText("Chỉnh sửa"), admin: uiText("Quản trị"), viewer: uiText("Chỉ xem") })[data.actor.role]}</p>
        <h3>{uiText("Badge")}</h3>
        {data.badges.length ? <ul>{data.badges.map(id => <li key={id}><strong>{uiText(BADGES[id]?.[0])}</strong> · {uiText(BADGES[id]?.[1])}</li>)}</ul> : <p>{uiText("Badge sẽ xuất hiện khi artwork của bạn được đồng đội duyệt.")}</p>}
        <h3>{uiText("Đóng góp gần đây")}</h3>
        {data.contributions.length ? <ul>{data.contributions.map((entry, i) => <li key={i}>{ACTIONS[entry.action]} · {displayPosterCode(entry.unit)}{posterInventory(entry.unit) === "exclusive" ? ` · ${uiText("Giỏ độc quyền")}` : ""} · {formatDate(entry.at)}</li>)}</ul> : <p>{uiText("Chưa có lượt gửi hoặc duyệt artwork.")}</p>}
      </>}
      {data && code && <>
        <p><strong>{readyToReview ? uiText("Đang chờ duyệt") : changed ? (priceChanged ? uiText("Cần duyệt lại · Giá đã thay đổi") : uiText("Cần duyệt lại · Artwork đã thay đổi")) : sent ? uiText("Bản gửi duyệt khác bản đang xem") : returned && !approved ? uiText("Đã trả về sửa") : approved ? uiText("Đã duyệt") : uiText("Chưa duyệt")}</strong></p>
        {sent && <p>{uiText("Gửi duyệt ·") + " "}{stamp(sent.actor, sent.at)}</p>}
        {returned && <p>{uiText("Trả về sửa ·") + " "}{stamp(returned.returnedBy, returned.returnedAt)}</p>}
        {approved && <p>{uiText("Duyệt gần nhất ·") + " "}{stamp(approved.approvedBy, approved.approvedAt)}</p>}
        {(sent || returned || approved) && <p>{uiText("Cập nhật bản gửi ·") + " "}{stamp((sent || returned || approved).actor, (sent || returned || approved).at)}</p>}
        {priceChanged && <ul>{current.prices.map((price, i) => price !== approved.prices[i] && <li key={i}>{uiText("Ô giá") + " "}{i + 1} · {approved.prices[i] || "—"} → {price || "—"}</li>)}</ul>}
        {canEdit && current && <footer>
          {readyToReview ? <>
            <button type="button" disabled={pending} onClick={() => run("approve")}>{uiText("Approve this poster")}</button>
            <button type="button" disabled={pending} onClick={() => run("return")}>{uiText("Trả về sửa")}</button>
          </> : (changed || !approved || sent) && returned?.revision !== current.revision && <button type="button" disabled={pending} onClick={() => run("submit")}>{uiText("Send this poster for review")}</button>}
        </footer>}
      </>}
    </dialog>
  </div>;
}
