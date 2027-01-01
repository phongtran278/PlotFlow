import React,{useEffect,useState,useRef} from 'react';
import {SaveDesignButton} from '../components/SaveDesignButton.jsx';

export function useWorkspaceDesign(api,path){
 const [session,setSession]=useState(null);
 const lock=useRef(false);
 useEffect(()=>{
  setSession(null);
  if(!path)return;
  const controller=new AbortController();
  api(path,{signal:controller.signal}).then(record=>{
   if(!controller.signal.aborted)setSession({path,...record,original:record.data,past:[],future:[],message:''});
  }).catch(()=>{if(!controller.signal.aborted)setSession({path,message:'Không tải được thiết kế. Đang xem dữ liệu gốc.'})});
  return ()=>controller.abort();
 },[path,api]);
 const active=path&&session?.path===path?session:null;
 const dirty=!!active?.data&&active.data!==active.original;
 const editable=!!active?.canEdit&&!active.saving;
 const change=fn=>setSession(s=>!s?.canEdit||s.saving||s.path!==path?s:{...s,data:fn(s.data),past:[...s.past.slice(-39),s.data],future:[],message:''});
 const history=(from,to)=>setSession(s=>!s?.[from]?.length||s.saving||s.path!==path?s:
   {...s,data:s[from].at(-1),[from]:s[from].slice(0,-1),[to]:[...s[to],s.data],message:''});
 async function save(){
  if(!editable||!dirty||lock.current)return;
  lock.current=true;
  const {scope,etag,data}=active;
  setSession(s=>({...s,saving:true,message:''}));
  try{
   const result=await api(path,{method:'PUT',body:{scope,etag,data},signal:AbortSignal.timeout(45000)});
   if(!result.etag||result.scope!==scope||JSON.stringify(result.data)!==JSON.stringify(data))throw Error('unconfirmed');
   setSession(s=>s?.path===path?{...s,etag:result.etag,original:data,saving:false,message:'Đã lưu thiết kế'}:s);
  }catch(e){
   setSession(s=>s?.path===path?{...s,saving:false,message:e.message==='revision_conflict'?'Đã có phiên bản mới. Bản nháp vẫn mở, chưa ghi đè.':'Lưu thất bại. Bản nháp vẫn mở.'}:s);
  }finally{lock.current=false}
 }
 useEffect(()=>{
  if(!path)return;
  const unload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
  const keys=e=>{
   if(!(e.ctrlKey||e.metaKey))return;
   if(e.key.toLowerCase()==='s'){e.preventDefault();save()}
   if(e.key.toLowerCase()==='z'&&!e.target.closest?.('input,textarea,[contenteditable]')){
    e.preventDefault();e.shiftKey?history('future','past'):history('past','future');
   }
  };
  window.addEventListener('beforeunload',unload);window.addEventListener('keydown',keys);
  return ()=>{window.removeEventListener('beforeunload',unload);window.removeEventListener('keydown',keys)};
 },[path,active]);
 if(!path)return null;
 return {data:active?.data,dirty,editable,change,save,saving:active?.saving,
  message:active?.message||(!active?'Đang tải thiết kế…':!active.canEdit?'Chỉ xem':dirty?'Chưa lưu':''),
  undo:active?.past?.length?()=>history('past','future'):null,
  redo:active?.future?.length?()=>history('future','past'):null};
}
export function DesignActions({design}){
 if(!design)return null;
 const showHistory=Boolean(design.editable&&(design.undo||design.redo));
 const showSave=Boolean(design.dirty||design.saving);
 if(!showHistory&&!showSave&&!design.message)return null;
 return <div className="pf-design-actions">
  {design.message&&<span role="status">{design.message}</span>}
  {showHistory&&<>
   <button type="button" aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)" disabled={!design.undo} onClick={design.undo}>↶</button>
   <button type="button" aria-label="Làm lại" title="Làm lại (Ctrl+Shift+Z)" disabled={!design.redo} onClick={design.redo}>↷</button>
  </>}
  {showSave&&<SaveDesignButton dirty={design.dirty} disabled={!design.dirty||!design.editable} onClick={design.save}>{design.saving?'Đang lưu…':'Lưu'}</SaveDesignButton>}
 </div>
}
export function applyDesign(base,patch){
 return {...base,fields:{...base.fields,...patch?.fields,code:base.fields.code},count:patch?.count??base.count,
  prices:base.prices.map((price,i)=>({...price,...patch?.prices?.[i]}))};
}
export function updatePoster(data,code,base,next){
 const old=data.units[code];
 const patch=old?.points?{points:old.points}:{};
 if(next){
  patch.fields=Object.fromEntries(Object.entries(next.fields).filter(([key,value])=>key!=='code'&&value!==base.fields[key]));
  patch.prices=next.prices.map((price,i)=>Object.fromEntries(Object.entries(price).filter(([key,value])=>value!==base.prices[i][key])));
  patch.count=next.count;
 }
 const units={...data.units,[code]:patch};
 if(!Object.keys(patch).length)delete units[code];
 return {...data,units};
}
