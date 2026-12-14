import { t as uiText } from "../i18n/language.js";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import CollaboratorCursors from "./CollaboratorCursors.jsx";

function AssetThumbnail({ item, selected, eager = false }) {
  const src = item.thumbnailSrc || item.src;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
  }, [src]);

  const revealWhenDecoded = async (event) => {
    const image = event.currentTarget;
    try {
      if (typeof image.decode === "function") {
        await image.decode();
      }
    } catch {
      // The image has already loaded; decoding can reject in a few browsers.
    }

    requestAnimationFrame(() => setReady(true));
  };

  return (
    <div
      className="asset-picker-thumb"
      style={{
        contain: "layout paint",
        isolation: "isolate",
      }}
    >
      <img
        src={src}
        alt={item.name}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={eager ? "high" : "auto"}
        onLoad={revealWhenDecoded}
        style={{
          opacity: ready ? 1 : 0,
          transition: "opacity 140ms ease-out",
          transform: "translateZ(0)",
          willChange: ready ? "auto" : "opacity",
        }}
      />
      {selected && <i>✓</i>}
    </div>
  );
}

export default function AssetPicker({
  open,
  title,
  subtitle,
  catalog = [],
  value,
  onSelect,
  onClose,
  allowNone = false,
  resetLabel,
  presence,
  collaboration,
}) {
  const panelRef = useRef(null);
  const searchRef = useRef(null);
  const titleId = useId();
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("ALL");

  const groups = useMemo(
    () => ["ALL", ...Array.from(new Set(catalog.map((item) => item.group).filter(Boolean)))],
    [catalog]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      const groupOk = group === "ALL" || item.group === group;
      const queryOk = !q || `${item.name} ${item.id} ${item.fileName || ""}`.toLowerCase().includes(q);
      return groupOk && queryOk;
    });
  }, [catalog, group, query]);

  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    const panel = panelRef.current;
    const compact = window.matchMedia("(pointer: coarse)").matches;
    (compact ? panel?.querySelector(".asset-picker-close") : searchRef.current)?.focus({ preventScroll: true });
    return () => {
      if (panel?.contains(document.activeElement) || document.activeElement === document.body) {
        trigger?.focus({ preventScroll: true });
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function dismissOutside(event) {
      if (!panelRef.current?.contains(event.target) && !event.target.closest?.("[data-asset-picker-trigger]")) onClose();
    }
    function dismissOnEscape(event) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
    document.addEventListener("pointerdown", dismissOutside, true);
    document.addEventListener("keydown", dismissOnEscape, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside, true);
      document.removeEventListener("keydown", dismissOnEscape, true);
    };
  }, [open, onClose]);

  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const nav = document.querySelector(".pf-shell-nav");
    const toolbar = document.querySelector(".component-stage > .stage-header");
    if (!panel || !nav) return;
    function positionPanel() {
      const navBottom = nav.getBoundingClientRect().bottom;
      const toolbarBottom = toolbar?.getBoundingClientRect().bottom ?? navBottom;
      const availableTop = Math.min(toolbarBottom, window.innerHeight - 250);
      panel.style.setProperty("--pf-asset-picker-top", `${Math.ceil(Math.max(navBottom, availableTop) + 8)}px`);
    }
    const resizeObserver = new ResizeObserver(positionPanel);
    resizeObserver.observe(nav);
    if (toolbar) resizeObserver.observe(toolbar);
    window.addEventListener("resize", positionPanel);
    window.addEventListener("scroll", positionPanel, { capture: true, passive: true });
    positionPanel();
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="asset-picker-backdrop">
      <aside ref={panelRef} role="dialog" aria-labelledby={titleId} data-collaboration-surface className="asset-picker-panel">
        {collaboration && <CollaboratorCursors {...collaboration} surfaceRef={panelRef} />}
        <div className="asset-picker-header">
          <div>
            <span>{uiText("ASSET LIBRARY")}</span>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          {presence}
          <button type="button" className="asset-picker-close" aria-label={uiText("Close")} onClick={onClose}>×</button>
        </div>

        <div className="asset-picker-search">
          <span>⌕</span>
          <input
            ref={searchRef}
            aria-label={uiText("Search name / ID...")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={uiText("Search name / ID...")}
          />
        </div>

        <div className="asset-picker-groups">
          {groups.map((item) => (
            <button
              type="button"
              key={item}
              className={group === item ? "active" : ""}
              onClick={() => setGroup(item)}
            >
              {item === "ALL" ? uiText("All assets") : item}
            </button>
          ))}
        </div>

        <div className="asset-picker-grid">
          {allowNone && (
            <button
              type="button"
              className={`asset-picker-card none-card ${!value ? "selected" : ""}`}
              onClick={() => onSelect?.(null)}
            >
              <div className="asset-picker-none">{uiText("None")}</div>
              <strong>{uiText("Không dùng")}</strong>
              <small>{uiText("Hide asset")}</small>
            </button>
          )}

          {filtered.map((item, index) => (
            <button
              type="button"
              key={item.id}
              className={`asset-picker-card ${value === item.id ? "selected" : ""}`}
              onClick={() => onSelect?.(item.id)}
            >
              <AssetThumbnail
                item={item}
                selected={value === item.id}
                eager={index < 6}
              />
              <strong>{item.name}</strong>
              <small>{item.id}</small>
            </button>
          ))}
        </div>

        <div className="asset-picker-footer">
          <span>{filtered.length} assets</span>
          {resetLabel && <button type="button" onClick={() => onSelect(null)}>{resetLabel}</button>}
          <button type="button" onClick={onClose}>{uiText("Done")}</button>
        </div>
      </aside>
    </div>
  );
}
