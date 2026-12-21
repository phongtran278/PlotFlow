import {test} from 'node:test';import assert from 'node:assert/strict';
import {validateLanding,landingPayload,landingResponse,landingPreview} from '../src/landing.js';
import {createCms,STAGING_ORIGIN} from '../src/api.js';
const id='00000000-0000-4000-8000-000000000071',sid='00000000-0000-4000-8000-000000000072';
const draft={projectId:id,locale:'vi',title:'QA <script>',description:'Metadata',sections:[{id:sid,type:'hero',heading:'My project <script>',text:'Private draft',images:[]}]};
const p={slug:'qa-page',name:'QA',brand_color:'#57735D'};
test('strict typed content: only known fields, section types, stable IDs and media IDs',()=>{
 assert.deepEqual(validateLanding(draft),draft);
 for(const input of [{...draft,html:'<script>'},{...draft,projectId:[id]},{...draft,sections:[{...draft.sections[0],type:'script'}]},{...draft,sections:[{...draft.sections[0],images:['https://example.com/']}]},{...draft,sections:[draft.sections[0],draft.sections[0]]}])assert.throws(()=>validateLanding(input));
});
test('private preview and published renderer escape text; direct URL, locale, HEAD, 404',async()=>{
 const dto=landingPayload(draft,p);const repo={landingsReady:async()=>true,landingPublic:async(s,l)=>s===p.slug&&l==='vi'?dto:null};
 const get=path=>landingResponse(new Request(STAGING_ORIGIN+path),repo);
 const r=await get('/site/landing/qa-page?lang=vi');assert.equal(r.status,200);const html=await r.text();assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);assert.doesNotMatch(html,new RegExp(id));assert.match(html,/og:title/);
 assert.equal((await get('/site/landing/qa-page?lang=en')).status,404);assert.equal((await get('/site/landing/not-found')).status,404);assert.equal((await get('/site/landing/styles.css')).status,200);
 assert.match(await landingPreview(dto,'GET').text(),/Xem trước bản nháp/);
 const h=await landingResponse(new Request(STAGING_ORIGIN+'/site/landing/qa-page',{method:'HEAD'}),repo);assert.equal(await h.text(),'');
});
test('admin pages gated by authentication, migration, role and same-origin',async()=>{
 const repo={permissions:async()=>['publisher'],hasOwner:async()=>true,landingsReady:async()=>true,landingList:async()=>[]};
 const env={CMS_ENV:'staging',CMS_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com'};
 const app=createCms({authenticate:async()=>({id:'fixture',email:'fixture@example.com'}),repositoryFactory:async()=>repo});
 const req=(path,method='GET',body)=>new Request(STAGING_ORIGIN+path,{method,headers:{origin:STAGING_ORIGIN,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 assert.equal((await app.fetch(req('/v1/cms/admin/pages'),env)).status,200);
 assert.equal((await app.fetch(req('/v1/cms/admin/pages','POST',draft),env)).status,403);
 repo.landingsReady=async()=>false;assert.equal((await app.fetch(req('/v1/cms/admin/pages'),env)).status,503);
 const unauthorized=createCms({authenticate:async()=>null,repositoryFactory:async()=>repo});assert.equal((await unauthorized.fetch(req('/v1/cms/admin/pages'),env)).status,401);
 assert.equal((await app.fetch(req('/v1/cms/admin/pages'),{...env,CMS_ENABLED:'0'})).status,404);
});
