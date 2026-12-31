import { t as uiText } from "../i18n/language.js";
import { useEffect, useState } from "react";
import LanguageSwitch, { useLanguage } from "../i18n/LanguageSwitch.jsx";
import { Bibliography, DocsReference, TypographySpecimen, UnitDetailExample } from "./PlotFlowDocsSections.jsx";
import { PFButton, PFSelect, PFTextField, PFCheckbox, PFSwitch, PFSegmentedControl, PFToolbar, PFToolbarGroup, PFInspectorSection, PFControlRow, PFPanel, PFPopover } from "./PlotFlowControls.jsx";
import "./PlotFlowDesignSystem.css";
import "./PlotFlowDocs.css";
import "./PlotFlowDocsGallery.css";
import { ButtonGallery, IconGallery, MotionGallery } from "./PlotFlowDocsGallery.jsx";
import { DocsIcon } from "./PlotFlowDocsIcon.jsx";
import PlotFlowComponentLab from "./PlotFlowComponentLab.jsx";
import "./PlotFlowComponentLab.css";
import "./PlotFlowAdoption.css";
import { DropdownSpecimen, GridSpecimen } from "./PlotFlowControlSpecimens.jsx";
import "./PlotFlowControlSpecimens.css";

const groups = ["Hoàn thiện", "Giãn xây", "Xây thô"];

const chapterIcons = {
  overview: "overview", foundations: "foundations", components: "components", dropdowns: "components", buttons: "buttons",
  icons: "icons", layout: "layout", motion: "motion", patterns: "patterns", "unit-detail": "detail", references: "book",
};

const chapters = [
  ["overview", "Tổng quan", "Overview"],
  ["components", "Component", "Components"],
  ["foundations", "Nền tảng", "Foundations"],
  ["dropdowns", "Dropdown", "Dropdowns"],
  ["buttons", "Button", "Buttons"],
  ["icons", "Icon", "Icons"],
  ["layout", "Bố cục và thanh công cụ", "Layout and toolbars"],
  ["motion", "Motion", "Motion"],
  ["patterns", "Mẫu tương tác", "Interaction patterns"],
  ["unit-detail", "Mẫu Chi tiết căn", "Unit detail example"],
  ["references", "Tài liệu tham khảo", "References"],
];

