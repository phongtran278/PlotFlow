import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "../components/DetailAutoStatusPill.css";

export default function ImperiaAutoStatusPill({ unitCode, layers = [], onResetAll }) {
  const popoverId = useId();
  const triggerRef = useRef(null);
  const [justResetAll, setJustResetAll] = useState(false);
  const [celebrationToast, setCelebrationToast] = useState("");
  const toastTimerRef = useRef(null);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  if (!unitCode || !layers.length) return null;

  const autoCount = layers.filter((layer) => layer.status === "auto").length;
  const manualCount = layers.filter((layer) => layer.status === "manual").length;
  const pendingCount = layers.filter((layer) => layer.status === "pending").length;
  const resettableCount = layers.filter((layer) => layer.canReset && layer.onReset).length;
  const total = layers.length;
  const allAuto = manualCount === 0 && pendingCount === 0 && autoCount === total;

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
    if (pendingCount === 0) {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setCelebrationToast(`Tuyệt vời! Căn ${unitCode} đã đạt Auto 100% · Đủ tư liệu chuẩn xác`);
      toastTimerRef.current = window.setTimeout(() => {
        setCelebrationToast("");
        toastTimerRef.current = null;
      }, 3600);
    }
  }

  const pillLabel = allAuto
    ? "✦ Auto 100% · Chuẩn xác"
    : [
        `Auto ${autoCount}/${total}`,
        manualCount > 0 ? `${manualCount} thủ công` : "",
        pendingCount > 0 ? `thiếu ${pendingCount} tư liệu` : "",
      ].filter(Boolean).join(" · ");

  return (
    <div className="pf-auto-status-host">
      {celebrationToast && typeof document !== "undefined" && createPortal(
        <div className="pf-auto-toast" role="status" aria-live="polite" data-export-exclude="true">
          <span className="pf-auto-toast-badge" aria-hidden="true">✦</span>
          <span>{celebrationToast}</span>
        </div>,
        document.body
      )}
      <button
        ref={triggerRef}
        type="button"
        popoverTarget={popoverId}
        className={`pf-auto-status-pill ${allAuto ? "is-all-auto" : "has-manual"}`}
        title={allAuto
          ? "Căn này đã đủ toàn bộ tư liệu và đồng bộ Auto 100% chuẩn xác"
          : "Xem trạng thái đủ tư liệu & đồng bộ Auto / Thủ công của căn này"}
      >
        <i className="pf-auto-status-dot" aria-hidden="true" />
        <span>{pillLabel}</span>
      </button>

      <section
        id={popoverId}
        popover="auto"
        className="pf-auto-status-popover"
        aria-label="Trạng thái tư liệu & đồng bộ tự động"
        onToggle={positionPopover}
      >
        <header className="pf-auto-status-header">
          <div>
            <strong>Tư liệu & đồng bộ tự động</strong>
            <span>{unitCode}</span>
          </div>
          <em className={allAuto ? "is-auto" : "is-manual"}>
            {allAuto
              ? `Auto 100% · ${autoCount}/${total}`
              : pendingCount > 0
                ? `Thiếu ${pendingCount} mục`
                : `${manualCount} chỉnh tay`}
          </em>
        </header>

        {allAuto && (
          <div className="pf-auto-celebration-card">
            <span className="pf-auto-celebration-icon" aria-hidden="true">✦</span>
            <div className="pf-auto-celebration-copy">
              <strong>Chúc mừng! Căn này đã Auto 100%</strong>
              <span>{`Đủ ${autoCount}/${total} tư liệu (phối cảnh 3D, mặt bằng, layout & thông tin) và khớp chuẩn xác — sẵn sàng xuất ảnh ngay.`}</span>
            </div>
          </div>
        )}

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
                    {layer.status === "auto" ? "Auto" : layer.status === "manual" ? "Thủ công" : "Thiếu"}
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
              ? "Căn này đã đủ toàn bộ tư liệu và đang đồng bộ tự động từ giỏ hàng & kho dự án."
              : pendingCount > 0
                ? `Còn thiếu ${pendingCount} mục tư liệu — kiểm tra các dòng gắn nhãn Thiếu ở trên.`
                : "Các mục Thủ công sẽ được giữ nguyên cho đến khi bạn đặt lại về Auto."}
          </p>
        </footer>
      </section>
    </div>
  );
}
