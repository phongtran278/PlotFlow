import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const first=async(c,sql,args=[])=>(await c.query(sql,args)).rows[0];
const errors={
 team_media_not_found:404,
 media_not_found:404,
 team_media_forbidden:403,
 team_media_conflict:409,
 media_quota_reached:409
};

async function ready(c){
 const r=await first(c,"SELECT to_regclass('cms.team_media_schema_version') IS NOT NULL AS ready");
 return r.ready&&(await first(c,'SELECT version FROM cms.team_media_schema_version'))?.version===1;
}

async function guarded(repo,actor,team,fn){
 try{return await repo.withClient(async c=>{
  if(!await ready(c))fail(503,'team_media_unavailable');
  const a=await first(c,'SELECT id FROM cms.identities WHERE issuer=$1 AND subject=$2',[actor.issuer,actor.subject]);
  if(!a)fail(404,'team_media_not_found');
  await c.query("SELECT set_config('cms.config_actor_id',$1,true),set_config('cms.config_team_id',$2,true)",[a.id,team]);
  return fn(c);
 },true);}catch(e){if(e.code==='P0001'&&Object.hasOwn(errors,e.message))fail(errors[e.message],e.message);throw e;}
}

export const teamMediaMethods={
 teamMediaReady(){return this.withClient(ready);},
 teamMediaList(actor,team,project){
  return guarded(this,actor,team,async c=>(await first(c,'SELECT cms.team_media_list($1,$2) AS value',[team,project])).value);
 },
 teamMediaGet(actor,team,project,id){
  return guarded(this,actor,team,async c=>(await first(c,'SELECT cms.team_media_get($1,$2,$3) AS value',[team,project,id])).value);
 },
 teamMediaUpload(actor,team,project,asset,ensureObject){
  return guarded(this,actor,team,async c=>{
   const check=(await first(c,'SELECT cms.team_media_check_upload($1,$2,$3,$4) AS value',[team,project,asset.id,asset.bytes])).value;
   await ensureObject(check.reused);
   if(check.reused)return {row:check.row,reused:true};
   const row=(await first(c,
    'SELECT cms.team_media_commit_upload($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS value',
    [team,project,asset.id,asset.name,asset.alt,asset.category,asset.bytes,asset.width,asset.height,asset.sha256,asset.storageKey]
   )).value;
   return {row,reused:false};
  });
 },
 teamMediaArchive(actor,team,project,id){
  return guarded(this,actor,team,async c=>(await first(c,'SELECT cms.team_media_archive($1,$2,$3) AS value',[team,project,id])).value);
 }
};
