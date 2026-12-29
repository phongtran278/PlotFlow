// Master specifications are independent of saved sales inventory.
export function masterRows(master,offers=[]){
 const byCode=new Map(offers.map(r=>[String(r.values.unit_code??'').trim().toUpperCase(),r]));
 return master.units.map(m=>{
  const offer=byCode.get(m.unit_code);
  return {id:'master:'+m.unit_code,master:m,values:{...offer?.values,unit_code:m.unit_code,tower:m.tower,floor:m.floor,unit_type:m.unit_type,gross_area:m.gross_area_m2,net_area:m.net_area_m2,view_name:m.view,balcony:m.balcony}};
 });
}
export const masterAssetUrl=(root,id)=>id?'/v1/cms/admin'+root+'/'+encodeURIComponent(id):'';
export const polygonPoints=(unit,width,height)=>unit.points_combined_normalized.map(([x,y])=>[x*width,y*height].join(',')).join(' ');

export async function matchMasterOriginals(assets,files){
 if(!Array.isArray(files)||!files.length||files.length>assets.length)throw Error('master_original_count_invalid');
 const byHash=new Map(assets.map(asset=>[asset.sha256,asset]));const seen=new Set(),matched=[];
 for(const file of files){
  if(!assets.some(asset=>asset.bytes===file.size))throw Error('master_original_size_mismatch');
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
  const asset=byHash.get(hash);
  if(!asset||asset.bytes!==file.size)throw Error('master_original_hash_mismatch');
  if(seen.has(asset.asset_id))throw Error('master_original_duplicate');
  seen.add(asset.asset_id);matched.push({asset,file});
 }
 return matched;
}
// Explicit commands cannot be confused with binary uploads by a proxy.
export const syncMasterOriginal=(root,asset)=>postMasterOriginal(root,asset,'application/json',JSON.stringify({action:'sync'}));
export const uploadMasterOriginal=(root,asset,file)=>postMasterOriginal(root,asset,'image/webp',file);
async function postMasterOriginal(root,asset,type,body){
 const response=await fetch(masterAssetUrl(root,asset.asset_id),{method:'POST',credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(45000),headers:{'content-type':type},body});
 let data;try{data=await response.json()}catch{throw Error('cms_unavailable')}
 if(!response.ok||data?.ok!==true||data.assetId!==asset.asset_id)throw Error(data?.error||'master_original_upload_failed');
}
