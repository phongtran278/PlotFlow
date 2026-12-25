import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCms,STAGING_ORIGIN,CmsError} from '../src/api.js';
import {starter,configurationInput} from '../src/configuration.js';
import {reviewProjectConfiguration} from '../src/project-config.js';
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
