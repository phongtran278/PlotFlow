import {ISP_PROJECT} from './detail-design.mjs';
import header from './isp-art/header.webp';
import amenities from './isp-art/amenities.webp';
import policy from './isp-art/policy.webp';
import tag from './isp-art/tag.webp';
import interiorBedroom from './isp-art/interior-bedroom.webp';
import interiorStudy from './isp-art/interior-study.webp';
import interiorLounge from './isp-art/interior-lounge.webp';
import interiorDining from './isp-art/interior-dining.webp';

// Keep the supplied brand strips separate from inventory and per-unit photos.
const artwork={header:{url:header,referenceStrip:true},amenities:{url:amenities},policy:{url:policy,referenceStrip:true},tag:{url:tag}};
const ispInteriorLibrary=Object.freeze([
 Object.freeze({id:'bedroom',label:'Phòng ngủ Master · view thành phố',url:interiorBedroom,isSampleFallback:true}),
 Object.freeze({id:'study',label:'Góc thư giãn Panorama · hoàng hôn',url:interiorStudy,isSampleFallback:true}),
 Object.freeze({id:'lounge',label:'Phòng khách Lounge · gỗ sáng',url:interiorLounge,isSampleFallback:true}),
 Object.freeze({id:'dining',label:'Không gian bàn ăn & sinh hoạt',url:interiorDining,isSampleFallback:true})
]);
const isIspModel=model=>model?.id===ISP_PROJECT && model?.teamId==='b568beb3-7c11-4ae2-8abf-46325270ac38';
export function projectPosterArt(model){
 return isIspModel(model)?artwork:{};
}
export function projectInteriorLibrary(model){
 return isIspModel(model)?ispInteriorLibrary:[];
}
