import React,{useEffect,useState} from 'react';
import {masterAssetUrl,matchMasterOriginals,uploadMasterOriginal} from './master-data.mjs';
import {ISP_PROJECT,SLOT_LABELS} from './detail-design.mjs';
import {PFButton} from '../design-system/PlotFlowControls.jsx';

export function usePosterArt(model,root){
 const enabled=model.id===ISP_PROJECT&&!!root;
 const [state,setState]=useState(null),[revision,reload]=useState(0);
 useEffect(()=>{
  if(!enabled)return;
  const controller=new AbortController();
  fetch(masterAssetUrl(root,'poster_art'),{credentials:'same-origin',cache:'no-store',signal:controller.signal})
   .then(async r=>{
    const data=await r.json();
    if(!r.ok||!Array.isArray(data.files))throw Error();
    if(!controller.signal.aborted)setState({...data,root});
   }).catch(()=>{if(!controller.signal.aborted)setState({root,error:true})});
  return ()=>controller.abort();
 },[root,enabled,revision]);
 const current=enabled&&state?.root===root?state:null;
 const files=current?.files||[];
 const artwork=Object.fromEntries(files.filter(a=>a.ready).map(a=>[a.slot,{url:masterAssetUrl(root,a.asset_id)}]));
 return {artwork,files,root,canUpload:current?.canUpload,error:current?.error,loading:enabled&&!current,retry:()=>reload(n=>n+1)};
}

export function PosterArtPanel({art}){
 const [busy,setBusy]=useState(false),[note,setNote]=useState('');
 if(art.loading)return <p role="status">Đang kiểm tra ảnh dự án…</p>;
 if(art.error)return <PFButton onClick={art.retry}>Tải lại ảnh dự án</PFButton>;
 if(!art.canUpload||art.files.every(a=>a.ready))return null;
 async function upload(form){
  setBusy(true);setNote('');
  try{
   const files=Array.from(form.elements.images.files);
   const raw=form.elements.urls.value.trim();
   if(raw)for(const line of raw.split(/\s+/)){
    if(!line.startsWith('data:image/webp;base64,')||line.length>200000)throw Error();
    files.push(new Blob([Uint8Array.from(atob(line.slice(23)),c=>c.charCodeAt(0))],{type:'image/webp'}));
   }
   const matched=await matchMasterOriginals(art.files,files);
   for(const {asset,file} of matched){
    if(!asset.ready)await uploadMasterOriginal(art.root,asset,file);
   }
   form.reset();setNote('Đã xác minh ảnh trong kho dự án.');art.retry();
  }catch{setNote('Chưa đồng bộ được. Kiểm tra file WebP gốc và thử lại.');art.retry()}
  finally{setBusy(false)}
 }
 return <details className="pf-workspace-note"><summary>Ảnh chung của poster · {Object.keys(art.artwork).length}/{art.files.length}</summary>
  <p>Còn thiếu {art.files.filter(a=>!a.ready).map(a=>SLOT_LABELS[a.slot]||'Tag chiết khấu').join(', ')}</p>
  <form onSubmit={e=>{e.preventDefault();upload(e.currentTarget)}}>
   <input type="file" aria-label="Ảnh WebP gốc" multiple accept="image/webp" name="images" disabled={busy}/>
   <details><summary>Nhập bằng Data URL</summary>
    <textarea name="urls" aria-label="Data URL WebP" maxLength={300000} placeholder="Mỗi ảnh WebP một dòng" disabled={busy}/>
   </details>
   <button className="pf-ds-button is-secondary" type="submit" disabled={busy}>{busy?'Đang đồng bộ…':'Đồng bộ ảnh poster'}</button>
   <p role="status">{note}</p>
  </form>
 </details>
}
