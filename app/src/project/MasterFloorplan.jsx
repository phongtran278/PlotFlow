import {DesignActions} from './WorkspaceDesign.jsx';
import {useFloorTools} from './FloorTools.jsx';
import {useViewportPan} from '../product/ViewportTools.jsx';
import React,{useEffect,useId,useRef,useState} from 'react';
import {polygonPoints,masterAssetUrl} from './master-data.mjs';
import {PFSelect,PFButton,PFTextField,PFInspectorSection} from '../design-system/PlotFlowControls.jsx';
import {OverviewWorkspaceHeader,OverviewWorkspaceFrame,OverviewWireframe,WorkspaceZoomControls} from '../product/WorkspaceFrames.jsx';
import './MasterFloorplan.css';

export function computeFloorplanHighlight(unit,width,height){
 const pts=unit?.points_combined_normalized;
 if(!Array.isArray(pts)||pts.length<3||!width||!height)return null;
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const p of pts){
  const x=(Array.isArray(p)?p[0]:p?.x)*width,y=(Array.isArray(p)?p[1]:p?.y)*height;
  if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
 }
 if(!Number.isFinite(minX))return null;
 const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
 const span=Math.max(maxX-minX,maxY-minY);
 const minDim=Math.min(width,height);
 const r=Math.max(span*2.1,minDim*0.16);
 const strokeWidth=Math.max(8,+(minDim*0.0085).toFixed(1));
 return {
  cx,cy,r,
  ringR:r*0.68,
  strokeWidth,
  haloWidth:+(strokeWidth*1.7).toFixed(1),
  auraWidth:+(strokeWidth*2.8).toFixed(1),
  ringWidth:Math.max(4,+(minDim*0.0036).toFixed(1))
 };
}

const FRAMED_CROP_RATIO=0.745;
function formatFloorGroupTitle(sourceGroup){
 const raw=String(sourceGroup??'').trim().toUpperCase();
 if(!raw)return 'MẶT BẰNG TẦNG ĐIỂN HÌNH';
 const clean=raw.replace(/,/g,', ').replace(/\s*-\s*/g,' – ').replace(/\s+/g,' ');
 return 'MẶT BẰNG TẦNG ĐIỂN HÌNH · '+clean;
}

