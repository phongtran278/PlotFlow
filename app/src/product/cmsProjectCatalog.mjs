// Staging-only, authenticated catalog adapter; CMS remains the authority for scope.
const isWorkspaceId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const ROOT='/configuration/teams';
export const cmsRouteId=id=>isWorkspaceId(id)?'cms-'+id.toLowerCase():'';
export const isCmsProjectRoute=id=>typeof id==='string'&&id.startsWith('cms-')&&isWorkspaceId(id.slice(4));
export const cmsProductEnabled=hostname=>hostname==='plotflow-ui-staging.phongtran7076.workers.dev'||hostname==='plotflow.phongtran.tech';
export async function cmsProjectApi(path,{signal,method='GET',body}={}){
  const r=await fetch('/v1/cms/admin'+path,{method,credentials:'same-origin',cache:'no-store',signal:signal??AbortSignal.timeout(8000),...(body===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(body)})});
  let data;try{data=await r.json()}catch{throw Error('cms_unavailable')}
  if(!r.ok)throw Error(data?.error||'cms_unavailable');return data;
}
export function cmsCatalogItem(team,row){
  if(!isWorkspaceId(team?.id)||!isWorkspaceId(row?.id)||row.team_id!==team.id||typeof row.name!=='string'||!row.name.trim()||typeof row.code!=='string'||!['high-rise','low-rise'].includes(row.kind))return null;
  return {id:cmsRouteId(row.id),name:row.name,code:row.code,developer:'',location:'',status:'Đang thiết lập',tone:'sage',masterplan:false,profile:{},cmsWorkspace:{teamId:team.id,projectId:row.id,kind:row.kind,canEdit:row.can_edit===true}};
}
export async function loadCmsCatalog(api=cmsProjectApi,signal=AbortSignal.timeout(8000)){
  const {teams}=await api(ROOT,{signal});
  if(!Array.isArray(teams))throw Error('cms_unavailable');
  const unique=new Map();
  // Bounded batches; backend filters by team membership/project grant.
  for(let offset=0;offset<teams.length;offset+=5){
    const chunks=await Promise.all(teams.slice(offset,offset+5).filter(t=>isWorkspaceId(t?.id)).map(async team=>{
      const result=await api(ROOT+'/'+team.id+'/projects',{signal});
      return Array.isArray(result.projects)?result.projects.map(r=>cmsCatalogItem(team,r)).filter(Boolean):[];
    }));
    for(const item of chunks.flat())unique.set(item.id,item);
  }
  return [...unique.values()];
}
