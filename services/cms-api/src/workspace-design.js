import {createAzureMediaStore,azureMediaConfigured} from './azure-media.js';
import {CmsError} from './api.js';
import seed from './master-data/isp-2026-12-29.js';

const codes=new Set(seed.units.map(row=>row[0]));
const fail=(status,code)=>{throw new CmsError(status,code)};
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const keys=(obj,allowed)=>object(obj)&&Object.keys(obj).every(k=>allowed.includes(k));
const strings=(obj,allowed)=>keys(obj,allowed)&&Object.values(obj).every(v=>typeof v==='string'&&v.length<=128);
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=1);
export function validDesign(data){
 if(!keys(data,['units','layouts'])||!object(data.units)||!object(data.layouts))return false;
 for(const [code,item] of Object.entries(data.units)){
  if(!codes.has(code)||!keys(item,['fields','prices','count','points']))return false;
  if('fields' in item&&!strings(item.fields,['type','gross','net','view','discount']))return false;
  if('prices' in item&&(!Array.isArray(item.prices)||item.prices.length!==6||!item.prices.every(p=>strings(p,['label','amount','note']))))return false;
  if('count' in item&&(!Number.isInteger(item.count)||item.count<1||item.count>6))return false;
  if('points' in item&&(!Array.isArray(item.points)||item.points.length<3||item.points.length>128||!item.points.every(point)))return false;
 }
 return Object.entries(data.layouts).every(([code,pos])=>codes.has(code)&&point(pos));
}

export async function handleDesign({request,env,repo,actor,team,project,inventory,reply,allowedMethod,readJson}){
 allowedMethod(request,['GET','PUT']);
 if(!azureMediaConfigured(env)||env.CMS_INVENTORY_ENABLED!=='1'||team!=='b568beb3-7c11-4ae2-8abf-46325270ac38'||project!=='1913626a-9827-4f0e-bf36-53c54033b24b')fail(404,'not_found');
 const inv=await repo.inventoryGet(actor,team,project,inventory);
 const scope='v'+inv.configurationVersion+'-'+inv.version;
 const key='tenants/'+team+'/projects/'+project+'/designs/'+inventory+'/'+scope+'.json';
 const store=createAzureMediaStore(env);
 const read=async()=>{
  const file=await store.get(key);
  if(!file)return {scope,etag:null,data:{units:{},layouts:{}}};
  if(!file.etag)fail(503,'design_unavailable');
  const data=JSON.parse(new TextDecoder().decode(file.body));
  if(!validDesign(data))fail(503,'design_unavailable');
  return {scope,etag:file.etag,data};
 };
 if(request.method==='GET')return reply({...await read(),canEdit:inv.canEdit===true});
 if(inv.canEdit!==true)fail(403,'project_admin_required');
 const body=await readJson(request,1048576);
 if(!body||body.scope!==scope)fail(409,'revision_conflict');
 if(!validDesign(body.data))fail(422,'invalid_design');
 const current=await read();
 if(current.etag!==body.etag)fail(409,'revision_conflict');
 const bytes=new TextEncoder().encode(JSON.stringify(body.data));
 if(!await store.put(key,bytes,{etag:current.etag}))fail(409,'revision_conflict');
 const saved=await read();
 if(JSON.stringify(saved.data)!==JSON.stringify(body.data))fail(409,'revision_conflict');
 return reply({...saved,canEdit:true});
}
