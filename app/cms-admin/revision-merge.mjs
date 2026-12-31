import {sameConfiguration as equal} from './configuration-merge.mjs';

// Merge only known editable top-level fields. Ordered block/section arrays are
// atomic: concurrent changes to the same array require explicit selection.
export function mergeRevision(base,mine,latest,choices={}){
 const keys=Object.keys(base);
 if(keys.some(k=>!Object.hasOwn(mine,k)||!Object.hasOwn(latest,k)))throw Error('incompatible_revision');
 const merged={...latest},changes=[];let unresolved=false;
 for(const key of keys){
  const localChanged=!equal(base[key],mine[key]),remoteChanged=!equal(base[key],latest[key]);
  if(!localChanged&&!remoteChanged)continue;
  const overlap=localChanged&&remoteChanged&&!equal(mine[key],latest[key]);
  const choice=overlap?choices[key]:localChanged?'mine':'latest';
  if(choice!=='mine'&&choice!=='latest')unresolved=true;
  else merged[key]=choice==='mine'?mine[key]:latest[key];
  changes.push({key,overlap,choice,mine:mine[key],latest:latest[key]});
 }
 return {changes,draft:unresolved?null:merged};
}
export function verifyLatest(current,latest,base,next,immutable){
 if(!current||!latest||latest.id!==current.id||!Number.isSafeInteger(latest.lock_version)||latest.lock_version<=current.lock_version||
  !base||!next||Object.keys(base).some(k=>!Object.hasOwn(next,k)||typeof next[k]!==typeof base[k]||Array.isArray(next[k])!==Array.isArray(base[k])||next[k]===undefined)||
  immutable.some(k=>!equal(base[k],next[k])))throw Error('revision_unverified');
 return latest;
}
export const sameRevision=equal;
