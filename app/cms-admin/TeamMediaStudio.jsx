import React,{useEffect,useState} from 'react';
import {canonicalCanvasWebP} from './canvas-webp.mjs';

const MEDIA_ROOT='/v1/cms/admin/team-media';
const DEFAULT_TEAM='b568beb3-7c11-4ae2-8abf-46325270ac38';
const CATEGORIES=['masterplan','floorplan','gallery','document','other'];

const uploadError=(code,vi)=>{
 const messages={
  invalid_webp:['Ảnh bị lỗi hoặc không đọc được. Vui lòng chọn ảnh khác.','The image is corrupt or unreadable. Please choose another image.'],
  media_too_large:['Ảnh vượt quá 3 MB sau khi tối ưu.','Optimized image exceeds 3 MB.'],
  invalid_media_metadata:['Kiểm tra lại tên ảnh, mô tả và danh mục.','Check image name, alt text and category.'],
  media_quota_reached:['Hạn mức lưu trữ của team hoặc dự án đã đầy.','Team or project media quota reached.'],
  team_media_forbidden:['Vai trò hiện tại chỉ có quyền xem media dự án này.','Your current role is read-only for this project media.'],
  'JPEG, PNG or WebP · max 20 MB':['Chỉ nhận JPEG, PNG hoặc WebP, tối đa 20 MB.','JPEG, PNG or WebP · max 20 MB'],
  'Image dimensions too large':['Kích thước ảnh quá lớn.','Image dimensions too large.'],
  'WebP optimization failed or image exceeds 3 MB':['Không tối ưu được ảnh hoặc ảnh vượt quá 3 MB.','WebP optimization failed or image exceeds 3 MB.'],
  media_decoder_unavailable:['Chưa thể kiểm tra ảnh lúc này. Vui lòng thử lại sau.','Image validation is temporarily unavailable. Please try again later.'],
 };
 return messages[code]?.[vi?0:1]||(vi?'Chưa tải được ảnh. Vui lòng kiểm tra file và thử lại.':'Upload failed. Please check the file and try again.');
};

async function optimize(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('JPEG, PNG or WebP · max 20 MB');
 const bitmap=await createImageBitmap(file);
 try{
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40000000)throw Error('Image dimensions too large');
  const scale=Math.min(1,1920/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.85));
  if(!blob||blob.type!=='image/webp'||blob.size>3*1024*1024)throw Error('WebP optimization failed or image exceeds 3 MB');
  return new Blob([canonicalCanvasWebP(new Uint8Array(await blob.arrayBuffer()))],{type:'image/webp'});
 }finally{bitmap.close();}
}

