import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { evaluateDetailAutoStatus, resetAllUnitsToAuto, resetDetailLayerToAuto } from "../data/detailAutoStatus.js";
import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { t as uiText } from "../i18n/language.js";
import "./DetailAutoStatusPill.css";

const QUICK_TEXT_KEY = "plotflow-quick-text-overrides-v1";
const UNIT_PIN_KEY = "plotflow-unit-pin-layouts-v1";
const CAMPAIGN_BADGES_KEY = "plotflow-campaign-badges-by-unit-v2";

export default function DetailAutoStatusPill({
  unit,
  posterCode,
  projectId,
  designAssignments,
  lotOverlays,
}) {
  const popoverId = useId();
  const triggerRef = useRef(null);
  const [revision, setRevision] = useState(0);
  const [justResetAll, setJustResetAll] = useState(false);
  const [justResetProject, setJustResetProject] = useState(false);
  const [celebrationToast, setCelebrationToast] = useState("");
  const toastTimerRef = useRef(null);

  function showCelebrationToast(message) {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setCelebrationToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setCelebrationToast("");
      toastTimerRef.current = null;
    }, 3600);
  }

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    const bump = () => setRevision((count) => count + 1);
    const events = [
      "plotflow-unit-pin-updated",
      "plotflow-quick-text-updated",
      "plotflow-campaign-badges-updated",
      "plotflow-unit-settings-reconciled",
      "storage",
    ];
    events.forEach((name) => window.addEventListener(name, bump));
    return () => events.forEach((name) => window.removeEventListener(name, bump));
  }, []);

  const status = useMemo(() => {
    void revision;
    if (!unit) return null;
    const storage = getActiveProjectStorage();
    const quickTextOverrides = storage.readJson("quick-text-overrides", { legacyKey: QUICK_TEXT_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    const unitPins = storage.readJson("unit-pin-layouts", { legacyKey: UNIT_PIN_KEY, preserveLegacyKey: true, fallback: {} }) || {};
    const campaignBadges = storage.readJson("campaign-badges", { version: 2, legacyKey: CAMPAIGN_BADGES_KEY, preserveLegacyKey: true, fallback: {} }) || {};

    return evaluateDetailAutoStatus({
      unit,
      posterCode: posterCode || unit.posterCode || unit.unitCode,
      projectId,
      quickTextOverrides,
      designAssignments: designAssignments || {},
      lotOverlays: lotOverlays || {},
      unitPins,
      campaignBadges,
    });
  }, [unit, posterCode, projectId, designAssignments, lotOverlays, revision]);

  if (!unit || !status) return null;

  const activeCode = posterCode || unit.posterCode || unit.unitCode;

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

  function handleResetLayer(layerId) {
    resetDetailLayerToAuto({
      layerId,
      posterCode: activeCode,
      unit,
      storage: getActiveProjectStorage(),
      projectId,
    });
    setRevision((count) => count + 1);
  }

  function handleResetAll() {
    const storage = getActiveProjectStorage();
    status.layers.forEach((layer) => {
      if (layer.canReset) {
        resetDetailLayerToAuto({
          layerId: layer.id,
          posterCode: activeCode,
          unit,
          storage,
          projectId,
        });
      }
    });
    setRevision((count) => count + 1);
    setJustResetAll(true);
    window.setTimeout(() => setJustResetAll(false), 1600);
    showCelebrationToast(`Tuyệt vời! Căn ${unit.unitCode} đã về chuẩn Auto 100%`);
  }

  function handleResetWholeProject() {
    const confirmed = window.confirm(
      "Dọn sạch toàn bộ bản ghi chỉnh tay cũ của dự án và đặt lại tất cả các căn về Auto 100%?\n\n"
      + "• Giỏ hàng, giá bán và chính sách bán hàng được giữ nguyên.\n"
      + "• Bản trên cloud chưa bị ghi đè cho tới khi bạn bấm Lưu tất cả (nếu đổi ý chỉ cần F5 hoặc bấm Bỏ thay đổi)."
    );
    if (!confirmed) return;
    const result = resetAllUnitsToAuto({ storage: getActiveProjectStorage(), projectId });
    setRevision((count) => count + 1);
    setJustResetProject(true);
    window.setTimeout(() => setJustResetProject(false), 4000);
    if (result?.clearedEntries > 0) {
      showCelebrationToast(`Đã dọn ${result.clearedEntries} bản ghi chỉnh tay về Auto 100% · Bấm Lưu / Lưu tất cả ở góc trên để đồng bộ cloud`);
    } else {
      showCelebrationToast("Toàn bộ dự án vốn đã sạch Auto 100% — không cần lưu thêm!");
    }
  }

  const pillLabel = status.allAuto
    ? uiText("✦ Auto 100% · Chuẩn xác")
    : uiText("Auto {{1}}/{{2}} · {{3}} thủ công", status.autoCount, status.total, status.manualCount);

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
        className={`pf-auto-status-pill ${status.allAuto ? "is-all-auto" : "has-manual"}`}
        title={status.allAuto
          ? uiText("Căn này đã Auto 100% (Pin 3D, bản đồ lô, lộ giới & thông tin đều khớp chuẩn xác)")
          : uiText("Xem trạng thái đồng bộ Auto / Thủ công của căn này")}
      >
        <i className="pf-auto-status-dot" aria-hidden="true" />
        <span>{pillLabel}</span>
      </button>

      <section
        id={popoverId}
        popover="auto"
        onToggle={positionPopover}
        className="pf-auto-status-popover"
        aria-label={uiText("Trạng thái đồng bộ tự động")}
      >
        <header className="pf-auto-status-header">
          <div>
            <strong>{uiText("Đồng bộ tự động")}</strong>
            <span>{unit.unitCode}</span>
          </div>
          <em className={status.allAuto ? "is-auto" : "is-manual"}>
            {status.allAuto
              ? uiText("Auto 100% · {{1}}/{{2}}", status.autoCount, status.total)
              : uiText("{{1}} chỉnh tay", status.manualCount)}
          </em>
        </header>

        {status.allAuto && (
          <div className="pf-auto-celebration-card">
            <span className="pf-auto-celebration-icon" aria-hidden="true">✦</span>
            <div className="pf-auto-celebration-copy">
              <strong>{uiText("Chúc mừng! Căn này đã Auto 100%")}</strong>
              <span>{uiText("Pin 3D, bản đồ lô, lộ giới và toàn bộ {{1}}/{{2}} lớp đều khớp chuẩn xác — sẵn sàng xuất ảnh ngay.", status.autoCount, status.total)}</span>
            </div>
          </div>
        )}

        <ul className="pf-auto-status-list">
          {status.layers.map((layer) => (
            <li key={layer.id} className={`pf-auto-status-row is-${layer.mode}`}>
              <div className="pf-auto-status-row-meta">
                <strong>{uiText(layer.label)}</strong>
                <span>{layer.mode === "auto" ? uiText(layer.source) : uiText("Đã chỉnh tay")}</span>
              </div>
              <div className="pf-auto-status-row-actions">
                <span className={`pf-auto-chip is-${layer.mode}`}>
                  {layer.mode === "auto" ? uiText("Auto") : uiText("Thủ công")}
                </span>
                {layer.canReset && (
                  <button
                    type="button"
                    className="pf-auto-row-reset"
                    onClick={() => handleResetLayer(layer.id)}
                    title={uiText("Đặt lại mục này về Auto")}
                  >
                    ↩ {uiText("Auto")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>

        <footer className="pf-auto-status-footer">
          {status.resettableCount > 0 && (
            <button type="button" className="pf-auto-reset-all" onClick={handleResetAll}>
              {justResetAll ? uiText("✓ Đã đặt lại về Auto") : uiText("↩ Đặt lại tất cả về Auto")}
            </button>
          )}
          <button
            type="button"
            className="pf-auto-reset-all"
            onClick={handleResetWholeProject}
            title="Dọn sạch bản ghi chỉnh tay cũ của toàn bộ các căn về Auto (giữ nguyên giỏ hàng & chính sách; chỉ lưu lên cloud khi bạn bấm Lưu tất cả)"
          >
            {justResetProject ? "✓ Đã dọn toàn dự án về Auto · Hãy bấm Lưu tất cả" : "🧹 Dọn sạch toàn dự án về Auto"}
          </button>
          <p>
            {status.allAuto
              ? uiText("Toàn bộ mục đang đồng bộ tự động từ bảng hàng & Masterplan.")
              : uiText("Các mục Thủ công sẽ được giữ nguyên khi bạn cập nhật lại bảng hàng.")}
          </p>
        </footer>
      </section>
    </div>
  );
}
