import { useState, useSyncExternalStore } from "react";
import { PFButton, PFSelect } from "./PlotFlowControls.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import { DocsReference } from "./PlotFlowDocsSections.jsx";

const layers = [
  ["all", "Tất cả", "All units"],
  ["finished", "Hoàn thiện", "Finished"],
  ["shell", "Xây thô", "Shell"],
];

const solidPreference = "(prefers-reduced-transparency: reduce), (prefers-contrast: more)";

function subscribeToSolidPreference(listener) {
  const query = window.matchMedia(solidPreference);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function prefersSolidSurface() {
  return window.matchMedia(solidPreference).matches;
}

export default function PlotFlowComponentLab({ vi }) {
  const text = (vn, en) => vi ? vn : en;
  const [isDetail, setDetail] = useState(false);
  const [proposal, setProposal] = useState(true);
  const [surfaceOverride, setSurfaceOverride] = useState(null);
  const solidByDefault = useSyncExternalStore(subscribeToSolidPreference, prefersSolidSurface, () => false);
  const glass = surfaceOverride ?? !solidByDefault;
  const [zoom, setZoom] = useState(100);
  const [layer, setLayer] = useState("all");
  const [detailFields, setDetailFields] = useState({ width: "12 m", floors: "3", house: "A1" });
  const fields = [
    ["width", text("Lộ giới", "Road width"), ["12 m", "16 m"]],
    ["floors", text("Số tầng", "Floors"), ["3", "4"]],
    ["house", text("Mẫu nhà", "House type"), ["A1", "A2"]],
  ];

  const selectClass = proposal ? "pf-docs-animated-select" : undefined;
  const viewPicker = <div className="pf-lab-switch" role="group" aria-label={text("Chế độ xem", "Workspace view")}>
    <PFButton variant="quiet" icon={proposal ? <DocsIcon name="overview" /> : undefined} aria-pressed={!isDetail} onClick={() => setDetail(false)}>{text("Tổng quan", "Overview")}</PFButton>
    <PFButton variant="quiet" icon={proposal ? <DocsIcon name="detail" /> : undefined} aria-pressed={isDetail} onClick={() => setDetail(true)}>{text("Chi tiết", "Detail")}</PFButton>
  </div>;

  return <div className="pf-lab" id="liquid-glass">
    <div className="pf-lab-heading">
      <div>
        <h3>{text("So sánh trên cùng mặt bằng", "Compare on the same plan")}</h3>
        <p>{text("Đổi phiên bản để so bố cục. Chế độ xem, bộ lọc và mức zoom được giữ lại.", "Switch versions to compare the layout. View, filter, and zoom carry over.")}</p>
      </div>
      <div className="pf-lab-switch pf-lab-compare" role="group" aria-label={text("Phiên bản giao diện", "Design version")}>
        <PFButton variant="quiet" aria-pressed={!proposal} onClick={() => setProposal(false)}>{text("Bản trước", "Previous")}</PFButton>
        <PFButton variant="quiet" aria-pressed={proposal} onClick={() => setProposal(true)}>{text("Bản đề xuất", "Proposed")}</PFButton>
      </div>
    </div>
    <div className="pf-lab-workspace" data-version={proposal ? "proposed" : "previous"}>
      {proposal && <div className="pf-lab-workspace-bar">
        <strong><DocsIcon name="layout" />{text("Không gian làm việc", "Workspace")}</strong>
        {viewPicker}
      </div>}
      <div className="pf-lab-canvas" data-detail={isDetail} data-layer={isDetail ? "all" : layer} data-glass={glass}>
        {proposal && <span className="pf-lab-plan-label"><DocsIcon name="layout" />{text("Mặt bằng minh họa", "Sample masterplan")}</span>}
        <div className="pf-lab-plan" aria-hidden="true" style={{ "--pf-lab-zoom": zoom / 100 }}>
          {[0, 1, 2, 3].map(block => <div key={block} className="pf-lab-block">
            {Array.from({ length: 18 }, (_, index) => {
              const selected = block === 0 && index === 10;
              return <span key={index} data-type={(index + block) % 3 === 0 ? "shell" : "finished"} data-current={selected}>{selected ? "TL11-07" : ""}</span>;
            })}
          </div>)}
        </div>
        <div className="pf-lab-dock" aria-label={text("Công cụ mặt bằng", "Masterplan tools")} role="group">
          <PFButton variant="quiet" iconOnly icon={<DocsIcon name="zoomOut" />} aria-label={text("Thu nhỏ mặt bằng", "Zoom out of plan")} disabled={zoom <= 80} onClick={() => setZoom(zoom - 20)} />
          <span className="pf-lab-zoom" aria-live="polite">{zoom}%</span>
          <PFButton variant="quiet" iconOnly icon={<DocsIcon name="zoomIn" />} aria-label={text("Phóng to mặt bằng", "Zoom into plan")} disabled={zoom >= 140} onClick={() => setZoom(zoom + 20)} />
          <PFButton variant="quiet" iconOnly icon={<DocsIcon name="fit" />} aria-label={text("Đặt lại thu phóng", "Reset zoom")} onClick={() => setZoom(100)} />
        </div>
      </div>
      <div className="pf-lab-inspector">
        {proposal
          ? <div className="pf-lab-inspector-title"><DocsIcon name="inspector" /><span>{text("Bảng thuộc tính", "Inspector")}</span></div>
          : viewPicker}
        <div className="pf-lab-fields">
          {isDetail ? <>
            <strong>TL11-07</strong>
            {fields.map(([id, label, options]) => <PFSelect key={id} className={selectClass} label={label} value={detailFields[id]}
              onChange={event => setDetailFields({ ...detailFields, [id]: event.target.value })}>
              {options.map(option => <option key={option}>{option}</option>)}
            </PFSelect>)}
          </> : <>
            <strong>{text("Hiển thị mặt bằng", "Masterplan display")}</strong>
            <PFSelect className={selectClass} label={text("Nhóm bàn giao", "Handover group")} value={layer} onChange={event => setLayer(event.target.value)}>
              {layers.map(([id, vn, en]) => <option key={id} value={id}>{text(vn, en)}</option>)}
            </PFSelect>
          </>}
        </div>
      </div>
    </div>
    <div className="pf-lab-material-row">
      <p className="pf-docs-source-note">{text("Bề mặt thanh công cụ", "Toolbar material")} · <DocsReference name="materials" /></p>
      <div className="pf-lab-switch" role="group" aria-label={text("Bề mặt thanh công cụ", "Toolbar material")}>
        <PFButton variant="quiet" aria-pressed={glass} onClick={() => setSurfaceOverride(true)}>Liquid Glass</PFButton>
        <PFButton variant="quiet" aria-pressed={!glass} onClick={() => setSurfaceOverride(false)}>{text("Nền đặc", "Solid")}</PFButton>
      </div>
    </div>
    {solidByDefault && <p className="pf-docs-source-note">{text(
      "Thiết bị đang ưu tiên nền đặc. Chọn Liquid Glass để xem hiệu ứng trong bản mẫu.",
      "Your device prefers a solid surface. Choose Liquid Glass to preview the effect here."
    )}</p>}
  </div>;
}
