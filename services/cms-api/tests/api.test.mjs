import {test} from 'node:test';import assert from 'node:assert/strict';
import {createCms,STAGING_ORIGIN as BASE,CmsError,validateDraft} from '../src/api.js';
const id='00000000-0000-0000-0000-000000000001';
const entry='/v1/cms/admin/entries/'+id,entries='/v1/cms/admin/entries';
const valid={slug:'test-content',locale:'vi',title:'Xin chào',body:[{type:'paragraph',text:'Nội dung'}]};
const env={CMS_ENV:'staging',CMS_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://example.cloudflareaccess.com',CMS_BOOTSTRAP_OWNER_EMAIL:'owner@example.invalid',ADMIN_ASSETS:{fetch:async()=>new Response('admin')}};
function fixture({permissions=['owner'],owner=true,auth=true}={}){
 let calls=[];const repo={publicList:async()=>[],publicGet:async()=>null,permissions:async()=>permissions,hasOwner:async()=>owner,bootstrap:async()=>calls.push('bootstrap'),list:async()=>[],get:async()=>({id,lock_version:1}),revisions:async()=>[],create:async()=>{calls.push('create');return {id,lock_version:1};},edit:async(_a,_i,v)=>{calls.push('edit');if(v!==1)throw new CmsError(412,'revision_conflict');return {id,lock_version:2};},publish:async()=>{calls.push('publish');return {id,lock_version:2};},restore:async()=>({id,lock_version:3})};
 const api=createCms({authenticate:async req=>auth&&req.headers.get('Cf-Access-Jwt-Assertion')?{id:'subject-1',email:'owner@example.invalid'}:null,repositoryFactory:async()=>repo});return {api,calls};
}
function req(path,{method='GET',auth=true,body,version,origin=BASE,base=BASE}={}){let headers={};if(auth)headers['Cf-Access-Jwt-Assertion']='fixture';if(method!=='GET')headers.origin=origin;if(body!==undefined)headers['content-type']='application/json';if(version!==undefined)headers['if-match']=version;return new Request(base+path,{method,headers,...(body!==undefined&&{body:JSON.stringify(body)})});}
test('scope and auth fail closed, admin routes are not public',async()=>{const {api}=fixture();for(const p of ['/admin',entries,'/admin/assets/index.js'])assert.equal((await api.fetch(req(p,{auth:false}),env)).status,401);assert.equal((await api.fetch(req('/admin',{base:'https://plotflow.phongtran.tech'}),env)).status,404);assert.equal((await api.fetch(req('/admin'),{...env,CMS_ENABLED:'0'})).status,404);assert.equal((await api.fetch(req('/v1/cms/public/posts',{auth:false}),env)).status,200);assert.equal((await api.fetch(req('/v1/projects/vinhomes-saigon-park/state'),env)).status,404);});
test('verified identity is not sufficient without CMS grant',async()=>{const {api}=fixture({permissions:[]});for(const p of ['/admin',entries,'/v1/cms/admin/me'])assert.equal((await api.fetch(req(p),env)).status,403);});
test('draft and revision validation, origin, HTTP status and response caching',async()=>{const {api,calls}=fixture();assert.equal((await api.fetch(req(entries,{method:'POST',body:valid,origin:'https://other.test'}),env)).status,403);assert.equal((await api.fetch(req(entries,{method:'POST',body:{...valid,role:'owner'}}),env)).status,422);const created=await api.fetch(req(entries,{method:'POST',body:valid}),env);assert.equal(created.status,201);assert.equal(created.headers.get('etag'),'"1"');assert.equal(created.headers.get('cache-control'),'private, no-store');assert.equal((await api.fetch(req(entry,{method:'PATCH',body:valid}),env)).status,428);assert.equal((await api.fetch(req(entry,{method:'PATCH',body:valid,version:'"2"'}),env)).status,412);assert.equal((await api.fetch(req(entry,{method:'PATCH',body:valid,version:'"1"'}),env)).status,200);assert.deepEqual(calls,['create','edit','edit']);});
test('editor cannot publish; publisher cannot edit; owner can publish',async()=>{for(const [permissions,expected] of [[['editor'],403],[['publisher'],200],[['owner'],200]]){const {api}=fixture({permissions});assert.equal((await api.fetch(req(entry+'/publish',{method:'POST',version:'"1"'}),env)).status,expected);if(permissions[0]==='publisher')assert.equal((await api.fetch(req(entries,{method:'POST',body:valid}),env)).status,403);}});
test('bootstrap is explicit, one-time, owner allowlist only',async()=>{const {api,calls}=fixture({permissions:[],owner:false});const me=await api.fetch(req('/v1/cms/admin/me'),env);assert.equal((await me.json()).bootstrapEligible,true);assert.equal((await api.fetch(req('/v1/cms/admin/bootstrap',{method:'POST'}),{...env,CMS_BOOTSTRAP_OWNER_EMAIL:'other@example.invalid'})).status,403);assert.equal((await api.fetch(req('/v1/cms/admin/bootstrap',{method:'POST'}),env)).status,201);assert.deepEqual(calls,['bootstrap']);});
test('reject unsupported blocks and oversized payload; text remains data',async()=>{assert.throws(()=>validateDraft({...valid,body:[{type:'html',text:'<script>'}]}),{code:'invalid_block'});const text='<script>alert(1)</script>';assert.equal(validateDraft({...valid,body:[{type:'paragraph',text}]}).body[0].text,text);const {api}=fixture();const big={...valid,body:Array.from({length:10},()=>({type:'paragraph',text:'a'.repeat(8000)}))};assert.equal((await api.fetch(req(entries,{method:'POST',body:big}),env)).status,413);});
test('unavailable repository fails closed and does not leak details',async()=>{const api=createCms({authenticate:async()=>({id:'fixture',email:'owner@example.invalid'}),repositoryFactory:async()=>{throw Error('private driver connection detail')}});const response=await api.fetch(req(entries),env);assert.equal(response.status,503);assert.deepEqual(await response.json(),{error:'cms_unavailable'});});

test('blog admin paging is bounded, authorized and returns totals beyond the visible page',async()=>{
 const calls=[];
 const repo={permissions:async()=>['owner'],hasOwner:async()=>true,list:async()=>[],entryPage:async page=>{calls.push(page);return {entries:[{id}],total:105,published:63,page,pageSize:50};}};
 const api=createCms({authenticate:async r=>r.headers.has('Cf-Access-Jwt-Assertion')?{id:'owner',email:'fixture@invalid.example'}:null,repositoryFactory:async()=>repo});
 let r=await api.fetch(req(entries+'?page=3'),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{entries:[{id}],total:105,published:63,page:3,pageSize:50});
 for(const query of ['?page=0','?page=-1','?page=1.5','?page=01','?page=1&page=2','?page=1000001','?page=','?page=abc']){r=await api.fetch(req(entries+query),env);assert.equal(r.status,422);assert.deepEqual(await r.json(),{error:'invalid_page'});}
 assert.equal((await api.fetch(req(entries+'?page=1',{auth:false}),env)).status,401);
 r=await api.fetch(req(entries),env);assert.deepEqual(await r.json(),{entries:[]});assert.deepEqual(calls,[3]);
});

test('reject PostgreSQL-incompatible escaped text and out-of-range versions before writes',async()=>{
 const {api,calls}=fixture();
 for(const title of ['bad\u0000text','bad\ud800text','bad\udc00text']){
  const r=await api.fetch(req(entries,{method:'POST',body:{...valid,title}}),env);
  assert.equal(r.status,422);assert.deepEqual(await r.json(),{error:'invalid_text'});
 }
 const r=await api.fetch(req(entry,{method:'PATCH',version:'"2147483648"',body:valid}),env);
 assert.equal(r.status,400);assert.deepEqual(await r.json(),{error:'invalid_version'});assert.deepEqual(calls,[]);
 assert.equal((await api.fetch(req(entries,{method:'POST',body:{...valid,title:'Tiếng Việt 😀'}}),env)).status,201);
});
