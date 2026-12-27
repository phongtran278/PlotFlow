// Environment boundaries are separate from feature permissions. Staging stays fixed;
// production requires a dedicated, explicitly configured HTTPS custom host.
export const STAGING_ORIGIN = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
export const STAGING_MEDIA_ENDPOINT = 'https://plotflowstaging.blob.core.windows.net/plotflow-cms-media-staging/';
export const databaseBoundary = mode => mode === 'staging'
  ? {database:'plotflow_cms_staging', role:'plotflow_cms_staging_app'}
  : mode === 'production'
    ? {database:'plotflow_cms_production', role:'plotflow_cms_production_app'}
    : null;

export function productionOrigin(value){
  if(typeof value!=='string'||!/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(value))return null;
  try{
    const url=new URL(value);
    if(url.origin!==value||!url.hostname.startsWith('cms.')||url.hostname.endsWith('.workers.dev')||url.hostname.endsWith('.localhost')||url.hostname.endsWith('.local')||url.hostname.endsWith('.cloudflareaccess.com')||/^[\d.]+$/.test(url.hostname)||url.origin===STAGING_ORIGIN)return null;
    return value;
  }catch{return null;}
}
export function cmsOrigin(env){
  if(env.CMS_ENV==='staging')return STAGING_ORIGIN;
  if(env.CMS_ENV==='production'&&env.CMS_PRODUCTION_READY==='1')return productionOrigin(env.CMS_PRODUCTION_ORIGIN);
  return null;
}
export function publicRoutesEnabled(env){
  return env.CMS_ENV==='staging'||(env.CMS_ENV==='production'&&env.CMS_PUBLIC_ENABLED==='1');
}
export function mediaEndpoint(env){
  if(env.CMS_ENV==='staging')return STAGING_MEDIA_ENDPOINT;
  if(env.CMS_ENV!=='production')return null;
  const value=env.CMS_PRODUCTION_MEDIA_ENDPOINT;
  // No configurable scheme, container, query or path. Reject the staging account.
  if(typeof value!=='string'||!/^https:\/\/[a-z0-9]{3,24}\.blob\.core\.windows\.net\/plotflow-cms-media-production\/$/.test(value)||value.startsWith('https://plotflowstaging.'))return null;
  return value;
}
