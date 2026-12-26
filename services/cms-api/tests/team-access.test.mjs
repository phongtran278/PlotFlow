import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCms,CmsError,STAGING_ORIGIN} from '../src/api.js';
import {tokenHash,accessMutation} from '../src/team-access.js';
const T='11111111-1111-1111-1111-111111111111', P='22222222-2222-2222-2222-222222222222';
const code='a'.repeat(64),root='/v1/cms/admin/team-access';
const input={action:'invite',email:' Guest@Example.invalid ',token:code,teamRole:'member',projectId:P,projectRole:'viewer'};
function fixture(){
 let identity={id:'guest',email:'Guest@Example.invalid'},ready=true,config=true,member=false,rights=[],calls=[];
 const repo={permissions:async()=>rights,hasOwner:async()=>true,configurationReady:async()=>config,configurationAccess:async()=>member,teamAccessReady:async()=>ready,
  teamAccessAccept:async(...a)=>{calls.push(['accept',...a]);return {accepted:true,team_id:T};},
  teamAccessList:async(...a)=>{calls.push(['list',...a]);return {team_id:T,version:1};},
  teamAccessMutate:async(...a)=>{calls.push(['mutate',...a]);return {version:2};}};
 const api=createCms({authenticate:async()=>identity,repositoryFactory:async()=>repo});
 const env={CMS_ENV:'staging',CMS_ENABLED:'1',CMS_CONFIG_ENABLED:'1',CMS_TEAM_ACCESS_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid',ADMIN_ASSETS:{fetch:async()=>new Response('studio')}};
 const req=(p,method='GET',body,version,opts={})=>api.fetch(new Request(STAGING_ORIGIN+p,{method,headers:{origin:STAGING_ORIGIN,...(body!==undefined?{'content-type':'application/json'}:{}),...(version?{'if-match':'"'+version+'"'}:{}),...opts.headers},...(body!==undefined?{body:JSON.stringify(body)}:{})}),{...env,...opts.env});
 return {req,repo,calls,identity:v=>identity=v,ready:v=>ready=v,config:v=>config=v,member:v=>member=v,rights:v=>rights=v};
}
test('verified but uninvited identity only sees join screen, with feature and schema gates',async()=>{
 const f=fixture();
 const me=await f.req('/v1/cms/admin/me');assert.equal(me.status,200);assert.deepEqual(await me.json(),{environment:'staging',permissions:[],bootstrapEligible:false,teamAccessEnabled:true});
 assert.equal((await f.req('/admin')).status,200);
 assert.equal((await f.req('/v1/cms/admin/entries')).status,403);
 assert.equal((await f.req('/v1/cms/admin/configuration/teams')).status,403);
 assert.equal((await f.req(root+'/teams/'+T)).status,404);
 assert.equal((await f.req(root+'/accept','POST',{token:code},null,{env:{CMS_TEAM_ACCESS_ENABLED:'0'}})).status,404);
 f.ready(false);assert.equal((await f.req('/v1/cms/admin/me')).status,403);assert.equal((await f.req(root+'/accept','POST',{token:code})).status,404);
 f.ready(true);f.config(false);assert.equal((await f.req(root+'/accept','POST',{token:code})).status,404);
 f.config(true);f.identity(null);assert.equal((await f.req(root+'/accept','POST',{token:code})).status,401);
 assert.equal(f.calls.length,0);
});
test('redeem binds verified identity and email, hashes code, rejects forged body and cross-site',async()=>{
 const f=fixture();
 assert.equal((await f.req(root+'/accept','POST',{token:code,email:'someone@example.invalid'})).status,422);
 assert.equal((await f.req(root+'/accept','POST',{token:code},null,{headers:{origin:'https://untrusted.invalid'}})).status,403);
 assert.equal((await f.req(root+'/accept','GET')).status,405);
 assert.equal((await f.req(root+'/accept','POST',{token:'short'})).status,422);
 const r=await f.req(root+'/accept','POST',{token:code});assert.equal(r.status,200);assert.deepEqual(f.calls[0],['accept',{issuer:'https://fixture.invalid',subject:'guest'},'guest@example.invalid',await tokenHash(code)]);assert.notEqual(f.calls[0][3],code);
 f.repo.teamAccessAccept=async()=>{throw new CmsError(404,'invitation_not_found');};assert.equal((await f.req(root+'/accept','POST',{token:code})).status,404);
});
test('management routes enforce membership gate, optimistic version, exact payload and role vocabulary',async()=>{
 const f=fixture();f.member(true);
 assert.equal((await f.req(root+'/teams/'+T,'POST',input)).status,428);
 assert.equal((await f.req(root+'/teams/'+T,'POST',{...input,teamRole:'owner'},1)).status,422);
 assert.equal((await f.req(root+'/teams/'+T,'POST',{...input,projectRole:'owner'},1)).status,422);
 assert.equal((await f.req(root+'/teams/'+T,'POST',{...input,actor:'other'},1)).status,422);
 assert.equal((await f.req(root+'/teams/'+T+'?member=garbage')).status,422);
 assert.equal((await f.req(root+'/teams/'+T+'?member='+P)).status,200);
 const ok=await f.req(root+'/teams/'+T,'POST',input,1);assert.equal(ok.status,200);
 assert.deepEqual(f.calls.at(-1),['mutate',{issuer:'https://fixture.invalid',subject:'guest'},T,1,'invite',{email:'guest@example.invalid',hash:await tokenHash(code),teamRole:'member',projectId:P,projectRole:'viewer'}]);
 f.repo.teamAccessMutate=async()=>{throw new CmsError(412,'access_conflict');};assert.equal((await f.req(root+'/teams/'+T,'POST',input,1)).status,412);
 assert.equal((await f.req(root+'/teams/'+T,'POST',{action:'set_project_role',memberId:P,projectId:P,role:'site_owner'},1)).status,422);
});
test('valid operations normalize exact DTO and omit raw token',async()=>{
 const a=await accessMutation(input);assert.equal(a.payload.email,'guest@example.invalid');assert.ok(!Object.hasOwn(a.payload,'token'));
 for(const body of [{action:'cancel_invite',invitationId:P},{action:'revoke_member',memberId:P},{action:'change_team_role',memberId:P,role:'member'},{action:'set_project_role',memberId:P,projectId:T,role:'project_admin'},{action:'revoke_project_role',memberId:P,projectId:T}])assert.equal((await accessMutation(body)).action,body.action);
});
