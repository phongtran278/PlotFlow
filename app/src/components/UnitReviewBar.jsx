import { t as uiText } from "../i18n/language.js";
import { useEffect, useMemo, useRef, useState } from "react";
import "./UnitReviewBar.css";
import "./UnitReviewDrawer.css";

const STATUS_ORDER = ["all", "ready", "review", "not-found", "unindexed"];

function readUnitSnapshot() {
  return Array.from(document.querySelectorAll(".unit-selector .unit-select")).map((button) => {
    const code = button.querySelector(".unit-main strong")?.textContent?.trim() || "";
    const badge = button.querySelector(".floorplan-badge");
    const status = ["ready", "review", "not-found", "unindexed"].find((name) => badge?.classList.contains(name)) || "unindexed";
    const directSpans = Array.from(button.children).filter((node) => node.tagName === "SPAN");
    const price = directSpans.at(-1)?.textContent?.trim() || "—";
    return {
      code,
      price,
      status,
      badgeText: badge?.textContent?.trim() || "· Unindexed",
      selected: button.classList.contains("active"),
      disabled: button.disabled,
    };
  }).filter((item) => item.code);
}

function clickUnit(code) {
  const target = Array.from(document.querySelectorAll(".unit-selector .unit-select")).find(
    (button) => button.querySelector(".unit-main strong")?.textContent?.trim() === code
  );
  if (!target || target.disabled) return false;
  target.click();
  return true;
}

function statusLabel(status) {
  if (status === "all") return "Tất cả";
  if (status === "ready") return uiText("Đã định vị");
  if (status === "review") return uiText("Cần kiểm tra");
  if (status === "not-found") return uiText("Chưa tìm thấy");
  return uiText("Chưa dò");
}

