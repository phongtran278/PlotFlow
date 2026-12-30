import {ISP_PROJECT} from './detail-design.mjs';
import header from './isp-art/header.webp';
import amenities from './isp-art/amenities.webp';
import policy from './isp-art/policy.webp';
import tag from './isp-art/tag.webp';

// Keep the supplied brand strips separate from inventory and per-unit photos.
const artwork={header:{url:header,referenceStrip:true},amenities:{url:amenities},policy:{url:policy,referenceStrip:true},tag:{url:tag}};
export function projectPosterArt(model){
 return model.id===ISP_PROJECT && model.teamId==='b568beb3-7c11-4ae2-8abf-46325270ac38'?artwork:{};
}
