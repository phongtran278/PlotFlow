import { useState } from "react";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import { PFButton, PFSelect, PFToolbar, PFToolbarGroup } from "./PlotFlowControls.jsx";

export const references = {
  symbols: ["Google · Material Symbols", "https://developers.google.com/fonts/docs/material_symbols"],
  typography: ["Apple HIG · Typography", "https://developer.apple.com/design/human-interface-guidelines/typography"],
  layout: ["Apple HIG · Layout", "https://developer.apple.com/design/human-interface-guidelines/layout"],
  materials: ["Apple HIG · Materials", "https://developer.apple.com/design/human-interface-guidelines/materials"],
  toolbars: ["Apple HIG · Toolbars", "https://developer.apple.com/design/human-interface-guidelines/toolbars"],
  buttons: ["Apple HIG · Buttons", "https://developer.apple.com/design/human-interface-guidelines/buttons"],
  motion: ["Apple HIG · Motion", "https://developer.apple.com/design/human-interface-guidelines/motion"],
  patterns: ["W3C · ARIA Authoring Practices", "https://www.w3.org/WAI/ARIA/apg/patterns/"],
};

export function DocsReference({ name }) {
  const [label, href] = references[name];
  return <a className="pf-docs-reference" href={href} target="_blank" rel="noreferrer">{label} ↗</a>;
}

export function TypographySpecimen({ vi }) {
  const rows = [
    ["UI", "var(--pf-font-ui)", vi ? "Nhãn, thông số, điều khiển" : "Labels, values, controls"],
    ["IBM Plex Sans", "var(--pf-font-sans)", vi ? "Chữ thương hiệu" : "Brand type"],
    ["IBM Plex Serif", "var(--pf-font-serif)", vi ? "Biên tập, chữ nhấn" : "Editorial emphasis"],
  ];
  return <div className="pf-docs-type-specimen">
    {rows.map(([name, font, role]) => <div key={name}>
      <div><strong>{name === "UI" ? (vi ? "Font hệ thống" : "System font") : name}</strong><small>{role}</small></div>
      <span style={{ fontFamily: font }}>{vi ? "Chi tiết căn" : "Unit detail"} · TL11-07 · {vi ? "8,450 tỷ" : "8.450 bn"}</span>
    </div>)}
  </div>;
}

export function UnitDetailExample({ vi }) {
  const label = (vn, en) => vi ? vn : en;
  const [zoom, setZoom] = useState(100);
  const [saved, setSaved] = useState(false);
  return <section className="pf-ds-section" id="unit-detail">
    <header className="pf-ds-section-head"><h2>{label("Mẫu Chi tiết căn", "Unit detail example")}</h2></header>
    <p className="pf-docs-description">{label(
      "Dữ liệu minh họa để thử cách toolbar, bề mặt và trạng thái lưu phối hợp trong một màn hình.",
      "Sample data for trying the toolbar, surfaces, and save states together."
    )}</p>
    <div className="pf-docs-unit">
      <div className="pf-docs-plan">
        <div className="pf-docs-lots" aria-hidden="true" style={{ scale: zoom / 100 }}>
          {Array.from({ length: 24 }, (_, index) => <i key={index} className={index === 9 ? "is-selected" : undefined}>{index === 9 ? "TL11-07" : ""}</i>)}
        </div>
        <PFToolbar className="pf-docs-plan-toolbar" leading={
          <PFToolbarGroup label={label("Thu phóng", "Zoom")}>
            <PFButton icon={<DocsIcon name="zoomOut" />} iconOnly aria-label={label("Thu nhỏ", "Zoom out")} disabled={zoom === 80} onClick={() => setZoom(zoom - 20)} />
            <span className="pf-docs-zoom">{zoom}%</span>
            <PFButton icon={<DocsIcon name="zoomIn" />} iconOnly aria-label={label("Phóng to", "Zoom in")} disabled={zoom === 140} onClick={() => setZoom(zoom + 20)} />
          </PFToolbarGroup>
        } />
      </div>
      <form className="pf-docs-unit-form" onChange={() => setSaved(false)} onSubmit={event => {
        event.preventDefault();
        setSaved(true);
      }}>
        <header><strong>TL11-07</strong><span>{label("Căn minh họa", "Sample unit")}</span></header>
        <PFSelect label={label("Lộ giới", "Road width")}><option>12 m</option><option>16 m</option></PFSelect>
        <PFSelect label={label("Số tầng", "Floors")}><option>3</option><option>4</option></PFSelect>
        <PFSelect label={label("Mẫu nhà", "House type")}><option>A1</option><option>A2</option></PFSelect>
        <div className="pf-docs-form-actions">
          <PFButton variant="primary" type="submit" disabled={saved}>{label("Lưu mẫu", "Save sample")}</PFButton>
          <span role="status">{saved ? label("Đã lưu trong bản thử", "Saved in preview") : ""}</span>
        </div>
      </form>
    </div>
    <p className="pf-docs-source-note">{label(
      "Quyết định của PlotFlow là dùng kính nhẹ cho toolbar nổi và nền đặc cho form thông số.",
      "PlotFlow uses a light glass effect for the floating toolbar and a solid surface for the fields."
    )} <DocsReference name="materials" /></p>
  </section>;
}

export function Bibliography({ vi }) {
  const entries = [
    ["typography", vi ? "Vai trò chữ, font hệ thống và khả năng đọc." : "Type roles, system fonts, and legibility."],
    ["layout", vi ? "Phân nhóm và bố cục. Thang khoảng cách cụ thể do PlotFlow quy định." : "Grouping and layout. PlotFlow defines its own spacing scale."],
    ["materials", vi ? "Phân lớp công cụ và nội dung bằng độ trong, độ tương phản và chiều sâu." : "Separate controls and content using translucency, contrast, and depth."],
    ["toolbars", vi ? "Gom nhóm thao tác liên quan và ưu tiên công cụ hay dùng." : "Group related actions and prioritize frequently used tools."],
    ["buttons", vi ? "Vai trò, nhãn và thứ bậc của nút." : "Button roles, labels, and hierarchy."],
    ["motion", vi ? "Chuyển động có mục đích và hỗ trợ giảm chuyển động." : "Purposeful motion and support for reduced motion."],
    ["symbols", vi ? "Bộ icon Rounded cho mục lục và công cụ." : "Rounded icons for documentation navigation and tools."],
    ["patterns", vi ? "Vai trò, trạng thái và thao tác bàn phím cho component web." : "Roles, states, and keyboard interactions for web components."],
  ];
  return <section className="pf-ds-section" id="references">
    <header className="pf-ds-section-head"><h2>{vi ? "Tài liệu tham khảo" : "References"}</h2></header>
    <ul className="pf-docs-bibliography">
      {entries.map(([name, note]) => <li key={name}><DocsReference name={name} /><p>{note}</p></li>)}
    </ul>
  </section>;
}
