import { t as uiText } from "../i18n/language.js";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { readPolicyImageOriginal, savePolicyImageOriginal } from "../data/policyImageOriginals.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { VGP_ASSET_BASE } from "./vgpDetailCatalog.js";
import "./PolicyImageOverlay.css";

const POLICY_LABELS = {
  THO: "Xây thô",
  GIAN_XAY: "Giãn xây",
  HOAN_THIEN: "Hoàn thiện",
};

// Exact visible span of the two amenity cards in PosterCanvasBase:
// amenity1 x=26..541, amenity2 x=553..1054 => combined span x=26..1054.
const TARGET_LEFT = 26;
const TARGET_RIGHT = 1054;
const TARGET_WIDTH = TARGET_RIGHT - TARGET_LEFT;

// The amenity row ends at y=1437+293=1730. The artboard ends at y=1920.
const FOOTER_TOP = 1730;
const FOOTER_BOTTOM = 1920;
const FOOTER_HEIGHT = FOOTER_BOTTOM - FOOTER_TOP;
const FOOTER_BOTTOM_INSET = 30;
const policyDateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const STORAGE_KEY = "plotflow-policy-images-r2";
// The shared project snapshot is capped at 256 KiB, including other changes.
// Budget for three group images plus one shared policy in that same snapshot.
const MAX_POLICY_DATA_URL_LENGTH = 44 * 1024;
const MAX_POLICY_EDGE = 1600;
const MAX_ORIGINAL_BYTES = 12 * 1024 * 1024;
const MAX_ORIGINAL_PIXELS = 24_000_000;
const POLICY_IMAGE_TYPES = "image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp";

function readImageDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function preparePolicyImage(file) {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) &&
      (file.type || !/\.(png|jpe?g|webp)$/i.test(file.name))) throw new Error("image");
  if (file.size > MAX_ORIGINAL_BYTES) throw new Error("size");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const edge = Math.max(image.naturalWidth, image.naturalHeight);
    if (!edge) throw new Error("image");
    if (image.naturalWidth * image.naturalHeight > MAX_ORIGINAL_PIXELS) throw new Error("size");
    const aspect = image.naturalWidth / image.naturalHeight;

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("image");
    for (const maxEdge of [MAX_POLICY_EDGE, 1200, 900, 675, 500, 375, 280]) {
      const ratio = Math.min(1, maxEdge / edge);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const encoded = canvas.toDataURL("image/webp", 0.86);
      if (encoded.startsWith("data:image/") && encoded.length <= MAX_POLICY_DATA_URL_LENGTH) return { dataUrl: encoded, aspect };
    }
    throw new Error("size");
  } finally {
    URL.revokeObjectURL(url);
  }
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function resolvePolicyKey(handover) {
  const group = canonicalHandoverGroup(handover);
  return Object.keys(POLICY_LABELS).find(key => POLICY_LABELS[key] === group) || (/^TCBG[ _-]*TH[ÔO]$/iu.test(group) ? "THO" : null);
}

function readPolicySettings() {
  const parsed = getActiveProjectStorage().readJson("policy-images", { version: 2, legacyKey: STORAGE_KEY, preserveLegacyKey: true, fallback: {} });
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
}

function writePolicySettings(value) {
  getActiveProjectStorage().writeJson("policy-images", value, { version: 2, legacyKey: STORAGE_KEY, preserveLegacyKey: true });
}

function normalizePolicyEntry(saved) {
  saved ||= {};
  return {
    dataUrl: typeof saved.dataUrl === "string" ? saved.dataUrl : "",
    originalId: typeof saved.originalId === "string" ? saved.originalId : "",
    name: typeof saved.name === "string" ? saved.name : "",
    aspect: Number.isFinite(saved.aspect) && saved.aspect > 0 ? saved.aspect : null,
    updatedAt: Number.isSafeInteger(saved.updatedAt) && saved.updatedAt > 0 && saved.updatedAt <= 8.64e15
      ? saved.updatedAt : null,
    scale: clamp(saved.scale || 100, 70, 130),
    offsetY: clamp(saved.offsetY || 0, -120, 120),
  };
}

function policyFrame(aspect, scalePercent, offsetY, fullBleed = false) {
  if (fullBleed) {
    const width = 1080 * scalePercent / 100;
    const height = width / aspect;
    return {
      left: (1080 - width) / 2,
      top: FOOTER_BOTTOM - height + offsetY,
      width,
      height,
    };
  }
  // Fit the entire authored canvas, including transparent padding, so matching
  // source dimensions always produce matching position and size.
  const availableHeight = FOOTER_HEIGHT - FOOTER_BOTTOM_INSET;
  const fittedWidth = Math.min(TARGET_WIDTH, availableHeight * aspect);
  const width = fittedWidth * scalePercent / 100;
  const height = width / aspect;
  return {
    left: TARGET_LEFT + (TARGET_WIDTH - width) / 2,
    top: FOOTER_TOP + (availableHeight - height) / 2 + offsetY,
    width,
    height,
  };
}

