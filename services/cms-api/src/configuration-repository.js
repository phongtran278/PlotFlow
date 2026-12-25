import {CmsError} from './api.js';
import {configurationInput,starter,teamInput,projectInput} from './configuration.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
export async function configReady(c){
 const r=await c.query("SELECT to_regclass('cms.configuration_schema_version') IS NOT NULL AS ready");
 return r.rows[0].ready&&(await c.query('SELECT version FROM cms.configuration_schema_version')).rows[0]?.version===1;
}
const first=async(c,sql,args=[]) => (await c.query(sql,args)).rows[0];
const FIELDS='p.id,p.team_id,p.name,p.code,p.kind,p.lock_version,p.updated_at,cms.config_project_role(p.team_id,p.id)=\'project_admin\' AS can_edit';
async function row(c,t,p){
 const r=await first(c,'SELECT '+FIELDS+',r.draft FROM cms.team_projects p JOIN cms.team_config_revisions r ON r.team_id=p.team_id AND r.project_id=p.id AND r.version=p.lock_version WHERE p.team_id=$1 AND p.id=$2',[t,p]);
 if(!r)fail(404,'configuration_not_found');return r;
}
async function team(c,t){const r=await first(c,"SELECT id,cms.config_platform_owner() OR cms.config_team_role(id)='team_admin' AS can_create_project FROM cms.teams WHERE id=$1",[t]);if(!r)fail(404,'configuration_not_found');return r;}
async function withActor(repo,actor,t,fn,optional=false){
 return repo.withClient(async c=>{
  if(!await configReady(c))fail(503,'configuration_unavailable');
  const a=await first(c,'SELECT id FROM cms.identities WHERE issuer=$1 AND subject=$2',[actor.issuer,actor.subject]);
  if(!a){if(optional)return false;fail(403,'configuration_forbidden');}
  await c.query("SELECT set_config('cms.config_actor_id',$1,true),set_config('cms.config_team_id',$2,true)",[a.id,t||'']);
  return fn(c,a.id);
 },true);
}
async function append(c,t,p,kind,v,d,a,action){await c.query('INSERT INTO cms.team_config_revisions(team_id,project_id,kind,version,draft,actor_id,action) VALUES($1,$2,$3,$4,$5::jsonb,$6,$7)',[t,p,kind,v,JSON.stringify(d),a,action]);}
export const configMethods={
 configurationReady(){return this.withClient(configReady);},
 configurationAccess(actor){return withActor(this,actor,null,async c=>(await first(c,'SELECT cms.config_platform_owner() OR EXISTS(SELECT 1 FROM cms.teams) AS allowed')).allowed,true);},
 configurationTeams(actor){return withActor(this,actor,null,async c=>{
  const owner=(await first(c,'SELECT cms.config_platform_owner() AS owner')).owner;
  const {rows}=await c.query("SELECT id,name,cms.config_platform_owner() OR cms.config_team_role(id)='team_admin' AS can_create_project FROM cms.teams ORDER BY name,id LIMIT 200");
  return {teams:rows,can_create_team:owner};});},
 configurationCreateTeam(actor,input){return withActor(this,actor,null,async(c,a)=>{
  const d=teamInput(input);if(!(await first(c,'SELECT cms.config_platform_owner() AS allowed')).allowed)fail(403,'owner_required');
  const t=await first(c,'INSERT INTO cms.teams(name,created_by) VALUES($1,$2) RETURNING id,name',[d.name,a]);
  await c.query("SELECT set_config('cms.config_team_id',$1,true)",[t.id]);
  await c.query("INSERT INTO cms.team_memberships(team_id,identity_id,role,granted_by) VALUES($1,$2,'team_admin',$2)",[t.id,a]);return {...t,can_create_project:true};});},
 configurationProjects(actor,t){return withActor(this,actor,t,async c=>{await team(c,t);return (await c.query('SELECT '+FIELDS+' FROM cms.team_projects p WHERE p.team_id=$1 ORDER BY p.name,p.id LIMIT 200',[t])).rows;});},
 configurationCreateProject(actor,t,input){return withActor(this,actor,t,async(c,a)=>{
  const d=projectInput(input);if(!(await team(c,t)).can_create_project)fail(403,'team_admin_required');
  const p=await first(c,'INSERT INTO cms.team_projects(team_id,name,code,kind,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id',[t,d.name,d.code,d.kind,a]);
  await append(c,t,p.id,d.kind,1,configurationInput(starter(d.kind),d.kind),a,'create');return row(c,t,p.id);});},
 configurationGet(actor,t,p){return withActor(this,actor,t,c=>row(c,t,p));},
 configurationRevisions(actor,t,p){return withActor(this,actor,t,async c=>{await row(c,t,p);return (await c.query('SELECT version,action,created_at FROM cms.team_config_revisions WHERE team_id=$1 AND project_id=$2 ORDER BY version DESC LIMIT 100',[t,p])).rows;});},
 configurationSave(actor,t,p,expected,draft,restoreVersion){return withActor(this,actor,t,async(c,a)=>{
  const observed=await row(c,t,p);if(!observed.can_edit)fail(403,'project_admin_required');
  const locked=await first(c,'SELECT kind,lock_version FROM cms.team_projects WHERE team_id=$1 AND id=$2 FOR UPDATE',[t,p]);if(!locked)fail(404,'configuration_not_found');
  if(locked.lock_version!==expected)fail(412,'revision_conflict');
  if(restoreVersion!==undefined){const r=await first(c,'SELECT draft FROM cms.team_config_revisions WHERE team_id=$1 AND project_id=$2 AND version=$3',[t,p,restoreVersion]);if(!r)fail(404,'revision_not_found');draft=r.draft;}
  const d=configurationInput(draft,locked.kind);const v=locked.lock_version+1;
  await append(c,t,p,locked.kind,v,d,a,restoreVersion===undefined?'edit':'restore');
  await c.query('UPDATE cms.team_projects SET lock_version=$3,updated_at=now() WHERE team_id=$1 AND id=$2',[t,p,v]);return row(c,t,p);});}
};
