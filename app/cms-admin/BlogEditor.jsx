import React,{useEffect,useState} from 'react';
import {fetchMedia} from './MediaLibrary.jsx';
import {splitBody,parseLink,parseImage,headings} from '../../services/cms-api/src/blog-content.js';
const make=(type)=>({type,text:type==='link'?JSON.stringify({label:'',url:''}):''});
export default function BlogEditor({body,onChange,disabled,lang,mediaEnabled}){
 const [assets,setAssets]=useState([]),[pick,setPick]=useState(''),[mediaError,setMediaError]=useState('');
 useEffect(()=>{if(mediaEnabled)fetchMedia().then(setAssets).catch(e=>setMediaError(e.message));},[mediaEnabled]);
 const vi=lang==='vi', data=splitBody(body), blocks=data.blocks, active=blocks.length?blocks:[make('paragraph')];
 let meta=data.meta; if(body[0]?.type==='meta'){try{meta=JSON.parse(body[0].text);}catch{}}
 // Keep empty editor rows in React form state while editing; only remove them when saving.
 const edit=(m,b)=>onChange([{type:'meta',text:JSON.stringify(m)},...b]);
 const field=(i,value)=>edit(meta,active.map((b,j)=>i===j?{...b,text:value}:b));
 const move=(i,d)=>{const b=[...active],j=i+d;if(j<0||j>=b.length||b[i].type==='cover'||b[j].type==='cover')return;[b[i],b[j]]=[b[j],b[i]];edit(meta,b);};
 const strings={paragraph:vi?'Đoạn văn':'Paragraph',heading:vi?'Tiêu đề mục':'Heading',code:vi?'Mã nguồn':'Code',link:vi?'Liên kết':'Link'};
 const toc=headings(active);const addImage=cover=>{const a=assets.find(x=>x.id===pick);if(!a)return;const block={type:cover?'cover':'image',text:a.id+'|'+a.alt};edit(meta,cover?[block,...active.filter(b=>b.type!=='cover')]:[...active,block]);};
 return <div className="blog-editor">
  <label>{vi?'Danh mục':'Category'}<input value={meta.category} maxLength={80} readOnly={disabled} onChange={e=>edit({...meta,category:e.target.value},active)}/></label>
  <label>{vi?'Thẻ (phân cách bằng dấu phẩy)':'Tags (comma-separated)'}<input value={meta.tags.join(',')} maxLength={320} readOnly={disabled} onChange={e=>edit({...meta,tags:e.target.value.split(',').slice(0,8)},active)}/></label>
  <label>{vi?'Tóm tắt':'Summary'}<textarea rows={2} maxLength={240} readOnly={disabled} value={meta.summary} onChange={e=>edit({...meta,summary:e.target.value},active)}/></label>
  {toc.length>0&&<div className="editor-toc"><strong>{vi?'Mục lục':'Table of contents'}</strong><ol>{toc.map(h=><li key={h.id}>{h.text||'…'}</li>)}</ol></div>}
  <div className="block-stack">{active.map((b,i)=>{let link;if(b.type==='link'){try{link=JSON.parse(b.text);}catch{link={label:'',url:''};}}return <section className="content-block" key={i}>
   <div className="block-toolbar"><strong>{strings[b.type]||(b.type==='cover'?(vi?'Ảnh bìa':'Cover image'):(vi?'Hình ảnh':'Image'))}</strong><div className="block-actions">
    <button type="button" aria-label={(vi?'Di chuyển lên ':'Move up ')+(i+1)} disabled={disabled||i===0||b.type==='cover'||active[i-1]?.type==='cover'} onClick={()=>move(i,-1)}>↑</button>
    <button type="button" aria-label={(vi?'Di chuyển xuống ':'Move down ')+(i+1)} disabled={disabled||i===active.length-1||b.type==='cover'} onClick={()=>move(i,1)}>↓</button>
    <button type="button" disabled={disabled} aria-label={(vi?'Xóa khối ':'Remove block ')+(i+1)} onClick={()=>edit(meta,active.filter((_,j)=>i!==j))}>×</button></div></div>
   {['image','cover'].includes(b.type)?<>{parseImage(b.text)&&<img className='editor-image' src={'/v1/cms/admin/media/'+parseImage(b.text).id} alt={parseImage(b.text).alt}/>}<p>{parseImage(b.text)?.alt}</p></>:b.type==='link'?<><label>{vi?'Nhãn liên kết':'Link label'}<input value={link.label} readOnly={disabled} maxLength={160} onChange={e=>field(i,JSON.stringify({...link,label:e.target.value}))}/></label><label>HTTPS URL<input value={link.url} maxLength={2048} readOnly={disabled} onChange={e=>field(i,JSON.stringify({...link,url:e.target.value}))}/></label>{!parseLink(b.text)&&<small>{vi?'Chỉ chấp nhận đường dẫn HTTPS hợp lệ.':'Use a valid HTTPS URL.'}</small>}</>:<label>{b.type==='paragraph'&&i===0?(vi?'Văn bản thuần':'Plain text'):strings[b.type]+' '+(i+1)}<textarea rows={b.type==='heading'?2:5} maxLength={8000} readOnly={disabled} value={b.text} onChange={e=>field(i,e.target.value)}/></label>}
   </section>})}</div>
  {mediaEnabled&&<div className="media-picker"><label>{vi?'Chọn ảnh từ thư viện':'Choose library image'}<select disabled={disabled} value={pick} onChange={e=>setPick(e.target.value)}><option value=''>{vi?'Chọn ảnh…':'Select image…'}</option>{assets.map(a=><option key={a.id} value={a.id}>{a.name} · {a.collection}</option>)}</select></label>{mediaError&&<small>{mediaError}</small>}<div className='add-blocks'><button type='button' disabled={disabled||!pick||active.length>=99} onClick={()=>addImage(false)}>{vi?'Chèn ảnh':'Insert image'}</button><button type='button' disabled={disabled||!pick||active.length>=99} onClick={()=>addImage(true)}>{vi?'Chọn làm ảnh bìa':'Set as cover'}</button></div></div>}
  <div className="add-blocks" aria-label={vi?'Thêm khối':'Add block'}>{Object.keys(strings).map(type=><button key={type} type="button" disabled={disabled||active.length>=99} onClick={()=>edit(meta,[...active,make(type)])}>+ {strings[type]}</button>)}</div>
 </div>;
}
