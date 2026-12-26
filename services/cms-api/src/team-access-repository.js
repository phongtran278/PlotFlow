import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const first=async(c,sql,args=[]) => (await c.query(sql,args)).rows[0];
const errors={access_not_found:404,invitation_not_found:404,owner_required:403,self_access_change:403,member_required:409,member_already_active:409,invitation_pending:409,invitation_conflict:409,access_quota:409,access_conflict:412,invalid_invitation:422,invalid_access:422};
async function ready(c){
 const r=await first(c,"SELECT to_regclass('cms.team_access_schema_version') IS NOT NULL AS ready");
 return r.ready&&(await first(c,'SELECT version FROM cms.team_access_schema_version'))?.version===1;
}
async function guarded(repo,actor,team,fn){
 try{return await repo.withClient(async c=>{
  if(!await ready(c))fail(503,'team_access_unavailable');
  if(team){
   const a=await first(c,'SELECT id FROM cms.identities WHERE issuer=$1 AND subject=$2',[actor.issuer,actor.subject]);
   if(!a)fail(404,'access_not_found');
   await c.query("SELECT set_config('cms.config_actor_id',$1,true),set_config('cms.config_team_id',$2,true)",[a.id,team]);
  }
  return fn(c);
 },true);}catch(e){if(e.code==='P0001'&&Object.hasOwn(errors,e.message))fail(errors[e.message],e.message);throw e;}
}
export const teamAccessMethods={
 teamAccessReady(){return this.withClient(ready);},
 teamAccessList(actor,team,member=null){return guarded(this,actor,team,async c=>(await first(c,'SELECT cms.team_access_list($1,$2) AS value',[team,member])).value);},
 teamAccessMutate(actor,team,expected,action,payload){return guarded(this,actor,team,async c=>(await first(c,'SELECT cms.team_access_mutate($1,$2,$3,$4::jsonb) AS value',[team,expected,action,JSON.stringify(payload)])).value);},
 teamAccessAccept(actor,email,hash){return guarded(this,actor,null,async c=>(await first(c,'SELECT cms.team_access_accept($1,$2,$3,$4) AS value',[hash,actor.issuer,actor.subject,email])).value);}
};