export default function UnitReviewBar() {
  const [items, setItems] = useState([]);
  const [collapsed, setCollapsed] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const activeChipRef = useRef(null);
  const allDialogRef = useRef(null);

  useEffect(() => {
    let observer;
    let frame;

    const attach = () => {
      const selector = document.querySelector(".unit-selector");
      if (!selector) {
        frame = requestAnimationFrame(attach);
        return;
      }

      const sync = () => setItems(readUnitSnapshot());
      sync();
      observer = new MutationObserver(sync);
      observer.observe(selector, {
        attributes: true,
        attributeFilter: ["class", "disabled"],
        childList: true,
        characterData: true,
        subtree: true,
      });
    };

    attach();
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, []);

  const selectedIndex = Math.max(0, items.findIndex((item) => item.selected));
  const selectedItem = items[selectedIndex] || null;

  useEffect(() => {
    if (!collapsed) activeChipRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [selectedItem?.code, collapsed]);

  useEffect(() => {
    function keydown(event) {
      if (allDialogRef.current?.open || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      if (document.querySelector(".layout-studio-mode, .finetune-mode, .lot-editor-shell, .asset-picker-panel")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (!items.length) return;

      const nextIndex = event.key === "ArrowRight"
        ? Math.min(items.length - 1, selectedIndex + 1)
        : Math.max(0, selectedIndex - 1);
      if (nextIndex === selectedIndex) return;
      event.preventDefault();
      clickUnit(items[nextIndex].code);
    }

    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [items, selectedIndex]);

  const summary = useMemo(() => items.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, { ready: 0, review: 0, "not-found": 0, unindexed: 0 }), [items]);

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesFilter = filter === "all" || item.status === filter;
      const matchesQuery = !needle || item.code.toLowerCase().includes(needle);
      return matchesFilter && matchesQuery;
    });
  }, [filter, items, query]);

  function selectCode(code, closeAll = false) {
    if (clickUnit(code) && closeAll) allDialogRef.current?.close();
  }

  function move(offset) {
    const nextIndex = Math.max(0, Math.min(items.length - 1, selectedIndex + offset));
    if (nextIndex !== selectedIndex) selectCode(items[nextIndex].code);
  }

  if (!items.length) return null;

  return (
    <>
      <section className={`unit-review-shell ${collapsed ? "collapsed" : "expanded"}`} aria-label={uiText("Unit review navigation")}>
        <div className="unit-review-topline">
          <button type="button" className="unit-review-step" onClick={() => move(-1)} disabled={selectedIndex <= 0 || selectedItem?.disabled}>
            <span>←</span><strong>{uiText("Trước")}</strong>
          </button>

          <div className="unit-review-current">
            <span>{uiText("ĐANG XEM")}</span>
            <strong>{selectedItem?.code || "—"}</strong>
            <em>{selectedIndex + 1} / {items.length}</em>
          </div>

          <button type="button" className="unit-review-step next" onClick={() => move(1)} disabled={selectedIndex >= items.length - 1 || selectedItem?.disabled}>
            <strong>{uiText("Sau")}</strong><span>→</span>
          </button>

          <div className="unit-review-mini-summary" aria-label={uiText("Review status summary")}>
            <span className="ready">✓ {summary.ready}</span>
            <span className="review">△ {summary.review}</span>
            <span className="not-found">× {summary["not-found"]}</span>
          </div>

          <button type="button" className="unit-review-all" aria-haspopup="dialog" aria-label={uiText("Danh sách căn")} title={uiText("Danh sách căn")} onClick={() => allDialogRef.current?.showModal()}>
            <span aria-hidden="true">☷</span>
          </button>

          <button type="button" className="unit-review-collapse" onClick={() => setCollapsed((value) => !value)} aria-expanded={!collapsed} title={collapsed ? uiText("Hiện dải mã căn") : uiText("Ẩn dải mã căn")} aria-label={collapsed ? uiText("Hiện dải mã căn") : uiText("Ẩn dải mã căn")}>
            <span aria-hidden="true">{collapsed ? "⌃" : "⌄"}</span>
          </button>
        </div>

        {!collapsed && (
          <>
            <div className="unit-review-filmstrip">
              {items.map((item) => (
                <button
                  type="button"
                  key={item.code}
                  ref={item.selected ? activeChipRef : null}
                  className={`unit-review-chip ${item.status} ${item.selected ? "active" : ""}`}
                  onClick={() => selectCode(item.code)}
                  disabled={item.disabled}
                  title={`${item.code} · ${statusLabel(item.status)} · ${item.price}`}
                >
                  <i aria-hidden="true" />
                  <strong>{item.code}</strong>
                  <span>{item.status === "ready" ? "✓" : item.status === "review" ? "△" : item.status === "not-found" ? "×" : "·"}</span>
                </button>
              ))}
            </div>
            <div className="unit-review-hint"><kbd>←</kbd><kbd>→</kbd><span>{uiText("chuyển căn nhanh")}</span></div>
          </>
        )}
      </section>

      <dialog ref={allDialogRef} className="unit-review-dialog" aria-label={uiText("Danh sách căn")}>
          <section className="unit-review-modal">
            <header className="unit-review-modal-head">
              <h3>{uiText("Danh sách căn")}</h3>
              <button type="button" onClick={() => allDialogRef.current?.close()} aria-label={uiText("Đóng danh sách căn")}>×</button>
            </header>

            <div className="unit-review-toolbar">
              <label><span>⌕</span><input autoFocus aria-label={uiText("Tìm mã căn")} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={uiText("Tìm mã căn...")} /></label>
              <div className="unit-review-filters" aria-label={uiText("Trạng thái khớp bản đồ")}>
                {STATUS_ORDER.map((status) => {
                  const count = status === "all" ? items.length : summary[status] || 0;
                  return <button type="button" key={status} aria-pressed={filter === status} className={filter === status ? "active" : ""} onClick={() => setFilter(status)}>{statusLabel(status)} <em>{count}</em></button>;
                })}
              </div>
            </div>

            <div className="unit-review-grid">
              {visibleItems.map((item) => (
                <button type="button" key={item.code} className={`unit-review-card ${item.status} ${item.selected ? "active" : ""}`} onClick={() => selectCode(item.code, true)} disabled={item.disabled}>
                  <div><i /><strong>{item.code}</strong></div>
                  <span>{item.price}</span>
                  <em>{item.badgeText}</em>
                </button>
              ))}
              {!visibleItems.length && <div className="unit-review-empty">{uiText("Không có căn phù hợp bộ lọc.")}</div>}
            </div>

          </section>
      </dialog>
    </>
  );
}
