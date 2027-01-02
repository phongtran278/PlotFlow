import { readPosterValue } from "../project/InventoryPoster.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { lookupAutoPin3dTarget, pinTipOffsetInBox, resolveAutoUnitPin, scalePinAroundTip } from "../data/pin3dAutoLookup.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect, useRef, useState } from "react";

const TEMPLATE_LAYOUT_KEY = "plotflow-layout-round1-v9";
const DESIGN_ASSIGNMENT_KEY = "plotflow-design-assignments-r1";
const UNIT_PIN_KEY = "plotflow-unit-pin-layouts-v1";
const DEFAULT_PIN = { x: 518, y: 1120, w: 62, h: 86 };
const ARTBOARD_W = 1080;
const ARTBOARD_H = 1920;

function normalizeCode(value) {
  return String(value || "").toUpperCase().replace(/\s+/g, "").trim();
}

function readTemplatePin(unitCode) {
  try {
    const storage = getActiveProjectStorage();
    const saved = storage.readJson("poster-layout", { version: 9, legacyKey: TEMPLATE_LAYOUT_KEY, preserveLegacyKey: true, fallback: null });
    const assignments = storage.readJson("design-assignments", { legacyKey: DESIGN_ASSIGNMENT_KEY, preserveLegacyKey: true, fallback: {} });
    const layout = readPosterValue(assignments, normalizeCode(unitCode))?.posterLayout || saved;
    return { ...DEFAULT_PIN, ...(layout?.pin3d || {}) };
  } catch {
    return DEFAULT_PIN;
  }
}

