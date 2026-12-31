import { PlotFlowIcon } from "../design-system/PlotFlowIcon.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { FIT_FRAME_PATH } from "../components/viewportControlIcons.js";
import { t as uiText } from "../i18n/language.js";
import React, {useEffect,useRef,useState} from "react";

export function ViewportTools({tool,setTool,fitArtwork,zoom,applyZoom,min=12,max=250}) {
  return <>
        <div className="workspace-tool-toggle">
          <button type="button" className={tool === "select" ? "active" : ""} onClick={() => setTool("select")} title={uiText("Select tool")} aria-label={uiText("Select tool")}>{workspaceDesignEnabled ? <PlotFlowIcon name="select" /> : "↖"}</button>
          <button type="button" className={`workspace-hand-toggle ${tool === "hand" ? "active" : ""}`} onClick={() => setTool((current) => current === "hand" ? "select" : "hand")} aria-label={uiText("Kéo poster")} aria-pressed={tool === "hand"} title={uiText("Kéo poster · Giữ Space để kéo tạm")}>{workspaceDesignEnabled ? <PlotFlowIcon name="move" /> : "✋"}</button>
        </div>
        <button type="button" className="workspace-fit" onClick={fitArtwork} aria-label={uiText("Vừa khung")} title={uiText("Vừa khung")}>
          {workspaceDesignEnabled ? <PlotFlowIcon name="fit" /> : <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={FIT_FRAME_PATH}/>
          </svg>}
        </button>
        <button type="button" className="workspace-zoom-step" aria-label={uiText("Thu nhỏ poster")} onClick={() => applyZoom(zoom - 10)}>{workspaceDesignEnabled ? <PlotFlowIcon name="zoomOut" /> : "−"}</button>
        <label className="workspace-zoom-field" title={uiText("Nhập tỷ lệ thu phóng poster")}>
          <input aria-label={uiText("Thu phóng poster (%)")} type="number" min={min} max={max} value={zoom} onChange={(event) => applyZoom(event.target.value)} />
          <span>%</span>
        </label>
        <button type="button" className="workspace-zoom-step" aria-label={uiText("Phóng to poster")} onClick={() => applyZoom(zoom + 10)}>{workspaceDesignEnabled ? <PlotFlowIcon name="zoomIn" /> : "+"}</button>
  </>;
}

export function useViewportPan() {
  const [tool,setTool]=useState("select");
  const [space,setSpace]=useState(false);
  const drag=useRef(null);
  useEffect(()=>{
    const up=e=>{if(e.code==="Space"||e.type==="blur")setSpace(false)};
    function down(e){
      if(e.target.closest?.("input,textarea,select,button,[contenteditable]"))return;
      if(e.code==="Space"){e.preventDefault();setSpace(true)}
      if(e.key==="Escape"){setSpace(false);setTool("select")}
    }
    window.addEventListener("keydown",down);
    window.addEventListener("keyup",up);
    window.addEventListener("blur",up);
    return ()=>{
      window.removeEventListener("keydown",down);
      window.removeEventListener("keyup",up);
      window.removeEventListener("blur",up);
    };
  },[]);
  const active=space||tool==="hand";
  const stop=e=>{if(drag.current?.id===e.pointerId)drag.current=null};
  return {tool,setTool,bindings:{
    "data-plan-tool":active?"pan":"select",
    onPointerDown(e){
      if(!active||e.button!==0)return;
      const node=e.currentTarget;
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:node.scrollLeft,top:node.scrollTop};
      node.setPointerCapture(e.pointerId);
      e.preventDefault();
    },
    onPointerMove(e){
      const d=drag.current;
      if(d?.id!==e.pointerId)return;
      e.currentTarget.scrollLeft=d.left+d.x-e.clientX;
      e.currentTarget.scrollTop=d.top+d.y-e.clientY;
    },
    onPointerUp:stop,onPointerCancel:stop,onLostPointerCapture:stop,
    onClickCapture(e){if(active){e.stopPropagation();e.preventDefault()}}
  }};
}
