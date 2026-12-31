import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createAzureMediaStore,azureMediaConfigured} from '../src/azure-media.js';
const id='00000000-0000-0000-0000-000000000001', key='images/'+id+'.webp';
const env={CMS_ENV:'staging',CMS_MEDIA_PROVIDER:'azure',CMS_AZURE_CLIENT_ID:id,CMS_AZURE_TENANT_ID:id,CMS_AZURE_CLIENT_SECRET:'fixture-only'};
const bytes=new Uint8Array([12,34,56]);
test('Azure scoped OAuth, no public URL, conditional write and read SHA validation',async()=>{
 const calls=[];
 const req=async(url,options)=>{calls.push({url,options});if(url.startsWith('https://login.microsoftonline.com/')){assert.equal(new URLSearchParams(options.body).get('scope'),'https://storage.azure.com/.default');return Response.json({access_token:'fixture-bearer',expires_in:3600});}
 assert.equal(url,'https://plotflowstaging.blob.core.windows.net/plotflow-cms-media-staging/'+key);assert.equal(options.headers.authorization,'Bearer fixture-bearer');assert.equal(options.redirect,'manual');
 if(options.method==='PUT'){assert.equal(options.headers['if-none-match'],'*');assert.equal(options.headers['content-md5'],createHash('md5').update(bytes).digest('base64'));return new Response(null,{status:201,headers:{'content-md5':options.headers['content-md5']}});}
 if(options.method==='GET')return new Response(bytes,{headers:{'content-type':'image/webp','content-length':String(bytes.length)}});
 return new Response(null,{status:202});};
 const store=createAzureMediaStore(env,req);assert.ok(await store.put(key,bytes,{}));const read=await store.get(key);assert.deepEqual(read.body,bytes);assert.equal(Buffer.from(read.checksums.sha256).toString('hex'),createHash('sha256').update(bytes).digest('hex'));await store.delete(key);assert.equal(calls.length,4);
 await assert.rejects(store.get('../plotflow-state-private/secret'),/unavailable/);
 assert.equal(azureMediaConfigured({...env,CMS_ENV:'production'}),false);assert.equal(azureMediaConfigured({...env,CMS_AZURE_CLIENT_SECRET:''}),false);
});
test('Azure collision, malformed body and auth failure fail closed',async()=>{
 const local={...env};let get=false;const mock=async(url,opts)=>url.includes('login.microsoftonline.com')?Response.json({access_token:'fixture',expires_in:3600}):opts.method==='PUT'?new Response(null,{status:412}):new Response(bytes,{headers:{'content-type':'image/webp','content-length':'1'}});
 const store=createAzureMediaStore(local,mock);assert.equal(await store.put(key,bytes,{}),null);await assert.rejects(store.get(key),/unavailable/);
 await assert.rejects(createAzureMediaStore({...env},async()=>new Response(null,{status:401})).get(key),/unavailable/);
});

test('Azure write failures classify only safe stages and do not expose upstream details',async()=>{
 const mock=(status,headers={})=>async(url)=>url.includes('login.microsoftonline.com')?Response.json({access_token:'fixture',expires_in:3600}):new Response(null,{status,headers});
 await assert.rejects(createAzureMediaStore({...env},async()=>new Response('upstream detail',{status:401})).put(key,bytes,{}),{stage:'token_rejected',message:'Azure media storage unavailable'});
 await assert.rejects(createAzureMediaStore({...env},mock(403)).put(key,bytes,{}),{stage:'blob_forbidden'});
 await assert.rejects(createAzureMediaStore({...env},mock(500)).put(key,bytes,{}),{stage:'write'});
 await assert.rejects(createAzureMediaStore({...env},mock(201)).put(key,bytes,{}),{stage:'integrity'});
});

test('Azure token transport, credentials and Blob access errors remain distinct and bounded',async()=>{
 const expect=async(request,stage)=>assert.rejects(createAzureMediaStore({...env},request).put(key,bytes,{}),{stage,message:'Azure media storage unavailable'});
 await expect(async()=>{throw Error('sensitive transport detail');},'token_transport');
 await expect(async()=>Response.json({error:'invalid_client',error_description:'sensitive'},{status:400}),'token_credentials');
 await expect(async()=>Response.json({error:'invalid_scope'},{status:400}),'token_scope');
 await expect(async()=>Response.json({access_token:'fixture'}),'token_response');
 const mock=(status,code)=>async(url)=>url.includes('login.microsoftonline.com')?Response.json({access_token:'fixture',expires_in:3600}):new Response(null,{status,headers:{'x-ms-error-code':code}});
 await expect(mock(401,'AuthenticationFailed'),'blob_auth');
 await expect(mock(403,'AuthorizationPermissionMismatch'),'blob_permission');
 await expect(mock(403,'AuthorizationFailure'),'blob_access');
 await expect(mock(403,'sensitive unexpected detail'),'blob_forbidden');
});

test('Worker fetch remains bound, token retries once and blocks redirects',async()=>{
 const previous=globalThis.fetch;let requests=0;
 try{
  globalThis.fetch=async function(url,options){assert.equal(this,globalThis);assert.equal(options.redirect,'manual');assert.ok(options.signal instanceof AbortSignal);
   if(url.includes('login.microsoftonline.com')){requests++;if(requests===1)throw Error('transient');return Response.json({access_token:'fixture',expires_in:3600});}
   return new Response(null,{status:201,headers:{'content-md5':options.headers['content-md5']}});
  };
  assert.ok(await createAzureMediaStore({...env}).put(key,bytes,{}));assert.equal(requests,2);
 }finally{globalThis.fetch=previous;}
 let calls=0;
 await assert.rejects(createAzureMediaStore({...env},async()=>{calls++;return new Response(null,{status:307,headers:{location:'https://example.invalid/'}});}).put(key,bytes,{}),{stage:'token_redirect'});
 assert.equal(calls,1);
 await assert.rejects(createAzureMediaStore({...env},async()=>{throw new DOMException('private detail','TimeoutError');}).put(key,bytes,{}),{stage:'token_timeout'});
 await assert.rejects(createAzureMediaStore({...env},async()=>{throw new TypeError('Illegal invocation');}).put(key,bytes,{}),{stage:'token_runtime'});
});
