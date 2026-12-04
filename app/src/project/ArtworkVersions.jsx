import { useId, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import { canEditUnitProfiles } from "./CloudProjectState.js";
import { canUseWorkspaceRecords, readWorkspaceRecord, workspaceRecord } from "./WorkspaceRecords.js";
import "./WorkspaceRecords.css";

export default function ArtworkVersions({ projectId, code, capture, exporting }) {
  if (!canUseWorkspaceRecords(projectId) || !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code)) return null;
  return <VersionDialog key={code} projectId={projectId} code={code} capture={capture} exporting={exporting} />;
}

function VersionDialog({ projectId, code, capture, exporting }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [name, setName] = useState("");
  const [versions, setVersions] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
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
      if (pending.current?.name !== title) {
        pending.current = { name: title, id: crypto.randomUUID(), image: await capture() };
      }
      const { id, image } = pending.current;
      await workspaceRecord(route, {
        method: "POST",
        headers: { "Content-Type": "image/png", "X-PlotFlow-Version": id, "X-PlotFlow-Version-Name": encodeURIComponent(title) },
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

  return <div className="pf-artwork-profile pf-artwork-versions">
    <button type="button" aria-haspopup="dialog" onClick={() => { dialog.current.showModal(); void load(); }}>
      {canSave ? t("Save version") : t("Versions")}
    </button>
    <dialog className="pf-records-dialog" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t("Versions")} · {code}</h2>
        <button className="pf-records-close" type="button" aria-label={t("Đóng")} onClick={() => dialog.current.close()} disabled={busy}>×</button>
      </header>
      {canSave && <form onSubmit={save}>
        <label className="pf-records-field">{t("Version name")}
          <input maxLength={80} required value={name} placeholder={t("For example, Sales team review")} onChange={event => setName(event.target.value)} />
        </label>
        <button className="pf-records-primary" type="submit" disabled={busy || exporting || !name.trim()}>{t("Save version")}</button>
      </form>}
      {busy && <p role="status">{t("Đang xử lý…")}</p>}
      {message && <p role="status">{message}</p>}
      {versions.length ? <ul className="pf-version-list">{versions.map(version => {
        const href = `/v1/projects/${projectId}/${route}/${version.id}`;
        return <li key={version.id}>
          <div><strong>{version.name}</strong><small>{version.author} · {date.format(new Date(version.createdAt))}</small></div>
          <a href={href} target="_blank" rel="noopener">{t("View PNG")}</a>
          <a href={href} download={`${code}-${version.name.replace(/[\\/:*?"<>|]/g, "-")}.png`}>{t("Download PNG")}</a>
        </li>;
      })}</ul> : !busy && <p>{t("No saved versions yet.")}</p>}
      {cursor && <button type="button" disabled={busy} onClick={() => load(cursor)}>{t("Load older versions")}</button>}
    </dialog>
  </div>;
}
