import { t as uiText } from "../i18n/language.js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import "./PolicyImageOverlay.css";

const POLICY_IMAGE_BY_HANDOVER = {
  THO: "/assets/policy/policy-tho.png",
  GIAN_XAY: "/assets/policy/policy-gian-xay.png",
  HOAN_THIEN: "/assets/policy/policy-hoan-thien.png",
};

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

const ALPHA_THRESHOLD = 8;
const STORAGE_KEY = "plotflow-policy-images-r2";
const boundsCache = new Map();

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, Number(value) || 0));
}

function resolvePolicyKey(handover) {
  const group = canonicalHandoverGroup(handover);
  return Object.keys(POLICY_LABELS).find(key => POLICY_LABELS[key] === group) || (/^TCBG[ _-]*TH[ÔO]$/iu.test(group) ? "THO" : null);
}

export function resolvePolicyImage(handover) {
  const key = resolvePolicyKey(handover);
  return key ? POLICY_IMAGE_BY_HANDOVER[key] : null;
}

function readPolicySettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writePolicySettings(value) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
}

function normalizePolicyEntry(saved) {
  saved ||= {};
  return {
    dataUrl: typeof saved.dataUrl === "string" ? saved.dataUrl : "",
    name: typeof saved.name === "string" ? saved.name : "",
    scale: clamp(saved.scale || 100, 70, 130),
    offsetY: clamp(saved.offsetY || 0, -120, 120),
  };
}

