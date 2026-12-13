import { useState } from "react";
import { PFButton, PFSelect } from "./PlotFlowControls.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";

export function DropdownSpecimen({ vi }) {
  const [previewMotion, setPreviewMotion] = useState(false);
  const [group, setGroup] = useState("all");
  const [house, setHouse] = useState("A1");
  return <div className="pf-docs-specimen" id="dropdowns" data-preview-motion={previewMotion}>
    <div className="pf-docs-demo-top">
      <div><strong>{vi ? "Dropdown mở và đóng" : "Dropdown entrance and exit"}</strong>
        <p>{vi ? "Menu trượt 6 px, hiện dần trong 180 ms. Mũi tên xoay theo trạng thái." : "The menu moves 6 px and fades in over 180 ms. The arrow follows its state."}</p></div>
      <PFButton aria-pressed={previewMotion} variant={previewMotion ? "selected" : "quiet"} onClick={() => setPreviewMotion(!previewMotion)}>
        {vi ? "Xem motion khi thiết bị giảm chuyển động" : "Preview motion even with reduced motion"}
      </PFButton>
    </div>
    <div className="pf-docs-dropdowns">
      <PFSelect className="pf-animated-select" label={vi ? "Nhóm bàn giao" : "Handover group"} value={group} onChange={e => setGroup(e.target.value)}>
        <option value="all">{vi ? "Tất cả" : "All units"}</option>
        <option value="finished">{vi ? "Hoàn thiện" : "Finished"}</option>
        <option value="shell">{vi ? "Xây thô" : "Shell"}</option>
      </PFSelect>
      <PFSelect className="pf-animated-select" label={vi ? "Mẫu nhà" : "House type"} value={house} onChange={e => setHouse(e.target.value)}>
        <option>A1</option><option>A2</option><option>B1</option>
      </PFSelect>
    </div>
    <p className="pf-docs-specimen-note">{vi ? "Dùng phím mũi tên để chọn, Enter để xác nhận và Esc để đóng. Trình duyệt chưa hỗ trợ hiệu ứng sẽ dùng menu mặc định." : "Use arrow keys to choose, Enter to confirm and Esc to close. Browsers without picker customization use the native menu."}</p>
    <p className="pf-docs-specimen-note"><a className="pf-docs-reference" href="https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Customizable_select" target="_blank" rel="noreferrer">MDN · Customizable select ↗</a></p>
  </div>;
}

export function GlassButtonSpecimen({ vi }) {
  const [active, setActive] = useState(false);
  const title = vi ? "Đánh dấu căn" : "Mark unit";
  return <div className="pf-docs-specimen pf-docs-glass-demo">
    <div className="pf-docs-demo-top">
      <div><strong>{vi ? "Cùng một nút, hai chất liệu" : "One button, two materials"}</strong>
        <p>{vi ? "Bấm một trong hai nút để xem trạng thái chọn thay đổi cùng lúc." : "Press either button to see the selected state update in both."}</p></div>
    </div>
    <div className="pf-docs-glass-surfaces">
      <div><span>{vi ? "Nút nền đặc" : "Solid button"}</span>
        <PFButton aria-pressed={active} icon={<DocsIcon name={active ? "check" : "detail"} />} onClick={() => setActive(!active)}>{title}</PFButton></div>
      <div><span>Liquid Glass</span>
        <PFButton className="pf-docs-glass-button pf-glass-control" aria-pressed={active} icon={<DocsIcon name={active ? "check" : "detail"} />} onClick={() => setActive(!active)}>{title}</PFButton></div>
    </div>
    <p className="pf-docs-specimen-note">{vi ? "Mẫu kính dành cho nút nổi trên mặt bằng. Nút Lưu trong form dùng nền đặc để giữ thứ bậc rõ." : "The glass style is for controls floating over the plan. The form’s Save button uses a solid fill for clear hierarchy."}</p>
  </div>;
}

const viewports = [
  { id: "desktop", label: "Desktop", columns: 12, width: "≥ 1200 px", gutter: 24, margin: 32, order: ["list", "canvas", "inspector"], spans: { list: 3, canvas: 6, inspector: 3 } },
  { id: "tablet", label: "Tablet", columns: 8, width: "768–1199 px", gutter: 16, margin: 24, order: ["canvas", "list", "inspector"], spans: { list: 4, canvas: 8, inspector: 4 } },
  { id: "mobile", label: "Mobile", columns: 4, width: "< 768 px", gutter: 12, margin: 16, order: ["canvas", "list", "inspector"], spans: { list: 4, canvas: 4, inspector: 4 } },
];

export function GridSpecimen({ vi }) {
  const [device, setDevice] = useState("desktop");
  const spec = viewports.find(viewport => viewport.id === device);
  const labels = vi
    ? { toolbar: "Thanh công cụ", canvas: "Mặt bằng", list: "Danh sách căn", inspector: "Thuộc tính" }
    : { toolbar: "Toolbar", canvas: "Canvas", list: "Unit list", inspector: "Inspector" };
  const unit = vi ? "cột" : "columns";
  return <div className="pf-docs-specimen" id="layout-grid">
    <div className="pf-docs-demo-top">
      <div><strong>{vi ? "Lưới cột workspace" : "Workspace column grid"}</strong>
        <p>{vi ? "Các thông số đề xuất để duyệt trong catalog." : "Proposed dimensions for review in the catalog."}</p></div>
      <div className="pf-docs-demo-actions" role="group" aria-label={vi ? "Khổ màn hình" : "Viewport size"}>
        {viewports.map(viewport => <PFButton key={viewport.id} variant={device === viewport.id ? "selected" : "quiet"}
          aria-pressed={device === viewport.id} onClick={() => setDevice(viewport.id)}>{viewport.label}</PFButton>)}
      </div>
    </div>
    <div className="pf-docs-grid-stats">
      <span><strong>{spec.columns}</strong> {unit}</span>
      <span>{vi ? "Khoảng giữa cột" : "Gutter"} <strong>{spec.gutter} px</strong></span>
      <span>{vi ? "Lề hai bên" : "Side margin"} <strong>{spec.margin} px</strong></span>
      <span>{vi ? "Khổ màn hình" : "Viewport"} <strong>{spec.width}</strong></span>
    </div>
    <div className="pf-docs-layout-grid-demo" style={{ "--spec-columns": spec.columns, "--spec-gap": spec.gutter + "px", "--spec-margin": spec.margin + "px" }}>
      {Array.from({ length: spec.columns }, (_, index) => <span className="pf-docs-grid-number" key={index}>{index + 1}</span>)}
      {["toolbar", ...spec.order].map(area => {
        const span = spec.spans[area] ?? spec.columns;
        return <div key={area} data-area={area} style={{ gridColumn: "span " + span }}><strong>{labels[area]}</strong><span>{span}/{spec.columns} {unit}</span></div>;
      })}
    </div>
    <p className="pf-docs-specimen-note">{vi ? "Minh họa theo tỷ lệ. Thang 12/8/4 tham khảo Material. Lề, khoảng giữa cột và cách chia vùng là đề xuất riêng của PlotFlow." : "Diagram shown to scale within the preview. Material informs the 12/8/4 grid. Margins, gutters and spans are PlotFlow proposals."} <a className="pf-docs-reference" href="https://m2.material.io/design/layout/responsive-layout-grid.html" target="_blank" rel="noreferrer">Material · Responsive grid ↗</a></p>
  </div>;
}
