// Private per-environment Azure Blob container; no account key, SAS, user credential, or public URL.
import {createHash} from 'node:crypto';
const STAGING_ENDPOINT='https://plotflowstaging.blob.core.windows.net/plotflow-cms-media-staging/';
const ENDPOINT_PATTERN=/^https:\/\/[a-z0-9-]+\.blob\.core\.windows\.net\/[a-z0-9-]+\/$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBytes=3*1024*1024;
export function azureMediaEndpoint(env){
 if(env?.CMS_ENV==='staging')return STAGING_ENDPOINT;
 if(env?.CMS_ENV==='production'&&env?.CMS_PRODUCTION_READY==='1'){
  const prod=String(env.CMS_PRODUCTION_MEDIA_ENDPOINT||'').trim();
  if(ENDPOINT_PATTERN.test(prod))return prod;
 }
 return '';
}
export const azureMediaConfigured=env=>Boolean(azureMediaEndpoint(env))&&env.CMS_MEDIA_PROVIDER==='azure'&&uuid.test(env.CMS_AZURE_TENANT_ID||'')&&uuid.test(env.CMS_AZURE_CLIENT_ID||'')&&typeof env.CMS_AZURE_CLIENT_SECRET==='string'&&env.CMS_AZURE_CLIENT_SECRET.length>0;
let cached=null;
export class AzureMediaUnavailable extends Error { constructor(stage){super('Azure media storage unavailable');this.stage=stage;} }
const unavailable=(stage='storage')=>new AzureMediaUnavailable(stage);
// Keep native fetch bound to the Worker global; avoid forwarding credentials on redirects.
const workerFetch=(url,options)=>globalThis.fetch(url,options);
const boundedFetch=async(request,url,options,timeout,consume=async response=>response)=>{
 const ctrl=new AbortController();const timer=setTimeout(()=>ctrl.abort(),timeout);
 try{const response=await request(url,{...options,redirect:'manual',signal:ctrl.signal});return await consume(response);}
 catch(error){
  if(ctrl.signal.aborted||error?.name==='TimeoutError'||error?.name==='AbortError')throw unavailable('token_timeout');
  if(error?.name==='TypeError'&&/illegal invocation|not a function|incorrect this reference/i.test(String(error?.message||'')))throw unavailable('token_runtime');
  throw unavailable('token_transport');
 }finally{clearTimeout(timer);}
};
export function createAzureMediaStore(env,request=workerFetch){
 if(!azureMediaConfigured(env))throw unavailable();
 const endpoint=azureMediaEndpoint(env);
 const token=async()=>{
  const now=Date.now();
  if(cached?.env===env&&cached.until>now+60000)return cached.value;
  const url='https://login.microsoftonline.com/'+env.CMS_AZURE_TENANT_ID+'/oauth2/v2.0/token';
  const options={method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.CMS_AZURE_CLIENT_ID,client_secret:env.CMS_AZURE_CLIENT_SECRET,grant_type:'client_credentials',scope:'https://storage.azure.com/.default'}).toString()};
  let response;
  for(let attempt=0;attempt<2;attempt++){
   try{response=await boundedFetch(request,url,options,attempt===0?8000:12000,async res=>{const status=res.status;if(status>=300&&status<400){await res.body?.cancel();return {status,ok:false};}let data;try{data=await res.json();}catch(error){if(error?.name==='AbortError'||error?.name==='TimeoutError')throw error;}return {status,ok:res.ok,data};});break;}
   catch(error){if(attempt===1||!['token_timeout','token_transport'].includes(error.stage))throw error;}
  }
  if(response.status>=300&&response.status<400)throw unavailable('token_redirect');
  if(!response.ok){const code=response.data?.error;throw unavailable(code==='invalid_client'?'token_credentials':code==='invalid_scope'?'token_scope':'token_rejected');}const data=response.data;
  if(!data||typeof data.access_token!=='string'||!data.access_token||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<60)throw unavailable('token_response');
  cached={env,value:data.access_token,until:now+Math.min(3600,Number(data.expires_in))*1000};return cached.value;
 };
 const designKey=key=>/^tenants\/([0-9a-f-]{36})\/projects\/([0-9a-f-]{36})\/designs\/[a-z][a-z0-9_]{0,47}\/v[0-9]+-[0-9]+\.json$/.exec(key);
 const validKey=key=>{
  const design=designKey(key);
  if(design)return uuid.test(design[1])&&uuid.test(design[2]);
  const master=/^tenants\/([0-9a-f-]{36})\/projects\/([0-9a-f-]{36})\/master-data\/([a-z0-9-]{1,80})\/(?:master\.json|[A-Za-z0-9_-]{1,100}\.webp)$/.exec(key);
  if(master)return uuid.test(master[1])&&uuid.test(master[2]);
  if(/^images\/[0-9a-f-]{36}\.webp$/.test(key))return uuid.test(key.slice(7,-5));
  const m=/^tenants\/([0-9a-f-]{36})\/projects\/([0-9a-f-]{36})\/([0-9a-f-]{36})\.webp$/.exec(key);
  return !!m&&uuid.test(m[1])&&uuid.test(m[2])&&uuid.test(m[3]);
 };
 const call=async(key,method,headers={},body)=>{
  if(!validKey(key))throw unavailable();
  const bearer=await token();
  try{const response=await request(endpoint+key,{method,redirect:'manual',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+bearer,'x-ms-version':'2023-11-03','x-ms-date':new Date().toUTCString(),...headers},...(body?{body}:{})});if(response.status>=300&&response.status<400){await response.body?.cancel();throw unavailable();}return response;}catch{throw unavailable(method==='PUT'?'write':'storage');}
 };
 return {
  async put(key,bytes,opts){
   if(bytes.length>maxBytes)throw unavailable();
   const contentType=key.endsWith('.json')?'application/json':'image/webp';
   const md5=createHash('md5').update(bytes).digest('base64');
   const res=await call(key,'PUT',{'x-ms-blob-type':'BlockBlob','x-ms-access-tier':'Hot','content-type':contentType,'content-md5':md5,...(designKey(key)&&opts?.etag?{'if-match':opts.etag}:{'if-none-match':'*'})},bytes);
   if(res.status===409||res.status===412)return null;
   if(res.status!==201){const code=res.headers.get('x-ms-error-code');throw unavailable(res.status===401?'blob_auth':res.status===403?(code==='AuthorizationPermissionMismatch'?'blob_permission':code==='AuthorizationFailure'?'blob_access':'blob_forbidden'):'write');}
   if(res.headers.get('content-md5')!==md5)throw unavailable('integrity');
   return {};
  },
  async get(key){
   const res=await call(key,'GET');
   if(res.status===404)return null;
   if(!res.ok||!res.body||res.headers.get('content-type')!==(key.endsWith('.json')?'application/json':'image/webp'))throw unavailable();
   const length=Number(res.headers.get('content-length'));
   if(!Number.isInteger(length)||length<=0||length>maxBytes){await res.body.cancel();throw unavailable();}
   const bytes=new Uint8Array(length),reader=res.body.getReader();let offset=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>length){await reader.cancel();throw unavailable();}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
   if(offset!==length)throw unavailable();
   return {body:bytes,size:length,...(designKey(key)?{etag:res.headers.get('etag')}:{}),checksums:{sha256:await crypto.subtle.digest('SHA-256',bytes)}};
  },
  async delete(key){const res=await call(key,'DELETE');if(res.status!==202&&res.status!==404)throw unavailable();}
 };
}

