import React,{forwardRef} from "react";
import {PFButton} from "../design-system/PlotFlowControls.jsx";
import "./WorkspaceDesignSystem.css";
import "./OverviewWorkspace.css";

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
export function WorkspaceZoomControls({scale,onFit,onStep,onActual,disabled=false}){
 return <div className="preview-zoom-controls" role="group" aria-label="Zoom">
  <PFButton disabled={disabled} onClick={onFit}>Vừa khung</PFButton>
  <PFButton disabled={disabled} aria-label="Thu nhỏ" onClick={()=>onStep(-.1)}>−</PFButton>
  <output aria-live="polite">{Math.round(scale*100)}%</output>
  <PFButton disabled={disabled} aria-label="Phóng to" onClick={()=>onStep(.1)}>+</PFButton>
  <PFButton disabled={disabled} onClick={onActual}>100%</PFButton>
 </div>;
}
