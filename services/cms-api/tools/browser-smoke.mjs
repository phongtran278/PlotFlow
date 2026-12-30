// Isolated fixture for UI interaction; PostgreSQL durability is tested separately.
import {starter} from '../src/configuration.js';
import {inspectWebP} from '../src/media.js';
import {createServer} from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const m=process.env.PLOTFLOW_PLAYWRIGHT_MODULE;if(!m)throw Error('Playwright module required');const {chromium}=await import(pathToFileURL(m).href);
const dist=path.resolve(import.meta.dirname,'../dist');const legacyKeys=new Map();let lostEdit;
let record=null,media=null,imageBytes=null,project=null,landing=null,rejectFirstUpload=true,failBlogList=false,failConflictGet=false;const mediaId='00000000-0000-0000-0000-000000000031';const testImage=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAUCAYAAADskT9PAAAAPElEQVR4nGP8f8KogoEIILusoJ0YdaQCJloYOuqAUQeMOmDUAaQARpm8Rf8H0gEDHgKjDhh1wKgDRh0AAGn7Bn0v8/LXAAAAAElFTkSuQmCC','base64');
const cfgRoot='/v1/cms/admin/configuration/teams',cfgTeam='00000000-0000-0000-0000-000000000050',cfgProject='00000000-0000-0000-0000-000000000051';
const towerId='00000000-0000-0000-0000-000000000053';
let savedTowerInventory=null,towerPlanCanEdit=true;const plans=new Map();
let tower={id:towerId,team_id:cfgTeam,name:'Tower fixture',code:'TOWER',kind:'high-rise',lock_version:1,can_edit:true,draft:starter('high-rise')};
let teamDraft=null,configDraft=null,copiedConfig=null,tenantOnly=false,configHistory=[],failHistory=false,releaseSave=null,failLatest=false,teamRequestKey=null,projectRequestKey=null;
const blogFixtures=Array.from({length:105},(_,i)=>({id:'pagination-'+(i+1),title:'Paging article '+(i+1),slug:'paging-'+(i+1),locale:'en',lock_version:1,published_revision_id:i<63?'published':null}));
const server=createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost'),p=url.pathname;
 if(p.startsWith(cfgRoot)){
  res.setHeader('Content-Type','application/json');let data;
  const body=async()=>{let raw='';for await(const c of req)raw+=c;return JSON.parse(raw);};
  if(p===cfgRoot){if(req.method==='POST'){const input=await body(),key=req.headers['idempotency-key'];assert.match(key,/^[0-9a-f-]{36}$/);if(!teamRequestKey){teamRequestKey=key;teamDraft={id:cfgTeam,...input,can_create_project:true};res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}assert.equal(key,teamRequestKey);data=teamDraft;}else data={teams:teamDraft?[teamDraft]:[],can_create_team:!tenantOnly};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects'){if(req.method==='POST'){const d=await body(),key=req.headers['idempotency-key'];assert.match(key,/^[0-9a-f-]{36}$/);if(d.configuration){assert.equal(d.code,'COPY');assert.deepEqual(d.configuration,configDraft.draft);copiedConfig={id:'00000000-0000-0000-0000-000000000052',name:d.name,code:d.code,kind:d.kind,team_id:cfgTeam,can_edit:true,lock_version:1,draft:d.configuration};res.end(JSON.stringify(copiedConfig));return;}if(!projectRequestKey){projectRequestKey=key;configDraft={...d,id:cfgProject,team_id:cfgTeam,can_edit:true,lock_version:1,draft:starter(d.kind)};configHistory=[{version:1,action:'create'}];res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}assert.equal(key,projectRequestKey);data=configDraft;}else data={projects:configDraft?[configDraft]:[]};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/00000000-0000-0000-0000-000000000052'&&req.method==='GET')data=copiedConfig;
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/00000000-0000-0000-0000-000000000052/revisions')data={revisions:[{version:1,action:'create'}]};
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+towerId+'/inventory/common'){
   if(req.method==='PUT'){const d=await body();assert.equal(d.configurationVersion,tower.lock_version);assert.equal(d.expectedVersion,savedTowerInventory?.version??0);savedTowerInventory={version:d.expectedVersion+1,csv:d.csv,storedConfigurationVersion:tower.lock_version,rowCount:3};}
   data={version:0,csv:null,storedConfigurationVersion:null,rowCount:0,...savedTowerInventory,configurationVersion:tower.lock_version,canEdit:true};
  }
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+towerId+'/plan/common'){
   const d=req.method==='PUT'?await body():null,key=d?JSON.stringify(d.scope):url.searchParams.get('scope');
   if(d){assert.equal(towerPlanCanEdit,true);assert.equal(d.inventoryVersion,savedTowerInventory.version);assert.equal(d.expectedVersion,plans.get(key)?.version??0);plans.set(key,{version:d.expectedVersion+1,assetId:d.assetId,pins:d.pins});}
   data={version:0,assetId:null,pins:[],...plans.get(key),configurationVersion:tower.lock_version,inventoryVersion:savedTowerInventory.version,canEdit:towerPlanCanEdit};
  }
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+towerId&&req.method==='GET')data=tower;
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+cfgProject+'/revisions'){if(failHistory){failHistory=false;res.statusCode=503;data={error:'cms_unavailable'};}else data={revisions:configHistory};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+cfgProject){if(req.method==='GET'&&failLatest){failLatest=false;res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}if(req.method==='PATCH'){const draft=await body();if(req.headers['if-match']!=='"'+configDraft.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}if(failHistory)await new Promise(resolve=>{const timer=setTimeout(resolve,5000);releaseSave=()=>{clearTimeout(timer);resolve();};});configDraft={...configDraft,draft,lock_version:configDraft.lock_version+1};configHistory.unshift({version:configDraft.lock_version,action:'edit'});}data=configDraft;}
  else{res.statusCode=404;data={error:'not_found'};}res.end(JSON.stringify(data));return;
 }
 if(p==='/v1/cms/admin/team-media/teams/'+cfgTeam+'/projects/'+towerId){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({assets:[{id:mediaId,name:'Floor fixture',alt:'Floor plan fixture',category:'floorplan'}]}));return;}
 if(p==='/v1/cms/admin/team-media/teams/'+cfgTeam+'/projects/'+towerId+'/'+mediaId&&imageBytes){res.setHeader('Content-Type','image/webp');res.end(imageBytes);return;}
 if(p==='/v1/cms/admin/media/'+mediaId&&imageBytes){res.setHeader('Content-Type','image/webp');res.end(imageBytes);return;}
 if(p==='/v1/cms/admin/media'){res.setHeader('Content-Type','application/json');if(req.method==='POST'){const chunks=[];for await(const c of req)chunks.push(c);imageBytes=Buffer.concat(chunks);assert.equal(req.headers['content-type'],'image/webp');const dimensions=inspectWebP(imageBytes);if(rejectFirstUpload){rejectFirstUpload=false;imageBytes=null;res.statusCode=422;res.end(JSON.stringify({error:'invalid_webp'}));return;}const meta=JSON.parse(decodeURIComponent(req.headers['x-cms-media']));media={id:mediaId,...meta,...dimensions,bytes:imageBytes.length};res.statusCode=201;res.end(JSON.stringify(media));}else res.end(JSON.stringify({assets:media?[media]:[]}));return;}
 if(p.startsWith('/v1/cms/admin/')){res.setHeader('Content-Type','application/json');let data={};if(p.endsWith('/me'))data={environment:'staging',permissions:tenantOnly?[]:['owner'],bootstrapEligible:false,configurationEnabled:true,...(tenantOnly?{}:{mediaEnabled:true,projectsEnabled:true,pagesEnabled:true})};else if(p.endsWith('/projects')){if(req.method==='POST'){let raw='';for await(const c of req)raw+=c;const key=req.headers['idempotency-key'];assert.match(key,/^[0-9a-f-]{36}$/);if(!legacyKeys.has('projects')){legacyKeys.set('projects',{key,raw});project={...JSON.parse(raw),id:'project-fixture',lock_version:1,lifecycle:'draft',managed_existing:false};res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}assert.equal(legacyKeys.get('projects').key,key);assert.deepEqual(JSON.parse(raw),JSON.parse(legacyKeys.get('projects').raw));data=project;}else data={projects:project?[project]:[]};}else if(p.endsWith('/project-fixture/archive')){if(req.headers['if-match']!=='"'+project.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}throw Error('Unexpected automatic archive retry');}else if(p.endsWith('/project-fixture')){if(req.method==='PATCH'){if(req.headers['if-match']!=='"'+project.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}let raw='';for await(const c of req)raw+=c;project={...project,...JSON.parse(raw),lock_version:project.lock_version+1};}data=project;}else if(p.endsWith('/pages')){if(req.method==='POST'){let raw='';for await(const c of req)raw+=c;const key=req.headers['idempotency-key'];assert.match(key,/^[0-9a-f-]{36}$/);if(!legacyKeys.has('pages')){legacyKeys.set('pages',{key,raw});landing={id:'landing-fixture',project_id:project.id,project_name:project.name,slug:project.slug,locale:'vi',draft:JSON.parse(raw),lock_version:1,published_version:null};res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}assert.equal(legacyKeys.get('pages').key,key);assert.deepEqual(JSON.parse(raw),JSON.parse(legacyKeys.get('pages').raw));data=landing;}else data={pages:landing?[landing]:[]};}else if(p.endsWith('/landing-fixture/revisions'))data={revisions:landing?[{version:1,action:'create'}]:[]};else if(p.endsWith('/landing-fixture')){if(req.method==='PATCH'){if(req.headers['if-match']!=='"'+landing.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}let raw='';for await(const c of req)raw+=c;landing={...landing,draft:JSON.parse(raw),lock_version:landing.lock_version+1};}data=landing;}else if(p.endsWith('/revisions'))data={revisions:record?[{id:record.draft_revision_id,revision_no:1,title:record.title}]:[]};else if(req.method==='POST'&&p.endsWith('/entries')){let raw='';for await(const c of req)raw+=c;const key=req.headers['idempotency-key'];assert.match(key,/^[0-9a-f-]{36}$/);if(!legacyKeys.has('entries')){legacyKeys.set('entries',{key,raw});record={...JSON.parse(raw),id:'fixture',lock_version:1,draft_revision_id:'rev-1',published_revision_id:null};res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}assert.equal(legacyKeys.get('entries').key,key);assert.deepEqual(JSON.parse(raw),JSON.parse(legacyKeys.get('entries').raw));data=record;failBlogList=true;}else if(p.endsWith('/entries')){if(failBlogList){failBlogList=false;res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}const rows=[...(record?[record]:[]),...blogFixtures],page=Number(url.searchParams.get('page')||1);data={entries:rows.slice((page-1)*50,page*50),total:rows.length,published:rows.filter(r=>r.published_revision_id).length,page,pageSize:50};}else if(req.method==='PATCH'&&p.endsWith('/fixture')){let raw='';for await(const c of req)raw+=c;const key=req.headers['idempotency-key'],version=req.headers['if-match'];assert.match(key,/^[0-9a-f-]{36}$/);if(lostEdit?.key===key){assert.equal(raw,lostEdit.raw);assert.equal(version,lostEdit.version);data=record;}else{if(version!=='"'+record.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}record={...record,...JSON.parse(raw),lock_version:record.lock_version+1};if(record.title==='Lost acknowledgement fixture'){lostEdit={key,raw,version};res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}data=record;}}else if(p.endsWith('/fixture')){if(failConflictGet){failConflictGet=false;res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}data=record;}else{res.statusCode=404;data={error:'not_found'};}res.end(JSON.stringify(data));return;}
 try{const file=p==='/admin'||p==='/admin/'?'index.html':p.replace(/^\/admin\//,'');if(!/^(?:index\.html|assets\/[\w.-]+)$/.test(file))throw Error('not found');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(path.join(dist,file)));}catch{res.statusCode=404;res.end('Not found');}
});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true,...(process.env.PLOTFLOW_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLOTFLOW_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});try{const page=await browser.newPage({viewport:{width:1280,height:800}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}/admin`);await page.getByText('CMS database connected').waitFor();assert.deepEqual(await page.locator('.stats .stat strong').allTextContents(),['105','63','42']);await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:'Next page'}).click();await page.getByText('Page 2 / 3').waitFor();await page.getByRole('button',{name:'Next page'}).click();await page.getByText('Page 3 / 3').waitFor();await page.getByText('Paging article 105',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Next page'}).isDisabled(),true);await page.getByRole('button',{name:'Previous page'}).click();await page.getByText('Page 2 / 3').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Media',exact:true}).click();await page.getByLabel('Choose image (JPEG, PNG, WebP)').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:testImage});await page.getByRole('textbox',{name:'Alt text'}).fill('Fixture image');await page.getByRole('button',{name:'Upload image'}).click();await page.getByText('The image is corrupt or unreadable. Please choose another image.').waitFor();assert.equal(await page.getByRole('textbox',{name:'Alt text'}).inputValue(),'Fixture image');await page.getByRole('button',{name:'Upload image'}).click();await page.getByText('Image saved to CMS storage.').waitFor();await page.getByRole('img',{name:'Fixture image'}).waitFor();await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('textbox',{name:'Title'}).fill('Nội dung kiểm thử');await page.getByRole('textbox',{name:'Slug'}).fill('fixture-article');await page.getByRole('textbox',{name:'Plain text'}).fill('Tiếng Việt được lưu.');await page.getByRole('textbox',{name:'Category'}).fill('Learning');await page.getByRole('button',{name:'+ Heading',exact:true}).click();await page.getByRole('textbox',{name:'Heading 2'}).fill('Kiến trúc');await page.getByText('Table of contents',{exact:true}).waitFor();await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Creation could not be confirmed. Retry with the same details.',{exact:true}).waitFor();await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Draft saved to the CMS database.').waitFor();await page.getByText('Content list not loaded').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();assert.deepEqual(await page.locator('.stats .stat strong').allTextContents(),['106','63','43']);await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:/Nội dung kiểm thử/}).click();await page.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(t=>t.value==='Tiếng Việt được lưu.'));assert.equal(await page.getByRole('textbox',{name:'Plain text'}).inputValue(),'Tiếng Việt được lưu.');assert.equal(await page.getByRole('textbox',{name:'Heading 2'}).inputValue(),'Kiến trúc');assert.equal(await page.getByRole('textbox',{name:'Category'}).inputValue(),'Learning');await page.getByLabel('Choose library image').selectOption(mediaId);await page.getByRole('button',{name:'Set as cover'}).click();await page.getByRole('button',{name:'Insert image'}).click();await page.getByRole('button',{name:'Save draft'}).click();await page.getByRole('status').waitFor();assert.equal(record.body.filter(b=>b.type==='cover'||b.type==='image').length,2);const beforeLost=record.lock_version;await page.getByRole('textbox',{name:'Title',exact:true}).fill('Lost acknowledgement fixture');await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Update could not be confirmed. Retry with the same details.',{exact:true}).waitFor();assert.equal(record.lock_version,beforeLost+1);await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Draft saved to the CMS database.').waitFor();assert.equal(record.lock_version,beforeLost+1);record={...record,title:'Remote title',body:[...record.body,{type:'paragraph',text:'Remote paragraph'}],lock_version:record.lock_version+1};failConflictGet=true;
await page.getByRole('textbox',{name:'Title',exact:true}).fill('My title');await page.getByRole('button',{name:'Save draft'}).click();
await page.getByRole('button',{name:'Retry loading latest version'}).waitFor();assert.equal(await page.getByRole('textbox',{name:'Title',exact:true}).inputValue(),'My title');assert.equal(await page.getByRole('button',{name:'Save draft'}).isDisabled(),true);
await page.getByRole('button',{name:'Retry loading latest version'}).click();await page.getByText('Both versions changed this part. Choose one.').waitFor();await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:800});
assert.equal(await page.getByRole('button',{name:'Review merged draft'}).isDisabled(),true);await page.getByRole('radio',{name:'Keep mine'}).check();const blogVersion=record.lock_version;
await page.getByRole('button',{name:'Review merged draft'}).click();await page.getByText('New version loaded. Review before saving.').waitFor();assert.equal(record.lock_version,blogVersion);assert.equal(await page.getByRole('textbox',{name:'Title',exact:true}).inputValue(),'My title');
await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Draft saved to the CMS database.').waitFor();assert.equal(record.lock_version,blogVersion+1);assert.ok(record.body.some(b=>b.text==='Remote paragraph'));assert.equal(record.title,'My title');await page.getByRole('navigation').getByRole('button',{name:'Projects',exact:true}).click();await page.getByRole('textbox',{name:'Project name'}).fill('Synthetic QA');await page.getByRole('textbox',{name:'Project ID / slug'}).fill('qa-project');await page.getByRole('textbox',{name:'Project code'}).fill('QAP');await page.getByRole('button',{name:'Save project'}).click();await page.getByText('Creation could not be confirmed. Retry with the same details.',{exact:true}).waitFor();await page.getByRole('button',{name:'Save project'}).click();await page.getByText('Project saved to CMS.').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Projects',exact:true}).click();await page.getByRole('button',{name:/Synthetic QA/}).click();assert.equal(await page.getByRole('textbox',{name:'Project name'}).inputValue(),'Synthetic QA');project={...project,location:'Remote location',lock_version:project.lock_version+1};await page.getByRole('textbox',{name:'Project name'}).fill('Local project');await page.getByRole('button',{name:'Save project'}).click();
await page.getByRole('button',{name:'Review merged draft'}).waitFor();const projectVersion=project.lock_version;await page.getByRole('button',{name:'Review merged draft'}).click();await page.getByText('New version loaded. Review before saving.').waitFor();assert.equal(project.lock_version,projectVersion);assert.equal(await page.getByRole('textbox',{name:'Location'}).inputValue(),'Remote location');await page.getByRole('button',{name:'Save project'}).click();await page.getByText('Project saved to CMS.').waitFor();assert.equal(project.name,'Local project');assert.equal(project.location,'Remote location');project={...project,location:'Newer location',lock_version:project.lock_version+1};page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Archive',exact:true}).click();await page.getByRole('button',{name:'Review merged draft'}).waitFor();const actionVersion=project.lock_version;await page.getByRole('button',{name:'Review merged draft'}).click();await page.getByText('New version loaded. Review before saving.').waitFor();assert.equal(project.lock_version,actionVersion);assert.equal(project.lifecycle,'draft');assert.equal(await page.getByRole('textbox',{name:'Location'}).inputValue(),'Newer location');await page.getByRole('navigation').getByRole('button',{name:'Pages',exact:true}).click();await page.getByLabel('Project',{exact:true}).selectOption('project-fixture');await page.getByLabel('SEO title').fill('Example landing');await page.getByRole('button',{name:'+ Add section'}).click();await page.getByLabel('Heading',{exact:true}).nth(1).fill('About');await page.getByLabel('Content',{exact:true}).nth(1).fill('Staging only');await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Creation could not be confirmed. Retry with the same details.',{exact:true}).waitFor();await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Landing draft saved.').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Pages',exact:true}).click();await page.getByRole('button',{name:/Example landing/}).click();await page.waitForFunction(()=>[...document.querySelectorAll('input')].some(el=>el.value==='Example landing'));assert.equal(await page.getByLabel('SEO title').inputValue(),'Example landing');assert.equal(await page.getByLabel('Content',{exact:true}).nth(1).inputValue(),'Staging only');landing={...landing,draft:{...landing.draft,title:'Remote landing'},lock_version:landing.lock_version+1};await page.getByLabel('SEO title').fill('Local landing');await page.getByLabel('SEO description').fill('Local description');await page.getByRole('button',{name:'Save draft'}).click();await page.getByRole('radio',{name:'Keep latest'}).waitFor();await page.getByRole('radio',{name:'Keep latest'}).check();const landingVersion=landing.lock_version;await page.getByRole('button',{name:'Review merged draft'}).click();await page.getByText('New version loaded. Review before saving.').waitFor();assert.equal(landing.lock_version,landingVersion);assert.equal(await page.getByLabel('SEO title').inputValue(),'Remote landing');assert.equal(await page.getByLabel('SEO description').inputValue(),'Local description');await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Landing draft saved.').waitFor();assert.equal(landing.draft.title,'Remote landing');assert.equal(landing.draft.description,'Local description');await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:800});await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:'VI',exact:true}).click();await page.getByRole('heading',{name:'Hồ sơ nội dung'}).first().waitFor();await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:800});await page.getByRole('button',{name:'EN',exact:true}).click();
await page.getByRole('navigation').getByRole('button',{name:'Project configuration',exact:true}).click();
await page.getByLabel('New team name').fill('Team fixture');await page.getByRole('button',{name:'Create team',exact:true}).click();await page.getByText('Creation could not be confirmed. Retry with the same details.',{exact:true}).waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Project configuration',exact:true}).click();await page.getByLabel('New team name').fill('Team fixture');await page.getByRole('button',{name:'Create team',exact:true}).click();await page.getByText('Team created.',{exact:true}).waitFor();
await page.getByLabel('Project name',{exact:true}).fill('Config fixture');await page.getByLabel('Project code',{exact:true}).fill('CFG');await page.getByRole('button',{name:'Create project draft'}).click();await page.getByText('Creation could not be confirmed. Retry with the same details.',{exact:true}).waitFor();await page.getByRole('button',{name:'Create project draft'}).click();
await page.getByRole('heading',{name:'Config fixture'}).waitFor();
const blueprint=page.getByLabel('Project blueprint');
await page.getByLabel('Project type').selectOption('high-rise');
assert.match(await blueprint.innerText(),/Tòa[\s\S]*Tầng[\s\S]*Căn/);
await page.getByLabel('Project type').selectOption('low-rise');
assert.match(await blueprint.innerText(),/Phân khu[\s\S]*Dãy[\s\S]*Căn/);
await page.getByLabel('Reuse saved configuration from Config fixture').check();
assert.match(await blueprint.innerText(),/Saved structure/);
await page.getByLabel('Reuse saved configuration from Config fixture').uncheck();
await page.getByRole('button',{name:'Views',exact:true}).click();
await page.getByRole('checkbox',{name:'Dãy',exact:true}).first().check();await page.getByRole('checkbox',{name:'Phân khu',exact:true}).first().uncheck();
failHistory=true;
await page.getByRole('button',{name:'Save configuration'}).click();
const pagesNav=page.getByRole('navigation').getByRole('button',{name:'Pages',exact:true});
assert.equal(await pagesNav.isDisabled(),true);
for(let i=0;i<200&&!releaseSave;i++)await new Promise(resolve=>setTimeout(resolve,10));
assert.ok(releaseSave,'save request must reach fixture');
releaseSave();
await page.getByText('Configuration saved.').waitFor();
await page.getByText('Revision history could not load. Your saved draft is not affected.').waitFor();
assert.deepEqual(configDraft.draft.views[0].groupBy,['row']);
assert.equal(configDraft.lock_version,2);
assert.equal(await page.getByRole('button',{name:'Save configuration'}).isDisabled(),true);
await page.getByRole('button',{name:'Retry history'}).click();
await page.getByText('v2 · edit').waitFor();
assert.equal(await page.getByText('Revision history could not load. Your saved draft is not affected.').count(),0);

// Two independent edits; latest GET temporarily fails, then the local draft is recovered.
await page.getByRole('button',{name:'Fields',exact:true}).click();
await page.getByLabel('Field label',{exact:true}).first().fill('My unit code');
configDraft={...configDraft,draft:structuredClone(configDraft.draft),lock_version:3};
configDraft.draft.views[0].label='Remote overview';
configHistory.unshift({version:3,action:'edit'});
failLatest=true;
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByRole('heading',{name:'A newer version was saved'}).waitFor();
await page.getByRole('button',{name:'Retry loading latest version'}).click();
await page.getByText('Your change will be kept',{exact:true}).waitFor();
await page.getByText('Latest change will be kept',{exact:true}).waitFor();
await page.getByRole('button',{name:'Prepare reviewed draft'}).click();
await page.getByText('New version loaded. Review your draft before saving.').waitFor();
assert.equal(configDraft.lock_version,3,'preparing must not write');
assert.equal(await page.getByLabel('Field label',{exact:true}).first().inputValue(),'My unit code');
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByText('Configuration saved.').waitFor();
assert.equal(configDraft.lock_version,4);
assert.equal(configDraft.draft.fields[0].label,'My unit code');assert.equal(configDraft.draft.views[0].label,'Remote overview');
// Both people edit the same section; no default resolution and no automatic overwrite.
await page.getByLabel('Field label',{exact:true}).first().fill('Second local choice');
configDraft={...configDraft,draft:structuredClone(configDraft.draft),lock_version:5};
configDraft.draft.fields[0].label='Second remote choice';configHistory.unshift({version:5,action:'edit'});
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByLabel('Fields — Choose version').waitFor();
assert.equal(await page.getByRole('button',{name:'Prepare reviewed draft'}).isDisabled(),true);
await page.getByLabel('Fields — Choose version').selectOption('mine');
await page.getByRole('button',{name:'Prepare reviewed draft'}).click();
await page.getByText('New version loaded. Review your draft before saving.').waitFor();
assert.equal(configDraft.lock_version,5);
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByText('Configuration saved.').waitFor();
assert.equal(configDraft.lock_version,6);assert.equal(configDraft.draft.fields[0].label,'Second local choice');
// Required field and raster locator form guards.
await page.getByRole('button',{name:'Views',exact:true}).click();
const requiredUnitCodeControls=page.getByRole('checkbox',{name:'Second local choice',exact:true});
assert.equal(await requiredUnitCodeControls.count(),3);
for(const control of await requiredUnitCodeControls.all())assert.equal(await control.isDisabled(),true);
await page.getByRole('button',{name:'Plans',exact:true}).click();
await page.getByRole('button',{name:'+ Add plan definition'}).click();
await page.getByLabel('Source format').last().selectOption('raster-image');
assert.equal(await page.getByLabel('Locator strategy').last().inputValue(),'manual');
assert.equal(await page.getByLabel('Locator strategy').last().locator('option[value="native-vector"]').count(),0);
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByText('Configuration saved.').waitFor();
assert.equal(configDraft.lock_version,7);
tenantOnly=true;await page.reload();await page.getByRole('heading',{name:'Project configuration'}).waitFor();
assert.equal(await page.getByRole('navigation').getByRole('button',{name:'Content records'}).count(),0);
await page.getByLabel('Team',{exact:true}).selectOption(cfgTeam);await page.getByRole('button',{name:/Config fixture/}).click();await page.getByRole('button',{name:'Views',exact:true}).click();assert.equal(await page.getByRole('checkbox',{name:'Dãy',exact:true}).first().isChecked(),true);
await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
await page.setViewportSize({width:1280,height:800});
await page.getByLabel('Project name',{exact:true}).fill('Copied fixture');
await page.getByLabel('Project code',{exact:true}).fill('COPY');
await page.getByLabel('Reuse saved configuration from Config fixture').check();
await page.getByRole('button',{name:'Create project draft'}).click();
await page.getByRole('heading',{name:'Copied fixture'}).waitFor();
assert.equal(copiedConfig.lock_version,1);
assert.notEqual(copiedConfig.id,configDraft.id);
assert.equal(configDraft.lock_version,7);
assert.deepEqual(copiedConfig.draft,configDraft.draft);
// Open the saved configuration in the separate authenticated workspace route.
const previewLink=page.getByRole('link',{name:/Open saved Overview & Detail preview/});
await previewLink.waitFor();
const preview=await browser.newPage({viewport:{width:1280,height:800}});
preview.on('pageerror',e=>errors.push(e.message));
await preview.goto(new URL(await previewLink.getAttribute('href'),page.url()).href);
await preview.getByRole('heading',{name:'Copied fixture'}).waitFor();
await preview.close();
const towerPage=await browser.newPage({viewport:{width:1280,height:800}});
towerPage.on('pageerror',e=>errors.push(e.message));
const towerUrl=new URL('/admin',page.url());towerUrl.search=new URLSearchParams({workspace:towerId,team:cfgTeam,lang:'en'}).toString();
await towerPage.goto(towerUrl.href);
await towerPage.getByRole('heading',{name:'Tower fixture'}).waitFor();
const csv=Buffer.from('unit_code,building,floor,net_area,unit_type\n01,A,10,55.5,two_bed\n01,A,11,60,three_bed\n01,B,10,75,studio');
await towerPage.getByLabel('Import inventory CSV').setInputFiles({name:'tower.csv',mimeType:'text/csv',buffer:csv});
await towerPage.getByText('tower.csv · 3 units',{exact:true}).waitFor();
await towerPage.getByRole('button',{name:'Save inventory revision'}).click();
await towerPage.getByText('Saved version: 1',{exact:true}).waitFor();
await towerPage.reload();await towerPage.getByText('Saved inventory · 3 units',{exact:true}).waitFor();

await towerPage.getByLabel('Tòa',{exact:true}).selectOption('A');
await towerPage.getByLabel('Tầng',{exact:true}).selectOption('10');
await towerPage.getByText('Plan version: 0',{exact:true}).waitFor();
await towerPage.getByLabel('Plan image',{exact:true}).selectOption(mediaId);
await towerPage.getByLabel('Marker unit',{exact:true}).selectOption({label:'01'});
await towerPage.getByRole('button',{name:'Place marker',exact:true}).click();
await towerPage.getByRole('button',{name:'Save floorplan',exact:true}).click();
await towerPage.getByText('Plan version: 1',{exact:true}).waitFor();
// Drag moves only the local marker; the same scoped revision must be explicitly saved.
const marker=towerPage.getByRole('button',{name:'Open unit 01',exact:true});
await marker.scrollIntoViewIfNeeded();
const startBox=await marker.boundingBox();
const planBox=await towerPage.getByAltText('Floor plan fixture',{exact:true}).boundingBox();
assert.ok(startBox&&planBox);
const sx=startBox.x+startBox.width/2,sy=startBox.y+startBox.height/2;
await towerPage.mouse.move(sx,sy);await towerPage.mouse.down();
await towerPage.mouse.move(sx+planBox.width*0.2,sy+planBox.height*0.1,{steps:5});
await towerPage.mouse.up();
await towerPage.getByText('Unsaved changes — save before leaving this floor.').waitFor();
assert.equal(await towerPage.getByRole('radio',{name:'Overview',exact:true}).isChecked(),true);
assert.equal(plans.get(JSON.stringify(['A','10'])).pins[0].x,50);
assert.ok(Math.abs(parseFloat(await towerPage.getByLabel('X (%)').inputValue())-70)<1);
assert.ok(Math.abs(parseFloat(await towerPage.getByLabel('Y (%)').inputValue())-60)<1);
await towerPage.getByRole('button',{name:'Save floorplan',exact:true}).click();
await towerPage.getByText('Plan version: 2',{exact:true}).waitFor();
const savedPoint=plans.get(JSON.stringify(['A','10'])).pins[0];
assert.ok(Math.abs(savedPoint.x-70)<1&&Math.abs(savedPoint.y-60)<1);
// Cancellation discards transient drag and does not create another revision.
await marker.scrollIntoViewIfNeeded();
const cancelBox=await marker.boundingBox();
const cx=cancelBox.x+cancelBox.width/2,cy=cancelBox.y+cancelBox.height/2;
await towerPage.mouse.move(cx,cy);await towerPage.mouse.down();
await towerPage.mouse.move(cx-30,cy-20,{steps:3});
await marker.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse',isPrimary:true,bubbles:true});
await towerPage.mouse.up();
assert.equal(await towerPage.getByRole('button',{name:'Save floorplan',exact:true}).isDisabled(),true);
assert.equal(plans.get(JSON.stringify(['A','10'])).version,2);

await towerPage.reload();await towerPage.getByText('Saved inventory · 3 units',{exact:true}).waitFor();
await towerPage.getByLabel('Tòa',{exact:true}).selectOption('A');
await towerPage.getByLabel('Tầng',{exact:true}).selectOption('11');
await towerPage.getByText('Plan version: 0',{exact:true}).waitFor();
assert.equal(await towerPage.getByRole('button',{name:'Open unit 01',exact:true}).count(),0);
await towerPage.getByLabel('Tầng',{exact:true}).selectOption('10');
await towerPage.getByText('Plan version: 2',{exact:true}).waitFor();
const restoredMarker=towerPage.getByRole('button',{name:'Open unit 01',exact:true});
await restoredMarker.waitFor();
const restoredPoint=await restoredMarker.evaluate(el=>({x:parseFloat(el.style.left),y:parseFloat(el.style.top)}));
assert.deepEqual(restoredPoint,{x:savedPoint.x,y:savedPoint.y});
// Viewers can still open Detail, but cannot move or save markers.
towerPlanCanEdit=false;
await towerPage.reload();await towerPage.getByText('Saved inventory · 3 units',{exact:true}).waitFor();
await towerPage.getByLabel('Tòa',{exact:true}).selectOption('A');
await towerPage.getByLabel('Tầng',{exact:true}).selectOption('10');
await restoredMarker.waitFor();
assert.equal(await restoredMarker.getAttribute('data-movable'),null);
assert.equal(await towerPage.getByRole('button',{name:'Save floorplan',exact:true}).count(),0);
await restoredMarker.click();
towerPlanCanEdit=true;
await towerPage.getByText('55.5 m²',{exact:true}).waitFor();
assert.equal(await towerPage.getByText('75 m²',{exact:true}).count(),0);
// Verify the canonical Detail frame using the isolated saved inventory only.
const designPage=await browser.newPage({viewport:{width:1280,height:800}});
designPage.on('pageerror',e=>errors.push(e.message));
const designUrl=new URL(towerUrl);designUrl.searchParams.set('view','detail-design');
await designPage.goto(designUrl.href);
const detailFrame=designPage.locator('[data-workspace-frame="detail"]');
await detailFrame.waitFor();
await detailFrame.locator('.pf-unit-open').first().waitFor();
assert.equal(await detailFrame.locator('.pf-unit-open').count(),3);
const zoomField=detailFrame.locator('.workspace-zoom-field input');
const initialZoom=Number(await zoomField.inputValue());
await detailFrame.locator('.workspace-zoom-step').last().click();
assert.equal(Number(await zoomField.inputValue()),initialZoom+10);
await detailFrame.locator('.workspace-fit').click();
assert.equal(Number(await zoomField.inputValue()),initialZoom);
const [rail,art,dock]=await Promise.all(['.unit-sidebar','.pf-workspace-artwork','.design-assignment-dock'].map(sel=>detailFrame.locator(sel).boundingBox()));
assert.ok(rail&&art&&dock&&rail.width>0&&art.width>0&&dock.width>0&&rail.x+rail.width<=art.x+1&&art.x+art.width<=dock.x+1,'Desktop Detail has three nonoverlapping columns');
await detailFrame.locator('.pf-unit-open').nth(2).click();
assert.equal(await detailFrame.getByLabel('DT thông thủy (m²)',{exact:true}).inputValue(),'75');
await designPage.reload();
await detailFrame.locator('.pf-unit-open').first().waitFor();
assert.equal(await detailFrame.locator('.pf-unit-open').count(),3);
await designPage.setViewportSize({width:390,height:844});
assert.equal(await designPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
await designPage.close();
await towerPage.setViewportSize({width:390,height:844});
assert.equal(await towerPage.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
tower.draft.fields.find(f=>f.id==='net_area').label='Updated apartment area';
tower.lock_version=2;
await towerPage.getByRole('button',{name:'Reload saved configuration'}).click();
await towerPage.getByText('Private configuration preview · v2',{exact:true}).waitFor();
assert.equal(await towerPage.getByText('tower.csv · 3 units',{exact:true}).count(),0);
await towerPage.getByLabel('Import inventory CSV').setInputFiles({name:'tower.csv',mimeType:'text/csv',buffer:csv});
await towerPage.getByText('tower.csv · 3 units',{exact:true}).waitFor();
await towerPage.getByText('Updated apartment area',{exact:true}).first().waitFor();
const wrong=new URL(towerUrl);wrong.searchParams.set('team','00000000-0000-0000-0000-000000000099');
await towerPage.goto(wrong.href);
await towerPage.getByRole('alert').waitFor();
assert.equal(await towerPage.getByRole('heading',{name:'Tower fixture'}).count(),0);
await towerPage.close();
assert.deepEqual(errors,[]);console.log('Admin Chromium fixture passed: create draft, F5, re-open, VI and mobile.');}finally{await browser.close();server.close();}

