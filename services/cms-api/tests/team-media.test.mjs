import test from 'node:test';
import assert from 'node:assert/strict';
import {createCms,STAGING_ORIGIN} from '../src/api.js';
import {teamMediaKey,teamMediaMetadata} from '../src/team-media.js';
import {createAzureMediaStore} from '../src/azure-media.js';

const T='00000000-0000-0000-0000-000000000091';
const P='00000000-0000-0000-0000-000000000092';
const A='00000000-0000-0000-0000-000000000093';

// Minimal valid 1x1 lossless WebP (VP8L) fixture.
function minimalWebP(){
 const vp8l=new Uint8Array([0x2f,0x00,0x00,0x00,0x00,0x07,0x10,0x00,0x00,0x88,0x88,0x08,0x00]);
 const padded=vp8l.length+(vp8l.length%2);
 const buf=new Uint8Array(12+8+padded);
 const dv=new DataView(buf.buffer);
 buf.set([0x52,0x49,0x46,0x46],0); // RIFF
 dv.setUint32(4,4+8+padded,true);
 buf.set([0x57,0x45,0x42,0x50],8); // WEBP
 buf.set([0x56,0x50,0x38,0x4c],12); // VP8L
 dv.setUint32(16,vp8l.length,true);
 buf.set(vp8l,20);
 return buf;
}

function makeStore(){
 const map=new Map();
 return {
  map,
  async put(key,bytes){
   if(map.has(key))return null;
   const sha256=await crypto.subtle.digest('SHA-256',bytes);
   map.set(key,{body:bytes,size:bytes.length,checksums:{sha256}});
   return {};
  },
  async get(key){return map.get(key)||null;}
 };
}

function harness({configAccess=true,teamMediaReady=true,canWrite=true,envOverrides={}}={}){
 const store=makeStore();
 const rows=new Map();
 const repo={
  async permissions(){return [];},
  async hasOwner(){return true;},
  async configurationReady(){return true;},
  async configurationAccess(){return configAccess;},
  async teamAccessReady(){return true;},
  async teamMediaReady(){return teamMediaReady;},
  async teamMediaList(actor,team,project){
   return {
    team_id:team,project_id:project,can_write:canWrite,
    quota:{max_assets:500,max_bytes:104857600,max_project_assets:200,team_assets:rows.size,team_bytes:[...rows.values()].reduce((s,x)=>s+x.bytes,0),project_assets:rows.size},
    assets:[...rows.values()]
   };
  },
  async teamMediaGet(actor,team,project,id){
   const r=rows.get(id);
   if(!r||r.team_id!==team||r.project_id!==project)throw Object.assign(new Error('media_not_found'),{status:404,code:'media_not_found'});
   return r;
  },
  async teamMediaUpload(actor,team,project,asset,ensureObject){
   if(!canWrite){const {CmsError}=await import('../src/api.js');throw new CmsError(403,'team_media_forbidden');}
   const existing=rows.get(asset.id);
   await ensureObject(!!existing);
   if(existing)return {row:existing,reused:true};
   const row={...asset,team_id:team,project_id:project,storage_key:asset.storageKey,created_at:'2026-12-26T00:00:00Z'};
   rows.set(asset.id,row);
   return {row,reused:false};
  },
  async teamMediaArchive(actor,team,project,id){
   if(!canWrite){const {CmsError}=await import('../src/api.js');throw new CmsError(403,'team_media_forbidden');}
   if(!rows.has(id)){const {CmsError}=await import('../src/api.js');throw new CmsError(404,'media_not_found');}
   rows.delete(id);
   return {id,archived:true};
  }
 };
 const env={
  CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',CMS_MEDIA_ENABLED:'1',CMS_TEAM_MEDIA_ENABLED:'1',
  ACCESS_TEAM_DOMAIN:'https://example.cloudflareaccess.com',
  CMS_MEDIA_TEST_STORE:store,
  ...envOverrides
 };
 const app=createCms({
  authenticate:async()=>({id:'sub-1',email:'member@example.invalid'}),
  repositoryFactory:async()=>repo,
  decodeMedia:async()=>({width:1,height:1})
 });
 const req=(path,{method='GET',headers={},body}={})=>app.fetch(new Request(STAGING_ORIGIN+path,{method,headers,body}),env);
 return {app,env,store,rows,req};
}

test('team media fails closed when feature flag, schema, config access, or media store is disabled',async()=>{
 const h1=harness({envOverrides:{CMS_TEAM_MEDIA_ENABLED:'0'}});
 assert.equal((await h1.req('/v1/cms/admin/me')).status,200);
 assert.equal((await (await h1.req('/v1/cms/admin/me')).json()).teamMediaEnabled,undefined);
 assert.equal((await h1.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`)).status,404);

 const h2=harness({teamMediaReady:false});
 assert.equal((await (await h2.req('/v1/cms/admin/me')).json()).teamMediaEnabled,undefined);
 assert.equal((await h2.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`)).status,404);

 const h3=harness({configAccess:false});
 assert.equal((await h3.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`)).status,404);

 const h4=harness({envOverrides:{CMS_MEDIA_ENABLED:'0'}});
 assert.equal((await h4.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`)).status,404);
});

