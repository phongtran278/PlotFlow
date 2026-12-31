import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCms,STAGING_ORIGIN,CmsError} from '../src/api.js';
import {starter,configurationInput} from '../src/configuration.js';
import {reviewProjectConfiguration} from '../src/project-config.js';
import {MAX_JSON_BODY_BYTES,jsonBodyBytes,jsonBodyTooLarge} from '../src/json-body.js';
const A='00000000-0000-0000-0000-000000000001',P='00000000-0000-0000-0000-000000000002',B='00000000-0000-0000-0000-000000000003';
const root='/v1/cms/admin/configuration/teams',path=root+'/'+A+'/projects/'+P;
const row={id:P,team_id:A,kind:'low-rise',name:'QA',code:'QA',can_edit:true,lock_version:1,draft:starter('low-rise')};
function fixture(){
 let ready=true,access=true,rights=[],saved;
 const repo={permissions:async()=>rights,hasOwner:async()=>true,configurationReady:async()=>ready,configurationAccess:async actor=>access&&actor.subject==='verified',configurationTeams:async()=>({teams:[{id:A,name:'A'}],can_create_team:false}),
 configurationGet:async(actor,t,p)=>{assert.equal(actor.subject,'verified');if(t!==A||p!==P)throw new CmsError(404,'configuration_not_found');return row;},
 configurationSave:async(actor,t,p,version,draft,restore)=>{await repo.configurationGet(actor,t,p);if(version!==1)throw new CmsError(412,'revision_conflict');saved={version,draft,restore};return {...row,draft:draft||row.draft,lock_version:2};},
 configurationRevisions:async(actor,t,p)=>{await repo.configurationGet(actor,t,p);return [{version:1,action:'create'}];},
 configurationCreateTeam:async()=>{throw new CmsError(403,'owner_required');}};
 const api=createCms({authenticate:async()=>({id:'verified',email:'fixture@example.invalid'}),repositoryFactory:async()=>repo});
 const req=(p,method='GET',body,version,opts={})=>api.fetch(new Request(STAGING_ORIGIN+p,{method,headers:{origin:STAGING_ORIGIN,...(body!==undefined?{'content-type':'application/json'}:{}),...(version?{'if-match':'"'+version+'"'}:{}),...opts.headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),{CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid',...opts.env});
 return {req,setReady:v=>ready=v,setAccess:v=>access=v,setRights:v=>rights=v,saved:()=>saved};
}
test('configuration is feature- and schema-gated; tenant is not global CMS editor',async()=>{
 const f=fixture();
 assert.equal((await f.req(root,'GET',undefined,undefined,{env:{CMS_CONFIG_ENABLED:'0'}})).status,404);
 f.setReady(false);assert.equal((await f.req(root)).status,404);f.setReady(true);
 let r=await f.req('/v1/cms/admin/me');assert.equal(r.status,200);assert.equal((await r.json()).configurationEnabled,true);
 assert.equal((await f.req('/v1/cms/admin/entries')).status,403);
 assert.equal((await f.req('/v1/cms/admin/projects')).status,403);
 assert.equal((await f.req(root)).status,200);assert.equal((await f.req(root,'POST',{name:'No'})).status,403);
 f.setAccess(false);f.setRights(['editor']);assert.equal((await f.req(root)).status,403);
});
test('tenant routes require scope, origin, version and valid non-asset drafts',async()=>{
 const f=fixture();let r=await f.req(path);assert.equal(r.status,200);assert.equal(r.headers.get('etag'),'"1"');assert.equal((await r.json()).review.canActivate,false);
 assert.equal((await f.req(root+'/'+B+'/projects/'+P)).status,404);
 assert.equal((await f.req(path,'PATCH',row.draft)).status,428);
 assert.equal((await f.req(path,'PATCH',row.draft,1,{headers:{origin:'https://wrong.invalid'}})).status,403);
 assert.equal((await f.req(path,'PATCH',{...row.draft,teamId:B},1)).status,422);
 assert.equal((await f.req(path,'PATCH',row.draft,2)).status,412);
 const draft=structuredClone(row.draft);draft.views[0].groupBy=['row'];
 r=await f.req(path,'PATCH',draft,1);assert.equal(r.status,200);assert.equal(r.headers.get('etag'),'"2"');assert.deepEqual(f.saved().draft.views[0].groupBy,['row']);
 assert.equal((await f.req(path+'/revisions')).status,200);
 assert.equal((await f.req(path+'/restore','POST',{version:1},1)).status,200);
 assert.equal(f.saved().restore,1);assert.equal((await f.req(path+'/activate','POST',{},1)).status,404);
});
test('starter definitions are independent; asset linkage and kind change fail closed',()=>{
 for(const kind of ['low-rise','high-rise']){const d=starter(kind);assert.equal(reviewProjectConfiguration(d).valid,true);assert.equal(reviewProjectConfiguration(d).canActivate,false);}
 const d=starter('low-rise');d.plans.push({id:'plan',label:'Plan',scopeLevelId:'row',assetId:P,sourceKind:'raster-image',tilePolicy:'auto-pyramid',locatorStrategy:'manual',codeRule:'exact'});
 assert.throws(()=>configurationInput(d),{code:'tenant_assets_not_available'});
 assert.throws(()=>configurationInput(starter('high-rise'),'low-rise'),{code:'immutable_project_kind'});
});

test('shared UTF-8 budget rejects structurally valid oversized configuration before persistence',async()=>{
 const d=starter('low-rise');
 for(let i=0;i<3;i++)d.fields.push({id:'field_'+i,label:'Choice '+i,type:'choice',required:false,options:Array.from({length:100},(_,j)=>({id:'option_'+j,label:'X'.repeat(120)}))});
 assert.equal(reviewProjectConfiguration(d).valid,true);
 assert.equal(jsonBodyTooLarge(d),true);
 assert.ok(jsonBodyBytes(d)>MAX_JSON_BODY_BYTES);
 assert.equal(jsonBodyBytes('ế'),5);
 assert.throws(()=>configurationInput(d),{code:'body_too_large'});
 const f=fixture(),r=await f.req(path,'PATCH',d,1);
 assert.equal(r.status,413);assert.deepEqual(await r.json(),{error:'body_too_large'});
 assert.equal(f.saved(),undefined);
});

test('configuration readiness or access failure does not lock legacy CMS out; tenant access fails closed',async()=>{
 for(const stage of ['ready','access']){
  let rights=['owner'],called=0;
  const crash=async()=>{throw Error('private driver detail');};
  const repo={permissions:async()=>rights,hasOwner:async()=>true,
    configurationReady:stage==='ready'?crash:async()=>true,
    configurationAccess:stage==='access'?crash:async()=>true,
    configurationTeams:async()=>{called++;return {teams:[]};},
    list:async()=>[]};
  const api=createCms({authenticate:async()=>({id:'fixture',email:'fixture@example.invalid'}),repositoryFactory:async()=>repo});
  const env={CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid',ADMIN_ASSETS:{fetch:async()=>new Response('admin')}};
  const req=p=>api.fetch(new Request(STAGING_ORIGIN+p),env);
  let r=await req('/v1/cms/admin/me');assert.equal(r.status,200);
  assert.deepEqual(await r.json(),{environment:'staging',permissions:['owner'],bootstrapEligible:false,configurationUnavailable:true});
  assert.equal((await req('/admin')).status,200);
  assert.equal((await req('/v1/cms/admin/entries')).status,200);
  r=await req(root);assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'configuration_unavailable'});
  rights=[];assert.equal((await req('/admin')).status,503);
  assert.equal((await req('/v1/cms/admin/me')).status,503);
  assert.equal((await req('/v1/cms/admin/entries')).status,403);
  assert.equal((await req(root)).status,503);assert.equal(called,0);
 }
});

test('create routes validate and forward retry keys without exposing them in DTOs',async()=>{
 const key='12345678-1234-4234-8234-123456789abc',calls=[];
 const repo={permissions:async()=>['owner'],hasOwner:async()=>true,configurationReady:async()=>true,configurationAccess:async()=>true,configurationCreateTeam:async(_a,d,k)=>{calls.push([d,k]);return {id:A,name:d.name};},configurationCreateProject:async(_a,t,d,k)=>{calls.push([t,d,k]);return row;}};
 const api=createCms({authenticate:async()=>({id:'verified',email:'fixture@example.invalid'}),repositoryFactory:async()=>repo});
 const post=(p,body,k)=>api.fetch(new Request(STAGING_ORIGIN+p,{method:'POST',headers:{origin:STAGING_ORIGIN,'content-type':'application/json',...(k===undefined?{}:{'idempotency-key':k})},body:JSON.stringify(body)}),{CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid'});
 const team={name:'QA'},project={name:'QA',code:'QA',kind:'low-rise'};
 for(const bad of ['','not-a-key','12345678-1234-1234-8234-123456789abc',key+','+key])assert.equal((await post(root,team,bad)).status,422);
 let r=await post(root,team,key);assert.equal(r.status,201);assert.equal(Object.hasOwn(await r.json(),'create_request_id'),false);
 r=await post(root+'/'+A+'/projects',project,key);assert.equal(r.status,201);assert.equal(r.headers.get('etag'),'"1"');
 assert.deepEqual(calls,[[team,key],[A,project,key]]);
});

test('inventory endpoint is separately gated, validates shape and checks origin',async()=>{
 let saved=null;const repo={
 permissions:async()=>[],hasOwner:async()=>true,configurationReady:async()=>true,configurationAccess:async()=>true,
 inventoryGet:async(_actor,t,p,i)=>({team:t,project:p,inventory:i,version:0}),
 inventorySave:async(_actor,t,p,i,body)=>{saved={t,p,i,body};return {version:1};}
 };
 const engine=createCms({authenticate:async()=>({id:'verified',email:'fixture@example.invalid'}),repositoryFactory:async()=>repo});
 const url=STAGING_ORIGIN+path+'/inventory/common';
 const env={CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid'};
 const req=(method,body,enabled=true,origin=STAGING_ORIGIN)=>engine.fetch(new Request(url,{method,headers:{origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{...env,CMS_INVENTORY_ENABLED:enabled?'1':'0'});
 const data={configurationVersion:1,expectedVersion:0,csv:'unit_code,area,row\n01,A,1'};
 assert.equal((await req('GET',null,false)).status,404);
 assert.equal((await req('PUT',data,true,'https://other.invalid')).status,403);
 assert.equal((await req('PUT',{...data,expectedVersion:-1})).status,422);
 assert.equal(saved,null);
 assert.equal((await req('GET')).status,200);
 assert.equal((await req('PUT',data)).status,200);assert.deepEqual(saved,{t:A,p:P,i:'common',body:data});
});

test('plan API requires independent flags, correct origin and strict coordinates',async()=>{
 let calls=0;const repo={permissions:async()=>[],hasOwner:async()=>true,configurationReady:async()=>true,configurationAccess:async()=>true,planGet:async(_a,t,p,i,scope)=>({t,p,i,scope}),planSave:async()=>{calls++;return {version:1};}};
 const engine=createCms({authenticate:async()=>({id:'verified',email:'fixture@example.invalid'}),repositoryFactory:async()=>repo});
 const url=STAGING_ORIGIN+path+'/plan/common';
 const env={CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',CMS_INVENTORY_ENABLED:'1',CMS_PLAN_ENABLED:'1',CMS_TEAM_MEDIA_ENABLED:'1',CMS_MEDIA_ENABLED:'1',CMS_MEDIA_TEST_STORE:{},ACCESS_TEAM_DOMAIN:'https://fixture.invalid'};
 const data={scope:['A','10'],configurationVersion:1,inventoryVersion:1,expectedVersion:0,assetId:A,pins:[{id:'unit',x:50,y:50}]};
 const req=(method,body,extra={},query='',origin=STAGING_ORIGIN)=>engine.fetch(new Request(url+query,{method,headers:{origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),{...env,...extra});
 assert.equal((await req('PUT',data,{CMS_PLAN_ENABLED:'0'})).status,404);
 assert.equal((await req('PUT',data,{CMS_INVENTORY_ENABLED:'0'})).status,404);
 assert.equal((await req('PUT',data,{CMS_TEAM_MEDIA_ENABLED:'0'})).status,404);
 assert.equal((await req('PUT',data,{},'','https://other.invalid')).status,403);
 assert.equal((await req('PUT',{...data,pins:[{id:'unit',x:101,y:50}]})).status,422);
 assert.equal((await req('GET',null)).status,422);
 assert.equal((await req('GET',null,{},'?scope='+encodeURIComponent(JSON.stringify(data.scope)))).status,200);
 assert.equal((await req('PUT',data)).status,200);assert.equal(calls,1);
});
