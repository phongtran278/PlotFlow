import {createRequestKey} from './create-receipt.js';
import {CmsError} from './api.js';
import {reviewProjectConfiguration} from './project-config.js';
import {jsonBodyTooLarge} from './json-body.js';
import {buildProjectBlueprint} from './project-blueprints.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const id='([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
export const CONFIG_ROOT='/v1/cms/admin/configuration/teams';
const route=new RegExp('^'+CONFIG_ROOT+'/'+id+'/projects(?:/'+id+'(?:/(revisions|restore))?)?$');
const inventoryRoute=new RegExp('^'+CONFIG_ROOT+'/'+id+'/projects/'+id+'/(inventory)/([a-z][a-z0-9_]{0,47})$');
export const configurationRoute=path=>path===CONFIG_ROOT?[]:route.exec(path)||inventoryRoute.exec(path);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const name=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function teamInput(v){if(!exact(v,['name'])||!name(v.name,120))fail(422,'invalid_team');return {name:v.name.trim()};}
export function projectInput(v){
 const copy=v && Object.hasOwn(v,'configuration');
 if(!exact(v,copy?['name','code','kind','configuration']:['name','code','kind'])||!name(v.name,160)||typeof v.code!=='string'||!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(v.code)||!['low-rise','high-rise'].includes(v.kind))fail(422,'invalid_project');
 if(copy)configurationInput(v.configuration,v.kind);
 return {...v,name:v.name.trim()};
}
export function configurationInput(v,kind){
 if(!reviewProjectConfiguration(v).valid)fail(422,'invalid_configuration');
 if(jsonBodyTooLarge(v))fail(413,'body_too_large');
 if(kind&&v.topology.kind!==kind)fail(409,'immutable_project_kind');
 if(v.plans.some(p=>p.assetId!==null))fail(422,'tenant_assets_not_available');
 return v;
}
export const starter=buildProjectBlueprint;
export const configurationDto = row=>({...row,review:reviewProjectConfiguration(row.draft)});
export async function handleConfiguration({request,match,repo,actor,reply,readJson,revision,etag,allowedMethod}){
 const [,team,project,action,inventory]=match;
 if(action==='inventory'){
  allowedMethod(request,['GET','PUT']);
  if(request.method==='GET')return reply(await repo.inventoryGet(actor,team,project,inventory));
  const body=await readJson(request,1048576);
  if(!exact(body,['configurationVersion','expectedVersion','csv'])||!Number.isSafeInteger(body.configurationVersion)||body.configurationVersion<1||body.configurationVersion>2147483647||!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<0||body.expectedVersion>=2147483647||typeof body.csv!=='string')fail(422,'invalid_inventory');
  return reply(await repo.inventorySave(actor,team,project,inventory,body));
 }
 if(!team){
  allowedMethod(request,['GET','POST']);
  if(request.method==='GET')return reply(await repo.configurationTeams(actor));
  return reply(await repo.configurationCreateTeam(actor,teamInput(await readJson(request)),createRequestKey(request)),201);
 }
 if(!project){
  allowedMethod(request,['GET','POST']);
  if(request.method==='GET')return reply({projects:await repo.configurationProjects(actor,team)});
  const row=configurationDto(await repo.configurationCreateProject(actor,team,projectInput(await readJson(request)),createRequestKey(request)));
  return reply(row,201,etag(row));
 }
 if(action==='revisions'){allowedMethod(request,['GET']);return reply({revisions:await repo.configurationRevisions(actor,team,project)});}
 let row;
 if(action==='restore'){
  allowedMethod(request,['POST']);const v=revision(request),b=await readJson(request);
  if(!exact(b,['version'])||!Number.isSafeInteger(b.version)||b.version<1||b.version>2147483647)fail(422,'invalid_revision');
  row=await repo.configurationSave(actor,team,project,v,null,b.version,createRequestKey(request));
 }else if(request.method==='GET'){row=await repo.configurationGet(actor,team,project);}
 else{allowedMethod(request,['PATCH']);row=await repo.configurationSave(actor,team,project,revision(request),configurationInput(await readJson(request)),undefined,createRequestKey(request));}
 return reply(configurationDto(row),200,etag(row));
}
