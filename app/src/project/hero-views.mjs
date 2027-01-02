import {ISP_PROJECT} from './detail-design.mjs';

const ISP_TEAM='b568beb3-7c11-4ae2-8abf-46325270ac38';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HERO_VIEWS=Object.freeze([
 Object.freeze({key:'view-1',label:'View 1',name:'view_01',width:1920,height:1080}),
 Object.freeze({key:'view-2',label:'View 2',name:'view_02',width:1920,height:1080}),
 Object.freeze({key:'view-3',label:'View 3',name:'View 3',width:1920,height:1341})
]);

// The protected catalog, not a bundled asset or public blob URL, owns the image IDs.
export function heroCatalogPath(model){
 return model?.id===ISP_PROJECT&&model?.teamId===ISP_TEAM
  ?'/team-media/teams/'+model.teamId+'/projects/'+model.id:'';
}

export function projectMediaCatalogPath(model){
 return UUID.test(model?.teamId||'')&&UUID.test(model?.id||'')
  ?'/team-media/teams/'+model.teamId+'/projects/'+model.id:'';
}

export function genericHeroViewsFromCatalog(model,catalog){
 const path=projectMediaCatalogPath(model);
 if(!path||catalog?.team_id!==model.teamId||catalog.project_id!==model.id||!Array.isArray(catalog.assets))return [];
 const isHeroAsset=a=>a?.team_id===model.teamId&&a.project_id===model.id&&UUID.test(a.id||'')&&
  (a.category==='masterplan'||/(^|\b)(view|hero|phoi\s*canh|phối\s*cảnh|3d)/i.test(String(a.name||'')+' '+String(a.alt||'')));
 return catalog.assets.filter(isHeroAsset).map((a,i)=>({
  key:'media-'+a.id,
  label:a.name||('View '+(i+1)),
  name:a.name||('view_'+(i+1)),
  width:a.width,
  height:a.height,
  url:'/v1/cms/admin'+path+'/'+a.id
 }));
}

export function heroViewsFromCatalog(model,catalog){
 const path=heroCatalogPath(model);
 if(!path||catalog?.team_id!==model.teamId||catalog.project_id!==model.id||!Array.isArray(catalog.assets))return [];
 return HERO_VIEWS.flatMap(spec=>{
  const matches=catalog.assets.filter(a=>a?.name===spec.name&&a.alt==='Imperia Sensa Park – phối cảnh '+spec.label&&
   a.category==='gallery'&&a.team_id===model.teamId&&a.project_id===model.id);
  if(matches.length!==1)return [];
  const a=matches[0];
  if(!UUID.test(a.id)||a.width!==spec.width||a.height!==spec.height)return [];
  return [{...spec,url:'/v1/cms/admin'+path+'/'+a.id}];
 });
}

// No automatic mapping or fallback: a preview choice belongs only to its unit.
export function selectedHeroAsset(views,selections,unitId){
 return views.find(view=>view.key===selections.get(unitId));
}
export function heroFrameHeight(asset){
 if(!asset||typeof asset.key!=='string'||!asset.key)return undefined;
 if(String(asset.url??'').startsWith('blob:'))return undefined;
 if(!Number.isFinite(asset.width)||!Number.isFinite(asset.height)||asset.width<=0||asset.height<=0)return undefined;
 return Math.round(1152*asset.height/asset.width);
}
