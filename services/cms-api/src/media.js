import {createPayloadHash} from './create-receipt.js';
import {CmsError} from './api.js';
import {AzureMediaUnavailable,azureMediaConfigured,createAzureMediaStore} from './azure-media.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
export const MAX_MEDIA=3*1024*1024;
const ADMIN='/v1/cms/admin/media', PUBLIC='/v1/cms/public/media';
const UUID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const mediaRoute=path=>path===ADMIN||new RegExp('^'+ADMIN+'/'+UUID+'$').test(path);
export const publicMediaRoute=path=>new RegExp('^'+PUBLIC+'/'+UUID+'$').test(path);
export const mediaEnabled=env=>(env.CMS_ENV==='staging'||(env.CMS_ENV==='production'&&env.CMS_PRODUCTION_READY==='1'))&&env.CMS_MEDIA_ENABLED==='1'&&(!!env.CMS_MEDIA_TEST_STORE||azureMediaConfigured(env));
const ascii=(b,o,n)=>String.fromCharCode(...b.subarray(o,o+n));
const u24=(b,o)=>b[o]+b[o+1]*256+b[o+2]*65536;
const validSize=(w,h)=>Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w<=1920&&h<=1920;
// Accept static canonical WebP only. Reject metadata, animation, arbitrary chunks,
// malformed framing and dimensions. The server also decodes pixels before storage.
export function inspectWebP(b){
 if(!(b instanceof Uint8Array)||b.byteLength<20||b.byteLength>MAX_MEDIA||ascii(b,0,4)!=='RIFF'||ascii(b,8,4)!=='WEBP')fail(422,'invalid_webp');
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(v.getUint32(4,true)!==b.byteLength-8)fail(422,'invalid_webp');
 let w=0,h=0,ext=null,alpha=false,seenImage=false;
 for(let p=12;p<b.length;){
  if(p+8>b.length)fail(422,'invalid_webp');const tag=ascii(b,p,4),n=v.getUint32(p+4,true),q=p+8,end=q+n,padded=end+(n%2);
  if(n===0||padded>b.length||(n%2&&b[end]!==0))fail(422,'invalid_webp');
  if(tag==='VP8X'){if(p!==12||n!==10||(b[q]&~16)||b[q+1]||b[q+2]||b[q+3])fail(422,'invalid_webp');ext={w:u24(b,q+4)+1,h:u24(b,q+7)+1,alpha:!!(b[q]&16)};}
  else if(tag==='ALPH'){if(!ext?.alpha||alpha||seenImage)fail(422,'invalid_webp');alpha=true;}
  else if(tag==='VP8 '){if(seenImage||n<10||(b[q]&1)||ascii(b,q+3,3)!=='\x9d\x01\x2a')fail(422,'invalid_webp');w=v.getUint16(q+6,true)&0x3fff;h=v.getUint16(q+8,true)&0x3fff;seenImage=true;}
  else if(tag==='VP8L'){if(seenImage||alpha||n<5||b[q]!==0x2f)fail(422,'invalid_webp');const bits=v.getUint32(q+1,true);if(bits>>>29)fail(422,'invalid_webp');w=(bits&0x3fff)+1;h=((bits>>>14)&0x3fff)+1;seenImage=true;}
  else fail(422,'invalid_webp');
  p=padded;
 }
 if(!seenImage||!validSize(w,h)||(ext&&(w!==ext.w||h!==ext.h)))fail(422,'invalid_webp');return {width:w,height:h};
}
export function mediaMetadata(raw){
 try{const m=JSON.parse(decodeURIComponent(raw||''));if(!m||Object.keys(m).sort().join(',')!=='alt,collection,name')throw Error();const out={};for(const [key,max] of [['name',160],['alt',240],['collection',80]]){const x=m[key];if(typeof x!=='string'||!x.trim()||x.length>max||/[\x00-\x1f\x7f\ud800-\udfff]/u.test(x))throw Error();out[key]=x.trim();}return out;}catch{fail(422,'invalid_media_metadata');}
}
async function boundedBody(request){
 if(Number(request.headers.get('content-length')||0)>MAX_MEDIA)fail(413,'media_too_large');
 if(!request.body)fail(422,'invalid_webp');
 const r=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;size+=value.byteLength;if(size>MAX_MEDIA){await r.cancel();fail(413,'media_too_large');}parts.push(value);}}finally{r.releaseLock();}
 const b=new Uint8Array(size);let offset=0;for(const part of parts){b.set(part,offset);offset+=part.byteLength;}return b;
}
const key=id=>'images/'+id+'.webp';
const json=(x,status=200)=>Response.json(x,{status,headers:{'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'}});
export async function handleMedia(request,env,repo,actor,canEdit=false,isPublic=false,decodeMedia){
 if(!mediaEnabled(env))fail(404,'media_disabled');
 const store=env.CMS_MEDIA_TEST_STORE||createAzureMediaStore(env);
 const path=new URL(request.url).pathname,id=path.split('/').pop(),list=path===ADMIN;
 if(list&&request.method==='GET')return json({assets:await repo.mediaList()});
 if(list&&request.method==='POST'){
  if(!canEdit)fail(403,'editor_required');
  if(request.headers.get('content-type')!=='image/webp')fail(415,'webp_required');
  const meta=mediaMetadata(request.headers.get('x-cms-media')),bytes=await boundedBody(request),dimensions=inspectWebP(bytes);
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  const fingerprint=await createPayloadHash({...meta,sha256});
  // Stable private object key permits recovery if Azure accepted the write but
  // PostgreSQL did not commit. Distinct captions/collections are distinct assets.
  const id=fingerprint.slice(0,8)+'-'+fingerprint.slice(8,12)+'-4'+fingerprint.slice(13,16)+'-8'+fingerprint.slice(17,20)+'-'+fingerprint.slice(20,32);
  const asset={id,...meta,...dimensions,bytes:bytes.length,sha256};
  if(typeof decodeMedia!=='function')fail(503,'media_decoder_unavailable');
  let decoded;try{decoded=await decodeMedia(bytes);}catch{fail(503,'media_decoder_unavailable');}
  if(!decoded||decoded.width!==dimensions.width||decoded.height!==dimensions.height)fail(422,'invalid_webp');
  const ensureObject=async(existing)=>{
   const k=key(existing?.id||asset.id);
   try{
    if(!existing){
     const stored=await store.put(k,bytes,{httpMetadata:{contentType:'image/webp'},sha256,storageClass:'Standard',onlyIf:{etagDoesNotMatch:'*'}});
     if(stored)return;
    }
    const object=await store.get(k);
    if(!object||object.size!==bytes.length||!object.checksums?.sha256||Array.from(new Uint8Array(object.checksums.sha256),x=>x.toString(16).padStart(2,'0')).join('')!==sha256)fail(503,'media_storage_integrity_unavailable');
   }catch(e){if(e instanceof CmsError)throw e;const stage=e instanceof AzureMediaUnavailable?e.stage:'';fail(503,['token_transport','token_timeout','token_runtime','token_redirect','token_credentials','token_scope','token_rejected','token_response','blob_auth','blob_permission','blob_access','blob_forbidden','integrity'].includes(stage)?'media_storage_'+stage+'_unavailable':'media_storage_write_unavailable');}
  };
  try{
   const result=await repo.mediaUpload(actor,asset,ensureObject);
   return json(result.row,result.reused?200:201);
  }catch(e){if(e instanceof CmsError)throw e;fail(503,'media_database_unavailable');}
  // Never delete a potentially committed object after an unknown outcome:
  // the next identical request can verify and reuse it.

 }
 if(list||!['GET','HEAD'].includes(request.method))fail(405,'method_not_allowed');
 const row=await repo.mediaGet(id,isPublic);if(!row)fail(404,'media_not_found');
 const object=await store.get(key(id));if(!object||object.size!==row.bytes||!object.checksums?.sha256||Array.from(new Uint8Array(object.checksums.sha256),x=>x.toString(16).padStart(2,'0')).join('')!==row.sha256)fail(404,'media_not_found');
 return new Response(request.method==='HEAD'?null:object.body,{headers:{'content-type':'image/webp','content-length':String(row.bytes),'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; sandbox",'content-disposition':'inline'}});
}
