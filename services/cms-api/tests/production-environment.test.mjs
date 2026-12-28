import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCms} from '../src/api.js';
import {databaseBoundary,cmsOrigin,productionOrigin,mediaEndpoint,STAGING_ORIGIN} from '../src/environment.js';
import {azureMediaConfigured,createAzureMediaStore} from '../src/azure-media.js';
import {mediaEnabled} from '../src/media.js';
import {productionConfig} from '../tools/configure-production.mjs';
import {productionMigrations} from '../tools/prepare-production-migrations.mjs';
const origin='https://cms.example.test';
const env={CMS_ENV:'production',CMS_PRODUCTION_READY:'1',CMS_PRODUCTION_ORIGIN:origin,CMS_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com'};
const request=(p,host=origin,opts={})=>new Request(host+p,opts);
test('production origin must be dedicated HTTPS custom CMS hostname; staging stays fixed',()=>{
 for(const v of [null,'http://cms.example.test','https://cms.example.test/','https://cms.example.test:444','https://cms.example.test?x=1','https://cms.example.test@other.test','https://evil.test','https://cms.example.workers.dev','https://cms.localhost','https://127.0.0.1',STAGING_ORIGIN])assert.equal(productionOrigin(v),null,String(v));
 assert.equal(productionOrigin(origin),origin);
 assert.equal(cmsOrigin({...env,CMS_PRODUCTION_READY:'0'}),null);
 assert.equal(cmsOrigin({CMS_ENV:'staging',CMS_PRODUCTION_ORIGIN:origin}),STAGING_ORIGIN);
 assert.equal(cmsOrigin({CMS_ENV:'preview'}),null);
 assert.notDeepEqual(databaseBoundary('production'),databaseBoundary('staging'));
 assert.equal(databaseBoundary('invalid'),null);
});
test('production rejects wrong origin, disabled readiness and unauthenticated admin before DB; public routes initially off',async()=>{
 let accesses=0,writes=0;const repo={permissions:async()=>['owner'],hasOwner:async()=>true,publicList:async()=>[],create:async()=>{writes++;return {lock_version:1}}};
 const api=createCms({authenticate:async r=>r.headers.has('cf-access-jwt-assertion')?{id:'fixture',email:'fixture@example.test'}:null,repositoryFactory:async()=>{accesses++;return repo;}});
 for(const [r,e] of [[request('/admin',STAGING_ORIGIN),env],[request('/admin'),{...env,CMS_ENABLED:'0'}],[request('/admin'),{...env,CMS_PRODUCTION_READY:'0'}],[request('/blog'),env],[request('/v1/cms/public/posts'),env]])assert.equal((await api.fetch(r,e)).status,404);
 assert.equal((await api.fetch(request('/admin'),env)).status,401);
 assert.equal(accesses,0);
 const token={'cf-access-jwt-assertion':'fixture'};
 const mutation=request('/v1/cms/admin/entries',origin,{method:'POST',headers:{...token,origin:STAGING_ORIGIN,'content-type':'application/json'},body:'{}'});
 assert.equal((await api.fetch(mutation,env)).status,403);assert.equal(accesses,0);assert.equal(writes,0);
 const me=await api.fetch(request('/v1/cms/admin/me',origin,{headers:token}),env);assert.equal(me.status,200);assert.equal((await me.json()).environment,'production');
 assert.equal((await api.fetch(request('/v1/cms/public/posts'),{...env,CMS_PUBLIC_ENABLED:'1'})).status,200);
});
test('production media requires distinct private endpoint and forbids test store',async()=>{
 const id='00000000-0000-0000-0000-000000000001';
 const media={...env,CMS_MEDIA_ENABLED:'1',CMS_MEDIA_PROVIDER:'azure',CMS_AZURE_TENANT_ID:id,CMS_AZURE_CLIENT_ID:id,CMS_AZURE_CLIENT_SECRET:'fixture',CMS_PRODUCTION_MEDIA_ENDPOINT:'https://cmsprodexample.blob.core.windows.net/plotflow-cms-media-production/'};
 assert.equal(azureMediaConfigured(media),true);assert.equal(mediaEnabled(media),true);
 for(const endpoint of ['https://plotflowstaging.blob.core.windows.net/plotflow-cms-media-production/','https://cmsprodexample.blob.core.windows.net/plotflow-cms-media-staging/','https://cmsprodexample.blob.core.windows.net/plotflow-cms-media-production/?sas=fixture','https://evil.test/plotflow-cms-media-production/'])assert.equal(mediaEndpoint({...media,CMS_PRODUCTION_MEDIA_ENDPOINT:endpoint}),null);
 assert.equal(mediaEnabled({...media,CMS_MEDIA_TEST_STORE:{}}),false);
 assert.equal(mediaEnabled({...media,CMS_PRODUCTION_MEDIA_ENDPOINT:''}),false);
 let calls=[];const store=createAzureMediaStore(media,async(url,opts)=>{calls.push([url,opts.method]);return calls.length===1?Response.json({access_token:'fixture-only',expires_in:3600}):new Response(null,{status:404});});
 assert.equal(await store.get('images/'+id+'.webp'),null);
 assert.equal(calls[1][0],media.CMS_PRODUCTION_MEDIA_ENDPOINT+'images/'+id+'.webp');
});
const configEnv={CMS_PRODUCTION_ORIGIN:origin,CMS_PRODUCTION_HYPERDRIVE_ID:'a'.repeat(32),CMS_STAGING_HYPERDRIVE_ID:'b'.repeat(32),CMS_PRODUCTION_ACCESS_AUD:'c'.repeat(64),CMS_STAGING_ACCESS_AUD:'d'.repeat(64),CMS_PRODUCTION_ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com',CMS_PRODUCTION_MEDIA_ENDPOINT:'https://cmsprodexample.blob.core.windows.net/plotflow-cms-media-production/'};
test('production build configuration has no route, disabled gates, refuses shared Hyperdrive or Access audience',()=>{
 const c=productionConfig({...configEnv,CMS_ENABLED:'1',CMS_PRODUCTION_READY:'1'});assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.equal(c.keep_vars,false);assert.equal('routes' in c,false);assert.equal(c.name,'plotflow-cms-api-production');
 for(const k of ['CMS_ENABLED','CMS_PRODUCTION_READY','CMS_PUBLIC_ENABLED','CMS_CONFIG_ENABLED','CMS_TEAM_MEDIA_ENABLED','CMS_TEAM_ACCESS_ENABLED','CMS_MEDIA_ENABLED'])assert.equal(c.vars[k],'0',k);
 assert.throws(()=>productionConfig({...configEnv,CMS_PRODUCTION_HYPERDRIVE_ID:configEnv.CMS_STAGING_HYPERDRIVE_ID}),/overlapping/);
 assert.throws(()=>productionConfig({...configEnv,CMS_PRODUCTION_ACCESS_AUD:configEnv.CMS_STAGING_ACCESS_AUD}),/overlapping/);
 assert.throws(()=>productionConfig({...configEnv,CMS_PRODUCTION_ORIGIN:STAGING_ORIGIN}),/overlapping/);
});
test('all ten production SQL migrations keep environment refusal and deterministic checksum',()=>{
 const files=productionMigrations();assert.equal(files.length,10);assert.deepEqual(files,productionMigrations());
 for(const f of files){assert.ok(f.sql.includes("current_database() <> 'plotflow_cms_production'"),f.name);assert.ok(f.sql.includes("current_user <> 'plotflow_cms_production_migrator'"),f.name);assert.ok(f.sql.includes("to_regnamespace('plotflow')"),f.name);assert.ok(!f.sql.includes('plotflow_cms_staging'),f.name);assert.match(f.sha256,/^[a-f0-9]{64}$/);}
});

test('private production previews load their own styles without public access',async()=>{
 const id='00000000-0000-4000-8000-000000000071';
 const blog={slug:'fixture',locale:'vi',title:'Private fixture',body:[{type:'paragraph',text:'Private draft'}]};
 const landing={slug:'fixture',locale:'vi',title:'Private landing',description:'Fixture',projectName:'Fixture',brandColor:'#57735D',sections:[{type:'hero',heading:'Fixture',text:'Draft',images:[]},{type:'cta',heading:'Contact',text:'Contact us',images:[]}]};
 let rights=['owner'];const repo={permissions:async()=>rights,hasOwner:async()=>true,get:async()=>blog,landingsReady:async()=>true,landingPreview:async()=>landing,publicList:async()=>[blog],landingPublic:async()=>landing};
 const api=createCms({authenticate:async r=>r.headers.has('cf-access-jwt-assertion')?{id:'fixture',email:'fixture@example.test'}:null,repositoryFactory:async()=>repo});
 const get=(p,auth=true,method='GET',e=env)=>api.fetch(request(p,origin,{method,headers:auth?{'cf-access-jwt-assertion':'fixture'}:{}}),e);
 for(const [page,expected] of [['/admin/preview/'+id,['/admin/preview-assets/blog.css']],['/admin/landing-preview/'+id,['/admin/preview-assets/landing/styles.css','/admin/preview-assets/landing/theme/57735D.css']]]){
  const response=await get(page); assert.equal(response.status,200);const html=await response.text();
  const links=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);for(const link of links)assert.equal((await get(link)).status,200,link);assert.deepEqual(links,expected);assert.doesNotMatch(html,/PlotFlow · Staging|href="\/blog\?|href="\/du-an"|href="\/"/);
  for(const link of links){const css=await get(link);assert.equal(css.status,200);assert.match(css.headers.get('content-type'),/^text\/css/);assert.equal(css.headers.get('cache-control'),'private, no-store');assert.ok((await css.text()).length>0);assert.equal((await get(link,true,'HEAD')).body,null);assert.equal((await get(link,false)).status,401);}
 }
 rights=[];assert.equal((await get('/admin/preview-assets/blog.css')).status,403);
 rights=['owner'];for(const path of ['/blog/styles.css','/site/landing/styles.css','/site/landing/theme/57735D.css','/blog','/site/landing/fixture'])assert.equal((await get(path)).status,404);
 const publicEnv={...env,CMS_PUBLIC_ENABLED:'1'};
 const publicBlog=await get('/blog',false,'GET',publicEnv);assert.equal(publicBlog.status,200);assert.doesNotMatch(await publicBlog.text(),/PlotFlow · Staging/);
 const publicLanding=await get('/site/landing/fixture',false,'GET',publicEnv);assert.equal(publicLanding.status,200);assert.doesNotMatch(await publicLanding.text(),/PlotFlow · Staging/);
 assert.equal((await get('/admin/preview-assets/blog.css',true,'GET',{...env,CMS_PRODUCTION_READY:'0'})).status,404);
});