test('team media upload validates origin, metadata, WebP, stores under tenant prefix, reuses on retry, serves private headers and archives',async()=>{
 const h=harness();
 const me=await (await h.req('/v1/cms/admin/me')).json();
 assert.equal(me.teamMediaEnabled,true);

 const bytes=minimalWebP();
 const meta=encodeURIComponent(JSON.stringify({name:'Masterplan A',alt:'Aerial masterplan',category:'masterplan'}));

 // Cross-site origin rejected
 const badOrigin=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`,{
  method:'POST',
  headers:{origin:'https://evil.example','content-type':'image/webp','x-cms-team-media':meta},
  body:bytes
 });
 assert.equal(badOrigin.status,403);

 // Invalid metadata rejected
 assert.throws(()=>teamMediaMetadata(encodeURIComponent(JSON.stringify({name:'x',alt:'y',category:'unknown'}))),{code:'invalid_media_metadata'});

 // First upload returns 201 and writes tenant-scoped blob key
 const up1=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`,{
  method:'POST',
  headers:{origin:STAGING_ORIGIN,'content-type':'image/webp','x-cms-team-media':meta},
  body:bytes
 });
 assert.equal(up1.status,201);
 const asset=await up1.json();
 const expectedKey=teamMediaKey(T,P,asset.id);
 assert.equal(h.store.map.has(expectedKey),true);
 assert.match(expectedKey,/^tenants\/[0-9a-f-]{36}\/projects\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/);

 // Identical retry returns 200 and reuses exact asset
 const up2=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`,{
  method:'POST',
  headers:{origin:STAGING_ORIGIN,'content-type':'image/webp','x-cms-team-media':meta},
  body:bytes
 });
 assert.equal(up2.status,200);
 assert.equal((await up2.json()).id,asset.id);

 // Private GET and HEAD return strict headers
 const getRes=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${asset.id}`);
 assert.equal(getRes.status,200);
 assert.equal(getRes.headers.get('content-type'),'image/webp');
 assert.equal(getRes.headers.get('cache-control'),'private, no-store');
 assert.equal(getRes.headers.get('content-security-policy'),"default-src 'none'; sandbox");
 assert.equal((await getRes.arrayBuffer()).byteLength,bytes.length);

 const headRes=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${asset.id}`,{method:'HEAD'});
 assert.equal(headRes.status,200);
 assert.equal((await headRes.arrayBuffer()).byteLength,0);

 // Archive hides asset
 const arch=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${asset.id}/archive`,{
  method:'POST',
  headers:{origin:STAGING_ORIGIN}
 });
 assert.equal(arch.status,200);
 assert.equal((await arch.json()).archived,true);
});

test('read-only tenant member can list but cannot upload or archive',async()=>{
 const h=harness({canWrite:false});
 const list=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`);
 assert.equal(list.status,200);
 assert.equal((await list.json()).can_write,false);

 const meta=encodeURIComponent(JSON.stringify({name:'Read only',alt:'Denied',category:'gallery'}));
 const up=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}`,{
  method:'POST',
  headers:{origin:STAGING_ORIGIN,'content-type':'image/webp','x-cms-team-media':meta},
  body:minimalWebP()
 });
 assert.equal(up.status,403);
 assert.equal((await up.json()).error,'team_media_forbidden');

 const arch=await h.req(`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${A}/archive`,{
  method:'POST',
  headers:{origin:STAGING_ORIGIN}
 });
 assert.equal(arch.status,403);
});

test('azure media store accepts tenant-scoped keys and rejects traversal or unknown prefixes',async()=>{
 let requestedUrl='';
 const store=createAzureMediaStore({
  CMS_ENV:'staging',CMS_MEDIA_PROVIDER:'azure',
  CMS_AZURE_TENANT_ID:T,CMS_AZURE_CLIENT_ID:P,CMS_AZURE_CLIENT_SECRET:'fixture-secret'
 },async(url)=>{
  if(url.includes('login.microsoftonline.com')){
   return new Response(JSON.stringify({access_token:'tok',expires_in:3600}),{status:200,headers:{'content-type':'application/json'}});
  }
  requestedUrl=url;
  return new Response(null,{status:404});
 });
 const k=teamMediaKey(T,P,A);
 assert.equal(await store.get(k),null);
 assert.ok(requestedUrl.endsWith('/'+k));
 await assert.rejects(store.get('tenants/../images/'+A+'.webp'));
 await assert.rejects(store.get('other/'+A+'.webp'));
});
