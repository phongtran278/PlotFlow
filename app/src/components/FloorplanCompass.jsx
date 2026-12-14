import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { floorplanCompassAsset } from "../data/assetCatalog.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { t } from "../i18n/language.js";
import { projectStorageKey } from "../project/ProjectStorage.js";
import "./FloorplanCompass.css";

const clamp = value => Math.max(0, Math.min(1, value));

function readPosition(key) {
  if (!key) return null;
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Number.isFinite(value?.x) && Number.isFinite(value?.y)
      ? { x: clamp(value.x), y: clamp(value.y) }
      : null;
  } catch {
    return null;
  }
}

function relativePosition(frame, compass, left, top) {
  return {
    x: clamp((left - frame.left) / Math.max(1, frame.width - compass.width)),
    y: clamp((top - frame.top) / Math.max(1, frame.height - compass.height)),
  };
}

export default function FloorplanCompass({ projectId, unitCode, editable, controlsTarget, localOnly }) {
  const code = normalizeUnitCode(unitCode);
  const key = projectId && code ? projectStorageKey(projectId, `floorplan-compass-${code.toLowerCase()}`) : null;
  const [position, setPosition] = useState(() => readPosition(key));
  const [editing, setEditing] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const compassRef = useRef(null);
  const editRef = useRef(null);
  const gesture = useRef(null);
  const active = editing && editable && !!key;

  useEffect(() => {
    function sync(event) {
      if (event?.type === "storage" && event.key && event.key !== key) return;
      if (!gesture.current) setPosition(readPosition(key));
    }

    sync();
    window.addEventListener("storage", sync);
    window.addEventListener("plotflow-unit-settings-reconciled", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("plotflow-unit-settings-reconciled", sync);
    };
  }, [key]);

  function save(value) {
    setPosition(value);
    try {
      if (value) localStorage.setItem(key, JSON.stringify(value));
      else localStorage.removeItem(key);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }

  function begin(event) {
    if (!active || gesture.current || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const node = event.currentTarget;
    node.focus({ preventScroll: true });
    node.setPointerCapture(event.pointerId);
    const compass = node.getBoundingClientRect();
    gesture.current = {
      id: event.pointerId, compass, previous: position,
      offsetX: event.clientX - compass.left,
      offsetY: event.clientY - compass.top,
    };
  }

  function dragPosition(event) {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return null;
    return relativePosition(event.currentTarget.parentElement.getBoundingClientRect(),
      current.compass, event.clientX - current.offsetX, event.clientY - current.offsetY);
  }

  function end(event) {
    const next = dragPosition(event);
    if (!next) return;
    gesture.current = null;
    save(next);
  }

  function cancel() {
    if (!gesture.current) return;
    setPosition(gesture.current.previous);
    gesture.current = null;
  }

  function finishEditing() {
    const pointerId = gesture.current?.id;
    cancel();
    const compass = compassRef.current;
    if (pointerId !== undefined && compass?.hasPointerCapture(pointerId)) compass.releasePointerCapture(pointerId);
    setEditing(false);
    requestAnimationFrame(() => editRef.current?.focus({ preventScroll: true }));
  }

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.stopPropagation();
      finishEditing();
      return;
    }
    const step = event.shiftKey ? .1 : .02;
    const directions = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const direction = directions[event.key];
    if (!direction) return;
    event.preventDefault();
    const node = event.currentTarget;
    const compass = node.getBoundingClientRect();
    const anchor = position ?? relativePosition(node.parentElement.getBoundingClientRect(), compass, compass.left, compass.top);
    save({ x: clamp(anchor.x + direction[0]), y: clamp(anchor.y + direction[1]) });
  }

  const style = position ? {
    left: `${position.x * 100}%`,
    top: `${position.y * 100}%`,
    right: "auto",
    transform: `translate(${-position.x * 100}%, ${-position.y * 100}%)`,
  } : undefined;

  return (
    <>
      <span
        ref={compassRef}
        className={`poster-floorplan-compass${active ? " is-adjusting" : ""}`}
        style={style}
        tabIndex={active ? 0 : undefined}
        aria-label={active ? t("Drag the compass or use arrow keys") : undefined}
        data-preview-pan-ignore={active || undefined}
        onPointerDown={active ? begin : undefined}
        onPointerMove={active ? event => {
          const next = dragPosition(event);
          if (next) setPosition(next);
        } : undefined}
        onPointerUp={active ? end : undefined}
        onLostPointerCapture={active ? cancel : undefined}
        onKeyDown={active ? onKeyDown : undefined}
      >
        <img src={floorplanCompassAsset} alt={t("Hoa gió")} draggable="false" />
      </span>
      {editable && key && controlsTarget && createPortal(
        <div className="pf-compass-controls" data-preview-pan-ignore="true" onKeyDown={event => {
          if (active && event.key === "Escape") { event.stopPropagation(); finishEditing(); }
        }}>
          {active ? (
            <>
              <button type="button" onClick={() => save(null)}>{t("Reset compass position")}</button>
              <button type="button" onClick={finishEditing}>{t("Done positioning compass")}</button>
            </>
          ) : (
            <button ref={editRef} type="button" onClick={() => {
              setEditing(true);
              requestAnimationFrame(() => {
                compassRef.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
                compassRef.current?.focus({ preventScroll: true });
              });
            }}>{t("Adjust compass position")}</button>
          )}
          {saveError && <small role="alert">{t("Could not save compass position")}</small>}
          {active && localOnly && !saveError && <small>{t("Compass changes are saved on this browser while cloud sync is paused.")}</small>}
        </div>,
        controlsTarget,
      )}
    </>
  );
}
