import { useState } from "react";
import { PFButton, PFSelect } from "./PlotFlowControls.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import tokensCss from "../styles/plotflow-tokens.css?raw";
import { readWorkspaceGridContract } from "./workspaceGridContract.mjs";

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

const grid = readWorkspaceGridContract(tokensCss);
const viewports = [
  { id: "desktop", label: "Desktop", ...grid.desktop, width: "≥ 1200 px",
    order: ["list", "canvas", "inspector"], spans: { list: grid.desktop.rail, canvas: grid.desktop.poster, inspector: grid.desktop.rail } },
  { id: "tablet", label: "Tablet", ...grid.tablet, width: "861–1199 px",
    order: ["list", "stage"], spans: { list: grid.tablet.rail, stage: grid.tablet.stage } },
  { id: "mobile", label: "Mobile", ...grid.mobile, width: "≤ 860 px",
    order: ["list", "stage"], spans: { list: grid.mobile.columns, stage: grid.mobile.columns } },
];

export function GridSpecimen({ vi }) {
  const [device, setDevice] = useState("desktop");
  const spec = viewports.find(viewport => viewport.id === device);
  const labels = vi
    ? { toolbar: "Thanh công cụ", canvas: "Mặt bằng", list: "Danh sách căn", inspector: "Thuộc tính", stage: "Vùng thiết kế và thuộc tính" }
    : { toolbar: "Toolbar", canvas: "Canvas", list: "Unit list", inspector: "Inspector", stage: "Design stage and inspector" };
  const unit = vi ? "cột" : "columns";
  return <div className="pf-docs-specimen" id="layout-grid">
    <div className="pf-docs-demo-top">
      <div><strong>{vi ? "Lưới cột workspace" : "Workspace column grid"}</strong>
        <p>{vi ? "Thông số lưới dùng chung và cách chia vùng Detail." : "Shared grid tokens and logical Detail area spans."}</p></div>
      <div className="pf-docs-demo-actions" role="group" aria-label={vi ? "Khổ màn hình" : "Viewport size"}>
        {viewports.map(viewport => <PFButton key={viewport.id} variant={device === viewport.id ? "selected" : "quiet"}
          aria-pressed={device === viewport.id} onClick={() => setDevice(viewport.id)}>{viewport.label}</PFButton>)}
      </div>
    </div>
    <div className="pf-docs-grid-stats">
      <span><strong>{spec.columns}</strong> {unit}</span>
      <span>{vi ? "Khoảng giữa cột" : "Gutter"} <strong>{spec.gutter} px</strong></span>
      <span>{vi ? "Lề chuẩn" : "Standard side margin"} <strong>{spec.margin} px</strong></span>
      <span>{vi ? "Khổ màn hình" : "Viewport"} <strong>{spec.width}</strong></span>
    </div>
    <div className="pf-docs-layout-grid-demo" style={{ "--spec-columns": spec.columns, "--spec-gap": spec.gutter + "px", "--spec-margin": spec.margin + "px" }}>
      {Array.from({ length: spec.columns }, (_, index) => <span className="pf-docs-grid-number" key={index}>{index + 1}</span>)}
      {["toolbar", ...spec.order].map(area => {
        const span = spec.spans[area] ?? spec.columns;
        return <div key={area} data-area={area} style={{ gridColumn: "span " + span }}><strong>{labels[area]}</strong><span>{span}/{spec.columns} {unit}</span></div>;
      })}
    </div>
    <p className="pf-docs-specimen-note">{vi ? "Minh họa cách chia vùng Detail, không phải phép đo vị trí thực tế. Khoảng cách và lề chuẩn lấy từ Design Tokens. Overview hiện có ngưỡng nhỏ riêng 760 px; lề Detail trên màn hình hẹp còn cần đồng bộ." : "Illustrates logical Detail spans, not measured pixel positions. Gutter and standard margins use Design Tokens. Overview currently has a separate 760 px narrow breakpoint; narrow Detail margins still need alignment."} <a className="pf-docs-reference" href="https://m2.material.io/design/layout/responsive-layout-grid.html" target="_blank" rel="noreferrer">Material · Responsive grid ↗</a></p>
  </div>;
}
