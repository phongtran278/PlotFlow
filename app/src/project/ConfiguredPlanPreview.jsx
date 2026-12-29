import React,{useEffect,useState} from 'react';
import {PFButton,PFSelect,PFPanel,PFTextField} from '../design-system/PlotFlowControls.jsx';
import {isWorkspaceId} from './configuredWorkspace.mjs';
import './ConfiguredPlanPreview.css';

// Private project media only. Marker placement is a disposable design trial,
// not a persisted plan binding or a legacy geometry write.
export default function ConfiguredPlanPreview({api,model,scope,rows,lang,openUnit}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const [assets,setAssets]=useState([]),[error,setError]=useState(false),[assetId,setAsset]=useState(''),[unitId,setUnit]=useState(''),[pins,setPins]=useState({}),[x,setX]=useState('50'),[y,setY]=useState('50'),[ready,setReady]=useState(false);
 const path='/team-media/teams/'+model.teamId+'/projects/'+model.id;
 const exactScope=model.hierarchy.length>0&&model.hierarchy.every(l=>l.fieldId&&scope[l.fieldId]);
 const scopeKey=JSON.stringify(model.hierarchy.map(l=>scope[l.fieldId]??''));
 useEffect(()=>{let live=true;setAssets([]);setError(false);api(path).then(r=>{
  if(live)setAssets((Array.isArray(r.assets)?r.assets:[]).filter(a=>isWorkspaceId(a.id)&&['masterplan','floorplan'].includes(a.category)));
 }).catch(()=>live&&setError(true));return()=>{live=false;};},[api,path]);
 useEffect(()=>{setPins({});setUnit('');setReady(false);setAsset('');},[scopeKey,model.version]);
 const asset=assets.find(a=>a.id===assetId),selected=rows.find(r=>r.id===unitId);
 const valid=(a,b)=>a!==''&&b!==''&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Number(a)>=0&&Number(a)<=100&&Number(b)>=0&&Number(b)<=100;
 const place=(a,b)=>{if(!ready||!selected||!valid(a,b))return;setPins(old=>({...old,[selected.id]:{x:Number(a),y:Number(b)}}));};
 return <PFPanel title={t('Floorplan design trial','Thử bố trí mặt bằng')}>
  <p>{t('Select a complete location, then a private project image. Place trial unit markers; nothing is saved or exported.','Chọn đầy đủ vị trí, rồi chọn ảnh riêng của dự án. Đặt điểm căn để thử bố trí; không lưu hoặc xuất file.')}</p>
  {!exactScope?<p>{t('Select every hierarchy level first.','Hãy chọn đầy đủ các cấp vị trí trước.')}</p>:error?<p>{t('Project media is unavailable.','Chưa truy cập được kho ảnh dự án.')}</p>:<>
   <PFSelect label={t('Plan image','Ảnh mặt bằng')} aria-label={t('Plan image','Ảnh mặt bằng')} value={assetId} onChange={e=>{setAsset(e.target.value);setPins({});setReady(false);}}>
    <option value="">{t('Select image','Chọn ảnh')}</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
   </PFSelect>
   {asset&&<>
    <PFSelect label={t('Marker unit','Căn cần định vị')} aria-label={t('Marker unit','Căn cần định vị')} value={unitId} onChange={e=>setUnit(e.target.value)}><option value="">{t('Select unit','Chọn căn')}</option>{rows.map(r=><option value={r.id} key={r.id}>{r.values.unit_code}</option>)}</PFSelect>
    <div className="pf-cw-plan-controls"><PFTextField label="X (%)" aria-label="X (%)" type="number" min="0" max="100" value={x} onChange={e=>setX(e.target.value)}/><PFTextField label="Y (%)" aria-label="Y (%)" type="number" min="0" max="100" value={y} onChange={e=>setY(e.target.value)}/><PFButton disabled={!selected||!ready||!valid(x,y)} onClick={()=>place(x,y)}>{t('Place marker','Đặt điểm')}</PFButton><PFButton disabled={!Object.keys(pins).length} onClick={()=>setPins({})}>{t('Clear markers','Xóa điểm')}</PFButton></div>
    <div className="pf-cw-plan-image">
     <img key={asset.id} src={'/v1/cms/admin'+path+'/'+asset.id} alt={asset.alt||asset.name} onLoad={()=>setReady(true)} onError={()=>setReady(false)} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();if(!r.width||!r.height)return;const px=(e.clientX-r.left)/r.width*100,py=(e.clientY-r.top)/r.height*100;setX(px.toFixed(2));setY(py.toFixed(2));place(px,py);}}/>
     {ready&&rows.filter(r=>pins[r.id]).map(r=><button type="button" className="pf-cw-marker" key={r.id} style={{left:pins[r.id].x+'%',top:pins[r.id].y+'%'}} onClick={()=>openUnit?.(r.id)} aria-label={t('Open unit ','Mở căn ')+r.values.unit_code}>{r.values.unit_code}</button>)}
    </div>
   </>}
  </>}
 </PFPanel>;
}
