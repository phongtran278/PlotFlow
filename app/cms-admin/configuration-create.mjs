// Hold a random key until a successful response. Same tab + same normalized
// create request reuses the key after network failure or refresh. Only the
// payload hash and opaque UUID are stored, never the form body.
export async function createWithRetryKey(api,path,body,storage=globalThis.sessionStorage){
 const canonical=JSON.stringify([path,Object.entries(body).sort(([a],[b])=>a.localeCompare(b))]);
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