export default function TeamMediaStudio({lang,api,onBusyChange,embedded=false,teamId='',projectId='',projectName=''}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const catLabel=c=>({masterplan:t('Masterplan','Mặt bằng tổng thể'),floorplan:t('Floorplan','Mặt bằng tầng/căn'),gallery:t('Gallery','Thư viện ảnh'),document:t('Document','Tài liệu'),other:t('Other','Khác')}[c]||c);
 const [teams,setTeams]=useState([]),[team,setTeam]=useState(teamId),[projects,setProjects]=useState([]),[project,setProject]=useState(projectId);
 const [data,setData]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [file,setFile]=useState(null),[fileKey,setFileKey]=useState(0),[name,setName]=useState(''),[alt,setAlt]=useState(''),[category,setCategory]=useState('masterplan'),[filter,setFilter]=useState('');

 const wrap=async fn=>{if(busy)return;setBusy(true);onBusyChange?.(true);setError('');setNotice('');try{await fn();}catch(e){setError(uploadError(e.message,vi));}finally{setBusy(false);onBusyChange?.(false);}};
 const loadMedia=async(tid,pid)=>{if(!tid||!pid){setData(null);return;}setData(await api(`/team-media/teams/${tid}/projects/${pid}`));};
 const loadProjects=async tid=>{
  setTeam(tid);setProject('');setProjects([]);setData(null);
  if(!tid)return;
  const r=await api(`/configuration/teams/${tid}/projects`);
  const list=r.projects||[];
  setProjects(list);
  if(list.length){setProject(list[0].id);await loadMedia(tid,list[0].id);}
 };

 useEffect(()=>{
  let active=true;
  if(embedded){
   setTeam(teamId);setProject(projectId);setError('');setNotice('');
   if(teamId&&projectId)loadMedia(teamId,projectId).catch(e=>active&&setError(uploadError(e.message,vi)));
   return()=>{active=false;};
  }
  api('/configuration/teams').then(async r=>{if(!active)return;const list=r.teams||[];setTeams(list);if(list.length){const preferred=list.find(x=>x.id===DEFAULT_TEAM)||list[0];await loadProjects(preferred.id);}}).catch(e=>active&&setError(e.message));
  return()=>{active=false;};
 },[embedded,teamId,projectId]);

 const upload=e=>{
  e.preventDefault();
  if(!team||!project||!file)return;
  void wrap(async()=>{
   const blob=await optimize(file);
   const r=await fetch(`${MEDIA_ROOT}/teams/${team}/projects/${project}`,{
    method:'POST',
    credentials:'same-origin',
    headers:{'content-type':'image/webp','x-cms-team-media':encodeURIComponent(JSON.stringify({name,alt,category}))},
    body:blob
   });
   const d=await r.json();
   if(!r.ok)throw Error(d.error||'Upload failed');
   await loadMedia(team,project);
   setFile(null);setFileKey(x=>x+1);setName('');setAlt('');
   setNotice(r.status===200?t('Existing project asset reused.','Ảnh đã có trong dự án, dùng lại ảnh này.'):t('Project asset saved to isolated tenant storage.','Đã lưu ảnh vào kho lưu trữ riêng của team.'));
  });
 };

 const archive=id=>{
  if(!window.confirm(t('Archive this project asset? It will be hidden and free quota.','Lưu trữ ảnh dự án này? Ảnh sẽ bị ẩn và giải phóng dung lượng.')))return;
  void wrap(async()=>{
   await api(`/team-media/teams/${team}/projects/${project}/${id}/archive`,{method:'POST'});
   await loadMedia(team,project);
   setNotice(t('Asset archived.','Đã lưu trữ ảnh.'));
  });
 };

 const copyId=async id=>{
  try{await navigator.clipboard.writeText(id);setNotice(t('Asset ID copied.','Đã sao chép mã ảnh.'));}
  catch{setNotice(t('Asset ID: ','Mã ảnh: ')+id);}
 };

 const shown=(data?.assets||[]).filter(a=>(a.name+' '+a.alt+' '+a.category).toLowerCase().includes(filter.toLowerCase()));
 const mb=bytes=>(bytes/(1024*1024)).toFixed(bytes>0&&bytes<104858?2:1);

 const panel=team&&project&&<section className={(embedded?'team-media-embedded':'panel cfg-detail')+' media-library'}>
    <div className="section-head">
     <h2>{embedded?t('Project media library','Kho ảnh của dự án'):projects.find(x=>x.id===project)?.name}</h2>
     <button type="button" disabled={busy} onClick={()=>void wrap(()=>loadMedia(team,project))}>{t('Refresh','Làm mới')}</button>
    </div>
    {data&&<>
     <div className="quota-summary">
      <div><strong>{data.quota.team_assets} / {data.quota.max_assets}</strong><span>{t('Workspace assets','Tổng số ảnh')}</span></div>
      <div><strong>{mb(data.quota.team_bytes)} / {mb(data.quota.max_bytes)} MB</strong><span>{t('Storage used','Dung lượng đã dùng')}</span></div>
      <div><strong>{data.quota.project_assets} / {data.quota.max_project_assets}</strong><span>{t('Project assets','Ảnh dự án')}</span></div>
     </div>
     {!data.can_write&&<p className="small">{t('Read-only access for this project.','Bạn chỉ có quyền xem media của dự án này.')}</p>}
     {data.can_write&&<form className="media-upload" onSubmit={upload}>
      <label>{t('Choose image (JPEG, PNG, WebP)','Chọn ảnh (JPEG, PNG, WebP)')}
       <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" required={!file} disabled={busy} onChange={e=>{const f=e.target.files?.[0];setFile(f||null);if(f)setName(f.name.replace(/\.[^.]+$/,'').slice(0,160));}}/>
      </label>
      <label>{t('Asset name','Tên ảnh')}
       <input aria-label={t('Asset name','Tên ảnh')} required maxLength={160} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/>
      </label>
      <label>{t('Alt text','Mô tả ảnh (alt text)')}
       <input aria-label={t('Alt text','Mô tả ảnh (alt text)')} required maxLength={240} value={alt} disabled={busy} onChange={e=>setAlt(e.target.value)}/>
      </label>
      <label>{t('Category','Danh mục')}
       <select aria-label={t('Category','Danh mục')} value={category} disabled={busy} onChange={e=>setCategory(e.target.value)}>
        {CATEGORIES.map(c=><option key={c} value={c}>{catLabel(c)}</option>)}
       </select>
      </label>
      <p className="small">{t('Converted to WebP (max 1920 px, 3 MB). Stored privately per project.','Tối ưu sang WebP (tối đa 1920 px, 3 MB). Lưu riêng tư theo từng dự án.')}</p>
      <button className="primary" disabled={busy||!file} type="submit">{busy?t('Uploading…','Đang tải…'):t('Upload project asset','Tải ảnh dự án')}</button>
     </form>}
     <label>{t('Filter by name or category','Tìm theo tên hoặc danh mục')}
      <input value={filter} onChange={e=>setFilter(e.target.value)}/>
     </label>
     <div className="media-grid">
      {shown.map(a=><article className="media-card" key={a.id}>
       <img src={`${MEDIA_ROOT}/teams/${team}/projects/${project}/${a.id}`} alt={a.alt} loading="lazy"/>
       <strong>{a.name}</strong>
       <small>{catLabel(a.category)} · {a.width}×{a.height} · {Math.ceil(a.bytes/1024)} KB</small>
       <p>{a.alt}</p>
       <div className="controls">
        <button type="button" disabled={busy} onClick={()=>void copyId(a.id)}>{t('Copy ID','Sao chép mã')}</button>
        {data.can_write&&<button type="button" disabled={busy} onClick={()=>archive(a.id)}>{t('Archive','Lưu trữ')}</button>}
       </div>
      </article>)}
     </div>
     {!shown.length&&<p>{t('No project assets yet.','Chưa có ảnh nào trong dự án.')}</p>}
    </>}
   </section>;

 if(embedded)return <div className="team-media">{error&&<p role="alert" className="alert">{error}</p>}{notice&&<p role="status" className="success">{notice}</p>}{panel}</div>;

 return <div className="cfg-studio team-media">
  <p className="subtitle">{t('Private WebP assets per project with enforced storage quotas. Not exposed publicly.','Kho ảnh WebP riêng tư theo từng dự án với hạn mức dung lượng. Không công khai ra bên ngoài.')}</p>
  {error&&<p role="alert" className="alert">{error}</p>}
  {notice&&<p role="status" className="success">{notice}</p>}
  <div className="cfg-layout">
   <section className="panel cfg-sidebar">
    <h2>{t('Select workspace','Chọn dự án')}</h2>
    <label>{t('Team','Team')}
     <select aria-label={t('Team','Team')} value={team} disabled={busy} onChange={e=>void wrap(()=>loadProjects(e.target.value))}>
      <option value="">{t('Choose team','Chọn team')}</option>
      {teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
     </select>
    </label>
    {team&&<label>{t('Project','Dự án')}
     <select aria-label={t('Project','Dự án')} value={project} disabled={busy} onChange={e=>{const pid=e.target.value;setProject(pid);void wrap(()=>loadMedia(team,pid));}}>
      <option value="">{t('Choose project','Chọn dự án')}</option>
      {projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}
     </select>
    </label>}
   </section>
   {panel}
  </div>
 </div>;
}
