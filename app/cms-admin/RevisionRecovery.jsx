import React,{useState} from 'react';
import {mergeRevision,verifyLatest,sameRevision} from './revision-merge.mjs';

// A conflict never performs a write. Only the editor's normal Save action
// can persist a reviewed draft, using the new lock version.
export function useRevisionRecovery({current,form,api,path,draftOf,immutable,prepare}){
 const [conflict,setConflict]=useState(null);
 const clear=()=>setConflict(null);
 const fetchLatest=async()=>{
  try{const latest=await api(path);
   verifyLatest(current,latest,draftOf(current),draftOf(latest),immutable);
   setConflict({latest,choices:{}});
  }catch{throw Error('revision_latest_unavailable');}
 };
 const recover=async error=>{
  if(error.message!=='revision_conflict'||!current)throw error;
  setConflict({latest:null,choices:{}});
  await fetchLatest();
 };
 const merged=conflict?.latest?mergeRevision(draftOf(current),form,draftOf(conflict.latest),conflict.choices):null;
 const choose=(key,choice)=>setConflict(old=>({...old,choices:{...old.choices,[key]:choice}}));
 const accept=async()=>{
  if(!merged?.draft||!conflict?.latest)return;
  const latest=conflict.latest,next=merged.draft;
  await prepare(latest,next,!sameRevision(next,draftOf(latest)));
  clear();
 };
 return {conflict,merged,choose,accept,recover,fetchLatest,clear};
}
const display=value=>typeof value==='string'?value:JSON.stringify(value,null,2);
export default function RevisionRecovery({lang,recovery,labels,busy,onRetry,onAccept,form}){
 const {conflict,merged,choose}=recovery;
 if(!conflict)return null;
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const download=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(form,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='cms-unsaved-draft.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 return <section className="cfg-box revision-recovery" aria-label={t('Version conflict','Xung đột phiên bản')}>
  <h3>{t('A newer version was saved','Đã có phiên bản mới')}</h3>
  <p>{t('Your draft is retained. Review the newer version before saving again. No changes are sent automatically.','Bản nháp của bạn vẫn còn. Hãy xem phiên bản mới trước khi lưu lại. CMS không tự ghi đè.')}</p>
  {!merged?<button type="button" disabled={busy} onClick={onRetry}>{t('Retry loading latest version','Tải lại phiên bản mới')}</button>:<>
   <p className="small">{t('Latest version','Phiên bản mới nhất')}: v{conflict.latest.lock_version}{conflict.latest.lifecycle?' · '+({draft:t('Draft','Nháp'),active:t('Ready','Sẵn sàng'),archived:t('Archived','Đã lưu trữ')}[conflict.latest.lifecycle]||conflict.latest.lifecycle):''}</p>
   {merged.changes.length===0&&<p>{t('Content is unchanged; the version or status has changed.','Nội dung không đổi; phiên bản hoặc trạng thái đã thay đổi.')}</p>}
   {merged.changes.map(c=><div key={c.key} className="revision-change">
    <strong>{labels[c.key]||c.key}</strong>
    {c.overlap?<><p className="small">{t('Both versions changed this part. Choose one.','Cả hai phiên bản đã sửa phần này. Chọn phần cần giữ.')}</p>
      <div className="revision-options">{['mine','latest'].map(choice=><label key={choice}><input type="radio" name={'revision-'+c.key} checked={c.choice===choice} disabled={busy} onChange={()=>choose(c.key,choice)}/>{choice==='mine'?t('Keep mine','Giữ của tôi'):t('Keep latest','Giữ bản mới')}</label>)}</div>
    </>:<p className="small">{c.choice==='mine'?t('Your change retained','Giữ chỉnh sửa của bạn'):t('Latest change retained','Giữ chỉnh sửa mới nhất')}</p>}
    <details open={c.overlap||undefined}><summary>{t('Compare content','So sánh nội dung')}</summary><div className="revision-values"><div><strong>{t('Mine','Của tôi')}</strong><pre>{display(c.mine)}</pre></div><div><strong>{t('Latest','Mới nhất')}</strong><pre>{display(c.latest)}</pre></div></div></details>
   </div>)}
   <button className="primary" type="button" disabled={busy||!merged.draft} onClick={onAccept}>{t('Review merged draft','Xem bản nháp đã ghép')}</button>
  </>}
  <button type="button" disabled={busy} onClick={download}>{t('Download my draft','Tải bản nháp của tôi')}</button>
 </section>;
}
