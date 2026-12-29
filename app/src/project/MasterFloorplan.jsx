import React,{useEffect,useRef,useState} from 'react';
import {polygonPoints,masterAssetUrl} from './master-data.mjs';
import {PFSelect,PFButton,PFTextField,PFInspectorSection} from '../design-system/PlotFlowControls.jsx';
import {OverviewWorkspaceHeader,OverviewWorkspaceFrame,OverviewWireframe,WorkspaceZoomControls} from '../product/WorkspaceFrames.jsx';
import './MasterFloorplan.css';
export function Floorplan({unit,assets,root,units=[],onSelect}){
 const descriptor=assets.find(a=>a.asset_id===unit?.floor_asset);
 const [failed,setFailed]=useState('');
 if(!descriptor)return <p>Chưa có mặt bằng tầng.</p>;
 const {width,height,asset_id}=descriptor;
 return <div className="pf-master-plan" style={{aspectRatio:width+'/'+height}}>
  {failed===asset_id?<div role="alert" className="pf-master-placeholder">Không tải được ảnh mặt bằng.</div>:<>
   <img src={masterAssetUrl(root,asset_id)} alt={'Mặt bằng '+unit.source_group} onError={()=>setFailed(asset_id)} onLoad={()=>setFailed('')}/>
   <svg viewBox={'0 0 '+width+' '+height} aria-label={'Vị trí căn '+unit.unit_code} className="pf-master-polygons">
    {units.filter(u=>u.unit_code!==unit.unit_code&&u.floor_asset===asset_id).map(u=><polygon key={u.unit_code} points={polygonPoints(u,width,height)} className="pf-master-pick" role="button" tabIndex={0} aria-label={u.unit_code} onClick={()=>onSelect?.(u.unit_code)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(u.unit_code)}}}/>)}
    <polygon points={polygonPoints(unit,width,height)} className="pf-master-selected" data-position-id={unit.position_id}/>
   </svg>
  </>}
 </div>
}
const NO_UNITS=[];
const boundedZoom=value=>Math.min(2.5,Math.max(.12,value));
export default function MasterFloorplan({projectName,master,root,selected,onSelect,onDetail,inventoryControls,status,loading=false,emptyRail}){
 const all=master?.units??NO_UNITS;
 const initial=all.find(u=>'master:'+u.unit_code===selected);
 const [tower,setTower]=useState(initial?.tower||'A'),[floor,setFloor]=useState(initial?.floor||'07'),[search,setSearch]=useState('');
 const [zoom,setZoom]=useState('fit'),[fit,setFit]=useState(1),[tool,setTool]=useState('select');
 const viewport=useRef(null),drag=useRef(null);
 const towers=[...new Set(all.map(u=>u.tower))],activeTower=towers.includes(tower)?tower:towers[0]??'';
 const floors=[...new Set(all.filter(u=>u.tower===activeTower).map(u=>u.floor))];
 const activeFloor=floors.includes(floor)?floor:floors[0]??'';
 const choices=all.filter(u=>u.tower===activeTower&&u.floor===activeFloor);
 const unit=choices.find(u=>'master:'+u.unit_code===selected)??choices[0];
 const descriptor=master?.assets.find(a=>a.asset_id===unit?.floor_asset);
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
 const fitView=()=>{setZoom('fit');if(viewport.current){viewport.current.scrollLeft=0;viewport.current.scrollTop=0;}};
 const stopPan=event=>{if(drag.current?.id===event.pointerId)drag.current=null;};
 const header=<OverviewWorkspaceHeader title={projectName} className="pf-overview-hierarchy">
  <div className="pf-overview-inventory-context">{inventoryControls}
   <PFSelect className="pf-animated-select" label="Tòa" value={activeTower} disabled={!all.length} onChange={event=>choose(all.find(u=>u.tower===event.target.value&&u.floor===activeFloor)??all.find(u=>u.tower===event.target.value))}>
    {!all.length&&<option value="">—</option>}{towers.map(t=><option key={t} value={t}>{'Tòa '+t}</option>)}
   </PFSelect>
   <PFSelect className="pf-animated-select" label="Tầng" value={activeFloor} disabled={!all.length} onChange={event=>choose(all.find(u=>u.tower===activeTower&&u.floor===event.target.value))}>
    {!all.length&&<option value="">—</option>}{floors.map(f=><option key={f}>{f}</option>)}
   </PFSelect>
  </div>
  <div className="pf-overview-header-actions" aria-label="Công cụ Tổng quan">
   <div className="pf-overview-header-commandbar">
    <div className="pf-editor-tools" role="group" aria-label="Công cụ mặt bằng">
     <PFButton aria-pressed={tool==='select'} disabled={!descriptor} onClick={()=>setTool('select')}>Chọn</PFButton>
     <PFButton aria-pressed={tool==='pan'} disabled={!descriptor} onClick={()=>setTool('pan')}>Di chuyển</PFButton>
    </div>
    <WorkspaceZoomControls scale={scale} disabled={!descriptor} onFit={fitView} onStep={delta=>setZoom(boundedZoom(scale+delta))} onActual={()=>setZoom(1)}/>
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
  {emptyRail}
 </>;
 const stage=descriptor?<div ref={viewport} className="pf-masterplan-stage pf-workspace-plan-viewport" data-overview-render-mode="floorplan" data-plan-tool={tool}
  onPointerDown={event=>{if(tool!=='pan'||event.button!==0)return;const node=event.currentTarget;drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,left:node.scrollLeft,top:node.scrollTop};node.setPointerCapture(event.pointerId);event.preventDefault();}}
  onPointerMove={event=>{const start=drag.current;if(!start||start.id!==event.pointerId)return;event.currentTarget.scrollLeft=start.left+start.x-event.clientX;event.currentTarget.scrollTop=start.top+start.y-event.clientY;}}
  onPointerUp={stopPan} onPointerCancel={stopPan} onLostPointerCapture={stopPan}
  onClickCapture={event=>{if(tool==='pan'){event.stopPropagation();event.preventDefault();}}}>
  <div className="pf-workspace-plan-paper" style={{width:Math.round(descriptor.width*scale),height:Math.round(descriptor.height*scale)}}>
   <Floorplan key={unit.floor_asset} unit={unit} assets={master.assets} root={root} units={all.filter(u=>u.floor===activeFloor)} onSelect={code=>choose(all.find(u=>u.unit_code===code))}/>
  </div>
 </div>:<div className="pf-masterplan-stage is-project-wireframe" data-overview-render-mode="wireframe">
  <OverviewWireframe label="MẶT BẰNG / FLOORPLAN" title={loading?'Đang tải mặt bằng…':'Chưa kết nối mặt bằng'} description="Mặt bằng, danh sách căn và vị trí sẽ hiển thị khi có dữ liệu được xác minh."/>
 </div>;
 return <OverviewWorkspaceFrame adapter="configured" header={header} rail={rail} stage={stage}/>;
}
