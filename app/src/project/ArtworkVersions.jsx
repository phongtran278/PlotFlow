import { useId, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import { canEditUnitProfiles } from "./CloudProjectState.js";
import ShareArtwork from "./ShareArtwork.jsx";
import { canUseWorkspaceRecords, readWorkspaceRecord, workspaceRecord, writeWorkspaceRecord } from "./WorkspaceRecords.js";
import "./WorkspaceRecords.css";

export default function ArtworkVersions({ projectId, code, readSnapshot, capture, exporting, disabled = false }) {
  if (!canUseWorkspaceRecords(projectId) || !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code)) return null;
  return <VersionDialog key={code} projectId={projectId} code={code} readSnapshot={readSnapshot} capture={capture} exporting={exporting} disabled={disabled} />;
}

function VersionDialog({ projectId, code, readSnapshot, capture, exporting, disabled }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [name, setName] = useState("");
  const [versions, setVersions] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  const [sharing, setSharing] = useState(null);
  const [published, setPublished] = useState(null);
  const route = `units/${code}/versions`;
  const canSave = canEditUnitProfiles();
  const date = new Intl.DateTimeFormat(getLanguage() === "vi" ? "vi-VN" : "en", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  });

  async function load(nextPage = null) {
    setBusy(true);
    setMessage("");
    try {
      const data = await readWorkspaceRecord(route + (nextPage ? `?cursor=${encodeURIComponent(nextPage)}` : ""));
      setVersions(previous => nextPage ? [...previous, ...data.versions] : data.versions);
      setCursor(data.cursor);
      if (!nextPage) {
        const sales = await readWorkspaceRecord("sales").catch(() => ({ items: [] }));
        setPublished(sales.items.find(item => item.code === code)?.id || null);
      }
    } catch (error) { setMessage(error?.message || t("Xuất PNG thất bại.")); }
    finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    const title = name.trim();
    if (!title || exporting || !canSave) return;
    setBusy(true);
    setMessage("");
    try {
      const before = await readSnapshot();
      if (pending.current?.name !== title || pending.current.revision !== before.revision) {
        const image = await capture();
        const after = await readSnapshot();
        if (after.revision !== before.revision) throw new Error(t("Artwork changed during capture. Please save again."));
        pending.current = { name: title, id: crypto.randomUUID(), image, revision: before.revision };
      }
      const { id, image, revision } = pending.current;
      await workspaceRecord(route, {
        method: "POST",
        headers: { "Content-Type": "image/png", "X-PlotFlow-Version": id, "X-PlotFlow-Version-Name": encodeURIComponent(title), "X-PlotFlow-Artwork-Revision": revision },
        body: image,
      });
      pending.current = null;
      setName("");
      await load();
      setMessage(t("Artwork version saved."));
    } catch (error) {
      setMessage(error?.message || t("Xuất PNG thất bại."));
    } finally { setBusy(false); }
  }

  async function setSalesAccess(version) {
    const action = published === version.id ? "unpublish" : "publish";
    setBusy(true);
    setMessage("");
    try {
      const currentRevision = action === "publish" ? (await readSnapshot()).revision : null;
      await writeWorkspaceRecord("sales", { action, code, id: version.id, currentRevision });
      setPublished(action === "publish" ? version.id : null);
      setMessage(t(action === "publish" ? "Visible to Sales." : "Removed from Sales."));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <div className="pf-artwork-profile pf-artwork-versions">
    <button type="button" aria-haspopup="dialog" disabled={disabled} onClick={() => { setSharing(null); dialog.current.showModal(); void load(); }}>
      {t("Save / share")}
    </button>
    <dialog className="pf-records-dialog" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t("Save and share poster")} · {code}</h2>
        <button className="pf-records-close" type="button" aria-label={t("Đóng")} onClick={() => dialog.current.close()} disabled={busy}>×</button>
      </header>
      {canSave && <form onSubmit={save}>
        <label className="pf-records-field">{t("Version name")}
          <input maxLength={80} required value={name} placeholder={t("For example, Sales team review")} onChange={event => setName(event.target.value)} />
        </label>
        <button className="pf-records-primary" type="submit" disabled={busy || exporting || !name.trim()}>{t("Save current poster")}</button>
      </form>}
      {busy && <p role="status">{t("Đang xử lý…")}</p>}
      {message && <p role="status">{message}</p>}
      {versions.length > 0 && <h3>{t("Saved posters")}</h3>}
      {versions.length ? <ul className="pf-version-list">{versions.map(version => {
        const href = `/v1/projects/${projectId}/${route}/${version.id}`;
        return <li key={version.id}>
          <div><strong>{version.name}</strong><small>{version.author} · {date.format(new Date(version.createdAt))}</small></div>
          <a href={href} target="_blank" rel="noopener">{t("View PNG")}</a>
          <button type="button" onClick={() => setSharing(sharing === version.id ? null : version.id)}>{t(sharing === version.id ? "Close sharing" : "Share via Zalo or Drive")}</button>
          {canSave && <button type="button" disabled={busy} onClick={() => setSalesAccess(version)}>
            {t(published === version.id ? "Remove from Sales" : "Share with Sales")}
          </button>}
          {sharing === version.id && <ShareArtwork path={`${route}/${version.id}`} code={code} id={version.id} />}
        </li>;
      })}</ul> : !busy && <p>{t("Save a poster to share its PNG.")}</p>}
      {cursor && <button type="button" disabled={busy} onClick={() => load(cursor)}>{t("Load older versions")}</button>}
    </dialog>
  </div>;
}