export default function PlotFlowDesignSystem() {
  const vi = useLanguage() === "vi";
  const [current, setCurrent] = useState(() => window.location.hash.slice(1) || "overview");

  useEffect(() => {
    const update = () => setCurrent(window.location.hash.slice(1) || "overview");
    window.addEventListener("hashchange", update);
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    return () => window.removeEventListener("hashchange", update);
  }, []);
  const [group, setGroup] = useState(groups[0]);
  const [segment, setSegment] = useState("overview");
  return <div className="pf-ds-page">
    <aside className="pf-docs-sidebar">
      <a className="pf-docs-brand" href="#overview"><strong>PlotFlow</strong><span>Design System</span></a>
      <nav aria-label={vi ? "Mục lục" : "Table of contents"}>
        {chapters.map(([id, vn, en]) => <a key={id} href={`#${id}`} aria-current={current === id ? "location" : undefined}><DocsIcon name={chapterIcons[id]} /><span>{vi ? vn : en}</span></a>)}
      </nav>
    </aside>
    <main className="pf-docs-content">
      <div className="pf-docs-language"><LanguageSwitch /></div>
    <header className="pf-ds-page-head pf-docs-intro pf-docs-preview-intro" id="overview">
      <div>
        <span>PlotFlow Design System</span>
        <h1>{vi ? "Design System cho workspace." : "Design system for the workspace."}</h1>
        <p>{vi ? "So sánh hai bố cục PlotFlow trên cùng mặt bằng, rồi thử các component trong ngữ cảnh sử dụng." : "Compare two PlotFlow layouts on the same masterplan, then try the components in context."}</p>
      </div>
    </header>
    <section className="pf-ds-section" id="components"><div className="pf-ds-section-head"><div><h2>{vi ? "Component" : "Components"}</h2></div></div><PlotFlowComponentLab vi={vi} /><DropdownSpecimen vi={vi} /><div className="pf-ds-showcase-grid"><article className="pf-ds-showcase-card"><strong>{uiText("Pop-up / Select")}</strong><p>{uiText("One mutually exclusive choice when conserving space matters.")}</p><PFSelect label={uiText("Handover type")} value={group} onChange={(e)=>setGroup(e.target.value)}>{groups.map(item=><option key={item}>{item}</option>)}</PFSelect></article><article className="pf-ds-showcase-card"><strong>{uiText("Segmented control")}</strong><p>{uiText("Use only when a small set benefits from staying visible.")}</p><PFSegmentedControl label={uiText("View")} value={segment} onChange={setSegment} options={[{value:"overview",label:uiText("Overview")},{value:"detail",label:uiText("Detail")}]}/></article><article className="pf-ds-showcase-card"><strong>{uiText("Text fields")}</strong><p>{uiText("Labels stay outside values. Focus state is consistent everywhere.")}</p><PFTextField label={uiText("Unit code")} defaultValue="TL3219" hint={uiText("Stable domain identifier")}/></article><article className="pf-ds-showcase-card"><strong>{uiText("Boolean controls")}</strong><p>{uiText("Checkbox for inclusion; switch for an immediate on/off setting.")}</p><div className="pf-ds-stack"><PFCheckbox label={uiText("Include connectors")} defaultChecked/><PFSwitch label={uiText("Snap guides")} defaultChecked/></div></article></div><p className="pf-docs-source-note"><DocsReference name="patterns" /></p></section>
    <section className="pf-ds-section" id="foundations"><div className="pf-ds-section-head"><div><span>{uiText("FOUNDATIONS")}</span><h2>{uiText("Typography · spacing · surfaces")}</h2></div></div><div className="pf-ds-foundation-grid"><article className="pf-ds-type-card"><strong>{uiText("UI type scale")}</strong><div className="pf-ds-type-stack"><b className="is-title1">{uiText("Title 1")}</b><b className="is-title2">{uiText("Title 2")}</b><b className="is-title3">{uiText("Title 3")}</b><b className="is-headline">{uiText("Headline")}</b><span className="is-body">{uiText("Body — clear, compact product information.")}</span><small>{uiText("Caption / metadata")}</small></div><em>{uiText("Native system UI font on macOS and Windows. Brand typography remains available for editorial surfaces.")}</em></article><article><strong>{uiText("Spacing")}</strong><div className="pf-ds-space-demo"><i/><i/><i/><i/></div><small>4 · 8 · 12 · 16 · 24 · 32</small></article><article><strong>{uiText("Radius")}</strong><div className="pf-ds-radius-demo"><i/><i/><i/></div><small>{uiText("Control · Button · Card")}</small></article><article><strong>{uiText("Surface")}</strong><div className="pf-ds-surface-demo"><i/><i/><i/></div><small>{uiText("Canvas · Soft · Raised")}</small></article></div><TypographySpecimen vi={vi} /><p className="pf-docs-source-note"><DocsReference name="typography" /> <DocsReference name="layout" /></p></section>
    <ButtonGallery vi={vi} />
    <IconGallery vi={vi} />
    <section className="pf-ds-section" id="layout"><div className="pf-ds-section-head"><div><span>{uiText("LAYOUT")}</span><h2>{uiText("Toolbar · panel · popover")}</h2></div></div><GridSpecimen vi={vi} /><div className="pf-ds-layout-stack"><PFToolbar leading={<PFToolbarGroup label={uiText("History")}><PFButton icon={<DocsIcon name="undo" />} iconOnly aria-label={uiText("Undo")}/><PFButton icon={<DocsIcon name="redo" />} iconOnly aria-label={uiText("Redo")}/></PFToolbarGroup>} center={<PFSegmentedControl value={segment} onChange={setSegment} options={[{value:"overview",label:uiText("Overview")},{value:"detail",label:uiText("Detail")}]}/>} trailing={<><PFButton variant="quiet">{uiText("Guides")}</PFButton><PFButton variant="primary">{uiText("Export")}</PFButton></>}/><div className="pf-ds-layout-grid"><PFPanel title={uiText("Object audit")} subtitle={uiText("Current handover type")} footer={<PFButton variant="quiet">{uiText("Reveal all")}</PFButton>}><div className="pf-ds-list"><button>{uiText("Cards") + " "}<b>12</b></button><button>{uiText("Connectors") + " "}<b>11</b></button><button>{uiText("Highlights") + " "}<b>3</b></button></div></PFPanel><PFPopover title={uiText("Export")}><PFSelect label={uiText("Format")} defaultValue="png"><option value="png">PNG</option><option value="pdf">PDF</option></PFSelect><PFTextField label={uiText("Width")} defaultValue="2400"/><PFButton variant="primary">{uiText("Export image")}</PFButton></PFPopover></div></div><p className="pf-docs-source-note"><DocsReference name="toolbars" /></p></section>
    <MotionGallery vi={vi} />
    <section className="pf-ds-section" id="patterns"><div className="pf-ds-section-head"><div><span>{uiText("PATTERNS")}</span><h2>{uiText("Object inspector")}</h2></div></div><div className="pf-ds-pattern-grid"><aside className="pf-ds-inspector-demo"><PFInspectorSection title={uiText("Card")} meta={uiText("2 selected")}><PFControlRow label={uiText("Scale")}><input type="range" min="20" max="100" defaultValue="100"/></PFControlRow><PFControlRow label={uiText("Align")}><PFToolbarGroup label={uiText("Align cards")}><PFButton icon="⇤" iconOnly aria-label={uiText("Align left")}/><PFButton icon="↔" iconOnly aria-label={uiText("Center")}/><PFButton icon="⇥" iconOnly aria-label={uiText("Align right")}/></PFToolbarGroup></PFControlRow><PFControlRow label={uiText("Gap")}><input className="pf-ds-number" type="number" defaultValue="12"/></PFControlRow></PFInspectorSection><PFInspectorSection title={uiText("Card appearance")}><PFControlRow label={uiText("Corner radius")}><input className="pf-ds-number" type="number" defaultValue="12"/></PFControlRow></PFInspectorSection></aside><article className="pf-ds-pattern-note"><strong>{uiText("Object rule")}</strong><p>{uiText("Choose an object → show only actions owned by that object. Shared tools stay outside the inspector. The same action must never appear twice.")}</p></article></div></section>
      <UnitDetailExample vi={vi} />
      <Bibliography vi={vi} />
    </main>
  </div>;
}