export function Floorplan({unit,assets,root,units=[],onSelect,overlay,showGlow=true,showOutline=true,framed=false}){
 const descriptor=assets.find(a=>a.asset_id===unit?.floor_asset);
 const [failed,setFailed]=useState('');
 const uid=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 if(!descriptor)return <p>Chưa có mặt bằng tầng.</p>;
 const {width,height,asset_id}=descriptor;
 const highlight=computeFloorplanHighlight(unit,width,height);
 const glow=showGlow?highlight:null;
 const glowId='pf-2d-glow-'+uid;
 const selectedPoints=highlight?polygonPoints(unit,width,height):'';
 if(framed){
  const cropHeight=Math.round(height*FRAMED_CROP_RATIO);
  return <div className="pf-master-plan isp-floor-framed">
   <div className="isp-floor-title">{formatFloorGroupTitle(unit.source_group)}</div>
   <div className="isp-floor-compass-body">
    <div className="isp-floor-view-top"><i aria-hidden="true"/><span>↑ VIEW KÊNH MỘT TẤN</span><i aria-hidden="true"/></div>
    <div className="isp-floor-view-left" aria-label="View Sông Rạch Chiếc"><i aria-hidden="true"/><span className="isp-floor-view-arrow" aria-hidden="true">←</span><b>VIEW SÔNG RẠCH CHIẾC</b><i aria-hidden="true"/></div>
    <div className="isp-floor-center">
     {failed===asset_id?<div role="alert" className="pf-master-placeholder">Không tải được ảnh mặt bằng.</div>:
     <div className="isp-floor-crop-viewport" style={{aspectRatio:width+'/'+cropHeight}}>
      <div className="isp-floor-crop-img-wrap">
       <img src={masterAssetUrl(root,asset_id)} alt={'Mặt bằng '+unit.source_group} style={{height:(height/cropHeight)*100+'%'}} onError={()=>setFailed(asset_id)} onLoad={()=>setFailed('')}/>
      </div>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox={'0 0 '+width+' '+cropHeight} preserveAspectRatio="none" aria-label={'Vị trí căn '+unit.unit_code} className="pf-master-polygons isp-floor-overlay-svg">
       {glow&&<defs>
        <radialGradient id={glowId} gradientUnits="userSpaceOnUse" cx={glow.cx} cy={glow.cy} r={glow.r}>
         <stop offset="0%" stopColor="#ff3b30" stopOpacity="0.36"/>
         <stop offset="35%" stopColor="#ff9500" stopOpacity="0.26"/>
         <stop offset="70%" stopColor="#ffcc00" stopOpacity="0.12"/>
         <stop offset="100%" stopColor="#ffd166" stopOpacity="0"/>
        </radialGradient>
       </defs>}
       {glow&&<g className="pf-master-glow" style={{pointerEvents:'none'}}>
        <circle cx={glow.cx} cy={glow.cy} r={glow.r} fill={'url(#'+glowId+')'}/>
        <circle cx={glow.cx} cy={glow.cy} r={glow.ringR} fill="none" stroke="rgba(224, 0, 0, 0.38)" strokeWidth={glow.ringWidth}/>
        {selectedPoints&&<polygon points={selectedPoints} fill="none" stroke="rgba(224, 0, 0, 0.34)" strokeWidth={glow.auraWidth} strokeLinejoin="round" strokeLinecap="round"/>}
       </g>}
       {showOutline&&selectedPoints&&<g className="pf-master-selected-group" style={{pointerEvents:'none'}}>
        <polygon points={selectedPoints} fill="none" stroke="#ffffff" strokeOpacity="0.92" strokeWidth={highlight.haloWidth} strokeLinejoin="round" strokeLinecap="round"/>
        <polygon points={selectedPoints} className="pf-master-selected" fill={showGlow?"rgba(224, 0, 0, 0.24)":"rgba(224, 0, 0, 0.16)"} stroke="#e00000" strokeWidth={highlight.strokeWidth} data-position-id={unit.position_id}/>
       </g>}
      </svg>
     </div>}
     <div className="isp-floor-towers"><span className="isp-floor-tower-pill">SENSA A</span><span className="isp-floor-tower-pill">SENSA B</span></div>
    </div>
    <div className="isp-floor-view-right" aria-label="View Đường Liên Phường"><i aria-hidden="true"/><b>VIEW ĐƯỜNG LIÊN PHƯỜNG</b><span className="isp-floor-view-arrow" aria-hidden="true">→</span><i aria-hidden="true"/></div>
    <div className="isp-floor-view-bottom"><i aria-hidden="true"/><span>↓ VIEW TRUNG TÂM TP. HCM</span><i aria-hidden="true"/></div>
   </div>
  </div>;
 }
 return <div className="pf-master-plan" style={{aspectRatio:width+'/'+height}}>
  {failed===asset_id?<div role="alert" className="pf-master-placeholder">Không tải được ảnh mặt bằng.</div>:<>
   <img src={masterAssetUrl(root,asset_id)} alt={'Mặt bằng '+unit.source_group} onError={()=>setFailed(asset_id)} onLoad={()=>setFailed('')}/>
   <svg xmlns="http://www.w3.org/2000/svg" viewBox={'0 0 '+width+' '+height} preserveAspectRatio="xMidYMid meet" aria-label={'Vị trí căn '+unit.unit_code} className="pf-master-polygons">
    {glow&&<defs>
     <radialGradient id={glowId} gradientUnits="userSpaceOnUse" cx={glow.cx} cy={glow.cy} r={glow.r}>
      <stop offset="0%" stopColor="#ff3b30" stopOpacity="0.36"/>
      <stop offset="35%" stopColor="#ff9500" stopOpacity="0.26"/>
      <stop offset="70%" stopColor="#ffcc00" stopOpacity="0.12"/>
      <stop offset="100%" stopColor="#ffd166" stopOpacity="0"/>
     </radialGradient>
    </defs>}
    {units.filter(u=>u.unit_code!==unit.unit_code&&u.floor_asset===asset_id).map(u=><polygon key={u.unit_code} points={polygonPoints(u,width,height)} className="pf-master-pick" role="button" tabIndex={0} aria-label={u.unit_code} onClick={()=>onSelect?.(u.unit_code)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(u.unit_code)}}}/>)}
    {glow&&<g className="pf-master-glow" style={{pointerEvents:'none'}}>
     <circle cx={glow.cx} cy={glow.cy} r={glow.r} fill={'url(#'+glowId+')'}/>
     <circle cx={glow.cx} cy={glow.cy} r={glow.ringR} fill="none" stroke="rgba(224, 0, 0, 0.38)" strokeWidth={glow.ringWidth}/>
     {selectedPoints&&<polygon points={selectedPoints} fill="none" stroke="rgba(224, 0, 0, 0.34)" strokeWidth={glow.auraWidth} strokeLinejoin="round" strokeLinecap="round"/>}
    </g>}
    {showOutline&&selectedPoints&&<g className="pf-master-selected-group" style={{pointerEvents:'none'}}>
     <polygon points={selectedPoints} fill="none" stroke="#ffffff" strokeOpacity="0.92" strokeWidth={highlight.haloWidth} strokeLinejoin="round" strokeLinecap="round"/>
     <polygon points={selectedPoints} className="pf-master-selected" fill={showGlow?"rgba(224, 0, 0, 0.24)":"rgba(224, 0, 0, 0.16)"} stroke="#e00000" strokeWidth={highlight.strokeWidth} data-position-id={unit.position_id}/>
    </g>}
   </svg>{overlay}
  </>}
 </div>
}
const NO_UNITS=[];
const boundedZoom=value=>Math.min(2.5,Math.max(.12,value));
export default function MasterFloorplan({design,projectName,master,root,selected,onSelect,onDetail,inventoryControls,sourceControls,status,loading=false,emptyRail}){
 const all=React.useMemo(()=>(master?.units??NO_UNITS).map(u=>{
  const points=design?.data?.units[u.unit_code]?.points;
  return points?{...u,points_combined_normalized:points}:u;
 }),[master,design?.data]);
 const initial=all.find(u=>'master:'+u.unit_code===selected);
 const [tower,setTower]=useState(initial?.tower||'A'),[floor,setFloor]=useState(initial?.floor||'07'),[search,setSearch]=useState('');
 const [zoom,setZoom]=useState('fit'),[fit,setFit]=useState(1);
 const viewport=useRef(null);
 const pan=useViewportPan();
 const towers=[...new Set(all.map(u=>u.tower))],activeTower=towers.includes(tower)?tower:towers[0]??'';
 const floors=[...new Set(all.filter(u=>u.tower===activeTower).map(u=>u.floor))];
 const activeFloor=floors.includes(floor)?floor:floors[0]??'';
 const choices=all.filter(u=>u.tower===activeTower&&u.floor===activeFloor);
 const unit=choices.find(u=>'master:'+u.unit_code===selected)??choices[0];
 const descriptor=master?.assets.find(a=>a.asset_id===unit?.floor_asset);
 const tools=useFloorTools(design,unit,choices.filter(u=>u.floor_asset===unit?.floor_asset),descriptor,pan);
 const results=search.trim()?all.filter(u=>u.unit_code.includes(search.trim().toUpperCase())).slice(0,15):[];
 const choose=u=>{if(!u)return;setTower(u.tower);setFloor(u.floor);onSelect('master:'+u.unit_code);setSearch('')};
 useEffect(()=>{
  const node=viewport.current;if(!node||!descriptor)return;
  const measure=()=>{if(!node.clientWidth||!node.clientHeight)return;
   const value=boundedZoom(Math.min((node.clientWidth-32)/descriptor.width,(node.clientHeight-32)/descriptor.height));
   setFit(old=>Math.abs(old-value)<.001?old:value);
  };
  const observer=new ResizeObserver(measure);observer.observe(node);measure();return()=>observer.disconnect();
 },[descriptor?.asset_id,descriptor?.width,descriptor?.height]);
 const scale=zoom==='fit'?fit:zoom;
 const scaleRef=useRef(scale);
 useEffect(()=>{scaleRef.current=scale;},[scale]);
 useEffect(()=>{
  const node=viewport.current;if(!node)return;
  const onWheel=event=>{
   if(!event.ctrlKey&&!event.metaKey)return;
   event.preventDefault();
   const prev=scaleRef.current;
   const factor=event.deltaY<0?1.1:1/1.1;
   const next=boundedZoom(+(prev*factor).toFixed(3));
   if(next===prev)return;
   const rect=node.getBoundingClientRect();
   const ox=event.clientX-rect.left,oy=event.clientY-rect.top;
   const ratio=next/prev;
   const targetLeft=(node.scrollLeft+ox)*ratio-ox;
   const targetTop=(node.scrollTop+oy)*ratio-oy;
   setZoom(next);
   requestAnimationFrame(()=>{node.scrollLeft=Math.max(0,targetLeft);node.scrollTop=Math.max(0,targetTop);});
  };
  node.addEventListener('wheel',onWheel,{passive:false});
  return()=>node.removeEventListener('wheel',onWheel);
 },[]);
 const fitView=()=>{setZoom('fit');if(viewport.current){viewport.current.scrollLeft=0;viewport.current.scrollTop=0;}};
 const header=<OverviewWorkspaceHeader title={projectName} className="pf-overview-hierarchy">
  <div className="pf-overview-inventory-context">{inventoryControls}
   <PFSelect className="pf-animated-select" label="Tòa" value={activeTower} disabled={!all.length} onChange={event=>choose(all.find(u=>u.tower===event.target.value&&u.floor===activeFloor)??all.find(u=>u.tower===event.target.value))}>
    {!all.length&&<option value="">—</option>}{towers.map(t=><option key={t} value={t}>{'Tòa '+t}</option>)}
   </PFSelect>
   <PFSelect className="pf-animated-select" label="Tầng" value={activeFloor} disabled={!all.length} onChange={event=>choose(all.find(u=>u.tower===activeTower&&u.floor===event.target.value))}>
    {!all.length&&<option value="">—</option>}{floors.map(f=><option key={f}>{f}</option>)}
   </PFSelect>
   {sourceControls}
  </div>
  <div className="pf-overview-header-actions" aria-label="Công cụ Tổng quan">
   <div className="pf-overview-header-commandbar">
    {tools.toolbar}<DesignActions design={design}/>
    {descriptor&&<WorkspaceZoomControls scale={scale} pan={pan} onFit={fitView} onScale={value=>setZoom(boundedZoom(value))}/>}
    <PFButton variant="primary" disabled={!unit||!onDetail} onClick={()=>onDetail?.('master:'+unit.unit_code)}>Chấm chi tiết</PFButton>
   </div>
  </div>
 </OverviewWorkspaceHeader>;
 const rail=<>
  {status}
  <PFInspectorSection title="Căn hộ" meta={all.length?all.length+' căn':undefined}>
   <PFTextField label="Tìm mã căn" placeholder="Ví dụ A.11.18" value={search} disabled={!all.length} onChange={event=>setSearch(event.target.value)}/>
   {search.trim()&&<div className="pf-master-results">{results.length?results.map(u=><PFButton key={u.unit_code} onClick={()=>choose(u)}>{u.unit_code}</PFButton>):<p className="pf-master-note">Không tìm thấy căn.</p>}</div>}
   <PFSelect label="Mã căn" value={unit?.unit_code||''} disabled={!choices.length} onChange={event=>choose(choices.find(u=>u.unit_code===event.target.value))}>
    {!choices.length&&<option value="">—</option>}{choices.map(u=><option key={u.unit_code}>{u.unit_code}</option>)}
   </PFSelect>
  </PFInspectorSection>
  {unit&&<PFInspectorSection title="Thông tin căn" meta={unit.unit_code}>
   <dl className="pf-cw-detail"><dt>Loại hình</dt><dd>{unit.unit_type||'—'}</dd><dt>Tim tường</dt><dd>{unit.gross_area_m2??'—'} m²</dd><dt>Thông thủy</dt><dd>{unit.net_area_m2??'—'} m²</dd><dt>Ban công</dt><dd>{unit.balcony||'—'}</dd><dt>Hướng view</dt><dd>{unit.view||'—'}</dd></dl>
   {unit.floor_label_status!=='explicit'&&<p className="pf-master-note">Nhãn tầng cần đối chiếu với bảng hàng.</p>}
  </PFInspectorSection>}
  <PFInspectorSection title="Mặt bằng">
   <div className="pf-workspace-layer-row"><span>Mặt bằng tầng</span><span>{descriptor?'Đã kết nối':'Chưa có'}</span></div>
   <div className="pf-workspace-layer-row"><span>Vị trí căn</span><span>{unit?'Đã xác định':'Chưa có'}</span></div>
   {unit&&<p className="pf-master-note">{choices.length} căn · Tầng {activeFloor}</p>}
  </PFInspectorSection>
  {tools.inspector}{emptyRail}
 </>;
 const stage=descriptor?<div ref={viewport} className="pf-masterplan-stage pf-workspace-plan-viewport" data-overview-render-mode="floorplan" {...pan.bindings}>
  <div className="pf-workspace-plan-paper" style={{width:Math.round(descriptor.width*scale),height:Math.round(descriptor.height*scale)}}>
   <Floorplan overlay={tools.overlay} key={unit.floor_asset} unit={unit} assets={master.assets} root={root} units={all.filter(u=>u.floor===activeFloor)} onSelect={code=>choose(all.find(u=>u.unit_code===code))}/>
  </div>
 </div>:<div className="pf-masterplan-stage is-project-wireframe" data-overview-render-mode="wireframe">
  <OverviewWireframe label="MẶT BẰNG / FLOORPLAN" title={loading?'Đang tải mặt bằng…':'Chưa kết nối mặt bằng'} description="Mặt bằng, danh sách căn và vị trí sẽ hiển thị khi có dữ liệu được xác minh."/>
 </div>;
 return <OverviewWorkspaceFrame adapter="configured" header={header} rail={rail} stage={stage}/>;
}
