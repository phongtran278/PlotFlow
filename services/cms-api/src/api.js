// CMS editorial CRUD and published-only staging blog.
import {configurationRoute,handleConfiguration} from './configuration.js';
import {teamAccessRoute,handleTeamAccess} from './team-access.js';
import {teamMediaRoute,handleTeamMedia} from './team-media.js';
import {createRequestKey} from './create-receipt.js';
import {MAX_JSON_BODY_BYTES,jsonBodyTooLarge} from './json-body.js';
import {isBlogRoute,blogResponse,previewResponse} from './blog.js';
import {mediaRoute,publicMediaRoute,mediaEnabled,handleMedia} from './media.js';
import {PAGE_ROOT,PAGE_ITEM,PAGE_PREVIEW,isLandingRoute,landingResponse,landingPreview,validateLanding,landingMediaIds} from './landing.js';
import {PROJECT_ROOT,PROJECT_ITEM,validateProject} from './projects.js';
import {parseMeta,parseLink,parseImage,mediaIds} from './blog-content.js';
export const STAGING_ORIGIN = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
export const PRODUCTION_ORIGIN = 'https://plotflow.phongtran.tech';
const ROOT = '/v1/cms/admin';
const ENTRY = /^\/v1\/cms\/admin\/entries\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/(publish|unpublish|revisions|restore))?$/;
const MAX_BODY = MAX_JSON_BODY_BYTES;
const headers = { 'cache-control':'private, no-store', 'x-content-type-options':'nosniff', 'referrer-policy':'no-referrer', 'x-robots-tag':'noindex, nofollow', 'content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" };
const reply = (body,status=200,extra={}) => Response.json(body,{status,headers:{...headers,...extra}});
export class CmsError extends Error { constructor(status,code){super(code);this.status=status;this.code=code;} }
const fail = (status,code) => { throw new CmsError(status,code); };
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
const text = (v,max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const exact = (ObjectValue,keys) => ObjectValue && typeof ObjectValue === 'object' && !Array.isArray(ObjectValue) && Object.keys(ObjectValue).every(k=>keys.includes(k)) && keys.every(k=>Object.hasOwn(ObjectValue,k));
export function validateDraft(input){
  if (!exact(input,['slug','locale','title','body']) || !text(input.title,160) || !['vi','en'].includes(input.locale) || typeof input.slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.slug) || input.slug.length>100 || input.slug==='index' || !Array.isArray(input.body) || input.body.length>100) fail(422,'invalid_draft');
  for(const [i,block] of input.body.entries()){
    if(!exact(block,['type','text']) || !['paragraph','heading','code','meta','link','image','cover'].includes(block.type) || !text(block.text,8000)) fail(422,'invalid_block');
    if(block.type==='meta'&&(i!==0||!parseMeta(block.text)))fail(422,'invalid_metadata');
    if(block.type==='link'&&!parseLink(block.text))fail(422,'invalid_link');
    if(['image','cover'].includes(block.type)&&!parseImage(block.text))fail(422,'invalid_image_reference');
    if(block.type==='cover'&&(i>1||(i===1&&input.body[0].type!=='meta')))fail(422,'cover_position');
  }
  if(jsonBodyTooLarge(input)) fail(413,'body_too_large');
  return {slug:input.slug,locale:input.locale,title:input.title.trim(),body:input.body.map(b=>({type:b.type,text:b.text}))};
}
async function readJson(request,limit=MAX_BODY){
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||'')) fail(415,'json_required');
  if(Number(request.headers.get('content-length')||0)>limit) fail(413,'body_too_large');
  if(!request.body) fail(400,'invalid_json');
  const reader=request.body.getReader(); const pieces=[]; let bytes=0;
  try { for(;;){ const {done,value}=await reader.read(); if(done)break; bytes+=value.byteLength; if(bytes>limit){await reader.cancel();fail(413,'body_too_large');} pieces.push(value); } } finally { reader.releaseLock(); }
  const data=new Uint8Array(bytes); let pos=0; for(const p of pieces){data.set(p,pos);pos+=p.byteLength;}
  let parsed;try{parsed=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data));}catch{fail(400,'invalid_json');}
  // Escaped NUL and lone surrogates are legal to JSON.parse, but cannot be
  // stored in PostgreSQL UTF-8 text/JSONB. Reject before any mutation.
  const pending=[parsed];while(pending.length){
    const value=pending.pop();
    if(typeof value==='string'){if(/[\u0000\ud800-\udfff]/u.test(value))fail(422,'invalid_text');}
    else if(value&&typeof value==='object'){for(const [k,v] of Object.entries(value))pending.push(k,v);}
  }
  return parsed;
}
function revision(request){const h=request.headers.get('if-match'); if(!h)fail(428,'version_required'); const m=/^"([1-9][0-9]{0,9})"$/.exec(h); if(!m||!Number.isSafeInteger(Number(m[1]))||Number(m[1])>2147483647)fail(400,'invalid_version');return Number(m[1]);}
function etag(entry){return {'etag':`"${entry.lock_version}"`};}
function isAllowedCmsOrigin(origin, env){
 if(env?.CMS_ENV==='production'){
  const adminOrigin=String(env?.CMS_PRODUCTION_ORIGIN||'').trim();
  return origin===PRODUCTION_ORIGIN || (!!adminOrigin && origin===adminOrigin);
 }
 return origin===STAGING_ORIGIN || (env?.CMS_PRODUCTION_ENABLED==='1' && origin===PRODUCTION_ORIGIN);
}
function isCmsEnvEnabled(env){
 return env?.CMS_ENABLED==='1' && (env?.CMS_ENV==='staging' || (env?.CMS_ENV==='production' && env?.CMS_PRODUCTION_READY==='1'));
}
function assertOrigin(request, env){ if(!isAllowedCmsOrigin(request.headers.get('origin'), env) || request.headers.get('sec-fetch-site')==='cross-site')fail(403,'origin_not_allowed'); }
function allowedMethod(request,methods){if(!methods.includes(request.method))fail(405,'method_not_allowed');}
function safeAsset(path){return /^\/admin\/assets\/[a-zA-Z0-9_-]+\.(?:js|css)$/.test(path);}
export function createCms({authenticate,repositoryFactory,decodeMedia}){
  return {async fetch(request,env){
    try {
      const url=new URL(request.url),path=url.pathname;
      if(!isAllowedCmsOrigin(url.origin, env)||!isCmsEnvEnabled(env))return reply({error:'not_found'},404);
      if(publicMediaRoute(path))return await handleMedia(request,env,await repositoryFactory(env),null,false,true);
      if(isLandingRoute(path))return await landingResponse(request,await repositoryFactory(env));
      if(isBlogRoute(path))return await blogResponse(request,await repositoryFactory(env));
      const preview=/^\/admin\/preview\/([a-f0-9-]{36})$/.exec(path);
      const isEntry=ENTRY.exec(path),isShell=path==='/admin'||path==='/admin/',isAsset=safeAsset(path);
      const projectItem=PROJECT_ITEM.exec(path),isProject=path===PROJECT_ROOT||!!projectItem;
      const pageItem=PAGE_ITEM.exec(path),pagePreview=PAGE_PREVIEW.exec(path),isPage=path===PAGE_ROOT||!!pageItem||!!pagePreview;
      const configMatch=configurationRoute(path);
      const accessMatch=teamAccessRoute(path);
      const teamMediaMatch=teamMediaRoute(path);
      const known = teamMediaMatch||accessMatch||configMatch||isPage||isProject||isShell||isAsset||[ROOT+'/me',ROOT+'/bootstrap',ROOT+'/entries'].includes(path)||isEntry||preview||mediaRoute(path);
      if(!known)return reply({error:'not_found'},404);
      if(!['GET','HEAD'].includes(request.method))assertOrigin(request, env);
      const identity=await authenticate(request,env);
      if(!identity?.id||typeof identity.id!=='string'||typeof identity.email!=='string')fail(401,'unauthorized');
      const issuer=String(env.ACCESS_TEAM_DOMAIN||'').replace(/\/$/,'');
      if(!issuer)fail(503,'auth_not_configured');
      const actor={issuer,subject:identity.id};
      // Static assets have no user data, but still require Access verification.
      if(isAsset){allowedMethod(request,['GET','HEAD']);return asset(request,env,path.slice('/admin'.length));}
      const repo=await repositoryFactory(env);
      const rights=await repo.permissions(actor);
      const bootstrapEligible=String(env.CMS_BOOTSTRAP_OWNER_EMAIL||'').trim().toLowerCase()===identity.email.trim().toLowerCase() && identity.email.length>0 && !(await repo.hasOwner());
      let configReady=false,configAccess=false,configUnavailable=false;
      if(env.CMS_CONFIG_ENABLED==='1'&&(configMatch||accessMatch||teamMediaMatch||isShell||path===ROOT+'/me')){
        try{
          configReady=!!repo.configurationReady&&await repo.configurationReady();
          if(configReady)configAccess=await repo.configurationAccess(actor);
        }catch{configUnavailable=true;}
      }
      // New enrollment is independently gated. An Access-authenticated invited
      // identity may load the join screen, but receives no legacy CMS rights.
      let teamAccessEnabled=false;
      if(env.CMS_TEAM_ACCESS_ENABLED==='1'&&configReady&&!configUnavailable&&(accessMatch||isShell||path===ROOT+'/me')){
        try{teamAccessEnabled=!!repo.teamAccessReady&&await repo.teamAccessReady();}catch{/* fail closed */}
      }
      let teamMediaEnabled=false;
      if(env.CMS_TEAM_MEDIA_ENABLED==='1'&&configReady&&configAccess&&!configUnavailable&&mediaEnabled(env)&&(teamMediaMatch||path===ROOT+'/me')){
        try{teamMediaEnabled=!!repo.teamMediaReady&&await repo.teamMediaReady();}catch{/* fail closed */}
      }
      if(teamMediaMatch){
        if(!teamMediaEnabled)fail(404,'not_found');
        return await handleTeamMedia({request,env,match:teamMediaMatch,repo,actor,reply,allowedMethod,decodeMedia});
      }
      if(accessMatch){
        if(!teamAccessEnabled)fail(404,'not_found');
        if(!accessMatch.accept&&!configAccess)fail(404,'access_not_found');
        return await handleTeamAccess({request,match:accessMatch,repo,actor,email:identity.email,reply,readJson,revision,allowedMethod});
      }
      // Never infer tenant access from an unavailable authorization check.
      if(configMatch){if(configMatch[3]==='plan'&&(env.CMS_PLAN_ENABLED!=='1'||env.CMS_INVENTORY_ENABLED!=='1'||env.CMS_TEAM_MEDIA_ENABLED!=='1'||!mediaEnabled(env)))fail(404,'not_found');if(configMatch[3]==='inventory'&&env.CMS_INVENTORY_ENABLED!=='1')fail(404,'not_found');if(configUnavailable)fail(503,'configuration_unavailable');if(!configReady)fail(404,'not_found');if(!configAccess)fail(403,'configuration_forbidden');return await handleConfiguration({request,match:configMatch,repo,actor,reply,readJson,revision,etag,allowedMethod,env});}
      if(isShell){allowedMethod(request,['GET','HEAD']);if(!rights.length&&!bootstrapEligible&&!configAccess&&!teamAccessEnabled)fail(configUnavailable?503:403,configUnavailable?'configuration_unavailable':'cms_forbidden');return asset(request,env,'/index.html');}
      if(path===ROOT+'/me'){allowedMethod(request,['GET']); if(!rights.length&&!bootstrapEligible&&!configAccess&&!teamAccessEnabled)fail(configUnavailable?503:403,configUnavailable?'configuration_unavailable':'cms_forbidden');return reply({environment:env.CMS_ENV==='production'?'production':'staging',permissions:rights,bootstrapEligible,...(rights.length&&mediaEnabled(env)?{mediaEnabled:true}:{}),...(configAccess?{configurationEnabled:true}:{}),...(teamAccessEnabled?{teamAccessEnabled:true}:{}),...(teamMediaEnabled?{teamMediaEnabled:true}:{}),...(configUnavailable?{configurationUnavailable:true}:{}),...(rights.length&&repo.projectsReady&&await repo.projectsReady()?{projectsEnabled:true}:{}),...(rights.length&&repo.landingsReady&&await repo.landingsReady()?{pagesEnabled:true}:{})});}
      if(path===ROOT+'/bootstrap'){
        allowedMethod(request,['POST']);if(!bootstrapEligible)fail(403,'bootstrap_forbidden');
        await repo.bootstrap(actor);return reply({ok:true},201);
      }
      const canRead=rights.some(x=>['owner','editor','publisher'].includes(x));
      if(!canRead)fail(403,'cms_forbidden');
      if(preview){allowedMethod(request,['GET','HEAD']);if(!uuid(preview[1]))fail(404,'not_found');return previewResponse(await repo.get(preview[1]),request.method);}
      const canEdit=rights.includes('owner')||rights.includes('editor');
      const canPublish=rights.includes('owner')||rights.includes('publisher');
      if(mediaRoute(path))return await handleMedia(request,env,repo,actor,canEdit,false,decodeMedia);
      if(isPage){
        if(!repo.landingsReady||!await repo.landingsReady())fail(503,'landing_builder_unavailable');
        const draft=async()=>{const d=validateLanding(await readJson(request));if(landingMediaIds(d).length&&!mediaEnabled(env))fail(422,'media_disabled');return d;};
        if(pagePreview){allowedMethod(request,['GET','HEAD']);if(!uuid(pagePreview[1]))fail(404,'not_found');return landingPreview(await repo.landingPreview(pagePreview[1]),request.method);}
        if(path===PAGE_ROOT){allowedMethod(request,['GET','POST']);if(request.method==='GET')return reply({pages:await repo.landingList()});if(!canEdit)fail(403,'editor_required');const row=await repo.landingCreate(actor,await draft(),createRequestKey(request));return reply(row,201,etag(row));}
        const [,id,action]=pageItem;if(!uuid(id))fail(404,'not_found');
        if(!action&&request.method==='GET'){const row=await repo.landingGet(id);return reply(row,200,etag(row));}
        if(action==='revisions'){allowedMethod(request,['GET']);return reply({revisions:await repo.landingRevisions(id)});}
        if(!action){allowedMethod(request,['PATCH']);if(!canEdit)fail(403,'editor_required');const row=await repo.landingEdit(actor,id,revision(request),await draft(),createRequestKey(request));return reply(row,200,etag(row));}
        allowedMethod(request,['POST']);
        if(action==='restore'){if(!canEdit)fail(403,'editor_required');const body=await readJson(request);if(!exact(body,['version'])||!Number.isSafeInteger(body.version)||body.version<1||body.version>2147483647)fail(422,'invalid_revision');const row=await repo.landingRestore(actor,id,revision(request),body.version,createRequestKey(request));return reply(row,200,etag(row));}
        if(!canPublish)fail(403,'publisher_required');
        if(action==='publish'&&!mediaEnabled(env)&&landingMediaIds((await repo.landingGet(id)).draft).length)fail(422,'media_disabled');
        const row=await repo.landingPublish(actor,id,revision(request),action==='publish',createRequestKey(request));return reply(row,200,etag(row));
      }
      if(isProject){
        if(!repo.projectsReady||!await repo.projectsReady())fail(503,'project_registry_unavailable');
        if(path===PROJECT_ROOT){
          allowedMethod(request,['GET','POST']);
          if(request.method==='GET')return reply({projects:await repo.projectList()});
          if(!canEdit)fail(403,'editor_required');
          const project=await repo.projectCreate(actor,validateProject(await readJson(request)),createRequestKey(request));return reply(project,201,etag(project));
        }
        const [,id,action]=projectItem;
        if(!action&&request.method==='GET'){const project=await repo.projectGet(id);return reply(project,200,etag(project));}
        if(!action){allowedMethod(request,['PATCH']);if(!canEdit)fail(403,'editor_required');const project=await repo.projectEdit(actor,id,revision(request),validateProject(await readJson(request)),createRequestKey(request));return reply(project,200,etag(project));}
        allowedMethod(request,['POST']);if(!rights.includes('owner'))fail(403,'owner_required');
        const project=await repo.projectTransition(actor,id,revision(request),action,createRequestKey(request));return reply(project,200,etag(project));
      }
      const draftInput=async()=>{const draft=validateDraft(await readJson(request));if(mediaIds(draft.body).length&&!mediaEnabled(env))fail(422,'media_disabled');return draft;};
      if(path===ROOT+'/entries'){
        allowedMethod(request,['GET','POST']);
        if(request.method==='GET'){
          if(!url.searchParams.has('page'))return reply({entries:await repo.list()});
          const raw=url.searchParams.getAll('page');
          if(raw.length!==1||!/^[1-9][0-9]{0,6}$/.test(raw[0])||Number(raw[0])>1000000)fail(422,'invalid_page');
          return reply(await repo.entryPage(Number(raw[0])));
        }
        if(!canEdit)fail(403,'editor_required');
        const entry=await repo.create(actor,await draftInput(),createRequestKey(request));return reply(entry,201,etag(entry));
      }
      const [,id,action]=isEntry;
      if(!action&&request.method==='GET'){const entry=await repo.get(id);return reply(entry,200,etag(entry));}
      if(action==='revisions'){allowedMethod(request,['GET']);return reply({revisions:await repo.revisions(id)});}
      if(!action){allowedMethod(request,['PATCH']);if(!canEdit)fail(403,'editor_required');const entry=await repo.edit(actor,id,revision(request),await draftInput(),createRequestKey(request));return reply(entry,200,etag(entry));}
      allowedMethod(request,['POST']);
      if(action==='restore'){
        if(!canEdit)fail(403,'editor_required');const body=await readJson(request);if(!exact(body,['revisionId'])||!uuid(body.revisionId))fail(422,'invalid_revision');
        const entry=await repo.restore(actor,id,revision(request),body.revisionId,createRequestKey(request));return reply(entry,200,etag(entry));
      }
      if(!canPublish)fail(403,'publisher_required');
      if(action==='publish'&&!mediaEnabled(env)&&mediaIds((await repo.get(id)).body||[]).length)fail(422,'media_disabled');
      const entry=await repo.publish(actor,id,revision(request),action==='publish',createRequestKey(request));return reply(entry,200,etag(entry));
    }catch(error){
      if(error instanceof CmsError)return reply({error:error.code},error.status);
      // Never return driver errors, connection strings, or user data.
      return reply({error:'cms_unavailable'},503);
    }
  }};
}
async function asset(request,env,path){
  if(!env.ADMIN_ASSETS)fail(503,'admin_assets_unavailable');
  const response=await env.ADMIN_ASSETS.fetch(new Request(new URL(path,STAGING_ORIGIN),{method:request.method}));
  if(!response.ok)fail(404,'not_found');
  const secured=new Headers(response.headers);for(const [k,v] of Object.entries(headers))secured.set(k,v);
  return new Response(response.body,{status:response.status,headers:secured});
}