export async function loadPolicyImageForExport(handover, { fallbackToDefault = false, vgpPolicy = null } = {}) {
  const policyKey = resolvePolicyKey(handover) || (fallbackToDefault ? "THO" : null);
  const settings = readPolicySettings();
  const entry = vgpPolicy ? settings[vgpPolicy.id] : settings[settings.ALL?.enabled === true ? "ALL" : policyKey];
  if ((!policyKey && !vgpPolicy) || !entry?.dataUrl) return null;
  const original = await readPolicyImageOriginal(entry.originalId);
  return {
    ...entry,
    dataUrl: original ? await readImageDataUrl(original) : entry.dataUrl,
    previewOnly: !original && (Boolean(entry.originalId) || entry.dataUrl.startsWith("data:image/webp;")),
  };
}

export default function PolicyImageOverlay({ handover, exportImage, fullBleed = false, hideControls = false, vgpPolicy = null, vgpLayout = {} }) {
  const policyKey = vgpPolicy?.id || resolvePolicyKey(handover) || (fullBleed ? "THO" : null);
  const anchorRef = useRef(null);
  const fileInputRef = useRef(null);
  const [controlsTarget, setControlsTarget] = useState(null);
  const [settings, setSettings] = useState(readPolicySettings);
  const [scope, setScope] = useState(policyKey);
  const [loadedAspect, setLoadedAspect] = useState(null);
  const [status, setStatus] = useState("");
  const [uploading, setUploading] = useState(false);

  const commonEnabled = !vgpPolicy && settings.ALL?.enabled === true;
  const activeKey = commonEnabled ? "ALL" : policyKey;
  const editKey = vgpPolicy ? policyKey : scope === "ALL" && !commonEnabled ? policyKey : scope || policyKey;
  const srcFor = key => settings[key]?.dataUrl;
  const src = exportImage?.dataUrl || srcFor(activeKey) || (vgpPolicy ? `${VGP_ASSET_BASE}/policies/${vgpPolicy.id}.webp` : "");
  const entry = normalizePolicyEntry(exportImage || settings[activeKey]);
  const editEntry = normalizePolicyEntry(settings[editKey]);
  const updatedAt = entry.dataUrl ? entry.updatedAt : null;
  const editUpdatedAt = editEntry.dataUrl ? editEntry.updatedAt : null;
  const aspect = entry.aspect || (loadedAspect?.src === src ? loadedAspect?.value : null) || (fullBleed ? 5400 / 2001 : TARGET_WIDTH / (FOOTER_HEIGHT - FOOTER_BOTTOM_INSET));
  const frame = policyFrame(aspect, vgpPolicy ? vgpLayout.policyScale ?? 100 : entry.scale, vgpPolicy ? vgpLayout.policyY ?? 0 : entry.offsetY, fullBleed);

  useEffect(() => {
    function sync(event) {
      const activeKey = getActiveProjectStorage().getKey("policy-images", { version: 2, legacyKey: STORAGE_KEY, preserveLegacyKey: true });
      if (event.type === "storage" && event.key && event.key !== activeKey) return;
      const next = readPolicySettings();
      setSettings(next);
      setScope(current => current || (next.ALL?.enabled ? "ALL" : policyKey));
    }
    sync({ type: "mount" });
    for (const event of ["storage", "plotflow-unit-settings-reconciled", "plotflow-policy-updated"]) window.addEventListener(event, sync);
    return () => {
      for (const event of ["storage", "plotflow-unit-settings-reconciled", "plotflow-policy-updated"]) window.removeEventListener(event, sync);
    };
  }, [policyKey]);

  useLayoutEffect(() => {
    const isLiveDetail = !hideControls && Boolean(anchorRef.current?.closest(".round1-canvas"));
    const dock = isLiveDetail ? anchorRef.current.closest(".round1-canvas")?.querySelector(".design-assignment-dock") : null;
    setControlsTarget(vgpPolicy ? dock?.querySelector(".pf-vgp-policy-tools") || null : dock);
  });

  if (!policyKey) return null;

  function saveSettings(settings) {
    try {
      writePolicySettings(settings);
      window.dispatchEvent(new Event("plotflow-policy-updated"));
      return true;
    } catch {
      setStatus(uiText("Could not save the policy. Check available browser storage."));
      return false;
    }
  }

  function persist(key, patch) {
    const all = readPolicySettings();
    const previous = all[key];
    const sourceKey = editKey === "ALL" ? policyKey : editKey;
    const base = key === "ALL" && !previous ? { ...normalizePolicyEntry(all[sourceKey]), enabled: false } : {};
    const next = { ...base, ...previous, ...patch };
    return saveSettings({ ...all, [key]: { ...next, ...normalizePolicyEntry(next) } });
  }

  function applyLayoutToAll() {
    const all = readPolicySettings();
    const { scale, offsetY } = normalizePolicyEntry(all[editKey]);
    const keys = Object.keys(POLICY_LABELS);
    if (all.ALL) keys.push("ALL");
    for (const key of keys) all[key] = { ...all[key], scale, offsetY };
    if (saveSettings(all)) setStatus(uiText("Policy size and position applied to all groups."));
  }

  function toggleCommon(enabled) {
    if (persist("ALL", { enabled })) {
      setScope(enabled ? "ALL" : policyKey);
      setStatus(uiText(enabled ? "Shared sales policy is active." : "Separate sales policies are active."));
    }
  }

  function handleLoad(event) {
    const image = event.currentTarget;
    if (image.naturalWidth && image.naturalHeight) {
      setLoadedAspect({ src: image.getAttribute("src"), value: image.naturalWidth / image.naturalHeight });
    }
  }

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || uploading) return;
    setUploading(true);
    setStatus("");
    try {
      const image = await preparePolicyImage(file);
      const type = file.type || (/\.png$/i.test(file.name) ? "image/png" : /\.webp$/i.test(file.name) ? "image/webp" : "image/jpeg");
      let originalId;
      try {
        originalId = await savePolicyImageOriginal(file.slice(0, file.size, type));
      } catch {
        setStatus(uiText("Could not save the original policy image in this browser."));
        return;
      }
      if (persist(editKey, { ...image, originalId, name: file.name, updatedAt: Date.now() })) {
        setStatus(uiText("Policy image replaced for {{1}}.", vgpPolicy?.name || uiText(editKey === "ALL" ? "Shared sales policy" : POLICY_LABELS[editKey])));
      }
    } catch (error) {
      setStatus(uiText(error.message === "size" ? "This policy image is too large. Try a smaller image." : "Could not read this image. Choose a valid PNG, JPG or WebP."));
    } finally {
      setUploading(false);
    }
  }

  const Card = vgpPolicy ? Fragment : "section";
  const editor = controlsTarget ? createPortal(
    <Card {...(vgpPolicy ? {} : { className: "pf-policy-card", "aria-label": uiText("Sales policy settings") })}>
      {!vgpPolicy && <>
      <h3>{uiText("Sales policy settings")}</h3>
      <label className="pf-policy-shared">
        <input type="checkbox" checked={commonEnabled} onChange={event => toggleCommon(event.target.checked)} />
        {uiText("Apply to all three handover groups")}
      </label>
      <label>
        <span>{uiText("Policy to edit")}</span>
        <select value={editKey} onChange={event => { setScope(event.target.value); setStatus(""); }}>
          {Object.entries(POLICY_LABELS).map(([key, label]) => <option key={key} value={key}>{uiText(label)}</option>)}
          {commonEnabled && <option value="ALL">{uiText("Shared sales policy")}</option>}
        </select>
      </label>
      <small>{uiText("Policy on this poster: {{1}}", uiText(commonEnabled ? "Shared sales policy" : POLICY_LABELS[policyKey]))}</small>
      </>}
      {updatedAt && (
        <time dateTime={new Date(updatedAt).toISOString()}>
          {uiText("Policy updated {{1}}", policyDateFormat.format(updatedAt))}
        </time>
      )}
      <div className="pf-policy-image-tools">
        <div className="pf-policy-preview">
          {editEntry.dataUrl || vgpPolicy ? <img src={editEntry.dataUrl || src} alt="" /> : <small>{uiText("No policy image uploaded")}</small>}
          <button type="button" disabled={uploading} onClick={() => fileInputRef.current?.click()}>{uiText(uploading ? "Preparing image…" : editEntry.dataUrl || vgpPolicy ? "Replace policy image" : "Upload policy image")}</button>
          <input ref={fileInputRef} type="file" accept={POLICY_IMAGE_TYPES} hidden onChange={handleFileChange} />
        </div>
        {editKey !== activeKey && editUpdatedAt && <time dateTime={new Date(editUpdatedAt).toISOString()}>
          {uiText("Policy updated {{1}}", policyDateFormat.format(editUpdatedAt))}
        </time>}
        {!vgpPolicy && <details>
          <summary>{uiText("Policy image size and position")}</summary>
          <label>{uiText("Size")} · {editEntry.scale}%
            <input type="range" min="70" max="130" value={editEntry.scale} onChange={event => persist(editKey, { scale: Number(event.target.value) })} />
          </label>
          <label>{uiText("Vertical offset")} · {editEntry.offsetY}
            <input type="range" min="-120" max="120" step="2" value={editEntry.offsetY} onChange={event => persist(editKey, { offsetY: Number(event.target.value) })} />
          </label>
          <div className="pf-policy-actions">
            <button type="button" onClick={applyLayoutToAll}>{uiText("Apply policy size and position to all")}</button>
            <button type="button" onClick={() => persist(editKey, { scale: 100, offsetY: 0 })}>{uiText("Reset position")}</button>
          </div>
        </details>}
      </div>
      {status && <small role="status">{status}</small>}
    </Card>,
    controlsTarget,
  ) : null;

  return (
    <>
      <span ref={anchorRef} hidden />
      {src && <img
        className="plotflow-policy-image"
        src={src}
        alt=""
        aria-hidden="true"
        draggable="false"
        onLoad={handleLoad}
        style={{
          position: "absolute",
          left: frame.left,
          top: frame.top,
          width: frame.width,
          height: frame.height,
          maxWidth: "none",
          zIndex: 18,
          pointerEvents: "none",
          userSelect: "none",
          display: "block",
          margin: 0,
        }}
      />}
      {editor}
    </>
  );
}
