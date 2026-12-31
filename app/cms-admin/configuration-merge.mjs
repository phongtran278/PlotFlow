// Conservative three-way merge of Phase 06B draft sections. Arrays preserve order.
// If both people changed a section differently, require an explicit choice.
const groups=[
 ['topology',['topology']],['fields',['fields']],['views',['views','defaultViewId']],
 ['inventories',['inventories']],['plans',['plans']],['templates',['templates']],['modules',['modules']]
];
export function sameConfiguration(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 if(Array.isArray(a))return a.length===b.length&&a.every((v,i)=>sameConfiguration(v,b[i]));
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameConfiguration(a[k],b[k]));
}
const part=(draft,keys)=>Object.fromEntries(keys.map(k=>[k,draft[k]]));
export function mergeConfiguration(base,mine,latest,choices={}){
 if(!base||!mine||!latest||base.schemaVersion!==mine.schemaVersion||base.schemaVersion!==latest.schemaVersion||base.topology.kind!==mine.topology.kind||base.topology.kind!==latest.topology.kind)throw Error('incompatible_configuration');
 const merged={...latest},sections=[];
 let unresolved=false;
 for(const [id,keys] of groups){
  const original=part(base,keys),local=part(mine,keys),remote=part(latest,keys);
  const localChanged=!sameConfiguration(original,local),remoteChanged=!sameConfiguration(original,remote);
  if(!localChanged&&!remoteChanged)continue;
  const overlap=localChanged&&remoteChanged&&!sameConfiguration(local,remote);
  const status=overlap?'conflict':localChanged&&remoteChanged?'same':localChanged?'mine':'latest';
  const choice=overlap?choices[id]:localChanged?'mine':'latest';
  if(choice!=='mine'&&choice!=='latest')unresolved=true;
  else Object.assign(merged,choice==='mine'?local:remote);
  sections.push({id,status,local,remote,choice:choice==='mine'||choice==='latest'?choice:null});
 }
 return {sections,draft:unresolved?null:merged};
}
