import { useEffect, useRef, useState } from "react";
import { PFButton } from "./PlotFlowControls.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import { DocsReference } from "./PlotFlowDocsSections.jsx";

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
  const items = [
    ["select", "Chọn", "Select"],
    ["move", "Di chuyển", "Pan"],
    ["zoomIn", "Phóng to", "Zoom in"],
    ["zoomOut", "Thu nhỏ", "Zoom out"],
    ["fit", "Vừa khung", "Fit to view"],
    ["inspector", "Bảng thuộc tính", "Inspector"],
    ["export", "Xuất", "Export"],
    ["check", "Hoàn tất", "Complete"],
  ];
  return <section className="pf-ds-section pf-docs-gallery" id="icons" aria-labelledby="icons-title">
    <GalleryHeading id="icons-title" title="Icon">{vi
      ? "Material Symbols Rounded dùng chung cho mục lục và công cụ. Nút chỉ có icon đi kèm tên thao tác."
      : "Material Symbols Rounded is shared across documentation navigation and tools. Icon-only actions have an accessible name."}</GalleryHeading>
    <ul className="pf-docs-icon-grid">
      {items.map(([name, vn, en]) => <li key={name}><span><DocsIcon name={name} /></span><strong>{vi ? vn : en}</strong></li>)}
    </ul>
    <p className="pf-docs-source-note"><DocsReference name="symbols" /></p>
  </section>;
}

export function LayoutGallery({ vi }) {
  const [compact, setCompact] = useState(false);
  return <div className="pf-docs-gallery pf-docs-layout-sample">
    <div className="pf-docs-demo-top">
      <div><strong>{vi ? "Bố cục workspace" : "Workspace layout"}</strong>
        <p>{vi ? "So sánh vị trí các vùng ở hai chiều rộng." : "Compare how the regions fit at two widths."}</p></div>
      <div className="pf-docs-demo-actions">
        <PFButton aria-pressed={!compact} variant={!compact ? "selected" : "quiet"} onClick={() => setCompact(false)}>{vi ? "Rộng" : "Wide"}</PFButton>
        <PFButton aria-pressed={compact} variant={compact ? "selected" : "quiet"} onClick={() => setCompact(true)}>{vi ? "Gọn" : "Compact"}</PFButton>
      </div>
    </div>
    <div className="pf-docs-layout-wireframe" data-compact={compact}>
      <div className="pf-docs-wire-toolbar">{vi ? "Điều hướng và công cụ" : "Navigation and tools"}</div>
      <div className="pf-docs-wire-projects">{vi ? "Danh sách căn" : "Unit list"}</div>
      <div className="pf-docs-wire-canvas">{vi ? "Mặt bằng" : "Canvas"}</div>
      <div className="pf-docs-wire-inspector">{vi ? "Thuộc tính căn" : "Unit properties"}</div>
    </div>
  </div>;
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
