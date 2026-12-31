import React,{useEffect,useState} from 'react';
import {canonicalCanvasWebP} from './canvas-webp.mjs';
const ROOT='/v1/cms/admin/media';
const uploadError=(code,vi)=>{
 const messages={
  invalid_webp:['Ảnh bị lỗi hoặc không đọc được. Vui lòng chọn ảnh khác.','The image is corrupt or unreadable. Please choose another image.'],
  media_too_large:['Ảnh vượt quá 3 MB sau khi tối ưu.','Optimized image exceeds 3 MB.'],
  invalid_media_metadata:['Kiểm tra lại tên ảnh, mô tả và bộ sưu tập.','Check image name, alt text and collection.'],
  media_quota_reached:['Kho ảnh đã đầy.','Media storage quota reached.'],
  'JPEG, PNG or WebP · max 20 MB':['Chỉ nhận JPEG, PNG hoặc WebP, tối đa 20 MB.','JPEG, PNG or WebP · max 20 MB'],
  'Image dimensions too large':['Kích thước ảnh quá lớn.','Image dimensions too large.'],
  'WebP optimization failed or image exceeds 3 MB':['Không tối ưu được ảnh hoặc ảnh vượt quá 3 MB.','WebP optimization failed or image exceeds 3 MB.'],
  media_decoder_unavailable:['Chưa thể kiểm tra ảnh lúc này. Vui lòng thử lại sau.','Image validation is temporarily unavailable. Please try again later.'],
 };
 return messages[code]?.[vi?0:1]||(vi?'Chưa tải được ảnh. Vui lòng kiểm tra file và thử lại.':'Upload failed. Please check the file and try again.');
};
export async function fetchMedia(){const r=await fetch(ROOT,{credentials:'same-origin',cache:'no-store'});const d=await r.json();if(!r.ok)throw Error(d.error||'Media unavailable');return d.assets;}
async function optimize(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('JPEG, PNG or WebP · max 20 MB');
 const bitmap=await createImageBitmap(file);try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)throw Error('Image dimensions too large');
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.85));if(!blob||blob.type!=='image/webp'||blob.size>3*1024*1024)throw Error('WebP optimization failed or image exceeds 3 MB');
  return new Blob([canonicalCanvasWebP(new Uint8Array(await blob.arrayBuffer()))],{type:'image/webp'});
 }finally{bitmap.close();}
}
export default function MediaLibrary({lang,canEdit}){
 const vi=lang==='vi',[assets,setAssets]=useState([]),[file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[name,setName]=useState(''),[alt,setAlt]=useState(''),[collection,setCollection]=useState('Journal'),[filter,setFilter]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const refresh=()=>fetchMedia().then(setAssets).catch(e=>setError(e.message));useEffect(()=>{void refresh()},[]);
 const upload=async e=>{e.preventDefault();if(busy||!file)return;setBusy(true);setError('');setNotice('');
  try{const blob=await optimize(file),r=await fetch(ROOT,{method:'POST',credentials:'same-origin',headers:{'content-type':'image/webp','x-cms-media':encodeURIComponent(JSON.stringify({name,alt,collection}))},body:blob});const d=await r.json();if(!r.ok)throw Error(d.error||'Upload failed');setAssets(a=>[d,...a.filter(x=>x.id!==d.id)]);setFile(null);setFileKey(x=>x+1);setName('');setAlt('');setNotice(r.status===200?(vi?'Ảnh đã có trong kho, dùng lại ảnh này.':'Existing image reused.'):(vi?'Ảnh đã lưu trong kho CMS.':'Image saved to CMS storage.'));}catch(e){setError(uploadError(e.message,vi));}finally{setBusy(false);}
 };
 const shown=assets.filter(a=>(a.name+' '+a.alt+' '+a.collection).toLowerCase().includes(filter.toLowerCase()));
 return <section className="panel media-library"><div className="section-head"><h2>{vi?'Thư viện hình ảnh':'Media library'}</h2><button type="button" onClick={refresh}>{vi?'Làm mới':'Refresh'}</button></div>
 {error&&<p role="alert" className="alert">{error}</p>}{notice&&<p role="status" className="success">{notice}</p>}
 {canEdit&&<form className="media-upload" onSubmit={upload}><label>{vi?'Chọn ảnh (JPEG, PNG, WebP)':'Choose image (JPEG, PNG, WebP)'}<input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" required={!file} disabled={busy} onChange={e=>{const f=e.target.files?.[0];setFile(f||null);if(f)setName(f.name.replace(/\.[^.]+$/,'').slice(0,160));}}/></label>
 <label>{vi?'Tên ảnh':'Image name'}<input required maxLength={160} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
 <label>{vi?'Mô tả ảnh (alt text)':'Alt text'}<input required maxLength={240} value={alt} disabled={busy} onChange={e=>setAlt(e.target.value)}/></label>
 <label>{vi?'Bộ sưu tập':'Collection'}<input required maxLength={80} value={collection} disabled={busy} onChange={e=>setCollection(e.target.value)}/></label>
 <p className="small">{vi?'Ảnh được tối ưu WebP, cạnh dài tối đa 1920 px, không lưu file gốc.':'WebP optimized; max 1920 px edge. Original not retained.'}</p><button className="primary" disabled={busy||!file} type="submit">{busy?(vi?'Đang tải…':'Uploading…'):(vi?'Tải ảnh lên':'Upload image')}</button></form>}
 <label>{vi?'Tìm theo tên hoặc bộ sưu tập':'Search by name or collection'}<input value={filter} onChange={e=>setFilter(e.target.value)}/></label>
 <div className="media-grid">{shown.map(a=><article className="media-card" key={a.id}><img src={ROOT+'/'+a.id} alt={a.alt} loading="lazy"/><strong>{a.name}</strong><small>{a.collection} · {a.width}×{a.height} · {Math.ceil(a.bytes/1024)} KB</small><p>{a.alt}</p></article>)}</div>
 {!shown.length&&<p>{vi?'Chưa có ảnh phù hợp.':'No matching images.'}</p>}
 </section>;
}
