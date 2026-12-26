import {CmsError} from './api.js';
import {reviewProjectConfiguration} from './project-config.js';
import {jsonBodyTooLarge} from './json-body.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const id='([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})';
export const CONFIG_ROOT='/v1/cms/admin/configuration/teams';
const route=new RegExp('^'+CONFIG_ROOT+'/'+id+'/projects(?:/'+id+'(?:/(revisions|restore))?)?$');
export const configurationRoute=path=>path===CONFIG_ROOT?[]:route.exec(path);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const name=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v);
export function teamInput(v){if(!exact(v,['name'])||!name(v.name,120))fail(422,'invalid_team');return {name:v.name.trim()};}
export function projectInput(v){if(!exact(v,['name','code','kind'])||!name(v.name,160)||typeof v.code!=='string'||!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(v.code)||!['low-rise','high-rise'].includes(v.kind))fail(422,'invalid_project');return {...v,name:v.name.trim()};}
export function configurationInput(v,kind){
 if(!reviewProjectConfiguration(v).valid)fail(422,'invalid_configuration');
 if(jsonBodyTooLarge(v))fail(413,'body_too_large');
 if(kind&&v.topology.kind!==kind)fail(409,'immutable_project_kind');
 if(v.plans.some(p=>p.assetId!==null))fail(422,'tenant_assets_not_available');
 return v;
}
export function starter(kind){
 const levels=kind==='high-rise'?[{id:'building',label:'Tòa',role:'building'},{id:'floor',label:'Tầng',role:'floor'}]:[{id:'area',label:'Phân khu',role:'area'},{id:'row',label:'Dãy',role:'row'}];
 const fields=[{id:'unit_code',label:'Mã căn',type:'text',required:true},...levels.map(l=>({id:l.id,label:l.label,type:'location',required:false,levelId:l.id}))];
 return {schemaVersion:1,topology:{kind,levels:[...levels,{id:'unit',label:'Căn',role:'unit'}]},fields,views:[{id:'overview',label:'Tổng quan',layout:'board',groupBy:[levels[0].id],fieldIds:fields.map(f=>f.id)}],defaultViewId:'overview',inventories:[{id:'common',label:'Giỏ hàng chung',source:{kind:'manual',mapping:[]}}],plans:[],templates:[],modules:['overview','detail','export']};
}
// Optional for existing API clients; Studio always sends a v4 retry key.
function createRequestKey(request){
 const key=request.headers.get('idempotency-key');
 if(key===null)return undefined;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key))fail(422,'invalid_idempotency_key');
 return key;
}
export const configurationDto = row=>({...row,review:reviewProjectConfiguration(row.draft)});
export async function handleConfiguration({request,match,repo,actor,reply,readJson,revision,etag,allowedMethod}){
 const [,team,project,action]=match;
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
  row=await repo.configurationSave(actor,team,project,v,null,b.version);
 }else if(request.method==='GET'){row=await repo.configurationGet(actor,team,project);}
 else{allowedMethod(request,['PATCH']);row=await repo.configurationSave(actor,team,project,revision(request),configurationInput(await readJson(request)));}
 return reply(configurationDto(row),200,etag(row));
}
