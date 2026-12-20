// Private staging container; no account key, SAS, user credential, or public URL.
import {createHash} from 'node:crypto';
const endpoint='https://plotflowstaging.blob.core.windows.net/plotflow-cms-media-staging/';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const maxBytes=3*1024*1024;
export const azureMediaConfigured=env=>env.CMS_ENV==='staging'&&env.CMS_MEDIA_PROVIDER==='azure'&&uuid.test(env.CMS_AZURE_TENANT_ID||'')&&uuid.test(env.CMS_AZURE_CLIENT_ID||'')&&typeof env.CMS_AZURE_CLIENT_SECRET==='string'&&env.CMS_AZURE_CLIENT_SECRET.length>0;
let cached=null;
export class AzureMediaUnavailable extends Error { constructor(stage){super('Azure media storage unavailable');this.stage=stage;} }
const unavailable=(stage='storage')=>new AzureMediaUnavailable(stage);
export function createAzureMediaStore(env,request=fetch){
 if(!azureMediaConfigured(env))throw unavailable();
 const token=async()=>{
  const now=Date.now();
  if(cached?.env===env&&cached.until>now+60000)return cached.value;
  let response;try{response=await request('https://login.microsoftonline.com/'+env.CMS_AZURE_TENANT_ID+'/oauth2/v2.0/token',{method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.CMS_AZURE_CLIENT_ID,client_secret:env.CMS_AZURE_CLIENT_SECRET,grant_type:'client_credentials',scope:'https://storage.azure.com/.default'}).toString()});}catch{throw unavailable('token_transport');}
  if(!response.ok){let code;try{code=(await response.json())?.error;}catch{}throw unavailable(code==='invalid_client'?'token_credentials':code==='invalid_scope'?'token_scope':'token_rejected');}let data;try{data=await response.json();}catch{throw unavailable('token_response');}
  if(!data||typeof data.access_token!=='string'||!data.access_token||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<60)throw unavailable('token_response');
  cached={env,value:data.access_token,until:now+Math.min(3600,Number(data.expires_in))*1000};return cached.value;
 };
 const call=async(key,method,headers={},body)=>{
  if(!/^images\/[0-9a-f-]{36}\.webp$/.test(key)||!uuid.test(key.slice(7,-5)))throw unavailable();
  const bearer=await token();
  try{return await request(endpoint+key,{method,redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+bearer,'x-ms-version':'2023-11-03','x-ms-date':new Date().toUTCString(),...headers},...(body?{body}:{})});}catch{throw unavailable(method==='PUT'?'write':'storage');}
 };
 return {
  async put(key,bytes,opts){
   if(bytes.length>maxBytes)throw unavailable();
   const md5=createHash('md5').update(bytes).digest('base64');
   const res=await call(key,'PUT',{'x-ms-blob-type':'BlockBlob','x-ms-access-tier':'Hot','content-type':'image/webp','content-md5':md5,'if-none-match':'*'},bytes);
   if(res.status===409||res.status===412)return null;
   if(res.status!==201){const code=res.headers.get('x-ms-error-code');throw unavailable(res.status===401?'blob_auth':res.status===403?(code==='AuthorizationPermissionMismatch'?'blob_permission':code==='AuthorizationFailure'?'blob_access':'blob_forbidden'):'write');}
   if(res.headers.get('content-md5')!==md5)throw unavailable('integrity');
   return {};
  },
  async get(key){
   const res=await call(key,'GET');
   if(res.status===404)return null;
   if(!res.ok||!res.body||res.headers.get('content-type')!=='image/webp')throw unavailable();
   const length=Number(res.headers.get('content-length'));
   if(!Number.isInteger(length)||length<=0||length>maxBytes){await res.body.cancel();throw unavailable();}
   const bytes=new Uint8Array(length),reader=res.body.getReader();let offset=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>length){await reader.cancel();throw unavailable();}bytes.set(value,offset);offset+=value.length;}}finally{reader.releaseLock();}
   if(offset!==length)throw unavailable();
   return {body:bytes,size:length,checksums:{sha256:await crypto.subtle.digest('SHA-256',bytes)}};
  },
  async delete(key){const res=await call(key,'DELETE');if(res.status!==202&&res.status!==404)throw unavailable();}
 };
}
