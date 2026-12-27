// Typed landing content, shared server renderer for private preview and public snapshots.
import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const PAGE_ROOT='/v1/cms/admin/pages';
export const PAGE_ITEM=/^\/v1\/cms\/admin\/pages\/([a-f0-9-]{36})(?:\/(publish|unpublish|restore|revisions))?$/;
export const PAGE_PREVIEW=/^\/admin\/landing-preview\/([a-f0-9-]{36})$/;
export const LANDING_PREFIX='/site/landing/';
export const isLandingRoute=p=>p==='/site/landing'||p.startsWith(LANDING_PREFIX);
const isUuid=x=>typeof x==='string'&&uuid.test(x);
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const sectionTypes=['hero','intro','facts','gallery','amenities','location','masterplan','products','cta'];
const keys=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const clean=(v,max,required=false)=>typeof v==='string'&&v.length<=max&&(!required||v.trim().length>0)&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v);
export function validateLanding(input){
 if(!keys(input,['projectId','locale','title','description','sections'])||!isUuid(input.projectId)||!['vi','en'].includes(input.locale)||!clean(input.title,160,true)||!clean(input.description,320)||!Array.isArray(input.sections)||input.sections.length<1||input.sections.length>20)fail(422,'invalid_landing');
 const ids=new Set();
 for(const s of input.sections){
  if(!keys(s,['id','type','heading','text','images'])||!isUuid(s.id)||ids.has(s.id)||!sectionTypes.includes(s.type)||!clean(s.heading,160,true)||!clean(s.text,3000)||!Array.isArray(s.images)||s.images.length>(s.type==='gallery'?8:['hero','masterplan','intro','location'].includes(s.type)?1:0)||s.images.some(x=>!isUuid(x))||new Set(s.images).size!==s.images.length)fail(422,'invalid_section');
  ids.add(s.id);
 }
 if(input.sections[0].type!=='hero'||input.sections.filter(s=>s.type==='hero').length!==1)fail(422,'hero_required');
 return {projectId:input.projectId,locale:input.locale,title:input.title.trim(),description:input.description.trim(),sections:input.sections.map(s=>({id:s.id,type:s.type,heading:s.heading.trim(),text:s.text.trim(),images:s.images}))};
}
export const landingMediaIds=d=>[...new Set(d.sections.flatMap(s=>s.images))];
export const landingPayload=(d,p)=>({schemaVersion:1,slug:p.slug,locale:d.locale,title:d.title,description:d.description,brandColor:p.brand_color,projectName:p.name,sections:d.sections});
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hdr={'cache-control':'private, no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-robots-tag':'noindex, nofollow','content-security-policy':"default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
const css=`*{box-sizing:border-box}body{margin:0;background:#f7f7f3;color:#202622;font:16px/1.6 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}header,footer{max-width:1120px;margin:auto;padding:22px 24px;display:flex;gap:20px;justify-content:space-between;align-items:center;border-bottom:1px solid #dedfd9}a{color:#235d4a;text-underline-offset:4px}.brand{font-size:23px;font-weight:700;letter-spacing:-.04em;text-decoration:none}nav{display:flex;gap:16px}main{max-width:1120px;margin:auto;padding:48px 24px}section{padding:44px 0;border-bottom:1px solid #dedfd9}h1,h2{font-weight:500;letter-spacing:-.045em;line-height:1.12;margin:0 0 18px}h1{font-size:clamp(42px,6vw,84px)}h2{font-size:clamp(27px,4vw,45px)}p{max-width:72ch;white-space:pre-line;margin:0 0 18px;color:#56625b}.hero p{font-size:21px}.images{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:16px;margin-top:28px}img{width:100%;height:auto;border-radius:8px;display:block;object-fit:cover}.hero img{max-height:590px}.cta{padding:40px;background:#e8ece5;border-radius:8px;margin-top:24px}footer{border-bottom:0;color:#66706a}.preview{padding:10px;background:#faf0cd}.project-label{font-weight:600}.facts p,.amenities p,.products p{font-size:18px}@media(max-width:600px){main{padding:24px 18px}header{padding:18px}section{padding:32px 0}.cta{padding:24px}}`;
function result(html,method='GET',status=200,type='text/html; charset=utf-8'){return new Response(method==='HEAD'?null:html,{status,headers:{...hdr,'content-type':type}});}
function shell(dto,preview,production=false){
 const lang=dto.locale,vi=lang==='vi',base=LANDING_PREFIX+encodeURIComponent(dto.slug),styleBase=preview&&production?'/admin/preview-assets/landing/':LANDING_PREFIX;
 const images=s=>s.images.map(id=>'<img src="/v1/cms/'+(preview?'admin':'public')+'/media/'+esc(id)+'" alt="'+esc(s.heading)+'" loading="lazy" decoding="async">').join('');
 const sections=dto.sections.map(s=>'<section class="'+esc(s.type)+'">'+(s.type==='hero'?'<p class="project-label">'+esc(dto.projectName)+'</p><h1>'+esc(s.heading)+'</h1>':'<h2>'+esc(s.heading)+'</h2>')+(s.text?'<p>'+esc(s.text)+'</p>':'')+(s.images.length?'<div class="images">'+images(s)+'</div>':'')+(s.type==='cta'&&!production?'<a href="/du-an">'+(vi?'Khám phá PlotFlow':'Explore PlotFlow')+' →</a>':'')+'</section>').join('');
 return '<!doctype html><html lang="'+lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(dto.title)+' · PlotFlow</title><meta name="description" content="'+esc(dto.description)+'"><meta property="og:title" content="'+esc(dto.title)+'"><meta property="og:description" content="'+esc(dto.description)+'"><link rel="stylesheet" href="'+styleBase+'styles.css">'+( /^#[0-9a-f]{6}$/i.test(dto.brandColor)?'<link rel="stylesheet" href="'+styleBase+'theme/'+dto.brandColor.slice(1)+'.css">':'')+'</head><body><header><a class="brand" href="'+(production?(preview?'/admin':base):'/')+'">PlotFlow</a><nav>'+(production?'':'<a href="/du-an">'+(vi?'Dự án':'Projects')+'</a>')+(preview?'':`<a href="${base}?lang=vi">VI</a><a href="${base}?lang=en">EN</a>`)+'</nav></header><main>'+(preview?'<p class="preview">'+(vi?'Xem trước bản nháp riêng tư':'Private saved draft preview')+' · <a href="/admin">Studio</a></p>':'')+sections+'</main><footer>PlotFlow'+(production?'':' · Staging')+'</footer></body></html>';
}
export function landingPreview(dto,method,production=false){return result(shell(dto,true,production),method);}
export function landingPreviewStyle(method,color){return result(color?'.hero{border-top:6px solid #'+color+'}.project-label{border-left:4px solid #'+color+';padding-left:12px}':css,method,200,'text/css; charset=utf-8');}
export async function landingResponse(request,repo,production=false){
 const url=new URL(request.url);if(!['GET','HEAD'].includes(request.method))return result('Method not allowed',request.method,405);
 if(url.pathname===LANDING_PREFIX+'styles.css')return result(css,request.method,200,'text/css; charset=utf-8');
 const theme=/^\/site\/landing\/theme\/([0-9a-f]{6})\.css$/i.exec(url.pathname);if(theme)return result('.hero{border-top:6px solid #'+theme[1]+'}.project-label{border-left:4px solid #'+theme[1]+';padding-left:12px}',request.method,200,'text/css; charset=utf-8');
 const slug=url.pathname.slice(LANDING_PREFIX.length).replace(/\/$/,'');const locale=url.searchParams.get('lang')||'vi';
 if(!slugPattern.test(slug)||slug.length>100||!['vi','en'].includes(locale)||!repo.landingsReady||!await repo.landingsReady())return result('Landing page not found',request.method,404);
 const dto=await repo.landingPublic(slug,locale);return dto?result(shell(dto,false,production),request.method):result('Landing page not found',request.method,404);
}
