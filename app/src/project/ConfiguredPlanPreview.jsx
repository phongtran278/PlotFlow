import React,{useEffect,useRef,useState} from 'react';
import {PFButton,PFSelect,PFPanel,PFTextField} from '../design-system/PlotFlowControls.jsx';
import {isWorkspaceId} from './configuredWorkspace.mjs';
import './ConfiguredPlanPreview.css';
import {markerDragPoint,movedMarker} from './planMarkerGeometry.mjs';

// Private project media only; versioned bindings never write legacy geometry.
export default function ConfiguredPlanPreview({api,model,scope,rows,inventoryId,inventoryVersion,lang,openUnit}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const [assets,setAssets]=useState([]),[error,setError]=useState(false),[assetsLoaded,setAssetsLoaded]=useState(false),[assetId,setAsset]=useState(''),[unitId,setUnit]=useState(''),[pins,setPins]=useState({}),[x,setX]=useState('50'),[y,setY]=useState('50'),[ready,setReady]=useState(false);
 const [saved,setSaved]=useState(null),[saving,setSaving]=useState(false),[loading,setLoading]=useState(false),[notice,setNotice]=useState(''),[dirty,setDirty]=useState(false);
 const imageRef=useRef(null),gesture=useRef(null),suppressClick=useRef(null);
 const [dragPreview,setDragPreview]=useState(null);
 const path='/team-media/teams/'+model.teamId+'/projects/'+model.id;
 const exactScope=model.hierarchy.length>0&&model.hierarchy.every(l=>l.fieldId&&scope[l.fieldId]);
 const scopeKey=JSON.stringify(model.hierarchy.map(l=>scope[l.fieldId]??''));
 const planPath='/configuration/teams/'+model.teamId+'/projects/'+model.id+'/plan/'+inventoryId;
 useEffect(()=>{
  if(!exactScope||!inventoryVersion)return;
  let live=true;setLoading(true);
  api(planPath+'?scope='+encodeURIComponent(scopeKey)).then(r=>{
   if(!live)return;
   if(r.inventoryVersion!==inventoryVersion||r.configurationVersion!==model.version)throw Error('inventory_changed');
   setSaved(r);setAsset(r.assetId??'');setPins(Object.fromEntries(r.pins.map(p=>[p.id,{x:p.x,y:p.y}])));
  }).catch(e=>{if(live&&e.message!=='not_found')setNotice(e.message);}).finally(()=>live&&setLoading(false));
  return()=>{live=false;};
 },[api,exactScope,inventoryVersion,model.version,planPath,scopeKey]);
 const persist=async()=>{
  if(!saved?.canEdit||!dirty||saving||!ready||!assetId||gesture.current)return;
  setSaving(true);setNotice('');
  try{
   const result=await api(planPath,{method:'PUT',body:{scope:JSON.parse(scopeKey),configurationVersion:model.version,inventoryVersion,expectedVersion:saved.version,assetId,pins:Object.entries(pins).map(([id,p])=>({id,...p}))}});
   setSaved(result);setDirty(false);setNotice(t('Floorplan saved.','Đã lưu mặt bằng.'));
  }catch(e){setNotice(e.message==='revision_conflict'?t('Another editor saved this floorplan. Reopen before saving again.','Có người vừa lưu mặt bằng. Mở lại trước khi lưu.'):e.message);}
  finally{setSaving(false);}
 };
 const editable=!saved||saved.canEdit;
 const canDrag=Boolean(saved?.canEdit&&ready&&!loading&&!saving&&saved.version<50);

 useEffect(()=>{let live=true;setAssets([]);setError(false);api(path).then(r=>{
  if(live){setAssets((Array.isArray(r.assets)?r.assets:[]).filter(a=>isWorkspaceId(a.id)&&['masterplan','floorplan'].includes(a.category)));setAssetsLoaded(true);}
 }).catch(()=>live&&setError(true));return()=>{live=false;};},[api,path]);
 const asset=assets.find(a=>a.id===assetId),selected=rows.find(r=>r.id===unitId);
 const valid=(a,b)=>a!==''&&b!==''&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Number(a)>=0&&Number(a)<=100&&Number(b)>=0&&Number(b)<=100;
 const place=(a,b)=>{if(!ready||!selected||!valid(a,b)||!editable||saving||loading)return;setDirty(true);setPins(old=>({...old,[selected.id]:{x:Number(a),y:Number(b)}}));};
 // Pointer capture keeps a drag on the same marker, including outside the image.
 // A transient preview never changes the saved draft until pointer release.
 const cancelDrag=e=>{
  const g=gesture.current;
  if(!g||e.pointerId!==g.pointerId)return;
  gesture.current=null;setDragPreview(null);
  if(g.moved)suppressClick.current=g.id;
 };
 const startDrag=(e,id)=>{
  if(gesture.current)return;
  suppressClick.current=null;
  if(!canDrag||!e.isPrimary||e.button!==0||!pins[id]||!imageRef.current)return;
  const rect=imageRef.current.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  gesture.current={id,pointerId:e.pointerId,start:pins[id],clientX:e.clientX,clientY:e.clientY,width:rect.width,height:rect.height,moved:false};
 };
 const getDragPoint=e=>{
  const g=gesture.current;
  if(!g||e.pointerId!==g.pointerId)return null;
  const dx=e.clientX-g.clientX,dy=e.clientY-g.clientY;
  g.moved=g.moved||movedMarker(dx,dy);
  return g.moved?markerDragPoint(g.start,dx,dy,g.width,g.height):null;
 };
 const moveDrag=e=>{
  if(!canDrag){cancelDrag(e);return;}
  const point=getDragPoint(e);
  if(point)setDragPreview({id:gesture.current.id,...point});
 };
 const endDrag=e=>{
  const g=gesture.current;
  if(!g||e.pointerId!==g.pointerId)return;
  const point=getDragPoint(e);
  gesture.current=null;setDragPreview(null);
  if(!g.moved)return;
  suppressClick.current=g.id;
  if(!canDrag||!point)return;
  if(point.x===g.start.x&&point.y===g.start.y)return;
  setPins(old=>({...old,[g.id]:point}));setDirty(true);setUnit(g.id);
  setX(String(point.x));setY(String(point.y));
 };
 const clickMarker=(e,id)=>{
  if(e.detail>0&&suppressClick.current===id){suppressClick.current=null;return;}
  openUnit?.(id);
 };
 return <PFPanel title={t('Floorplan designer','Thiết kế mặt bằng')}>
  <p>{saved?.canEdit?t('Select a unit and click on the floorplan to place its marker. Drag a marker to move it, or click it to open Detail. Save to keep changes.','Chọn căn rồi bấm lên mặt bằng để đặt điểm. Kéo điểm để di chuyển, hoặc bấm điểm để mở Chi tiết. Lưu để giữ thay đổi.'):saved?t('Click a marker to open Detail.','Bấm điểm để mở Chi tiết.'):t('Preview only until the saved inventory and floorplan feature are available.','Chỉ xem thử cho đến khi giỏ hàng được lưu và tính năng mặt bằng được bật.')}</p>
  {loading&&<p role="status">{t('Loading saved plan…','Đang tải mặt bằng…')}</p>}
  {notice&&<p role="status">{notice}</p>}
  {saved&&<span>{t('Plan version','Phiên bản mặt bằng')}: {saved.version}</span>}
  {saved&&dirty&&<p role="status">{t('Unsaved changes — save before leaving this floor.','Chưa lưu thay đổi — hãy lưu trước khi chuyển tầng.')}</p>}
  {saved?.assetId&&assetsLoaded&&!loading&&!assets.some(a=>a.id===saved.assetId)&&<p>{t('Saved image is unavailable or archived. Choose an active project image.','Ảnh đã lưu không khả dụng hoặc đã lưu trữ. Hãy chọn ảnh đang hoạt động.')}</p>}
  {!exactScope?<p>{t('Select every hierarchy level first.','Hãy chọn đầy đủ các cấp vị trí trước.')}</p>:error?<p>{t('Project media is unavailable.','Chưa truy cập được kho ảnh dự án.')}</p>:<>
   <PFSelect label={t('Plan image','Ảnh mặt bằng')} aria-label={t('Plan image','Ảnh mặt bằng')} value={assetId} disabled={!editable||loading||saving} onChange={e=>{if(Object.keys(pins).length&&!window.confirm(t('Change image and reset all markers?','Đổi ảnh và xóa toàn bộ điểm định vị?')))return;setAsset(e.target.value);setPins({});setReady(false);setDirty(true);}}>
    <option value="">{t('Select image','Chọn ảnh')}</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
   </PFSelect>
   {asset&&<>
    <PFSelect label={t('Marker unit','Căn cần định vị')} aria-label={t('Marker unit','Căn cần định vị')} value={unitId} onChange={e=>setUnit(e.target.value)}><option value="">{t('Select unit','Chọn căn')}</option>{rows.map(r=><option value={r.id} key={r.id}>{r.values.unit_code}</option>)}</PFSelect>
    <div className="pf-cw-plan-controls"><PFTextField label="X (%)" aria-label="X (%)" type="number" min="0" max="100" value={x} onChange={e=>setX(e.target.value)}/><PFTextField label="Y (%)" aria-label="Y (%)" type="number" min="0" max="100" value={y} onChange={e=>setY(e.target.value)}/><PFButton disabled={!editable||loading||saving||!selected||!ready||!valid(x,y)} onClick={()=>place(x,y)}>{t('Place marker','Đặt điểm')}</PFButton><PFButton disabled={!editable||loading||saving||!selected||!pins[selected?.id]} onClick={()=>{setPins(old=>Object.fromEntries(Object.entries(old).filter(([id])=>id!==selected.id)));setDirty(true);}}>{t('Remove selected marker','Xóa điểm căn đang chọn')}</PFButton><PFButton disabled={!editable||loading||saving||!Object.keys(pins).length} onClick={()=>{if(window.confirm(t('Clear all markers?','Xóa toàn bộ điểm?'))){setPins({});setDirty(true);}}}>{t('Clear markers','Xóa điểm')}</PFButton>{saved?.canEdit&&<PFButton variant="primary" disabled={!dirty||!ready||saving||loading||Boolean(dragPreview)||saved.version>=50} onClick={persist}>{t('Save floorplan','Lưu mặt bằng')}</PFButton>}</div>
    <div className="pf-cw-plan-image">
     <img ref={imageRef} draggable={false} key={asset.id} src={'/v1/cms/admin'+path+'/'+asset.id} alt={asset.alt||asset.name} onLoad={()=>setReady(true)} onError={()=>setReady(false)} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();if(!r.width||!r.height)return;const px=(e.clientX-r.left)/r.width*100,py=(e.clientY-r.top)/r.height*100;setX(px.toFixed(2));setY(py.toFixed(2));place(px,py);}}/>
     {ready&&rows.filter(r=>pins[r.id]).map(r=>{
      const dragging=dragPreview?.id===r.id,point=dragging?dragPreview:pins[r.id];
      return <button type="button" className="pf-cw-marker" data-movable={canDrag?'true':undefined} data-dragging={dragging?'true':undefined} key={r.id} style={{left:point.x+'%',top:point.y+'%'}} onPointerDown={e=>startDrag(e,r.id)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onClick={e=>clickMarker(e,r.id)} aria-label={t('Open unit ','Mở căn ')+r.values.unit_code}>{r.values.unit_code}</button>;
     })}
    </div>
   </>}
  </>}
 </PFPanel>;
}
