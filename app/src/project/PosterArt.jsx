import {ISP_PROJECT} from './detail-design.mjs';
import {projectMediaCatalogPath} from './hero-views.mjs';
import header from './isp-art/header.webp';
import amenities from './isp-art/amenities.webp';
import policy from './isp-art/policy.webp';
import tag from './isp-art/tag.webp';
import interiorBedroom from './isp-art/interior-bedroom.webp';
import interiorStudy from './isp-art/interior-study.webp';
import interiorLounge from './isp-art/interior-lounge.webp';
import interiorDining from './isp-art/interior-dining.webp';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Keep the supplied brand strips separate from inventory and per-unit photos.
const artwork={header:{url:header,referenceStrip:true},amenities:{url:amenities},policy:{url:policy,referenceStrip:true},tag:{url:tag}};
const ispInteriorLibrary=Object.freeze([
 Object.freeze({id:'bedroom',label:'Phòng ngủ Master · view thành phố',url:interiorBedroom,isSampleFallback:true}),
 Object.freeze({id:'study',label:'Góc thư giãn Panorama · hoàng hôn',url:interiorStudy,isSampleFallback:true}),
 Object.freeze({id:'lounge',label:'Phòng khách Lounge · gỗ sáng',url:interiorLounge,isSampleFallback:true}),
 Object.freeze({id:'dining',label:'Không gian bàn ăn & sinh hoạt',url:interiorDining,isSampleFallback:true})
]);
const isIspModel=model=>model?.id===ISP_PROJECT && model?.teamId==='b568beb3-7c11-4ae2-8abf-46325270ac38';
const SLOT_RULES=[
 ['header',/(^|\b)(header|banner|dau\s*trang|đầu\s*trang|headline)/i,{referenceStrip:true}],
 ['amenities',/(^|\b)(amenities|amenity|tien\s*ich|tiện\s*ích)/i,{}],
 ['policy',/(^|\b)(policy|csbh|chinh\s*sach|chính\s*sách|thanh\s*toan|thanh\s*toán)/i,{referenceStrip:true}],
 ['tag',/(^|\b)(tag|badge|khuyen\s*mai|khuyến\s*mãi|uu\s*dai|ưu\s*đãi)/i,{}]
];
const validCatalogAssets=(model,catalog)=>{
 const path=projectMediaCatalogPath(model);
 if(!path||catalog?.team_id!==model?.teamId||catalog?.project_id!==model?.id||!Array.isArray(catalog.assets))return {path:'',assets:[]};
 return {path,assets:catalog.assets.filter(a=>a&&UUID.test(a.id||'')&&a.team_id===model.teamId&&a.project_id===model.id)};
};
export function projectPosterArt(model,catalog=null){
 const base=isIspModel(model)?{...artwork}:{};
 const {path,assets}=validCatalogAssets(model,catalog);
 if(!path||!assets.length)return base;
 for(const [slot,pattern,extra] of SLOT_RULES){
  const hit=assets.find(a=>pattern.test(String(a.name||'')+' '+String(a.alt||'')));
  if(hit)base[slot]={url:'/v1/cms/admin'+path+'/'+hit.id,label:hit.name,...extra};
 }
 return base;
}
export function projectInteriorLibrary(model,catalog=null){
 const base=isIspModel(model)?[...ispInteriorLibrary]:[];
 const {path,assets}=validCatalogAssets(model,catalog);
 if(!path||!assets.length)return base;
 const isReserved=a=>SLOT_RULES.some(([,p])=>p.test(String(a.name||'')+' '+String(a.alt||'')))||/(^|\b)(view|hero|phoi\s*canh|phối\s*cảnh|3d)/i.test(String(a.name||'')+' '+String(a.alt||''));
 const cmsInteriors=assets
  .filter(a=>a.category==='gallery'&&!isReserved(a))
  .map(a=>({id:'cms-'+a.id,label:a.name||a.alt||'Ảnh căn hộ mẫu',url:'/v1/cms/admin'+path+'/'+a.id,isSampleFallback:false}));
 return cmsInteriors.length?[...cmsInteriors,...base]:base;
}
