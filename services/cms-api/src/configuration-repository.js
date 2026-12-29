import {withMutationReceipt} from './mutation-receipt.js';
import {CmsError} from './api.js';
import {configurationInput,starter,teamInput,projectInput} from './configuration.js';
import {workspaceFromSavedProject,importInventoryCsv,inventoryColumns,parseCsv,filterUnits} from './configured-workspace.js';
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
async function retryReady(c){
 const r=await first(c,"SELECT to_regclass('cms.team_create_requests_unique') IS NOT NULL AND to_regclass('cms.project_create_requests_unique') IS NOT NULL AS ready");
 if(!r.ready)fail(503,'creation_retry_unavailable');
}
async function inventoryReady(c){
 const r=await first(c,"SELECT to_regclass('cms.team_inventory_revisions') IS NOT NULL AS ready");
 if(!r?.ready)fail(404,'not_found');
}
async function inventoryLatest(c,t,p,i){
 return first(c,'SELECT version,configuration_version,csv,row_count FROM cms.team_inventory_revisions WHERE team_id=$1 AND project_id=$2 AND inventory_id=$3 ORDER BY version DESC LIMIT 1',[t,p,i]);
}
function inventoryDto(project,latest){
 return {version:latest?.version??0,configurationVersion:project.lock_version,storedConfigurationVersion:latest?.configuration_version??null,csv:latest?.csv??null,rowCount:latest?.row_count??0,canEdit:project.can_edit};
}
function assertInventory(project,i){
 if(!project.draft.inventories.some(v=>v.id===i))fail(404,'configuration_not_found');
}
async function planContext(c,t,p,i,scope,write=false){
 const ready=await first(c,"SELECT to_regclass('cms.team_plan_revisions') IS NOT NULL AS ready");
 if(!ready?.ready)fail(404,'not_found');
 const observed=await row(c,t,p);
 if(write&&!observed.can_edit)fail(403,'project_admin_required');
 if(write)await first(c,'SELECT id FROM cms.team_projects WHERE team_id=$1 AND id=$2 FOR UPDATE',[t,p]);
 const project=write?await row(c,t,p):observed;assertInventory(project,i);
 if(write&&!project.can_edit)fail(403,'project_admin_required');
 const inv=await inventoryLatest(c,t,p,i);
 if(!inv||inv.configuration_version!==project.lock_version)fail(409,'saved_inventory_required');
 const model=workspaceFromSavedProject(project,t,p);
 if(!model.plans.length||scope.length!==model.hierarchy.length||model.hierarchy.some(l=>!l.fieldId))fail(422,'invalid_plan');
 const rows=filterUnits(importInventoryCsv(model,i,inv.csv),Object.fromEntries(model.hierarchy.map((l,index)=>[l.fieldId,scope[index]])));
 if(!rows.length)fail(422,'invalid_plan');
 const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(scope)))),v=>v.toString(16).padStart(2,'0')).join('');
 const latest=await first(c,'SELECT version,asset_id,pins FROM cms.team_plan_revisions WHERE team_id=$1 AND project_id=$2 AND inventory_id=$3 AND inventory_version=$4 AND scope_key=$5 ORDER BY version DESC LIMIT 1',[t,p,i,inv.version,key]);
 return {project,inv,rows,key,latest};
}
function planDto(ctx,latest=ctx.latest){return {version:latest?.version??0,configurationVersion:ctx.project.lock_version,inventoryVersion:ctx.inv.version,canEdit:ctx.project.can_edit,assetId:latest?.asset_id??null,pins:latest?.pins??[]};}
export const configMethods={
 planGet(actor,t,p,i,scope){return withActor(this,actor,t,async c=>planDto(await planContext(c,t,p,i,scope)));},
 planSave(actor,t,p,i,input){return withActor(this,actor,t,async(c,a)=>{
  const ctx=await planContext(c,t,p,i,input.scope,true);
  if(ctx.project.lock_version!==input.configurationVersion||ctx.inv.version!==input.inventoryVersion)fail(412,'inventory_changed');
  if((ctx.latest?.version??0)!==input.expectedVersion){
   const same=ctx.latest?.version===input.expectedVersion+1&&ctx.latest.asset_id===input.assetId&&ctx.latest.pins.length===input.pins.length&&ctx.latest.pins.every((pin,n)=>pin.id===input.pins[n].id&&pin.x===input.pins[n].x&&pin.y===input.pins[n].y);
   if(same)return planDto(ctx);
   fail(412,'revision_conflict');
  }
  if(input.expectedVersion>=50)fail(409,'plan_revision_limit');
  const count=await first(c,'SELECT count(*)::int AS n FROM cms.team_plan_revisions WHERE team_id=$1 AND project_id=$2 AND inventory_id=$3 AND inventory_version=$4',[t,p,i,ctx.inv.version]);
  if(count.n>=4000)fail(409,'plan_revision_limit');
  const eligible=new Set(ctx.rows.map(r=>r.id)),seen=new Set();
  for(const pin of input.pins){if(!eligible.has(pin.id)||seen.has(pin.id))fail(422,'invalid_plan');seen.add(pin.id);}
  let asset;
  try{asset=(await first(c,'SELECT cms.team_media_get($1,$2,$3) AS value',[t,p,input.assetId])).value;}catch(e){if(e.code==='P0001')fail(422,'invalid_plan_asset');throw e;}
  if(!asset||!['floorplan','masterplan'].includes(asset.category))fail(422,'invalid_plan_asset');
  const version=input.expectedVersion+1;
  await c.query('INSERT INTO cms.team_plan_revisions(team_id,project_id,inventory_id,inventory_version,scope_key,version,asset_id,pins,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)',[t,p,i,ctx.inv.version,ctx.key,version,input.assetId,JSON.stringify(input.pins),a]);
  return planDto(ctx,{version,asset_id:input.assetId,pins:input.pins});
 });},

 inventoryGet(actor,t,p,i){return withActor(this,actor,t,async c=>{
  await inventoryReady(c);const project=await row(c,t,p);assertInventory(project,i);
  return inventoryDto(project,await inventoryLatest(c,t,p,i));
 });},
 inventorySave(actor,t,p,i,input){return withActor(this,actor,t,async(c,a)=>{
  await inventoryReady(c);const observed=await row(c,t,p);if(!observed.can_edit)fail(403,'project_admin_required');
  // Serialize with configuration edits and imports for this project.
  await first(c,'SELECT id FROM cms.team_projects WHERE team_id=$1 AND id=$2 FOR UPDATE',[t,p]);
  const project=await row(c,t,p);if(!project.can_edit)fail(403,'project_admin_required');assertInventory(project,i);
  if(project.lock_version!==input.configurationVersion)fail(412,'configuration_changed');
  const latest=await inventoryLatest(c,t,p,i);
  if((latest?.version??0)!==input.expectedVersion){
   if(latest?.version===input.expectedVersion+1&&latest.configuration_version===project.lock_version&&latest.csv===input.csv)return inventoryDto(project,latest);
   fail(412,'revision_conflict');
  }
  if(input.expectedVersion>=100)fail(409,'inventory_revision_limit');
  let rows;try{
   const model=workspaceFromSavedProject(project,t,p),norm=v=>v.trim().normalize('NFC').toLowerCase();
   const accepted=new Set(inventoryColumns(model,i).map(f=>norm(f.column)));
   if(parseCsv(input.csv)[0].some(v=>!accepted.has(norm(v))))fail(422,'invalid_inventory_csv');
   rows=importInventoryCsv(model,i,input.csv);
  }catch{fail(422,'invalid_inventory_csv');}
  const version=input.expectedVersion+1;
  await c.query('INSERT INTO cms.team_inventory_revisions(team_id,project_id,inventory_id,version,configuration_version,csv,row_count,actor_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[t,p,i,version,project.lock_version,input.csv,rows.length,a]);
  return inventoryDto(project,{version,configuration_version:project.lock_version,csv:input.csv,row_count:rows.length});
 });},

 configurationReady(){return this.withClient(configReady);},
 configurationAccess(actor){return withActor(this,actor,null,async c=>(await first(c,'SELECT cms.config_platform_owner() OR EXISTS(SELECT 1 FROM cms.teams) AS allowed')).allowed,true);},
 configurationTeams(actor){return withActor(this,actor,null,async c=>{
  const owner=(await first(c,'SELECT cms.config_platform_owner() AS owner')).owner;
  const {rows}=await c.query("SELECT id,name,cms.config_platform_owner() OR cms.config_team_role(id)='team_admin' AS can_create_project FROM cms.teams ORDER BY name,id LIMIT 200");
  return {teams:rows,can_create_team:owner};});},
 configurationCreateTeam(actor,input,requestKey){return withActor(this,actor,null,async(c,a)=>{
  const d=teamInput(input);if(!(await first(c,'SELECT cms.config_platform_owner() AS allowed')).allowed)fail(403,'owner_required');
  if(requestKey)await retryReady(c);
  const t=requestKey?await first(c,'INSERT INTO cms.teams(name,created_by,create_request_id) VALUES($1,$2,$3) ON CONFLICT(created_by,create_request_id) DO NOTHING RETURNING id,name',[d.name,a,requestKey]):await first(c,'INSERT INTO cms.teams(name,created_by) VALUES($1,$2) RETURNING id,name',[d.name,a]);
  if(!t){
   const existing=await first(c,'SELECT id,name FROM cms.teams WHERE created_by=$1 AND create_request_id=$2',[a,requestKey]);
   if(!existing||existing.name!==d.name)fail(409,'idempotency_key_conflict');
   return {...existing,can_create_project:true};
  }
  await c.query("SELECT set_config('cms.config_team_id',$1,true)",[t.id]);
  await c.query("INSERT INTO cms.team_memberships(team_id,identity_id,role,granted_by) VALUES($1,$2,'team_admin',$2)",[t.id,a]);return {...t,can_create_project:true};});},
 configurationProjects(actor,t){return withActor(this,actor,t,async c=>{await team(c,t);return (await c.query('SELECT '+FIELDS+' FROM cms.team_projects p WHERE p.team_id=$1 ORDER BY p.name,p.id LIMIT 200',[t])).rows;});},
 configurationCreateProject(actor,t,input,requestKey){return withActor(this,actor,t,async(c,a)=>{
  const d=projectInput(input);if(!(await team(c,t)).can_create_project)fail(403,'team_admin_required');
  if(requestKey)await retryReady(c);
  const p=requestKey?await first(c,'INSERT INTO cms.team_projects(team_id,name,code,kind,created_by,create_request_id) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id',[t,d.name,d.code,d.kind,a,requestKey]):await first(c,'INSERT INTO cms.team_projects(team_id,name,code,kind,created_by) VALUES($1,$2,$3,$4,$5) RETURNING id',[t,d.name,d.code,d.kind,a]);
  if(!p){
   const existing=await first(c,'SELECT id,name,code,kind FROM cms.team_projects WHERE team_id=$1 AND created_by=$2 AND create_request_id=$3',[t,a,requestKey]);
   if(!existing)fail(409,'duplicate_slug');
   if(existing.name!==d.name||existing.code!==d.code||existing.kind!==d.kind)fail(409,'idempotency_key_conflict');
   if(d.configuration){
    const same=await first(c,'SELECT draft=$3::jsonb AS matches FROM cms.team_config_revisions WHERE team_id=$1 AND project_id=$2 AND version=1',[t,existing.id,JSON.stringify(d.configuration)]);
    if(!same?.matches)fail(409,'idempotency_key_conflict');
   }
   return row(c,t,existing.id);
  }
  await append(c,t,p.id,d.kind,1,configurationInput(d.configuration??starter(d.kind),d.kind),a,'create');return row(c,t,p.id);});},
 configurationGet(actor,t,p){return withActor(this,actor,t,c=>row(c,t,p));},
 configurationRevisions(actor,t,p){return withActor(this,actor,t,async c=>{await row(c,t,p);return (await c.query('SELECT version,action,created_at FROM cms.team_config_revisions WHERE team_id=$1 AND project_id=$2 ORDER BY version DESC LIMIT 100',[t,p])).rows;});},
 configurationSave(actor,t,p,expected,draft,restoreVersion,requestKey){return withActor(this,actor,t,async(c,a)=>{
  const observed=await row(c,t,p);if(!observed.can_edit)fail(403,'project_admin_required');
  return withMutationReceipt(c,a,'configuration.save',requestKey,p,expected,{team:t,draft,restoreVersion},async()=>{
  const locked=await first(c,'SELECT kind,lock_version FROM cms.team_projects WHERE team_id=$1 AND id=$2 FOR UPDATE',[t,p]);if(!locked)fail(404,'configuration_not_found');
  if(locked.lock_version!==expected)fail(412,'revision_conflict');
  if(restoreVersion!==undefined){const r=await first(c,'SELECT draft FROM cms.team_config_revisions WHERE team_id=$1 AND project_id=$2 AND version=$3',[t,p,restoreVersion]);if(!r)fail(404,'revision_not_found');draft=r.draft;}
  const d=configurationInput(draft,locked.kind);const v=locked.lock_version+1;
  await append(c,t,p,locked.kind,v,d,a,restoreVersion===undefined?'edit':'restore');
  await c.query('UPDATE cms.team_projects SET lock_version=$3,updated_at=now() WHERE team_id=$1 AND id=$2',[t,p,v]);return row(c,t,p);},()=>row(c,t,p));});}
};
