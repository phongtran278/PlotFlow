import React,{forwardRef} from "react";
import {t} from "../i18n/language.js";
import {ViewportTools,useViewportPan} from "./ViewportTools.jsx";
import DetailUnitSelection from "../components/DetailUnitSelection.jsx";

const join=(base,extra="")=>[base,extra].filter(Boolean).join(" ");

// One presentation owner for both project types. The callers own data,
// permissions, selection, persistence and their respective rendering engines.
export function OverviewWorkspaceHeader({title,status,className,children}){
 return <header className={join("pf-overview-intro",className)}>
  <div className="pf-overview-intro-copy"><h1>{title}</h1>{status}</div>{children}
 </header>;
}
export function OverviewWorkspaceFrame({header,rail,stage,guestContent,adapter}){
 return <main className={join("pf-overview",guestContent?"pf-guest-overview":"")} data-workspace-frame="overview" data-workspace-adapter={adapter}>
  {header}
  {guestContent||<div className={join("pf-overview-editor-shell",rail?"":"is-wireframe")}>
   {rail&&<aside className="pf-overview-control-rail" aria-label="Overview editor controls">{rail}</aside>}
   <div className="pf-overview-layout pf-overview-layout-wide">
    <section className="pf-masterplan-card pf-masterplan-card-compact">{stage}</section>
   </div>
  </div>}
 </main>;
}
export function OverviewWireframe({label="MASTERPLAN / SITE PLAN",title="Overview structure",description="Project-specific masterplan, groups, units and interactions will be configured here.",ariaLabel="Overview chưa được cấu hình cho dự án này"}){
 return <div className="pf-overview-wireframe" aria-label={ariaLabel}>
  <div className="pf-overview-wireframe-plan" aria-hidden="true"><span className="pf-overview-wireframe-x"/><b>{label}</b></div>
  <div className="pf-overview-wireframe-caption"><strong>{title}</strong><span>{description}</span></div>
 </div>;
}

// These wrappers emit the exact legacy DOM hooks; no runtime or storage is imported.
export const DetailWorkspaceFrame=forwardRef(function DetailWorkspaceFrame({className,children,...props},ref){
 return <div {...props} ref={ref} className={join("plotflow-shell",className)} data-workspace-frame="detail">{children}</div>;
});
export function DetailWorkspaceSidebar({className,children,...props}){
 return <aside {...props} className={join("unit-sidebar",className)}>{children}</aside>;
}
export const DetailWorkspaceStage=forwardRef(function DetailWorkspaceStage({className,children,...props},ref){
 return <main {...props} ref={ref} className={join("component-stage",className)}>{children}</main>;
});
export function DetailWorkspaceToolbar({children,...props}){
 return <header {...props} className={join("stage-header",props.className)}>{children}</header>;
}
export const DetailWorkspaceCanvas=forwardRef(function DetailWorkspaceCanvas({className,children,...props},ref){
 return <div {...props} ref={ref} className={join("component-canvas round1-canvas",className)}>{children}</div>;
});
export function DetailWorkspaceInspector({className,children,...props}){
 return <aside {...props} className={join("design-assignment-dock",className)}>{children}</aside>;
}
export function WorkspaceZoomControls({scale,onFit,onScale,pan}){
 return <div className="workspace-controls pf-glass-control pf-viewport-tools" role="group" aria-label="Zoom">
  <ViewportTools tool={pan.tool} setTool={pan.setTool} fitArtwork={onFit}
   zoom={Math.round(scale*100)} applyZoom={value=>onScale(Number(value)/100)} />
 </div>;
}

export function WorkspaceUnitPicker({rows,model,selected,onOpen}){
 const units=React.useMemo(()=>rows.map(({id,values,master})=>({
   rowId:id,unitCode:String(values.unit_code??""),
   context:master?"Tòa "+master.tower+" · Tầng "+master.floor:
     model.hierarchy.map(level=>values[level.fieldId]).filter(Boolean).join(" · ")
 })),[model,rows]);
 return <div className="export-panel pf-unit-picker">
  <div className="detail-workspace-summary"><strong>{units.length} căn</strong></div>
  <DetailUnitSelection units={units} currentCode={selected} onOpen={onOpen} showHandover={false}/>
 </div>;
}

export function WorkspaceInspectorHeading({code}){
 return <div className="dock-heading"><span>{t("DESIGN ASSIGNMENT")}</span><strong>{code}</strong></div>;
}

export function WireframeDetail({name,sidebar,code,children}){
 const pan=useViewportPan();
 const viewport=React.useRef(null);
 const [scale,setScale]=React.useState(1);
 const fit=()=>{setScale(1);viewport.current?.scrollTo(0,0)};
 return <DetailWorkspaceFrame data-workspace-adapter="configured">
  <DetailWorkspaceSidebar>
   <div><h1>PlotFlow</h1><p>{name}</p></div>
   {sidebar||<p>{name}</p>}
  </DetailWorkspaceSidebar>
  <DetailWorkspaceStage className="detail-preview-stage">
   <DetailWorkspaceToolbar><div/><div className="stage-actions">
    <strong>{code||name}</strong>
    <WorkspaceZoomControls pan={pan} scale={scale} onFit={fit} onScale={v=>setScale(Math.max(.12,Math.min(2.5,v)))}/>
   </div></DetailWorkspaceToolbar>
   <DetailWorkspaceCanvas>
    <div className="pf-workspace-artwork">
     <div ref={viewport} className="pf-workspace-artwork-scroll" {...pan.bindings}>
      <div className="pf-workspace-artboard-paper pf-empty-poster" style={{height:scale*100+'%'}} aria-label={name}>
       <span>{code||name}</span><span>{t("Detail chưa được cấu hình")}</span>
      </div>
     </div>
    </div>
    <DetailWorkspaceInspector><WorkspaceInspectorHeading code={code}/>
     {children||<p>{t("Dự án này cần bộ dữ liệu, sơ đồ và mẫu thiết kế riêng.")}</p>}
    </DetailWorkspaceInspector>
   </DetailWorkspaceCanvas>
  </DetailWorkspaceStage>
 </DetailWorkspaceFrame>;
}
