// Staging-only tenant-scoped media library. Private per team/project; never exposed publicly.
import {createPayloadHash} from './create-receipt.js';
import {CmsError} from './api.js';
import {MAX_MEDIA,inspectWebP,mediaEnabled} from './media.js';
import {AzureMediaUnavailable,createAzureMediaStore} from './azure-media.js';

const fail=(status,code)=>{throw new CmsError(status,code);};
const ROOT='/v1/cms/admin/team-media';
const ID='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const LIST=new RegExp('^'+ROOT+'/teams/('+ID+')/projects/('+ID+')$');
const ITEM=new RegExp('^'+ROOT+'/teams/('+ID+')/projects/('+ID+')/('+ID+')$');
const ARCHIVE=new RegExp('^'+ROOT+'/teams/('+ID+')/projects/('+ID+')/('+ID+')/archive$');
export const TEAM_MEDIA_CATEGORIES=['masterplan','floorplan','gallery','document','other'];

export function teamMediaRoute(path){
 let m=LIST.exec(path);if(m)return {team:m[1],project:m[2],list:true};
 m=ITEM.exec(path);if(m)return {team:m[1],project:m[2],asset:m[3]};
 m=ARCHIVE.exec(path);if(m)return {team:m[1],project:m[2],asset:m[3],archive:true};
 return null;
}

export const teamMediaKey=(teamId,projectId,assetId)=>`tenants/${teamId}/projects/${projectId}/${assetId}.webp`;

export function teamMediaMetadata(raw){
 try{
  const m=JSON.parse(decodeURIComponent(raw||''));
  if(!m||typeof m!=='object'||Array.isArray(m)||Object.keys(m).sort().join(',')!=='alt,category,name')throw Error();
  const out={};
  for(const [k,max] of [['name',160],['alt',240]]){
   const x=m[k];
   if(typeof x!=='string'||!x.trim()||x.length>max||/[\x00-\x1f\x7f\ud800-\udfff]/u.test(x))throw Error();
   out[k]=x.trim();
  }
  if(!TEAM_MEDIA_CATEGORIES.includes(m.category))throw Error();
  out.category=m.category;
  return out;
 }catch{fail(422,'invalid_media_metadata');}
}

async function boundedBody(request){
 if(Number(request.headers.get('content-length')||0)>MAX_MEDIA)fail(413,'media_too_large');
 if(!request.body)fail(422,'invalid_webp');
 const r=request.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await r.read();if(done)break;size+=value.byteLength;if(size>MAX_MEDIA){await r.cancel();fail(413,'media_too_large');}parts.push(value);}}finally{r.releaseLock();}
 const b=new Uint8Array(size);let offset=0;for(const part of parts){b.set(part,offset);offset+=part.byteLength;}
 return b;
}

export async function handleTeamMedia({request,env,match,repo,actor,reply,allowedMethod,decodeMedia}){
 if(!mediaEnabled(env))fail(404,'media_disabled');
 const params=new URL(request.url).searchParams;
 if(params.size)fail(422,'invalid_team_media');
 const store=env.CMS_MEDIA_TEST_STORE||createAzureMediaStore(env);

 if(match.list){
  allowedMethod(request,['GET','POST']);
  if(request.method==='GET')return reply(await repo.teamMediaList(actor,match.team,match.project));
  if(request.headers.get('content-type')!=='image/webp')fail(415,'webp_required');
  const meta=teamMediaMetadata(request.headers.get('x-cms-team-media'));
  const bytes=await boundedBody(request),dimensions=inspectWebP(bytes);
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  const fingerprint=await createPayloadHash({teamId:match.team,projectId:match.project,...meta,sha256});
  const id=fingerprint.slice(0,8)+'-'+fingerprint.slice(8,12)+'-4'+fingerprint.slice(13,16)+'-8'+fingerprint.slice(17,20)+'-'+fingerprint.slice(20,32);
  const storageKey=teamMediaKey(match.team,match.project,id);
  const asset={id,...meta,...dimensions,bytes:bytes.length,sha256,storageKey};
  if(typeof decodeMedia!=='function')fail(503,'media_decoder_unavailable');
  let decoded;try{decoded=await decodeMedia(bytes);}catch{fail(503,'media_decoder_unavailable');}
  if(!decoded||decoded.width!==dimensions.width||decoded.height!==dimensions.height)fail(422,'invalid_webp');
  const ensureObject=async(reused)=>{
   try{
    if(!reused){
     const stored=await store.put(storageKey,bytes,{httpMetadata:{contentType:'image/webp'},sha256,storageClass:'Standard',onlyIf:{etagDoesNotMatch:'*'}});
     if(stored)return;
    }
    const object=await store.get(storageKey);
    if(!object||object.size!==bytes.length||!object.checksums?.sha256||Array.from(new Uint8Array(object.checksums.sha256),x=>x.toString(16).padStart(2,'0')).join('')!==sha256)fail(503,'media_storage_integrity_unavailable');
   }catch(e){
    if(e instanceof CmsError)throw e;
    const stage=e instanceof AzureMediaUnavailable?e.stage:'';
    fail(503,['token_transport','token_timeout','token_runtime','token_redirect','token_credentials','token_scope','token_rejected','token_response','blob_auth','blob_permission','blob_access','blob_forbidden','integrity'].includes(stage)?'media_storage_'+stage+'_unavailable':'media_storage_write_unavailable');
   }
  };
  const result=await repo.teamMediaUpload(actor,match.team,match.project,asset,ensureObject);
  return reply(result.row,result.reused?200:201);
 }

 if(match.archive){
  allowedMethod(request,['POST']);
  return reply(await repo.teamMediaArchive(actor,match.team,match.project,match.asset));
 }

 allowedMethod(request,['GET','HEAD']);
 const row=await repo.teamMediaGet(actor,match.team,match.project,match.asset);
 const expectedKey=teamMediaKey(match.team,match.project,match.asset);
 if(row.storage_key!==expectedKey)fail(404,'media_not_found');
 const object=await store.get(expectedKey);
 if(!object||object.size!==row.bytes||!object.checksums?.sha256||Array.from(new Uint8Array(object.checksums.sha256),x=>x.toString(16).padStart(2,'0')).join('')!==row.sha256)fail(404,'media_not_found');
 return new Response(request.method==='HEAD'?null:object.body,{headers:{
  'content-type':'image/webp',
  'content-length':String(row.bytes),
  'cache-control':'private, no-store',
  'x-content-type-options':'nosniff',
  'x-robots-tag':'noindex, nofollow',
  'content-security-policy':"default-src 'none'; sandbox",
  'content-disposition':'inline'
 }});
}
