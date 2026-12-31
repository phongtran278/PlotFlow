import { posterUnitCode, readPosterValue } from "../project/InventoryPoster.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { lookupAutoPin3dTarget, resolveAutoUnitPin, scalePinAroundTip } from "../data/pin3dAutoLookup.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./PinScaleControl.css";

const UNIT_PIN_KEY = "plotflow-unit-pin-layouts-v1";
const DEFAULT_PIN = { x: 518, y: 1120, w: 62, h: 86 };
const MIN_SCALE = 40;
const MAX_SCALE = 300;

function normalizeCode(value) {
  return String(value || "").toUpperCase().replace(/\s+/g, "").trim();
}

function readAll() {
  const value = getActiveProjectStorage().readJson("unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true, fallback: {} });
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function scaleFromPin(pin) {
  return Math.round(((Number(pin?.w) || DEFAULT_PIN.w) / DEFAULT_PIN.w) * 100);
}

function basePinForUnit(all, scopedCode) {
  const saved = readPosterValue(all, scopedCode);
  if (saved) return { ...DEFAULT_PIN, ...saved };
  const autoPin = resolveAutoUnitPin(scopedCode, DEFAULT_PIN, getActiveProjectStorage().projectId);
  return autoPin || DEFAULT_PIN;
}

function pinModeForUnit(all, scopedCode) {
  const projectId = getActiveProjectStorage().projectId;
  const hasAuto = Boolean(lookupAutoPin3dTarget(scopedCode, projectId));
  const saved = readPosterValue(all, scopedCode);
  if (!saved) {
    return { mode: hasAuto ? "auto" : "default", hasAuto };
  }
  if (saved.source === "auto" && hasAuto) {
    return { mode: "auto", hasAuto };
  }
  return { mode: "manual", hasAuto };
}

function pinAtScale(existing, scale) {
  const current = { ...DEFAULT_PIN, ...(existing || {}) };
  const safeScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(Number(scale) || 100)));
  const nextW = Math.round(DEFAULT_PIN.w * safeScale / 100);
  const nextH = Math.round(DEFAULT_PIN.h * safeScale / 100);
  return scalePinAroundTip(current, nextW, nextH);
}

function pinStorageCode(code) {
  const inventory = document.querySelector(".plotflow-shell[data-detail-inventory]")?.dataset.detailInventory;
  return posterUnitCode(inventory, code);
}

function selectedUnitCode() {
  return normalizeCode(document.querySelector(".unit-selector .unit-select.active .unit-main strong")?.textContent || "");
}

function allUnitCodes() {
  return Array.from(document.querySelectorAll(".unit-selector .unit-select .unit-main strong"))
    .map((node) => normalizeCode(node.textContent))
    .filter(Boolean);
}

function ensureTarget() {
  const dock = document.querySelector(".stage-header .stage-actions");
  if (!dock || !selectedUnitCode()) return null;
  let target = dock.querySelector(".pin-scale-control-host");
  if (!target) {
    target = document.createElement("div");
    target.className = "pin-scale-control-host";
    dock.appendChild(target);
  }
  return target;
}

