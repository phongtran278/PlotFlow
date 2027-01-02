// Immutable staging source snapshot and private project-scoped Azure persistence.
// This adapter never writes to the sales inventory or exposes source URLs to browsers.
import seed from './master-data/isp-2026-12-29.js';
import {AzureMediaUnavailable,createAzureMediaStore,azureMediaConfigured} from './azure-media.js';
import {CmsError} from './api.js';
const ISP='1913626a-9827-4f0e-bf36-53c54033b24b';
const TEAM='b568beb3-7c11-4ae2-8abf-46325270ac38';
const fail=(status,code)=>{throw new CmsError(status,code)};
const bytes=new TextEncoder().encode(JSON.stringify(seed));
const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const sameAsset=async (file,asset)=>file?.size===asset.bytes&&await hash(file.body)===asset.sha256;
// Workers' native fetch requires the global receiver; never detach it.
const workerFetch=(url,options)=>globalThis.fetch(url,options);
export const sourceBytes=async (asset,request=workerFetch)=>{
 const url=new URL(asset.source_url);
 const allowedSachi=url.hostname==='media.sachicloud.io.vn'&&/^\/store\/1080\/uploads\/2026\/10\/[A-Za-z0-9_-]+\.webp$/.test(url.pathname);
 const allowedDiscovery=url.hostname==='discovery.imperiasensapark.vn'&&/^\/assets\/[A-Za-z0-9_.-]+\.webp$/.test(url.pathname);
 if(url.protocol!=='https:'||(!allowedSachi&&!allowedDiscovery))fail(503,'master_asset_source_invalid');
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
 const envOk=env?.CMS_ENV==='staging'||(env?.CMS_ENV==='production'&&env?.CMS_PRODUCTION_READY==='1');
 if(!envOk||project!==ISP||team!==TEAM||row.kind!=='high-rise')fail(404,'not_found');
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
