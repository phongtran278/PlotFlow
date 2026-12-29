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