export default function PinScaleControl() {
  const menuId = useId();
  const trigger = useRef(null);
  const [target, setTarget] = useState(null);
  const [unitCode, setUnitCode] = useState("");
  const [unitCount, setUnitCount] = useState(0);
  const [scale, setScale] = useState(100);
  const [pinMode, setPinMode] = useState("default");
  const [hasAutoCoord, setHasAutoCoord] = useState(false);
  const [applied, setApplied] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [arrangingCode, setArrangingCode] = useState("");

  useEffect(() => {
    function sync() {
      const nextTarget = ensureTarget();
      setTarget((current) => current === nextTarget ? current : nextTarget);
      const code = selectedUnitCode();
      setUnitCode(code);
      setUnitCount(allUnitCodes().length);
      const all = readAll();
      const scoped = pinStorageCode(code);
      const pin = readPosterValue(all, scoped) || DEFAULT_PIN;
      setScale(scaleFromPin(pin));
      const status = code ? pinModeForUnit(all, scoped) : { mode: "default", hasAuto: false };
      setPinMode(status.mode);
      setHasAutoCoord(status.hasAuto);
    }

    function syncPlacement(event) {
      setArrangingCode(event.detail.active ? event.detail.unitCode : "");
    }
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    window.addEventListener("plotflow-unit-pin-updated", sync);
    window.addEventListener("plotflow-pin-arrange-state", syncPlacement);
    return () => {
      observer.disconnect();
      window.removeEventListener("plotflow-unit-pin-updated", sync);
      window.removeEventListener("plotflow-pin-arrange-state", syncPlacement);
    };
  }, []);

  function saveCurrent(nextScale) {
    const code = selectedUnitCode() || unitCode;
    if (!code) return;
    const safe = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.round(Number(nextScale) || 100)));
    const all = readAll();
    const scoped = pinStorageCode(code);
    const nextPin = pinAtScale(basePinForUnit(all, scoped), safe);
    all[scoped] = nextPin;
    getActiveProjectStorage().writeJson("unit-pin-layouts", all, { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true });
    setScale(safe);
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { unitCode: scoped, pin: nextPin } }));
  }

  function applyAll() {
    const codes = allUnitCodes();
    if (!codes.length) return;
    const all = readAll();
    codes.forEach((code) => {
      const scoped = pinStorageCode(code);
      all[scoped] = pinAtScale(basePinForUnit(all, scoped), scale);
    });
    getActiveProjectStorage().writeJson("unit-pin-layouts", all, { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true });
    const current = pinStorageCode(selectedUnitCode() || unitCode);
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { unitCode: current, pin: all[current] } }));
    setApplied(true);
    window.setTimeout(() => setApplied(false), 1600);
  }

  function resetToAuto() {
    const code = selectedUnitCode() || unitCode;
    if (!code) return;
    const scoped = pinStorageCode(code);
    const projectId = getActiveProjectStorage().projectId;
    const all = readAll();
    const currentPin = readPosterValue(all, scoped) || DEFAULT_PIN;
    const autoPin = resolveAutoUnitPin(
      scoped,
      { ...DEFAULT_PIN, w: Number(currentPin.w) || DEFAULT_PIN.w, h: Number(currentPin.h) || DEFAULT_PIN.h },
      projectId
    );
    if (!autoPin) return;
    all[scoped] = autoPin;
    getActiveProjectStorage().writeJson("unit-pin-layouts", all, { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true });
    setPinMode("auto");
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { unitCode: scoped, pin: autoPin } }));
    setResetDone(true);
    window.setTimeout(() => setResetDone(false), 1600);
  }

  function arrangePin() {
    window.dispatchEvent(new CustomEvent("plotflow-open-pin-arrange", { detail: { unitCode: selectedUnitCode() || unitCode, toggle: true } }));
  }

  function positionMenu(event) {
    if (event.newState !== "open" || !trigger.current) return;
    const rect = trigger.current.getBoundingClientRect();
    const popover = event.currentTarget;
    const gap = 8;
    const width = popover.offsetWidth;
    const left = Math.max(gap, Math.min(rect.right - width, window.innerWidth - width - gap));
    const below = rect.bottom + gap;
    popover.style.left = `${left}px`;
    popover.style.top = `${below + popover.offsetHeight <= window.innerHeight ? below : Math.max(gap, rect.top - popover.offsetHeight - gap)}px`;
  }

  if (!target) return null;

  const arranging = arrangingCode === unitCode && Boolean(unitCode);
  const modeLabel = pinMode === "auto" ? uiText("Auto") : uiText("Thủ công");
  const triggerTitle = arranging
    ? uiText("Exit 3D pin placement")
    : pinMode === "auto"
      ? uiText("Pin 3D: Auto (tự động theo mã căn)")
      : pinMode === "manual"
        ? uiText("Pin 3D: Thủ công (đã chỉnh tay)")
        : uiText("Place 3D pin");

  return createPortal(
    <div className="pin-scale-menu">
      <button type="button" className="pin-scale-trigger" onClick={arrangePin} aria-pressed={arranging} aria-label={uiText("Pin 3D")} title={triggerTitle}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 20c-1.1-1.4-6-6.9-6-10a6 6 0 1 1 12 0c0 3.1-4.9 8.6-6 10Z"/><path d="M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/>
        </svg>
        <span aria-hidden="true">3D</span>
        {pinMode !== "default" && (
          <i className={`pin-mode-dot pin-mode-dot--${pinMode}`} aria-hidden="true" />
        )}
      </button>
      <button ref={trigger} type="button" popoverTarget={menuId} className="pin-size-trigger" aria-label={uiText("3D pin size")} title={uiText("3D pin size")}>
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg>
      </button>
      <section id={menuId} popover="auto" onToggle={positionMenu} className="pin-scale-control" aria-label={uiText("3D pin size")}>
      <div className="pin-scale-header">
        <strong>{uiText("3D pin size")}</strong>
        {pinMode !== "default" && (
          <span className={`pin-mode-badge pin-mode-badge--${pinMode}`}>
            {modeLabel}
          </span>
        )}
      </div>

      <div className="pin-scale-row">
        <label>
          <span>{uiText("Size")}</span>
          <div><input type="number" min={MIN_SCALE} max={MAX_SCALE} value={scale} onChange={(event) => saveCurrent(event.target.value)} /><b>%</b></div>
        </label>
        <div className="pin-scale-presets">
          {[80, 90, 100, 110].map((value) => (
            <button type="button" key={value} className={scale === value ? "active" : ""} onClick={() => saveCurrent(value)}>{value}%</button>
          ))}
        </div>
      </div>

      <button type="button" className="pin-apply-all" onClick={applyAll}>
        {applied ? uiText("✓ Đã áp dụng") : uiText("Áp dụng kích thước cho {{1}}", unitCount ? `cả ${unitCount} căn` : "mọi căn")}
      </button>

      {hasAutoCoord && pinMode === "manual" && (
        <button type="button" className="pin-reset-auto" onClick={resetToAuto}>
          {resetDone ? uiText("✓ Đã đặt lại Auto") : uiText("↩ Đặt lại vị trí Auto")}
        </button>
      )}

      <p>{uiText("Phóng to / thu nhỏ luôn giữ nguyên điểm mũi nhọn trên lô. Vị trí ghim lưu riêng từng căn.")}</p>
      </section>
    </div>,
    target
  );
}
