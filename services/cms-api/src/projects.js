// Project Registry owns editorial metadata only, never Engine config or workspaces.
import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
export const PROJECT_ROOT='/v1/cms/admin/projects';
export const PROJECT_ITEM=/^\/v1\/cms\/admin\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/(activate|archive|restore))?$/;
const fields=['slug','code','name','developer','location','description','brand_color'];
const clean=(v,max,required=false)=>typeof v==='string'&&v.length<=max&&(!required||v.trim().length>0)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
export function validateProject(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length!==fields.length||!fields.every(k=>Object.hasOwn(input,k)))fail(422,'invalid_project');
 if(!clean(input.slug,100,true)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug)||!clean(input.code,16,true)||!/^[A-Z0-9][A-Z0-9-]{0,15}$/.test(input.code)||!clean(input.name,160,true)||!clean(input.developer,160)||!clean(input.location,160)||!clean(input.description,2000)||typeof input.brand_color!=='string'||!/^#[0-9a-f]{6}$/i.test(input.brand_color))fail(422,'invalid_project');
 return Object.fromEntries(fields.map(k=>[k,input[k].trim()]));
}
export function nextLifecycle(current,action){
 const transitions={draft:{activate:'active',archive:'archived'},active:{archive:'archived'},archived:{restore:'draft'}};
 const next=transitions[current]?.[action];if(!next)fail(409,'invalid_project_transition');return next;
}
