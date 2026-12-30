import React,{useEffect,useRef,useState} from 'react';
import {createPenPreset} from '../product/penPreset.js';
import {highlightPresetPoints} from '../product/overviewAutoShapeGeometry.js';
import {adaptivePerimeterLayout} from '../product/overviewPerimeterLayout.js';
import {t} from '../i18n/language.js';
import {PFButton} from '../design-system/PlotFlowControls.jsx';

const center=points=>points.reduce((a,[x,y])=>({x:a.x+x/points.length,y:a.y+y/points.length}),{x:0,y:0});
const bounded=v=>Math.min(1,Math.max(0,v));
export function arrangeFloor(units,bounds){
 const items=units.map(u=>({code:u.unit_code,anchor:{...center(u.points_combined_normalized),resolved:true}}));
 const slots=adaptivePerimeterLayout(items,bounds,0,[],()=>({width:166,height:52}),14,14);
 return slots&&Object.fromEntries(Object.entries(slots).map(([key,p])=>[key,[p.x,p.y]]));
}
function Preset({onChange}){
 const host=useRef(null);
 useEffect(()=>{
  const control=createPenPreset();
  control.setAttribute('aria-label','Kiểu bút');
  for(const option of control.options)option.textContent=t(option.dataset.uiText);
  control.onchange=()=>onChange(control.value);
  host.current.append(control);
  return ()=>control.remove();
 },[onChange]);
 return <span ref={host}/>;
}
export function useFloorTools(design,unit,units,descriptor,pan){
 const [mode,setMode]=useState(''),[preset,setPreset]=useState('pen'),[draft,setDraft]=useState([]),[message,setMessage]=useState('');
 const drag=useRef(null);
 const code=unit?.unit_code;
 const points=unit?.points_combined_normalized??[];
 const active=mode&&pan.bindings['data-plan-tool']!=='pan'&&design?.editable;
 function clear(){setDraft([]);drag.current=null;setMode('');setMessage('')}
 useEffect(()=>{clear()},[code,design?.data]);
 function commit(list){
  const area=list.reduce((sum,[x,y],i)=>{const [a,b]=list[(i+1)%list.length];return sum+x*b-y*a},0);
  if(list.length<3||list.length>128||Math.abs(area)<.000001){setMessage('Vùng tô cần ít nhất ba điểm không thẳng hàng.');return}
  design.change(data=>({...data,units:{...data.units,[code]:{...data.units[code],points:list}}}));
  clear();
 }
 useEffect(()=>{
  if(!active)return;
  const key=e=>{
   if(e.target.closest?.('input,select,textarea,button'))return;
   if(e.key==='Escape')clear();
   if(e.key==='Enter'&&draft.length>=3)commit(draft);
   if(e.key==='Backspace'){e.preventDefault();setDraft(draft.slice(0,-1))}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 });
 if(!design||!descriptor||!unit)return {};
 const {width,height}=descriptor;
 const layouts=design.data?.layouts??{};
 const move=(e)=>{
  const r=e.currentTarget.getBoundingClientRect();
  return [bounded((e.clientX-r.left)/r.width),bounded((e.clientY-r.top)/r.height)];
 };
 const coords=list=>list.map(([x,y])=>x*width+','+y*height).join(' ');
 const display=draft.length?draft:mode==='edit'?points:[];
 const reset=()=>design.change(data=>{
  const item={...data.units[code]};delete item.points;
  return {...data,units:{...data.units,[code]:item}};
 });
 const arrange=()=>{
  const slots=arrangeFloor(units,descriptor);
  if(!slots){setMessage('Không đủ chỗ đặt thẻ. Chưa thay đổi bố cục.');return}
  design.change(data=>({...data,layouts:{...data.layouts,...slots}}));
 };
 const toggle=m=>{clear();pan.setTool('select');setMode(mode===m?'':m)};
 const toolbar=<div className="pf-floor-tools">
  <PFButton disabled={!design.editable} onClick={arrange}>✦ Tự sắp xếp</PFButton>
  <PFButton disabled={!design.editable} aria-pressed={mode==='draw'} onClick={()=>toggle('draw')}>Bút Pen</PFButton>
  {mode==='draw'&&<Preset onChange={setPreset}/>}
  <PFButton disabled={!design.editable} aria-pressed={mode==='edit'} onClick={()=>toggle('edit')}>Sửa điểm</PFButton>
 </div>;
 const inspector=<div className="pf-floor-tools">
  {mode==='draw'&&preset==='pen'&&<PFButton disabled={draft.length<3} onClick={()=>commit(draft)}>Khép vùng ({draft.length})</PFButton>}
  {mode&&<PFButton onClick={clear}>Hủy vẽ</PFButton>}
  {mode==='draw'&&<small>{preset==='pen'?'Chấm các đỉnh rồi nhấn Enter để khép vùng.':'Kéo trên mặt bằng để vẽ.'}</small>}
  <PFButton disabled={!design.editable||!design.data?.units[code]?.points} onClick={reset}>Về vùng gốc</PFButton>
  {units.some(u=>layouts[u.unit_code])&&<PFButton disabled={!design.editable} onClick={()=>design.change(data=>{
   const next={...data.layouts};units.forEach(u=>delete next[u.unit_code]);return {...data,layouts:next};
  })}>Ẩn thẻ tầng này</PFButton>}
  {message&&<span role="status">{message}</span>}
 </div>;
 const overlay=<svg className="pf-floor-overlay" viewBox={'0 0 '+width+' '+height} style={{pointerEvents:active?'auto':'none',touchAction:active?'none':'auto'}}
  onPointerDown={e=>{
   if(!active||e.button!==0)return;
   const p=move(e);
   if(mode==='draw'&&preset==='pen'){
    if(draft.length>=3&&e.target.dataset.vertex==='0')commit(draft);
    else if(draft.length<128)setDraft([...draft,p]);
    return;
   }
   const index=Number(e.target.dataset.vertex);
   if(mode==='edit'&&!Number.isInteger(index))return;
   drag.current={id:e.pointerId,p,index};e.currentTarget.setPointerCapture(e.pointerId);
  }}
  onPointerMove={e=>{
   const d=drag.current;if(!active||d?.id!==e.pointerId)return;
   const p=move(e);
   setDraft(mode==='edit'?points.map((v,i)=>i===d.index?p:v):highlightPresetPoints(preset,{x:d.p[0],y:d.p[1]},{x:p[0],y:p[1]}).map(v=>[v.x,v.y]));
  }}
  onPointerCancel={()=>{drag.current=null;setDraft([])}}
  onPointerUp={e=>{if(drag.current?.id===e.pointerId){drag.current=null;if(active&&draft.length)commit(draft)}}}>
  {units.map(u=>{
   const pos=layouts[u.unit_code];if(!pos)return null;
   const c=center(u.points_combined_normalized),x=pos[0]*width,y=pos[1]*height;
   return <g key={u.unit_code} pointerEvents="none">
    <line x1={x} y1={y} x2={c.x*width} y2={c.y*height} stroke="var(--pf-brand-accent)" strokeWidth="3"/>
    <rect x={x-83} y={y-26} width="166" height="52" rx="9" fill="white" stroke="var(--pf-brand-accent)" strokeWidth="2"/>
    <text x={x} y={y+9} textAnchor="middle" fontSize="26" fill="var(--pf-ink)">{u.unit_code}</text>
   </g>
  })}
  {active&&<><polygon points={coords(display)} fill="#00886640" stroke="#00795e" strokeWidth="4"/>
   {display.map(([x,y],i)=><circle key={i} data-vertex={i} cx={x*width} cy={y*height} r={11} fill="white" stroke="#00795e" strokeWidth="4"/>)}</>}
 </svg>;
 return {toolbar,inspector,overlay};
}
