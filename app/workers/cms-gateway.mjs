// CMS is deliberately not a part of the State API.
export const CMS_STAGING_ORIGIN='https://plotflow-ui-staging.phongtran7076.workers.dev';
export const CMS_PRODUCTION_ORIGIN='https://plotflow.phongtran.tech';
export function isCmsRoute(path){return path==='/site/landing'||path.startsWith('/site/landing/')||path==='/blog'||path.startsWith('/blog/')||path==='/admin'||path.startsWith('/admin/')||path==='/v1/cms'||path.startsWith('/v1/cms/');}
export async function cmsGateway(request,env){
 const {origin,pathname}=new URL(request.url);
 if(!isCmsRoute(pathname))return null;
 const headers={'cache-control':'private, no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow'};
 const allowed=(origin===CMS_STAGING_ORIGIN&&env.PLOTFLOW_CMS_ENABLED==='1')||(origin===CMS_PRODUCTION_ORIGIN&&env.PLOTFLOW_CMS_PRODUCTION_ENABLED==='1');
 if(!allowed)return new Response('Not Found',{status:404,headers});
 if(!env.CMS_API)return new Response('CMS unavailable',{status:503,headers});
 try{return await env.CMS_API.fetch(request);}catch{return new Response('CMS unavailable',{status:503,headers});}
}
