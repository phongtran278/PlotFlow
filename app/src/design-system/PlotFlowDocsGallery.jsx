import { useEffect, useRef, useState } from "react";
import { PFButton } from "./PlotFlowControls.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import { DocsReference } from "./PlotFlowDocsSections.jsx";
import { GlassButtonSpecimen } from "./PlotFlowControlSpecimens.jsx";

function GalleryHeading({ id, title, children }) {
  return <header className="pf-docs-gallery-heading">
    <h2 id={id}>{title}</h2>
    <p>{children}</p>
  </header>;
}

export function ButtonGallery({ vi }) {
  const word = (vn, en) => vi ? vn : en;
  const [saveState, setSaveState] = useState("idle");
  const timer = useRef();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function save() {
    setSaveState("saving");
    timer.current = window.setTimeout(() => setSaveState("saved"), 450);
  }

  const buttons = [
    ["primary", word("Chính", "Primary"), word("Lưu", "Save"), word("Hành động chính trong nhóm", "Main action in a group")],
    ["secondary", word("Phụ", "Secondary"), word("Xem trước", "Preview"), word("Hành động bổ trợ", "Supporting action")],
    ["quiet", word("Nhẹ", "Quiet"), word("Hủy", "Cancel"), word("Tác vụ ít ưu tiên", "Lower-priority action")],
    ["danger", word("Xóa", "Destructive"), word("Xóa bản nháp", "Delete draft"), word("Tác vụ có thể mất dữ liệu", "An action that removes data")],
  ];
  return <section className="pf-ds-section pf-docs-gallery" id="buttons" aria-labelledby="buttons-title">
    <GalleryHeading id="buttons-title" title="Button">{word(
      "Các vai trò trong cùng một bộ nút. Rê chuột, nhấn hoặc dùng Tab để xem phản hồi.",
      "Button roles from the shared control. Hover, press, or use Tab to inspect feedback."
    )}</GalleryHeading>
    <GlassButtonSpecimen vi={vi} />
    <div className="pf-docs-button-grid">
      {buttons.map(([variant, title, caption, hint]) => <article key={variant}>
        <div className="pf-docs-sample-pad"><PFButton variant={variant}>{caption}</PFButton></div>
        <strong>{title}</strong><p>{hint}</p>
      </article>)}
    </div>
    <div className="pf-docs-button-state">
      <div>
        <strong>{word("Trạng thái thao tác", "Action states")}</strong>
        <p>{word("Thử vòng đời của nút Lưu với dữ liệu minh họa.", "Try the save button with sample data.")}</p>
      </div>
      <div className="pf-docs-button-state-controls">
        <PFButton disabled>{word("Vô hiệu", "Disabled")}</PFButton>
        <PFButton variant={saveState === "saved" ? "quiet" : "primary"}
          aria-disabled={saveState === "saving"}
          icon={saveState === "saving" ? <i className="pf-docs-spinner" /> : saveState === "saved" ? <DocsIcon name="check" /> : null}
          onClick={() => {
            if (saveState === "idle") save();
            if (saveState === "saved") setSaveState("idle");
          }}>
          {saveState === "saving" ? word("Đang lưu", "Saving") : saveState === "saved" ? word("Đã lưu · Thử lại", "Saved · Reset") : word("Thử lưu", "Try saving")}
        </PFButton>
        <span className="pf-docs-sr-only" role="status">{saveState === "saved" ? word("Đã lưu mẫu", "Sample saved") : saveState === "saving" ? word("Đang lưu mẫu", "Saving sample") : ""}</span>
      </div>
    </div>
    <p className="pf-docs-source-note"><DocsReference name="buttons" /></p>
  </section>;
}

