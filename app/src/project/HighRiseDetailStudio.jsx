import React,{useEffect,useMemo,useRef,useState} from 'react';
import {PFButton,PFTextField} from '../design-system/PlotFlowControls.jsx';
import {DetailWorkspaceFrame,DetailWorkspaceSidebar,DetailWorkspaceStage,DetailWorkspaceToolbar,DetailWorkspaceCanvas,DetailWorkspaceInspector,WorkspaceZoomControls} from '../product/WorkspaceFrames.jsx';
import {PRICE_ROWS,SLOT_LABELS,FIXED_SLOTS,formatPrice,draftForUnit} from './detail-design.mjs';
import './HighRiseDetailStudio.css';
import {Floorplan} from './MasterFloorplan.jsx';
import {masterAssetUrl} from './master-data.mjs';

const panels=[['content','Thông tin'],['prices','Giá'],['media','Hình ảnh'],['style','Kiểu chữ']];
const initialStyle={codeFont:'Georgia, serif',bodyFont:'Arial, sans-serif',codeSize:79,factSize:36,viewSize:24,singlePrice:78,multiPrice:38};
const valueLabels={code:'Mã căn',type:'Loại hình',gross:'DT tim tường (m²)',net:'DT thông thủy (m²)',view:'Hướng view',discount:'Chiết khấu (%)'};
function Input({name,value,onChange,...props}){return <PFTextField className="pf-workspace-field" label={name} value={value} onChange={e=>onChange(e.target.value)} {...props}/>}
function Asset({id,assets,extra=''}){const file=assets[id];const [failed,setFailed]=useState('');return <div className={'isp-asset '+extra+(file&&failed!==file.url?' loaded':'')}>{file&&failed!==file.url?<img src={file.url} alt={SLOT_LABELS[id]} onError={()=>setFailed(file.url)}/>:<div><span className="isp-placeholder-icon" aria-hidden="true"/><strong>{SLOT_LABELS[id]}</strong><small>{file?'Không tải được ảnh':'Chưa có ảnh'}</small></div>}</div>}
function Poster({draft,assets,style,posterRef,masterUnit,master,masterRoot}){
 const {fields:f,prices,count}=draft;let at=0;
 const css={'--isp-code-font':style.codeFont,'--isp-body-font':style.bodyFont,'--isp-code-size':style.codeSize+'px','--isp-fact-size':style.factSize+'px','--isp-view-size':style.viewSize+'px','--isp-single-price':style.singlePrice+'px','--isp-multi-price':style.multiPrice+'px'};
 const facts=[['LOẠI HÌNH',f.type],['DT TIM TƯỜNG',f.gross?f.gross+' m²':''],['DT THÔNG THỦY',f.net?f.net+' m²':''],['HƯỚNG VIEW',f.view]];
 return <article className="isp-poster is-wireframe-artwork" ref={posterRef} style={css} aria-label="Bản xem trước artboard">
  <Asset id="header" assets={assets} extra="isp-poster-header"/>
  <div className="isp-hero"><Asset id="hero" assets={assets}/>{f.discount!==''&&<div className="isp-ribbon"><span>CHIẾT KHẤU</span><b>{f.discount}%</b></div>}</div>
  <section className="isp-info"><div className="isp-code">{f.code||'—'}</div>{facts.map(([label,value],i)=><div className={'isp-fact '+(i===3?'view':'')} key={label}><span>{label}</span><b>{value||'—'}</b></div>)}</section>
  <section className="isp-poster-body"><div className={'isp-price-grid '+(count===1?'single':'')}>{PRICE_ROWS[count].map((n,i)=><div className="isp-price-row" key={i}>{prices.slice(at,at+=n).map((p,j)=><div className="isp-price" key={j}>{count===1?<><div className="isp-price-heading"><span>{p.label||'GIÁ'}</span>{p.note&&<small>{p.note}</small>}</div><b>{formatPrice(p.amount)}</b></>:<><span>{p.label||'GIÁ'}</span><b>{formatPrice(p.amount)}</b>{p.note&&<small>{p.note}</small>}</>}</div>)}</div>)}</div>
  <div className="isp-art-media">{masterUnit?<Floorplan key={masterUnit.floor_asset} unit={masterUnit} assets={master.assets} root={masterRoot}/>:<Asset id="floor" assets={assets}/>}<Asset id="layout" assets={assets}/><div className="isp-interior-col"><Asset id="interior1" assets={assets}/><Asset id="interior2" assets={assets}/></div></div></section>
  <Asset id="amenities" assets={assets} extra="isp-amenities"/><Asset id="policy" assets={assets} extra="isp-policy"/>
 </article>
}
export default function HighRiseDetailStudio({model,rows,inventoryBusy,fileName,onImport,onDownload,fileError,storageError,embedded=false,selectedId,onSelect,master,masterRoot,inventoryControls,status,inventoryId}){
 const [chosen,setChosen]=useState(''),[search,setSearch]=useState(''),[panel,setPanel]=useState('content'),[style,setStyle]=useState(initialStyle),[assets,setAssets]=useState({}),[zoom,setZoom]=useState('fit'),[scale,setScale]=useState(.42),[height,setHeight]=useState(2048),[assetError,setAssetError]=useState('');
 const files=useRef({}),posterRef=useRef(null),canvasRef=useRef(null);
 const unit=rows.find(r=>r.id===(embedded?selectedId:chosen))??rows[0]??null;
 const masterUnit=unit?.master;
 const effectiveAssets={...assets,...(masterUnit?.layout_asset?{layout:{url:masterAssetUrl(masterRoot,masterUnit.layout_asset)}}:{})};
 const base=useMemo(()=>draftForUnit(model,unit),[model,unit]);
 const selection=unit?.id??'wireframe';
 const [edit,setEdit]=useState(null);
 const draft=edit?.key===selection?edit.value:base;
 const update=fn=>setEdit({key:selection,value:fn(draft)});
 const changeField=(k,v)=>update(d=>({...d,fields:{...d.fields,[k]:v}}));
 const changePrice=(i,k,v)=>update(d=>({...d,prices:d.prices.map((p,j)=>i===j?{...p,[k]:v}:p)}));
 const clearUnitAssets=()=>{const next={...files.current};for(const k of Object.keys(next)){if(!FIXED_SLOTS.includes(k)){URL.revokeObjectURL(next[k].url);delete next[k];}}files.current=next;setAssets(next)};
 // Inventory reloads and changes of selected unit must not carry unverified unit-specific artwork across units.
 const previous=useRef(selection);
 useEffect(()=>{if(previous.current!==selection){previous.current=selection;clearUnitAssets();setEdit(null)}},[selection]);
 useEffect(()=>()=>Object.values(files.current).forEach(f=>URL.revokeObjectURL(f.url)),[]);
 useEffect(()=>{
  const p=posterRef.current,c=canvasRef.current;if(!p||!c)return;
  const measure=()=>{setHeight(p.offsetHeight);setScale(Math.min(1,Math.max(.12,Math.min((c.clientWidth-32)/1152,(c.clientHeight-32)/p.offsetHeight))))};
  const observer=new ResizeObserver(measure);observer.observe(p);observer.observe(c);measure();return()=>observer.disconnect();
 },[]);
 const activeScale=zoom==='fit'?scale:Number(zoom);
 const upload=(key,file)=>{
  setAssetError('');if(!file)return;
  if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>25*1024*1024){setAssetError('Chọn PNG, WebP hoặc JPEG không quá 25 MB.');return}
  if(files.current[key])URL.revokeObjectURL(files.current[key].url);
  const next={...files.current,[key]:{url:URL.createObjectURL(file),name:file.name}};files.current=next;setAssets(next);
 };
 const remove=key=>{const next={...files.current};if(next[key])URL.revokeObjectURL(next[key].url);delete next[key];files.current=next;setAssets(next)};
 const visible=rows.filter(r=>String(r.values.unit_code??'').toLowerCase().includes(search.toLowerCase()));
 const boundedZoom=value=>Math.min(2.5,Math.max(.12,value));
 const missing=Object.keys(SLOT_LABELS).filter(k=>!effectiveAssets[k]&&!(k==='floor'&&masterUnit)).length;
 const normalUrl='/admin?'+new URLSearchParams({workspace:model.id,team:model.teamId,lang:'vi'});
 return <DetailWorkspaceFrame data-workspace-adapter="configured" data-detail-inventory={inventoryId||''} className={embedded?"":"pf-workspace-standalone"}>
  <DetailWorkspaceSidebar aria-label="Danh sách căn">
   <div><h1>PlotFlow</h1><p>{model.name}</p></div>
   {!embedded&&<a className="pf-ds-button is-secondary" href={normalUrl}>Giỏ hàng & mặt bằng</a>}
   {inventoryControls}{status}
   {!embedded&&<><label className="pf-workspace-field">Nhập giỏ hàng CSV<input type="file" accept=".csv,text/csv" disabled={inventoryBusy} onChange={onImport}/></label><PFButton onClick={onDownload}>Tải mẫu CSV</PFButton></>}
   {fileError&&<p role="alert" className="pf-workspace-error">{fileError}</p>}{storageError&&<p role="alert" className="pf-workspace-error">{storageError}</p>}{fileName&&<p className="pf-workspace-note">{fileName}</p>}
   <div className="unit-list-header"><span>Căn hộ</span><strong>{rows.length} căn</strong></div>
   <PFTextField className="pf-workspace-field" label="Tìm mã căn" placeholder="Tìm mã căn…" value={search} onChange={event=>setSearch(event.target.value)}/>
   <div className="unit-selector">
    {visible.map(row=><button type="button" key={row.id} className={'unit-select '+(unit?.id===row.id?'active':'')} aria-pressed={unit?.id===row.id} onClick={()=>embedded?onSelect?.(row.id):setChosen(row.id)}>
      <strong>{row.values.unit_code}</strong><span>{row.master?'Tòa '+row.master.tower+' · Tầng '+row.master.floor:model.hierarchy.map(level=>row.values[level.fieldId]).filter(Boolean).join(' · ')}</span>
    </button>)}
    {!rows.length&&<p className="pf-workspace-note">Chưa có dữ liệu căn. Artboard đang ở chế độ wireframe.</p>}
    {!!rows.length&&!visible.length&&<p className="pf-workspace-note">Không tìm thấy căn.</p>}
   </div>
  </DetailWorkspaceSidebar>
  <DetailWorkspaceStage className="detail-preview-stage">
   <DetailWorkspaceToolbar><div><span>COMPONENT PREVIEW</span><h2>PlotFlow Preview</h2></div>
    <div className="stage-actions"><strong>{draft.fields.code||'Wireframe'}</strong><WorkspaceZoomControls scale={activeScale} onFit={()=>{setZoom('fit');if(canvasRef.current){canvasRef.current.scrollLeft=0;canvasRef.current.scrollTop=0;}}} onStep={delta=>setZoom(boundedZoom(activeScale+delta))} onActual={()=>setZoom(1)}/></div>
   </DetailWorkspaceToolbar>
   <DetailWorkspaceCanvas>
    <div className="plotflow-poster-host" style={{display:'contents'}}>
     <div className="layout-studio pf-workspace-artwork">
      <div className="pf-workspace-artwork-scroll" ref={canvasRef}>
       <div className="pf-workspace-artboard-paper" style={{width:1152*activeScale,height:height*activeScale}}>
        <div className="pf-workspace-artboard-scale" style={{transform:'scale('+activeScale+')'}}><Poster draft={draft} assets={effectiveAssets} style={style} posterRef={posterRef} masterUnit={masterUnit} master={master} masterRoot={masterRoot}/></div>
       </div>
      </div>
     </div>
    </div>
    <DetailWorkspaceInspector aria-label="Thiết kế">
     <div className="dock-heading"><span>DESIGN ASSIGNMENT</span><strong>{unit?.values.unit_code||'Wireframe'}</strong></div>
     <nav className="pf-workspace-inspector-tabs" aria-label="Điều chỉnh artboard">{panels.filter(([id])=>!embedded||id==='content'||id==='prices').map(([id,label])=><PFButton key={id} aria-pressed={panel===id} onClick={()=>setPanel(id)}>{label}</PFButton>)}</nav>
     <div className="pf-workspace-inspector-content">
    {panel==='content'&&<><h3>Thông tin căn hộ</h3>{Object.entries(valueLabels).map(([k,label])=><Input key={k} name={label} value={draft.fields[k]} onChange={v=>changeField(k,v)} maxLength={k==='view'?100:40}/>)}{masterUnit&&<><p className="pf-workspace-note">Ban công: {masterUnit.balcony} · Layout: {masterUnit.layout_code}</p>{!masterUnit.layout_asset&&<p className="pf-workspace-note">Chủ đầu tư chưa cung cấp ảnh layout của căn này.</p>}{masterUnit.floor_label_status!=='explicit'&&<p className="pf-workspace-note">Nhãn tầng cần đối chiếu với bảng hàng.</p>}</>}<p className="pf-workspace-note">Tên view độc lập với hướng la bàn. Chưa tự suy đoán từ mã căn.</p></>}
    {panel==='prices'&&<><h3>Bố cục giá</h3><div className="pf-workspace-price-count" aria-label="Số giá">{[1,2,3,4,5,6].map(n=><button key={n} aria-pressed={draft.count===n} onClick={()=>update(d=>({...d,count:n}))}>{n}</button>)}</div>{draft.prices.slice(0,draft.count).map((p,i)=><fieldset key={i}><legend>Giá {i+1}</legend><Input name="Tên giá" value={p.label} maxLength={50} onChange={v=>changePrice(i,'label',v)}/><Input name="Số tiền (VNĐ)" value={p.amount} maxLength={23} inputMode="numeric" onChange={v=>changePrice(i,'amount',v)}/><Input name="Ghi chú" value={p.note} maxLength={100} onChange={v=>changePrice(i,'note',v)}/>{p.amount&&formatPrice(p.amount)==='Không hợp lệ'&&<p className="pf-workspace-error">Số tiền không hợp lệ.</p>}</fieldset>)}</>}
    {panel==='media'&&<><h3>Tài nguyên PNG</h3><p className="pf-workspace-note">Chọn ảnh gốc cho từng vùng, không tải lên server. Vị trí highlight chưa tự động.</p>{assetError&&<p role="alert" className="pf-workspace-error">{assetError}</p>}{Object.entries(SLOT_LABELS).map(([k,label])=><div className="pf-workspace-asset-control" key={k}><label className="pf-workspace-field">{label}<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>{upload(k,e.target.files?.[0]);e.target.value=''}}/></label>{assets[k]&&<div className="pf-workspace-file"><span>{assets[k].name}</span><button aria-label={'Xóa '+label} onClick={()=>remove(k)}>×</button></div>}</div>)}</>}
    {panel==='style'&&<><h3>Typography</h3>{[['codeFont','Font mã căn'],['bodyFont','Font nội dung']].map(([k,label])=><Input key={k} name={label} value={style[k]} maxLength={120} onChange={v=>setStyle(s=>({...s,[k]:v}))}/>)}{[['codeSize','Mã căn',20,100],['factSize','Thông tin',12,45],['viewSize','Hướng view',12,35],['singlePrice','Một giá',20,100],['multiPrice','Nhiều giá',18,60]].map(([k,label,min,max])=><Input key={k} name={label+' (px)'} type="number" min={min} max={max} value={style[k]} onChange={v=>{const x=Number(v);if(Number.isFinite(x)&&x>=min&&x<=max)setStyle(s=>({...s,[k]:x}))}}/>)}<PFButton onClick={()=>setStyle(initialStyle)}>Đặt lại kiểu chữ</PFButton><p className="pf-workspace-note">Font mặc định tạm thời cho đến khi nhận font gốc.</p></>}
     </div>
     <div className="pf-workspace-inspector-footer"><span>Bản xem trước · chưa lưu</span><PFButton onClick={()=>setEdit(null)}>Đặt lại nội dung</PFButton></div>
    </DetailWorkspaceInspector>
   </DetailWorkspaceCanvas>
   <div className="pf-workspace-canvas-status"><span>1152 × {height} px · chiều cao tự động</span><span>{missing} ảnh chưa nạp</span></div>
  </DetailWorkspaceStage>
 </DetailWorkspaceFrame>
}
