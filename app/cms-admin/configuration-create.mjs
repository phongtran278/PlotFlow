// Hold a random key until a successful response. Same tab + same normalized
// create request reuses the key after network failure or refresh. Only the
// payload hash and opaque UUID are stored, never the form body.
export async function createWithRetryKey(api,path,body,storage=globalThis.sessionStorage){
 const canonical=JSON.stringify([path,Object.entries(body).sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>[key,sorted(value)])]);
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)));
 const slot='plotflow.cms.create.'+Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
 let key=storage.getItem(slot);
 if(!key){key=crypto.randomUUID();storage.setItem(slot,key);}
 let row;
 try{row=await api(path,{method:'POST',body,requestKey:key});}catch(e){
  if(e instanceof TypeError||e.message==='cms_unavailable'||e.message?.startsWith('CMS unavailable'))throw Error('creation_unconfirmed');
  throw e;
 }
 // Acknowledge only a valid creation response; network and malformed responses
 // leave the key available to retry. A failed cleanup must not mask success.
 if(!row||typeof row.id!=='string'||!row.id)throw Error('creation_response_unverified');
 try{if(storage.getItem(slot)===key)storage.removeItem(slot);}catch{}
 return row;
}

export function creationErrorMessage(error,lang){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 if(['creation_unconfirmed','creation_response_unverified'].includes(error.message))return t('Creation could not be confirmed. Retry with the same details.','Chưa xác nhận được đã tạo hay chưa. Hãy thử lại với cùng thông tin.');
 if(error.message==='body_too_large')return t('Content exceeds the storage limit. Shorten it before saving.','Nội dung vượt giới hạn lưu trữ. Hãy rút gọn rồi lưu lại.');
 if(error.message==='invalid_text')return t('Some characters are invalid. Review the pasted text before saving.','Có ký tự không hợp lệ. Hãy kiểm tra lại nội dung đã dán rồi lưu.');
 if(error.message==='mutation_unconfirmed')return t('Update could not be confirmed. Retry with the same details.','Chưa xác nhận được đã cập nhật. Hãy thử lại với cùng nội dung.');
 if(error.message==='mutation_retry_unavailable')return t('Updates are temporarily unavailable. Try again later.','Tạm thời chưa thể cập nhật. Vui lòng thử lại sau.');
 if(error.message==='creation_retry_unavailable')return t('Creation is temporarily unavailable. Please try again later.','Tạm thời chưa thể tạo. Vui lòng thử lại sau.');
 if(error.message==='idempotency_key_conflict')return t('This retry does not match the original request. Review before creating again.','Lần thử lại không khớp yêu cầu ban đầu. Hãy kiểm tra trước khi tạo lại.');
 return null;
}

const sorted=value=>Array.isArray(value)?value.map(sorted):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,sorted(value[k])])):value;
export async function mutationWithRetryKey(api,path,options,storage=globalThis.sessionStorage){
 const canonical=JSON.stringify(sorted({path,...options}));
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical)));
 const slot='plotflow.cms.mutation.'+Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
 let key=storage.getItem(slot);
 if(!key){key=crypto.randomUUID();storage.setItem(slot,key);}
 let row;
 try{row=await api(path,{...options,requestKey:key});}catch(e){
  if(e instanceof TypeError||e.message==='cms_unavailable'||e.message?.startsWith('CMS unavailable'))throw Error('mutation_unconfirmed');
  throw e;
 }
 if(!row||typeof row.id!=='string'||!row.id||row.lock_version!==options.version+1)throw Error('mutation_unconfirmed');
 try{if(storage.getItem(slot)===key)storage.removeItem(slot);}catch{}
 return row;
}
