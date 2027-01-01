import { useId, useRef, useState } from "react";
import "../components/DetailAutoStatusPill.css";

export default function ImperiaAutoStatusPill({ unitCode, layers = [], onResetAll }) {
  const popoverId = useId();
  const triggerRef = useRef(null);
  const [justResetAll, setJustResetAll] = useState(false);

  if (!unitCode || !layers.length) return null;

  const autoCount = layers.filter((layer) => layer.status === "auto").length;
  const manualCount = layers.filter((layer) => layer.status === "manual").length;
  const total = layers.length;
  const allAuto = manualCount === 0 && autoCount === total;

  function positionPopover(event) {
    if (event.newState !== "open" || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const popover = event.currentTarget;
    const gap = 8;
    const width = popover.offsetWidth;
    const left = Math.max(gap, Math.min(rect.left, window.innerWidth - width - gap));
    const below = rect.bottom + gap;
    popover.style.left = `${left}px`;
    popover.style.top = `${below + popover.offsetHeight <= window.innerHeight ? below : Math.max(gap, rect.top - popover.offsetHeight - gap)}px`;
  }

  function handleResetAll() {
    onResetAll?.();
    setJustResetAll(true);
    window.setTimeout(() => setJustResetAll(false), 1600);
  }

  const pillLabel = allAuto
    ? `Auto ${autoCount}/${total}`
    : manualCount > 0
      ? `Auto ${autoCount}/${total} · ${manualCount} thủ công`
      : `Auto ${autoCount}/${total}`;

  return (
    <div className="pf-auto-status-host">
      <button
        ref={triggerRef}
        type="button"
        popoverTarget={popoverId}
        className={`pf-auto-status-pill ${allAuto ? "is-all-auto" : "has-manual"}`}
        title="Xem trạng thái đồng bộ Auto / Thủ công của căn này"
      >
        <i className="pf-auto-status-dot" aria-hidden="true" />
        <span>{pillLabel}</span>
      </button>

      <section
        id={popoverId}
        popover="auto"
        className="pf-auto-status-popover"
        aria-label="Trạng thái đồng bộ tự động"
        onToggle={positionPopover}
      >
        <header className="pf-auto-popover-head">
          <div>
            <strong>Đồng bộ tự động · {unitCode}</strong>
            <small>
              {allAuto
                ? `Đạt 100% Auto (${autoCount}/${total} hạng mục)`
                : `${autoCount}/${total} Auto${manualCount > 0 ? ` · ${manualCount} đang chỉnh thủ công` : ""}`}
            </small>
          </div>
          {manualCount > 0 && onResetAll && (
            <button type="button" className="pf-auto-reset-all" onClick={handleResetAll}>
              {justResetAll ? "✓ Đã đặt lại" : "↩ Đặt lại tất cả về Auto"}
            </button>
          )}
        </header>

        <ul className="pf-auto-layer-list">
          {layers.map((layer) => (
            <li key={layer.id} className={`pf-auto-layer-row is-${layer.status}`}>
              <i className="pf-auto-layer-dot" aria-hidden="true" />
              <div className="pf-auto-layer-info">
                <strong>{layer.label}</strong>
                <span>{layer.detail}</span>
              </div>
              <div className="pf-auto-layer-right">
                <em className={`pf-auto-layer-tag is-${layer.status}`}>
                  {layer.status === "auto" ? "Auto" : layer.status === "manual" ? "Thủ công" : "Chưa có"}
                </em>
                {layer.canReset && layer.onReset && (
                  <button
                    type="button"
                    className="pf-auto-layer-reset"
                    title="Đặt lại hạng mục này về tự động"
                    onClick={layer.onReset}
                  >
                    ↩ Auto
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
