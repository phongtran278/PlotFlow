// Immutable staging source snapshot and private project-scoped Azure persistence.
// This adapter never writes to the sales inventory or exposes source URLs to browsers.
import seed from './master-data/isp-2026-12-29.js';
import {AzureMediaUnavailable,createAzureMediaStore,azureMediaConfigured} from './azure-media.js';
import {CmsError} from './api.js';
const ISP='1913626a-9827-4f0e-bf36-53c54033b24b';
const TEAM='b568beb3-7c11-4ae2-8abf-46325270ac38';
const fail=(status,code)=>{throw new CmsError(status,code)};
const posterArt=[
 {
  "slot": "header",
  "asset_id": "art_header_d89a1f6bb868",
  "bytes": 21354,
  "sha256": "d89a1f6bb868f250ba3b4764c7d7251fc742063e875dea1510bf9aab11eff4b4"
 },
 {
  "slot": "amenities",
  "asset_id": "art_amenities_c985cd027c59",
  "bytes": 116978,
  "sha256": "c985cd027c590e921297598d40f4bc015d77b4cb927ce4e80671bb925dd3511a"
 },
 {
  "slot": "policy",
  "asset_id": "art_policy_a0c10f3578b6",
  "bytes": 21676,
  "sha256": "a0c10f3578b62c381a653ad393093c18f32e4f500bae4e4e7be10bd04eb5f214"
 },
 {
  "slot": "tag",
  "asset_id": "art_tag_95ba38135b69",
  "bytes": 16522,
  "sha256": "95ba38135b691e546c57944a65f9b2a60eaf0ab021f9e97f114ea20195fe88d2"
 }
];
const bytes=new TextEncoder().encode(JSON.stringify(seed));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const sameAsset=async (file,asset)=>file?.size===asset.bytes&&await hash(file.body)===asset.sha256;
// Workers' native fetch requires the global receiver; never detach it.
const workerFetch=(url,options)=>globalThis.fetch(url,options);
export const sourceBytes=async (asset,request=workerFetch)=>{
 const url=new URL(asset.source_url);
 if(url.protocol!=='https:'||url.hostname!=='media.sachicloud.io.vn'||!/^\/store\/1080\/uploads\/2026\/10\/[A-Za-z0-9_-]+\.webp$/.test(url.pathname))fail(503,'master_asset_source_invalid');
 let res;
 try{res=await request(url.toString(),{redirect:'error',signal:AbortSignal.timeout(15000)});}
 catch{fail(503,'master_asset_source_transport');}
 if(!res.ok||!res.body)fail(503,'master_asset_source_unavailable');
 const reader=res.body.getReader();const out=new Uint8Array(asset.bytes);let offset=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>out.length){await reader.cancel();fail(503,'master_asset_integrity');}out.set(value,offset);offset+=value.length;}}catch(error){if(error instanceof CmsError)throw error;fail(503,'master_asset_source_transport');}finally{reader.releaseLock();}
 if(offset!==asset.bytes||await hash(out)!==asset.sha256)fail(503,'master_asset_integrity');
 return out;
};
// Offline recovery is limited to the exact original recorded in the immutable manifest.
export async function readVerifiedOriginal(request,asset){
 if(request.headers.get('content-type')!=='image/webp')fail(415,'master_original_webp_required');
 const length=request.headers.get('content-length');
 if(length!==null&&Number(length)!==asset.bytes)fail(422,'master_asset_integrity');
 if(!request.body)fail(422,'master_asset_integrity');
 const out=new Uint8Array(asset.bytes),reader=request.body.getReader();let offset=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>out.length){await reader.cancel();fail(422,'master_asset_integrity');}out.set(value,offset);offset+=value.length;}
 }catch(error){if(error instanceof CmsError)throw error;fail(400,'master_original_upload_invalid');}finally{reader.releaseLock();}
 if(offset!==asset.bytes||await hash(out)!==asset.sha256)fail(422,'master_asset_integrity');
 return out;
}
// Distinguish the explicit, bounded sync command from binary upload. Forwarding a
// bodyless POST through a service binding may create a non-null empty stream.
export async function readMasterAssetCommand(request,asset){
 if(request.headers.get('content-type')==='image/webp')return readVerifiedOriginal(request,asset);
 if(!request.body)return null;
 const reader=request.body.getReader();const out=new Uint8Array(64);let offset=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>out.length){await reader.cancel();fail(415,'master_original_webp_required');}out.set(value,offset);offset+=value.length;}
 }catch(error){if(error instanceof CmsError)throw error;fail(400,'master_original_upload_invalid');}finally{reader.releaseLock();}
 if(offset===0)return null;
 if(request.headers.get('content-type')?.split(';')[0].trim()==='application/json'){
  let command;try{command=JSON.parse(new TextDecoder().decode(out.subarray(0,offset)));}catch{fail(415,'master_original_webp_required');}
  if(command&&typeof command==='object'&&!Array.isArray(command)&&(Object.keys(command).length===0||(Object.keys(command).length===1&&command.action==='sync')))return null;
 }
 fail(415,'master_original_webp_required');
}
// Private, checksum-verified staging recovery bundle. Static originals have no public route.
export async function stagedOriginalBytes(env,asset){
 if(env?.CMS_ENV!=='staging'||!env.ADMIN_ASSETS)return null;
 const path='/private-isp-originals/'+encodeURIComponent(asset.asset_id)+'.webp';
 const response=await env.ADMIN_ASSETS.fetch(new Request('https://plotflow-ui-staging.phongtran7076.workers.dev'+path));
 if(response.status===404)return null;
 if(!response.ok)fail(503,'master_staged_original_unavailable');
 try{return await readVerifiedOriginal(response,asset);}
 catch{fail(503,'master_asset_integrity');}
}
export function expandMaster(data){
 const units=data.units.map(([unit_code,key,floor,record_origin,floor_label_status])=>({...data.records[key],unit_code,floor,record_origin,floor_label_status}));
 return {version:data.version,source:data.source,units,assets:data.assets.map(({asset_id,kind,width,height,bytes,sha256})=>({asset_id,kind,width,height,bytes,sha256}))};
}
export async function handleProjectMaster({request,env,repo,actor,team,project,assetId,reply,allowedMethod}){
 const row=await repo.configurationGet(actor,team,project);
 if(env?.CMS_ENV!=='staging'||project!==ISP||team!==TEAM||row.kind!=='high-rise')fail(404,'not_found');
 const canEdit=row.can_edit===true;
 const store=azureMediaConfigured(env)?createAzureMediaStore(env):null;
 const prefix='tenants/'+team+'/projects/'+project+'/master-data/'+seed.version+'/';
 const key=id=>prefix+id+'.webp';
 // Return only bounded diagnostics; never expose upstream errors or credentials.
 const storageOperation=async run=>{try{return await run();}catch(error){
  if(!(error instanceof AzureMediaUnavailable))throw error;
  const stage=error.stage;
  const known=['token_transport','token_timeout','token_runtime','token_redirect','token_credentials','token_scope','token_rejected','token_response','blob_auth','blob_permission','blob_access','blob_forbidden','integrity','storage','write'];
  fail(503,known.includes(stage)?'master_storage_'+stage+'_unavailable':'master_storage_unavailable');
 }};
 const get=async k=>store?storageOperation(()=>store.get(k)):null;
 const put=(k,body)=>storageOperation(()=>store.put(k,body));
 const persistOriginal=async(asset,body)=>{
  await put(key(asset.asset_id),body);
  const stored=await get(key(asset.asset_id));if(!await sameAsset(stored,asset))fail(503,'master_asset_integrity');
  return stored.body;
 };
 const ensureAsset=async asset=>{
  const old=await get(key(asset.asset_id));
  if(old){if(!await sameAsset(old,asset))fail(503,'master_asset_integrity');return old.body;}
  const body=await stagedOriginalBytes(env,asset)??await sourceBytes(asset);
  if(store)await persistOriginal(asset,body);
  return body;
 };
 if(assetId==='poster_art'){
  allowedMethod(request,['GET']);
  const files=await Promise.all(posterArt.map(async a=>({...a,ready:await sameAsset(await get(key(a.asset_id)),a)})));
  return reply({files,canUpload:!!store&&canEdit});
 }
 const art=posterArt.find(a=>a.asset_id===assetId);
 if(art){
  allowedMethod(request,['GET','POST']);
  if(request.method==='POST'){
   if(!canEdit)fail(403,'project_admin_required');
   if(!store)fail(503,'master_storage_unavailable');
   await persistOriginal(art,await readVerifiedOriginal(request,art));
   return reply({ok:true,assetId});
  }
  const file=await get(key(assetId));
  if(!await sameAsset(file,art))fail(404,'not_found');
  return new Response(file.body,{headers:{'content-type':'image/webp','cache-control':'private, max-age=86400','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
 }
 if(assetId){
  const asset=seed.assets.find(a=>a.asset_id===assetId);if(!asset)fail(404,'not_found');
  allowedMethod(request,['GET','POST']);
  if(request.method==='POST'){
   if(!canEdit)fail(403,'project_admin_required');if(!store)fail(503,'master_storage_unavailable');
   const body=await readMasterAssetCommand(request,asset);
   if(body)await persistOriginal(asset,body);else await ensureAsset(asset);
   return reply({ok:true,assetId});
  }
  // A read may fill an immutable, verified asset cache only. Never mutate the project configuration.
  const body=await ensureAsset(asset);
  return new Response(body,{headers:{'content-type':'image/webp','cache-control':'private, max-age=86400','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin'}});
 }
 allowedMethod(request,['GET','POST']);
 if(request.method==='POST'){
  if(!canEdit)fail(403,'project_admin_required');if(!store)fail(503,'master_storage_unavailable');
  // The client syncs individual originals first; publish only after verifying all thirty.
  for(let i=0;i<seed.assets.length;i+=6){const verified=await Promise.all(seed.assets.slice(i,i+6).map(async asset=>sameAsset(await get(key(asset.asset_id)),asset)));if(!verified.every(Boolean))fail(409,'master_assets_incomplete');}
  await put(prefix+'master.json',bytes);
 }
 const stored=await get(prefix+'master.json');
 if(stored&&await hash(stored.body)!==await hash(bytes))fail(503,'master_data_integrity');
 const data=stored?JSON.parse(new TextDecoder().decode(stored.body)):seed;
 return reply({...expandMaster(data),storage:stored?'azure':'snapshot',canEdit,canSync:!!store&&canEdit});
}