export function readSavedUnitPin(unitCode) {
  const code = normalizeCode(unitCode);
  if (!code) return null;
  try {
    const all = getActiveProjectStorage().readJson("unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true, fallback: {} });
    return readPosterValue(all, code) || null;
  } catch {
    return null;
  }
}

function readPinLayout(unitCode, placementHeight, tipRatio, projectId) {
  const saved = readSavedUnitPin(unitCode);
  if (!placementHeight) {
    const templatePin = readTemplatePin(unitCode);
    if (saved) return { ...templatePin, ...saved };
    const activeProjectId = projectId || getActiveProjectStorage().projectId;
    return resolveAutoUnitPin(unitCode, templatePin, activeProjectId) || templatePin;
  }
  if (saved && saved.y + saved.h * tipRatio >= 0 && saved.y + saved.h * tipRatio <= placementHeight) {
    return { ...DEFAULT_PIN, ...saved, placed: true };
  }
  return { ...DEFAULT_PIN, y: (placementHeight - DEFAULT_PIN.h) / 2, placed: false };
}

function persistPin(unitCode, pin) {
  const code = normalizeCode(unitCode);
  if (!code) return;
  try {
    const storage = getActiveProjectStorage();
    const all = storage.readJson("unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true, fallback: {} });
    storage.writeJson("unit-pin-layouts", { ...all, [code]: pin }, { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true });
    window.dispatchEvent(new CustomEvent("plotflow-unit-pin-updated", { detail: { unitCode: code, pin } }));
  } catch {
    // Keep the live interaction working even when storage is unavailable.
  }
}

export default function QuickPinOverlay({ artboard, src, active, onPlaced, unitCode, placementHeight = 0, tipRatio = 1, projectId, exportMode = false }) {
  const [pin, setPin] = useState(() => readPinLayout(unitCode, placementHeight, tipRatio, projectId));
  const gestureRef = useRef(null);

  useEffect(() => {
    setPin(readPinLayout(unitCode, placementHeight, tipRatio, projectId));
  }, [unitCode, placementHeight, tipRatio, projectId]);

  useEffect(() => {
    function sync(event) {
      const eventCode = normalizeCode(event?.detail?.unitCode);
      if (eventCode && eventCode !== normalizeCode(unitCode)) return;
      const incoming = event?.detail?.pin;
      setPin(incoming && !placementHeight ? { ...readTemplatePin(unitCode), ...incoming } : readPinLayout(unitCode, placementHeight, tipRatio, projectId));
    }
    window.addEventListener("plotflow-unit-pin-updated", sync);
    window.addEventListener("plotflow-unit-settings-reconciled", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("plotflow-unit-pin-updated", sync);
      window.removeEventListener("plotflow-unit-settings-reconciled", sync);
      window.removeEventListener("storage", sync);
    };
  }, [unitCode, placementHeight, tipRatio, projectId]);

  useEffect(() => {
    if (!artboard || !src) return;
    const legacy = artboard.querySelector(".poster-pin-3d");
    if (!legacy) return;
    const previousOpacity = legacy.style.opacity;
    const previousPointerEvents = legacy.style.pointerEvents;
    legacy.style.opacity = "0";
    legacy.style.pointerEvents = "none";
    return () => {
      legacy.style.opacity = previousOpacity;
      legacy.style.pointerEvents = previousPointerEvents;
    };
  }, [artboard, src]);

  useEffect(() => {
    if (!active) return;

    function onMove(event) {
      const gesture = gestureRef.current;
      if (!gesture || !artboard) return;
      const rect = artboard.getBoundingClientRect();
      const artScale = rect.width / ARTBOARD_W || 1;
      const dx = (event.clientX - gesture.clientX) / artScale;
      const dy = (event.clientY - gesture.clientY) / artScale;

      if (gesture.type === "drag") {
        setPin({
          ...gesture.pin,
          source: "manual",
          x: Math.round(Math.max(-gesture.pin.w / 2, Math.min(ARTBOARD_W - gesture.pin.w / 2, gesture.pin.x + dx))),
          y: placementHeight
            ? Math.max(0, Math.min(placementHeight, gesture.pin.y + gesture.pin.h * tipRatio + dy)) - gesture.pin.h * tipRatio
            : Math.round(Math.max(-gesture.pin.h / 2, Math.min(ARTBOARD_H - gesture.pin.h / 2, gesture.pin.y + dy))),
        });
      } else {
        const ratio = gesture.pin.h / gesture.pin.w;
        const nextW = Math.round(Math.max(36, Math.min(320, gesture.pin.w + dx)));
        const nextH = Math.round(nextW * ratio);
        const { x, y, w, h } = gesture.pin;
        setPin(
          placementHeight
            ? { ...gesture.pin, w: nextW, h: nextH, x: x + (w - nextW) / 2, y: y + (h - nextH) * tipRatio }
            : scalePinAroundTip(gesture.pin, nextW, nextH)
        );
      }
    }

    function onUp() {
      if (!gestureRef.current) return;
      gestureRef.current = null;
      setPin((current) => {
        const next = placementHeight ? { ...current, placed: true } : current;
        persistPin(unitCode, next);
        return next;
      });
    }

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [active, artboard, unitCode, placementHeight, tipRatio]);

  useEffect(() => {
    if (!active || !artboard || !src) return;
    function place(event) {
      if (event.defaultPrevented || event.target.closest("button, .quick-pin-overlay")) return;
      const rect = artboard.getBoundingClientRect();
      const x = (event.clientX - rect.left) * ARTBOARD_W / rect.width;
      const y = (event.clientY - rect.top) * ARTBOARD_H / rect.height;
      if (placementHeight && (y < 0 || y > placementHeight)) return;
      const tipOffset = placementHeight ? null : pinTipOffsetInBox(pin.w, pin.h);
      const next = {
        ...pin,
        source: "manual",
        x: Math.round(x - (tipOffset ? tipOffset.dx : pin.w / 2)),
        y: placementHeight ? y - pin.h * tipRatio : Math.round(y - tipOffset.dy),
        ...(placementHeight && { placed: true }),
      };
      setPin(next);
      persistPin(unitCode, next);
      onPlaced();
      event.stopPropagation();
    }
    artboard.classList.add("plotflow-pin-placing");
    artboard.addEventListener("click", place, true);
    return () => {
      artboard.classList.remove("plotflow-pin-placing");
      artboard.removeEventListener("click", place, true);
    };
  }, [active, artboard, src, pin, unitCode, onPlaced, placementHeight, tipRatio]);

  if (!src || (placementHeight && !pin.placed && !active)) return null;

  function begin(type, event) {
    if (!active || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    gestureRef.current = {
      type,
      clientX: event.clientX,
      clientY: event.clientY,
      pin: { ...pin },
    };
  }

  const activeProjectId = projectId || getActiveProjectStorage().projectId;
  const hasAutoTarget = !placementHeight && Boolean(lookupAutoPin3dTarget(unitCode, activeProjectId));
  const isPin3dAuto = hasAutoTarget && pin?.source === "auto";

  return (
    <div
      className="quick-pin-overlay"
      data-preview-pan-ignore="true"
      onMouseDown={(event) => begin("drag", event)}
      style={{
        position: "absolute",
        left: `${pin.x}px`,
        top: `${pin.y}px`,
        width: `${pin.w}px`,
        height: `${pin.h}px`,
        zIndex: active ? 40 : 17,
        cursor: active ? "grab" : "default",
        outline: active ? "3px solid rgba(255,255,255,.96)" : "none",
        boxShadow: active ? "0 0 0 2px rgba(20,95,255,.9), 0 10px 28px rgba(0,0,0,.24)" : "none",
        borderRadius: 8,
        userSelect: "none",
        pointerEvents: active ? "auto" : "none",
      }}
      title={active ? uiText("Kéo để đặt 3D Pin") : undefined}
    >
      {!exportMode && hasAutoTarget && (
        <span
          className={`pf-pin3d-auto-tag ${isPin3dAuto ? "is-auto" : "is-manual"}`}
          data-export-exclude="true"
          style={{
            position: "absolute",
            left: "50%",
            bottom: "calc(100% + 10px)",
            transform: "translateX(-50%)",
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "5px 14px",
            borderRadius: 999,
            whiteSpace: "nowrap",
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: "-0.01em",
            lineHeight: 1.15,
            pointerEvents: "none",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            background: isPin3dAuto ? "rgba(236, 253, 245, 0.94)" : "rgba(255, 248, 235, 0.95)",
            color: isPin3dAuto ? "#065f46" : "#9a5400",
            border: isPin3dAuto ? "2px solid rgba(16, 185, 129, 0.5)" : "2px solid rgba(245, 158, 11, 0.52)",
            boxShadow: isPin3dAuto
              ? "0 4px 14px rgba(6, 78, 59, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.85)"
              : "0 4px 14px rgba(154, 84, 0, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
          }}
        >
          {isPin3dAuto ? "✦ Pin 3D Auto" : "✎ Pin 3D Thủ công"}
        </span>
      )}
      <img src={src} alt={uiText("3D pin")} draggable="false" style={{ width: "100%", height: "100%", objectFit: placementHeight ? "fill" : "contain", display: "block", pointerEvents: "none" }} />
      {active && (
        <>
          <button
            type="button"
            aria-label={uiText("Resize 3D pin")}
            title={uiText("Kéo để phóng to / thu nhỏ")}
            onMouseDown={(event) => begin("resize", event)}
            style={{
              position: "absolute",
              right: -10,
              bottom: -10,
              width: 22,
              height: 22,
              borderRadius: "50%",
              border: "3px solid white",
              background: "#145fff",
              cursor: "nwse-resize",
              padding: 0,
            }}
          />
        </>
      )}
    </div>
  );
}