function measureVisiblePixelBounds(image) {
  if (!image?.naturalWidth || !image?.naturalHeight) return null;
  const cached = boundsCache.get(image.src);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);

  let pixels;
  try {
    pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  } catch {
    return null;
  }

  let minX = canvas.width;
  let minY = canvas.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < canvas.height; y += 1) {
    const row = y * canvas.width * 4;
    for (let x = 0; x < canvas.width; x += 1) {
      const alpha = pixels[row + x * 4 + 3];
      if (alpha <= ALPHA_THRESHOLD) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const bounds = {
    minX,
    minY,
    maxX,
    maxY,
    naturalWidth: canvas.width,
    naturalHeight: canvas.height,
  };
  boundsCache.set(image.src, bounds);
  return bounds;
}

function layoutFromBounds(bounds, scalePercent, offsetY) {
  if (!bounds) return null;

  const visibleWidth = bounds.maxX - bounds.minX + 1;
  const visibleHeight = bounds.maxY - bounds.minY + 1;
  if (visibleWidth <= 0 || visibleHeight <= 0) return null;

  // 100% means the visible pixels exactly span the existing fixed horizontal target.
  // Size changes stay aspect-ratio locked and centered; there is intentionally no X control.
  const factor = clamp(scalePercent, 70, 130) / 100;
  const scale = (TARGET_WIDTH / visibleWidth) * factor;
  const scaledVisibleWidth = visibleWidth * scale;
  const scaledVisibleHeight = visibleHeight * scale;
  const visibleLeft = TARGET_LEFT + (TARGET_WIDTH - scaledVisibleWidth) / 2;
  const visibleTop = FOOTER_TOP + (FOOTER_HEIGHT - scaledVisibleHeight) / 2 + clamp(offsetY, -120, 120);

  return {
    left: visibleLeft - bounds.minX * scale,
    top: visibleTop - bounds.minY * scale,
    width: bounds.naturalWidth * scale,
  };
}

export default function PolicyImageOverlay({ handover }) {
  const policyKey = resolvePolicyKey(handover);
  const imageRef = useRef(null);
  const fileInputRef = useRef(null);
  const [controlsTarget, setControlsTarget] = useState(null);
  const [settings, setSettings] = useState(readPolicySettings);
  const [scope, setScope] = useState(policyKey);
  const [measuredBySrc, setMeasuredBySrc] = useState({});
  const [status, setStatus] = useState("");

  const commonEnabled = settings.ALL?.enabled === true;
  const activeKey = commonEnabled ? "ALL" : policyKey;
  const editKey = scope === "ALL" && !commonEnabled ? policyKey : scope || policyKey;
  const fallbackKey = settings.ALL?.sourceKey || policyKey;
  const srcFor = key => settings[key]?.dataUrl || POLICY_IMAGE_BY_HANDOVER[key === "ALL" ? fallbackKey : key];
  const src = srcFor(activeKey);
  const entry = normalizePolicyEntry(settings[activeKey]);
  const editEntry = normalizePolicyEntry(settings[editKey]);
  const measuredBounds = useMemo(() => measuredBySrc[src] || null, [measuredBySrc, src]);

  useEffect(() => {
    function sync(event) {
      if (event.type === "storage" && event.key && event.key !== STORAGE_KEY) return;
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
    const isLiveDetail = Boolean(imageRef.current?.closest?.(".round1-canvas"));
    setControlsTarget(isLiveDetail ? document.querySelector(".design-assignment-dock") : null);
  });

  if (!policyKey || !src) return null;

  function persist(key, patch) {
    const all = readPolicySettings();
    const previous = all[key] || {};
    const sourceKey = previous.sourceKey || (editKey === "ALL" ? policyKey : editKey);
    const base = key === "ALL" ? { ...normalizePolicyEntry(all[sourceKey]), sourceKey, enabled: false } : {};
    try {
      writePolicySettings({ ...all, [key]: { ...base, ...previous, ...patch, ...normalizePolicyEntry({ ...base, ...previous, ...patch }) } });
      window.dispatchEvent(new Event("plotflow-policy-updated"));
      return true;
    } catch {
      setStatus(uiText("Không lưu được ảnh. Hãy thử PNG nhẹ hơn."));
      return false;
    }
  }

  function toggleCommon(enabled) {
    if (persist("ALL", { enabled })) {
      setScope(enabled ? "ALL" : policyKey);
      setStatus(uiText(enabled ? "Shared sales policy is active." : "Separate sales policies are active."));
    }
  }

  function handleLoad(event) {
    const image = event.currentTarget;
    const bounds = measureVisiblePixelBounds(image);
    if (!bounds) return;
    setMeasuredBySrc((prev) => ({ ...prev, [image.getAttribute("src")]: bounds }));
  }

  function handleFileChange(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.type !== "image/png" && !file.name.toLowerCase().endsWith(".png")) {
      setStatus(uiText("Chỉ nhận PNG để giữ nền trong suốt."));
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      if (!dataUrl) {
        setStatus(uiText("Không đọc được PNG này."));
        return;
      }
      if (persist(editKey, { dataUrl, name: file.name })) setStatus(uiText("Policy PNG replaced."));
    };
    reader.onerror = () => setStatus(uiText("Không đọc được PNG này."));
    reader.readAsDataURL(file);
  }

  const measuredLayout = layoutFromBounds(measuredBounds, entry.scale, entry.offsetY);
  const factor = entry.scale / 100;
  const imageStyle = measuredLayout
    ? {
        position: "absolute",
        left: `${measuredLayout.left}px`,
        top: `${measuredLayout.top}px`,
        width: `${measuredLayout.width}px`,
      }
    : {
        position: "absolute",
        left: `${TARGET_LEFT + (TARGET_WIDTH - TARGET_WIDTH * factor) / 2}px`,
        top: `${FOOTER_TOP + entry.offsetY}px`,
        width: `${TARGET_WIDTH * factor}px`,
      };

  const editor = controlsTarget ? createPortal(
    <section className="pf-policy-card" aria-label={uiText("Sales policy settings")}>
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
      <div className="pf-policy-preview">
        <img src={srcFor(editKey)} alt="" />
        <button type="button" onClick={() => fileInputRef.current?.click()}>{uiText("Thay ảnh PNG")}</button>
        <input ref={fileInputRef} type="file" accept="image/png,.png" hidden onChange={handleFileChange} />
      </div>
      <small>{uiText("Policy on this poster: {{1}}", uiText(commonEnabled ? "Shared sales policy" : POLICY_LABELS[policyKey]))}</small>
      <details>
        <summary>{uiText("Image adjustments")}</summary>
        <label>{uiText("Size")} · {editEntry.scale}%
          <input type="range" min="70" max="130" value={editEntry.scale} onChange={event => persist(editKey, { scale: Number(event.target.value) })} />
        </label>
        <label>{uiText("Vertical offset")} · {editEntry.offsetY}
          <input type="range" min="-120" max="120" step="2" value={editEntry.offsetY} onChange={event => persist(editKey, { offsetY: Number(event.target.value) })} />
        </label>
        <div className="pf-policy-actions">
          {editEntry.dataUrl && <button type="button" onClick={() => persist(editKey, { dataUrl: "", name: "" })}>{uiText("Use default")}</button>}
          <button type="button" onClick={() => persist(editKey, { scale: 100, offsetY: 0 })}>{uiText("Reset position")}</button>
        </div>
      </details>
      {status && <small role="status">{status}</small>}
    </section>,
    controlsTarget,
  ) : null;

  return (
    <>
      <img
        ref={imageRef}
        className="plotflow-policy-image"
        src={src}
        alt=""
        aria-hidden="true"
        draggable="false"
        onLoad={handleLoad}
        style={{
          ...imageStyle,
          height: "auto",
          maxWidth: "none",
          zIndex: 18,
          pointerEvents: "none",
          userSelect: "none",
          display: "block",
          margin: 0,
        }}
      />
      {editor}
    </>
  );
}
