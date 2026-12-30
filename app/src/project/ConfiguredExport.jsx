import React,{useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import DetailUnitSelection from '../components/DetailUnitSelection.jsx';
import {PosterExportControls} from '../components/PosterExportControls.jsx';
import {runPosterBatch} from '../product/posterBatch.js';

export async function captureConfiguredPoster(artwork,scale,resources){
 const {toCanvas,getFontEmbedCSS}=await import('html-to-image');
 const host=document.createElement('div');
 Object.assign(host.style,{position:'fixed',left:'-100000px',top:'0',width:'1152px',pointerEvents:'none'});
 document.body.appendChild(host);
 const root=createRoot(host);
 try{
  root.render(artwork);
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const node=host.querySelector('article');
  if(!node)throw Error('Chưa dựng được poster.');
  await document.fonts.ready;
  await Promise.all(Array.from(node.querySelectorAll('img'),i=>i.decode()));
  if(node.querySelector('[role=alert]')||node.innerText.includes('Không tải được ảnh'))throw Error('Không tải được ảnh gốc.');
  resources.fonts??=await getFontEmbedCSS(node);
  return await toCanvas(node,{width:node.offsetWidth,height:node.offsetHeight,canvasWidth:node.offsetWidth*scale,
   canvasHeight:node.offsetHeight*scale,pixelRatio:1,fontEmbedCSS:resources.fonts,backgroundColor:'#fff',style:{transform:'none',margin:'0'}});
 }finally{root.unmount();host.remove()}
}

export default function ConfiguredExport({rows,unit,onOpen,ready,poster}){
 const [codes,setCodes]=useState(new Set()),[scale,setScale]=useState(3);
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState({}),[message,setMessage]=useState('');
 const controller=useRef(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 const units=useMemo(()=>rows.map(row=>({unitCode:row.values.unit_code,row})),[rows]);
 const selected=units.filter(u=>codes.has(u.unitCode));
 const current=units.find(u=>u.row.id===unit?.id);
 async function run(targets){
  if(!ready||busy||!targets.length)return;
  const signal=(controller.current=new AbortController()).signal;
  setBusy(true);setMessage('');setProgress({});
  const cache={};
  try{
   await runPosterBatch({targets,signal,onProgress:setProgress,onMessage:setMessage,render:u=>captureConfiguredPoster(poster(u.row),scale,cache)});
  }catch(e){setMessage(signal.aborted?'Đã dừng xuất ảnh.':e.message||'Không thể xuất ảnh.')}
  finally{setBusy(false)}
 }
 return <div className="export-panel pf-unit-picker">
  <div className="detail-workspace-summary"><strong>{rows.length} căn</strong></div>
  <DetailUnitSelection units={units} showHandover={false} currentCode={unit?.values.unit_code}
   selectedCodes={codes} onSelectionChange={(list,checked)=>setCodes(prev=>{
    const next=new Set(prev);for(const code of list)checked?next.add(code):next.delete(code);return next;
   })} onOpen={code=>onOpen(units.find(u=>u.unitCode===code).row.id)} disabled={busy}/>
  <small>Xuất theo bản xem trước. Vùng thiếu ảnh vẫn hiển thị khung trống.</small>
  <PosterExportControls exportScale={scale} setExportScale={setScale} exportDetailPngs={run} selectedUnit={current}
   isExporting={busy} sourceClass={ready?'ready':'loading'} exportUnits={selected} exportMessage={message} exportProgress={progress}/>
  {busy&&<button type="button" onClick={()=>controller.current.abort()}>Dừng xuất</button>}
 </div>
}
