// Staging-deploy-only temporary original recovery: no credentials, no published artifacts.
// The CMS Worker assets binding is private; original bytes remain immutable in Azure.
import {mkdir,writeFile,stat} from 'node:fs/promises';
import path from 'node:path';
import seed from '../src/master-data/isp-2026-12-29.js';
import {sourceBytes} from '../src/project-master.js';
const root=path.resolve(import.meta.dirname,'../dist');
if(process.env.GITHUB_REF!=='refs/heads/qa/direct-staging-deploy')throw Error('ISP recovery requires the exact staging branch');
if(!(await stat(path.join(root,'index.html'))).isFile())throw Error('Missing verified staging CMS build');
const dest=path.join(root,'private-isp-originals');
await mkdir(dest,{recursive:true});
let ok=0;
for(let i=0;i<seed.assets.length;i+=3){
 await Promise.all(seed.assets.slice(i,i+3).map(async asset=>{
  if(!/^[A-Za-z0-9_-]{1,100}$/.test(asset.asset_id))throw Error('Invalid manifest asset ID');
  try{
   const body=await sourceBytes(asset);
   await writeFile(path.join(dest,asset.asset_id+'.webp'),body,{flag:'wx',mode:0o600});
   ok++;
   console.log('Verified private original: '+asset.asset_id);
  }catch(error){
   const code=['master_asset_source_transport','master_asset_source_unavailable','master_asset_source_invalid','master_asset_integrity'].includes(error?.message)?error.message:'recovery_unavailable';
   console.warn('Original unavailable: '+asset.asset_id+' ('+code+')');
  }
 }));
}
console.log('Staging recovery originals verified: '+ok+'/'+seed.assets.length);
// A source outage must not discard a tested UI deploy or claim a complete Azure sync.
