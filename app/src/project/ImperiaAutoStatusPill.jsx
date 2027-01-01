import { useId, useRef, useState } from "react";
import "../components/DetailAutoStatusPill.css";

export default function ImperiaAutoStatusPill({ unitCode, layers = [], onResetAll }) {
  const popoverId = useId();
  const triggerRef = useRef(null);
  const [justResetAll, setJustResetAll] = useState(false);

  if (!unitCode || !layers.length) return null;

  const autoCount = layers.filter((layer) => layer.status === "auto").length;
  const manualCount = layers.filter((layer) => layer.status === "manual").length;
  const resettableCount = layers.filter((layer) => layer.canReset && layer.onReset).length;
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
        <header className="pf-auto-status-header">
          <div>
            <strong>Đồng bộ tự động</strong>
            <span>{unitCode}</span>
          </div>
          <em className={allAuto ? "is-auto" : "is-manual"}>
            {allAuto ? `${autoCount}/${total} Auto` : `${manualCount > 0 ? `${manualCount} chỉnh tay` : `${autoCount}/${total} Auto`}`}
          </em>
        </header>

        <ul className="pf-auto-status-list">
          {layers.map((layer) => {
            const modeClass = layer.status === "auto" ? "auto" : "manual";
            return (
              <li key={layer.id} className={`pf-auto-status-row is-${modeClass}`}>
                <div className="pf-auto-status-row-meta">
                  <strong>{layer.label}</strong>
                  <span>{layer.detail}</span>
                </div>
                <div className="pf-auto-status-row-actions">
                  <span className={`pf-auto-chip is-${modeClass}`}>
                    {layer.status === "auto" ? "Auto" : layer.status === "manual" ? "Thủ công" : "Chưa có"}
                  </span>
                  {layer.canReset && layer.onReset && (
                    <button
                      type="button"
                      className="pf-auto-row-reset"
                      title="Đặt lại mục này về Auto"
                      onClick={layer.onReset}
                    >
                      ↩ Auto
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>

        <footer className="pf-auto-status-footer">
          {resettableCount > 0 && onResetAll && (
            <button type="button" className="pf-auto-reset-all" onClick={handleResetAll}>
              {justResetAll ? "✓ Đã đặt lại về Auto" : "↩ Đặt lại tất cả về Auto"}
            </button>
          )}
          <p>
            {allAuto
              ? "Toàn bộ mục đang đồng bộ tự động từ bảng hàng & kho dự án."
              : "Các mục Thủ công sẽ được giữ nguyên cho đến khi bạn đặt lại về Auto."}
          </p>
        </footer>
      </section>
    </div>
  );
}
