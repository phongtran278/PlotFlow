import { posterRecordCode } from "./InventoryPoster.js";
import { useEffect, useId, useRef, useState } from "react";
import { getLanguage, t } from "../i18n/language.js";
import { canEditUnitProfiles } from "./CloudProjectState.js";
import ShareArtwork from "./ShareArtwork.jsx";
import { canUseWorkspaceRecords, readWorkspaceRecord, workspaceRecord, writeWorkspaceRecord } from "./WorkspaceRecords.js";
import "./WorkspaceRecords.css";

export default function ArtworkVersions({ projectId, code, inventoryId, readSnapshot, capture, exporting, disabled = false, allowSavedVersions = true }) {
  if (!canUseWorkspaceRecords(projectId) || !/^[A-Z0-9][A-Z0-9-]{0,39}$/.test(code)) return null;
  return <VersionDialog key={code} projectId={projectId} code={code} inventoryId={inventoryId} readSnapshot={readSnapshot} capture={capture} exporting={exporting} disabled={disabled} allowSavedVersions={allowSavedVersions} />;
}

function CurrentPoster({ code, capture, disabled }) {
  const panelId = useId();
  const [sharing, setSharing] = useState(false);
  const [poster, setPoster] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");

  useEffect(() => {
    if (!poster) return;
    const nextUrl = URL.createObjectURL(poster);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [poster]);

  async function prepare() {
    setError("");
    if (poster) return poster;
    setLoading(true);
    try {
      const image = await capture();
      const file = new File([image], `${code}.png`, { type: "image/png" });
      setPoster(file);
      return file;
    } catch {
      setError(t("Xuất PNG thất bại."));
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function preview() {
    // Open the tab during the click, before PNG capture can consume the user gesture.
    const tab = window.open("", "_blank");
    if (!tab) {
      setError(t("Allow pop-ups to preview the PNG."));
      return;
    }
    tab.opener = null;
    const title = t("Poster preview for {{1}}", code);
    const doc = tab.document;
    doc.documentElement.lang = getLanguage();
    doc.title = title;
    doc.body.style.cssText = "margin:0; min-height:100dvh; display:grid; place-items:center; background:#202423; color:white; font:16px system-ui";
    doc.body.textContent = t("Preparing poster PNG…");

    const file = await prepare();
    if (tab.closed || !doc.defaultView) return;
    if (!file) {
      doc.body.textContent = t("Xuất PNG thất bại.");
      return;
    }
    // The preview tab owns this URL, so the image remains available when the dialog closes.
    const image = doc.createElement("img");
    image.alt = title;
    image.style.cssText = "display:block; max-width:100%; max-height:100dvh; object-fit:contain";
    image.src = tab.URL.createObjectURL(file);
    doc.body.replaceChildren(image);
  }

  function toggleShare() {
    setSharing(!sharing);
    if (!sharing) void prepare();
  }

  return <section className="pf-current-poster">
    <div className="pf-share-actions">
      <button type="button" title={t("Opens in a new tab")} disabled={disabled || loading} onClick={preview}>
        {t("Preview current PNG")}
      </button>
      <button type="button" aria-expanded={sharing} aria-controls={panelId} disabled={disabled || loading} onClick={toggleShare}>
        {t("Share via Zalo or Drive")}
      </button>
    </div>
    <div id={panelId}>
      {loading && <p role="status">{t("Preparing poster PNG…")}</p>}
      {error && <p role="alert">{error}</p>}
      {sharing && <ShareArtwork code={code} file={poster} downloadUrl={url} />}
    </div>
  </section>;
}

function VersionDialog({ projectId, code, inventoryId, readSnapshot, capture, exporting, disabled, allowSavedVersions }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [name, setName] = useState("");
  const [versions, setVersions] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(null);
  const [sharing, setSharing] = useState(null);
  const [published, setPublished] = useState(null);
  const recordCode = posterRecordCode(inventoryId, code);
  const route = `units/${recordCode}/versions`;
  const canSave = allowSavedVersions && canEditUnitProfiles();
  const date = new Intl.DateTimeFormat(getLanguage() === "vi" ? "vi-VN" : "en", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
  });

  async function captureCurrent() {
    setCapturing(true);
    try {
      return await capture();
    } finally {
      setCapturing(false);
    }
  }

  async function load(nextPage = null) {
    setBusy(true);
    setMessage("");
    try {
      const data = await readWorkspaceRecord(route + (nextPage ? `?cursor=${encodeURIComponent(nextPage)}` : ""));
      setVersions(previous => nextPage ? [...previous, ...data.versions] : data.versions);
      setCursor(data.cursor);
      if (!nextPage) {
        const sales = await readWorkspaceRecord("sales").catch(() => ({ items: [] }));
        setPublished(sales.items.find(item => item.code === recordCode)?.id || null);
      }
    } catch (error) { setMessage(error?.message || t("Xuất PNG thất bại.")); }
    finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    const title = name.trim();
    if (!title || exporting || capturing || !canSave) return;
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
      await writeWorkspaceRecord("sales", { action, code: recordCode, id: version.id, currentRevision });
      setPublished(action === "publish" ? version.id : null);
      setMessage(t(action === "publish" ? "Visible to Sales." : "Removed from Sales."));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  return <div className="pf-artwork-profile pf-artwork-versions">
    <button type="button" aria-haspopup="dialog" disabled={disabled || capturing} onClick={() => { setSharing(null); setIsOpen(true); dialog.current.showModal(); if (allowSavedVersions) void load(); }}>
      {t(allowSavedVersions ? "Save / share" : "Share poster")}
    </button>
    <dialog className="pf-records-dialog" ref={dialog} aria-labelledby={titleId} onClose={() => setIsOpen(false)}>
      <header>
        <h2 id={titleId}>{t(allowSavedVersions ? "Save and share poster" : "Share poster")} · {code}</h2>
        <button className="pf-records-close" type="button" aria-label={t("Đóng")} onClick={() => dialog.current.close()} disabled={busy}>×</button>
      </header>
      {isOpen && <CurrentPoster code={code} capture={captureCurrent} disabled={busy || exporting || capturing} />}
      {canSave && <form onSubmit={save}>
        <label className="pf-records-field">{t("Version name")}
          <input maxLength={80} required value={name} placeholder={t("For example, Sales team review")} onChange={event => setName(event.target.value)} />
        </label>
        <button className="pf-records-primary" type="submit" disabled={busy || exporting || capturing || !name.trim()}>{t("Save current poster")}</button>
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
      })}</ul> : allowSavedVersions && !busy && <p>{t("No saved versions yet.")}</p>}
      {cursor && <button type="button" disabled={busy} onClick={() => load(cursor)}>{t("Load older versions")}</button>}
    </dialog>
  </div>;
}
