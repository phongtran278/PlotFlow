import { useEffect, useState } from "react";
import { t } from "../i18n/language.js";
import { workspaceRecord } from "./WorkspaceRecords.js";
import { driveConfigured, loadDrive, uploadArtworkToDrive } from "./ArtworkDrive.js";
import { getActiveProjectStorage } from "./ProjectStorage.js";

export default function ShareArtwork({ path, code, id, file, downloadUrl }) {
  return <ShareCard key={id} path={path} code={code} localFile={file} downloadUrl={downloadUrl} />;
}

function ShareCard({ path, code, localFile, downloadUrl }) {
  const [savedFile, setSavedFile] = useState(null);
  const file = localFile ?? savedFile;
  const [message, setMessage] = useState(() => t("Hello, I’m sending you the details for unit {{1}} at Vinhomes Saigon Park. Please have a look at the location and unit information in the attached image.", code));
  const [status, setStatus] = useState("");
  const [driveLink, setDriveLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [driveReady, setDriveReady] = useState(false);
  const [driveFolder, setDriveFolder] = useState(() => {
    const saved = getActiveProjectStorage().readJson("drive-folder-name", { legacyKey: "plotflow-drive-folder-name", preserveLegacyKey: true, fallback: "" });
    return (typeof saved === "string" && saved) || "PlotFlow - Vinhomes Saigon Park";
  });

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    workspaceRecord(path, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25000)]) })
      .then(response => response.blob())
      .then(blob => {
        if (blob.type !== "image/png") throw new Error();
        setSavedFile(new File([blob], `${code}.png`, { type: "image/png" }));
      })
      .catch(() => { if (!controller.signal.aborted) setStatus(t("Unable to load the artwork to share.")); });
    return () => controller.abort();
  }, [path, code]);

  useEffect(() => {
    if (driveConfigured) loadDrive().then(() => setDriveReady(true)).catch(() => {});
  }, []);

  const shareData = file ? { files: [file], text: message.trim() } : null;
  const canShare = shareData && navigator.canShare?.(shareData);
  const pngHref = downloadUrl || (path && `/v1/projects/vinhomes-saigon-park/${path}`);

  async function share() {
    if (!shareData) return;
    try {
      await navigator.share(shareData);
      setStatus(t("Artwork passed to your device’s sharing menu."));
    } catch (error) {
      if (error.name !== "AbortError") setStatus(t("Use Download PNG and Copy message to share in Zalo."));
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.trim());
      setStatus(t("Message copied."));
    } catch { setStatus(t("Select the message and copy it manually.")); }
  }

  async function upload() {
    if (!file || !driveReady) return;
    setBusy(true);
    setStatus("");
    setDriveLink("");
    try {
      const link = await uploadArtworkToDrive(file, driveFolder.trim());
      getActiveProjectStorage().writeJson("drive-folder-name", driveFolder.trim(), { legacyKey: "plotflow-drive-folder-name", preserveLegacyKey: true });
      setDriveLink(link);
      setStatus(t("Uploaded to Google Drive."));
    } catch {
      setStatus(t("Drive upload failed. You can download the PNG and upload it manually."));
    } finally { setBusy(false); }
  }

  return <section className="pf-share-artwork">
    <label className="pf-records-field">{t("Sample message for customer")}
      <textarea rows={3} value={message} onChange={event => setMessage(event.target.value)} />
    </label>
    <div className="pf-share-actions">
      <button type="button" onClick={copy} disabled={!message.trim()}>{t("Copy Zalo message")}</button>
      {canShare && <button type="button" className="pf-records-primary" onClick={share}>{t("Share PNG")}</button>}
      {pngHref && <a href={pngHref} download={`${code}.png`}>{t("Download PNG")}</a>}
      {!driveReady && <a href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener">{t("Open Google Drive")}</a>}
    </div>
    {!canShare && <p className="pf-share-note">{t("On desktop, download the PNG and paste the message into your Zalo chat.")}</p>}
    {driveReady && <>
      <label className="pf-records-field">{t("Drive folder")}
        <input value={driveFolder} maxLength={100} onChange={event => setDriveFolder(event.target.value)} />
      </label>
      <button type="button" disabled={busy || !file || !driveFolder.trim()} onClick={upload}>{t("Upload to Drive")}</button>
    </>}
    {status && <p role="status">{status}</p>}
    {driveLink && <a href={driveLink} target="_blank" rel="noopener">{t("View file in Drive")}</a>}
  </section>;
}