export function IconGallery({ vi }) {
  const groups = [
    ["Mặt bằng", "Canvas", [
      ["select", "Chọn", "Select"], ["move", "Di chuyển", "Pan"],
      ["zoomIn", "Phóng to", "Zoom in"], ["zoomOut", "Thu nhỏ", "Zoom out"],
      ["fit", "Vừa khung", "Fit to view"], ["guides", "Đường gióng", "Guides"],
    ]],
    ["Tổng quan", "Overview", [
      ["findUnit", "Tìm mã căn", "Find unit"], ["filter", "Lọc nhóm bàn giao", "Filter handover group"],
      ["layout", "Bố cục thẻ", "Card layout"], ["audit", "Kiểm tra đối tượng", "Object audit"],
      ["undo", "Hoàn tác", "Undo"], ["redo", "Làm lại", "Redo"],
    ]],
    ["Chi tiết & xuất file", "Detail & export", [
      ["inspector", "Bảng thuộc tính", "Inspector"], ["save", "Lưu", "Save"],
      ["refresh", "Cập nhật từ Sheet", "Refresh from Sheets"],
      ["pdf", "Xuất PDF", "Export PDF"], ["image", "Xuất PNG", "Export PNG"], ["export", "Tải xuống", "Download"],
    ]],
  ];
  return <section className="pf-ds-section pf-docs-gallery" id="icons" aria-labelledby="icons-title">
    <GalleryHeading id="icons-title" title="Icon">{vi
      ? "Bảng đề xuất Material Symbols Rounded theo các nhóm công cụ của PlotFlow. Nút chỉ có icon đi kèm tên thao tác."
      : "Proposed Material Symbols Rounded mapping for PlotFlow tools. Icon-only actions have an accessible name."}</GalleryHeading>
    {groups.map(([vnTitle, enTitle, items]) => <div className="pf-docs-icon-group" key={enTitle}>
      <h3>{vi ? vnTitle : enTitle}</h3>
      <ul className="pf-docs-icon-grid">
        {items.map(([name, vn, en]) => <li key={name}><span><DocsIcon name={name} /></span><strong>{vi ? vn : en}</strong></li>)}
      </ul>
    </div>)}
    <p className="pf-docs-source-note"><DocsReference name="symbols" /></p>
  </section>;
}

export function MotionGallery({ vi }) {
  const [detail, setDetail] = useState(false);
  const [inspector, setInspector] = useState(false);
  return <section className="pf-ds-section pf-docs-gallery" id="motion" aria-labelledby="motion-title">
    <GalleryHeading id="motion-title" title="Motion">{vi
      ? "Thử chuyển từ Tổng quan sang Chi tiết và mở bảng thuộc tính. Chuyển động giúp bạn theo dõi cùng một căn qua hai chế độ xem."
      : "Switch from Overview to Detail and open the inspector. Motion keeps the same unit recognizable across both views."}</GalleryHeading>
    <div className="pf-docs-motion-demo">
      <div className="pf-docs-demo-top">
        <div className="pf-docs-demo-actions">
          <PFButton variant={!detail ? "selected" : "quiet"} aria-pressed={!detail} onClick={() => setDetail(false)}>{vi ? "Tổng quan" : "Overview"}</PFButton>
          <PFButton variant={detail ? "selected" : "quiet"} aria-pressed={detail} onClick={() => setDetail(true)}>{vi ? "Chi tiết" : "Detail"}</PFButton>
        </div>
        <PFButton icon={<DocsIcon name="inspector" />} aria-expanded={inspector} aria-controls="motion-inspector" onClick={() => setInspector(!inspector)}>{vi ? "Thuộc tính" : "Inspector"}</PFButton>
      </div>
      <div className="pf-docs-motion-stage" data-detail={detail} data-inspector={inspector}>
        <div className="pf-docs-motion-map">
          {Array.from({ length: 15 }, (_, i) => <span key={i} className={i === 7 ? "is-unit" : undefined} aria-hidden={i === 7 ? undefined : true}>{i === 7 ? "TL11-07" : ""}</span>)}
        </div>
        <aside id="motion-inspector" className="pf-docs-motion-inspector" aria-hidden={!inspector}>
          <strong>TL11-07</strong>
          <dl>
            <div><dt>{vi ? "Lộ giới" : "Road width"}</dt><dd>16 m</dd></div>
            <div><dt>{vi ? "Số tầng" : "Floors"}</dt><dd>3</dd></div>
            <div><dt>{vi ? "Mẫu nhà" : "House type"}</dt><dd>A1</dd></div>
          </dl>
        </aside>
      </div>
    </div>
    <p className="pf-docs-source-note">{vi
      ? "Chuyển chế độ 260 ms. Bảng thuộc tính 220 ms. Mẫu tôn trọng cài đặt giảm chuyển động của thiết bị."
      : "View change 260 ms. Inspector 220 ms. The example respects the device’s reduced-motion setting."} <DocsReference name="motion" /></p>
  </section>;
}
