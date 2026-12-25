// Isolated fixture for UI interaction; PostgreSQL durability is tested separately.
import {starter} from '../src/configuration.js';
import {inspectWebP} from '../src/media.js';
import {createServer} from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
const m=process.env.PLOTFLOW_PLAYWRIGHT_MODULE;if(!m)throw Error('Playwright module required');const {chromium}=await import(pathToFileURL(m).href);
const dist=path.resolve(import.meta.dirname,'../dist');let record=null,media=null,imageBytes=null,project=null,landing=null,rejectFirstUpload=true,failBlogList=false;const mediaId='00000000-0000-0000-0000-000000000031';const testImage=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAUCAYAAADskT9PAAAAPElEQVR4nGP8f8KogoEIILusoJ0YdaQCJloYOuqAUQeMOmDUAaQARpm8Rf8H0gEDHgKjDhh1wKgDRh0AAGn7Bn0v8/LXAAAAAElFTkSuQmCC','base64');
const cfgRoot='/v1/cms/admin/configuration/teams',cfgTeam='00000000-0000-0000-0000-000000000050',cfgProject='00000000-0000-0000-0000-000000000051';
let teamDraft=null,configDraft=null,tenantOnly=false,configHistory=[],failHistory=false,releaseSave=null,failLatest=false;
const blogFixtures=Array.from({length:105},(_,i)=>({id:'pagination-'+(i+1),title:'Paging article '+(i+1),slug:'paging-'+(i+1),locale:'en',lock_version:1,published_revision_id:i<63?'published':null}));
const server=createServer(async(req,res)=>{const url=new URL(req.url,'http://localhost'),p=url.pathname;
 if(p.startsWith(cfgRoot)){
  res.setHeader('Content-Type','application/json');let data;
  const body=async()=>{let raw='';for await(const c of req)raw+=c;return JSON.parse(raw);};
  if(p===cfgRoot){if(req.method==='POST'){teamDraft={id:cfgTeam,...await body(),can_create_project:true};data=teamDraft;}else data={teams:teamDraft?[teamDraft]:[],can_create_team:!tenantOnly};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects'){if(req.method==='POST'){const d=await body();configDraft={...d,id:cfgProject,team_id:cfgTeam,can_edit:true,lock_version:1,draft:starter(d.kind)};configHistory=[{version:1,action:'create'}];data=configDraft;}else data={projects:configDraft?[configDraft]:[]};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+cfgProject+'/revisions'){if(failHistory){failHistory=false;res.statusCode=503;data={error:'cms_unavailable'};}else data={revisions:configHistory};}
  else if(p===cfgRoot+'/'+cfgTeam+'/projects/'+cfgProject){if(req.method==='GET'&&failLatest){failLatest=false;res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}if(req.method==='PATCH'){const draft=await body();if(req.headers['if-match']!=='"'+configDraft.lock_version+'"'){res.statusCode=412;res.end(JSON.stringify({error:'revision_conflict'}));return;}if(failHistory)await new Promise(resolve=>{const timer=setTimeout(resolve,5000);releaseSave=()=>{clearTimeout(timer);resolve();};});configDraft={...configDraft,draft,lock_version:configDraft.lock_version+1};configHistory.unshift({version:configDraft.lock_version,action:'edit'});}data=configDraft;}
  else{res.statusCode=404;data={error:'not_found'};}res.end(JSON.stringify(data));return;
 }
 if(p==='/v1/cms/admin/media/'+mediaId&&imageBytes){res.setHeader('Content-Type','image/webp');res.end(imageBytes);return;}
 if(p==='/v1/cms/admin/media'){res.setHeader('Content-Type','application/json');if(req.method==='POST'){const chunks=[];for await(const c of req)chunks.push(c);imageBytes=Buffer.concat(chunks);assert.equal(req.headers['content-type'],'image/webp');const dimensions=inspectWebP(imageBytes);if(rejectFirstUpload){rejectFirstUpload=false;imageBytes=null;res.statusCode=422;res.end(JSON.stringify({error:'invalid_webp'}));return;}const meta=JSON.parse(decodeURIComponent(req.headers['x-cms-media']));media={id:mediaId,...meta,...dimensions,bytes:imageBytes.length};res.statusCode=201;res.end(JSON.stringify(media));}else res.end(JSON.stringify({assets:media?[media]:[]}));return;}
 if(p.startsWith('/v1/cms/admin/')){res.setHeader('Content-Type','application/json');let data={};if(p.endsWith('/me'))data={environment:'staging',permissions:tenantOnly?[]:['owner'],bootstrapEligible:false,configurationEnabled:true,...(tenantOnly?{}:{mediaEnabled:true,projectsEnabled:true,pagesEnabled:true})};else if(p.endsWith('/projects')){if(req.method==='POST'){let raw='';for await(const c of req)raw+=c;project={...JSON.parse(raw),id:'project-fixture',lock_version:1,lifecycle:'draft',managed_existing:false};data=project;}else data={projects:project?[project]:[]};}else if(p.endsWith('/project-fixture'))data=project;else if(p.endsWith('/pages')){if(req.method==='POST'){let raw='';for await(const c of req)raw+=c;landing={id:'landing-fixture',project_id:project.id,project_name:project.name,slug:project.slug,locale:'vi',draft:JSON.parse(raw),lock_version:1,published_version:null};data=landing;}else data={pages:landing?[landing]:[]};}else if(p.endsWith('/landing-fixture/revisions'))data={revisions:landing?[{version:1,action:'create'}]:[]};else if(p.endsWith('/landing-fixture'))data=landing;else if(p.endsWith('/revisions'))data={revisions:record?[{id:record.draft_revision_id,revision_no:1,title:record.title}]:[]};else if(req.method==='POST'&&p.endsWith('/entries')){let raw='';for await(const c of req)raw+=c;record={...JSON.parse(raw),id:'fixture',lock_version:1,draft_revision_id:'rev-1',published_revision_id:null};data=record;failBlogList=true;}else if(p.endsWith('/entries')){if(failBlogList){failBlogList=false;res.statusCode=503;res.end(JSON.stringify({error:'cms_unavailable'}));return;}const rows=[...(record?[record]:[]),...blogFixtures],page=Number(url.searchParams.get('page')||1);data={entries:rows.slice((page-1)*50,page*50),total:rows.length,published:rows.filter(r=>r.published_revision_id).length,page,pageSize:50};}else if(req.method==='PATCH'&&p.endsWith('/fixture')){let raw='';for await(const c of req)raw+=c;record={...record,...JSON.parse(raw),lock_version:record.lock_version+1};data=record;}else if(p.endsWith('/fixture'))data=record;else{res.statusCode=404;data={error:'not_found'};}res.end(JSON.stringify(data));return;}
 try{const file=p==='/admin'||p==='/admin/'?'index.html':p.replace(/^\/admin\//,'');if(!/^(?:index\.html|assets\/[\w.-]+)$/.test(file))throw Error('not found');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(await fs.readFile(path.join(dist,file)));}catch{res.statusCode=404;res.end('Not found');}
});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await chromium.launch({headless:true,...(process.env.PLOTFLOW_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLOTFLOW_CHROMIUM_EXECUTABLE,args:['--no-sandbox']}:{})});try{const page=await browser.newPage({viewport:{width:1280,height:800}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(`http://127.0.0.1:${server.address().port}/admin`);await page.getByText('CMS database connected').waitFor();assert.deepEqual(await page.locator('.stats .stat strong').allTextContents(),['105','63','42']);await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:'Next page'}).click();await page.getByText('Page 2 / 3').waitFor();await page.getByRole('button',{name:'Next page'}).click();await page.getByText('Page 3 / 3').waitFor();await page.getByText('Paging article 105',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Next page'}).isDisabled(),true);await page.getByRole('button',{name:'Previous page'}).click();await page.getByText('Page 2 / 3').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Media',exact:true}).click();await page.getByLabel('Choose image (JPEG, PNG, WebP)').setInputFiles({name:'fixture.png',mimeType:'image/png',buffer:testImage});await page.getByRole('textbox',{name:'Alt text'}).fill('Fixture image');await page.getByRole('button',{name:'Upload image'}).click();await page.getByText('The image is corrupt or unreadable. Please choose another image.').waitFor();assert.equal(await page.getByRole('textbox',{name:'Alt text'}).inputValue(),'Fixture image');await page.getByRole('button',{name:'Upload image'}).click();await page.getByText('Image saved to CMS storage.').waitFor();await page.getByRole('img',{name:'Fixture image'}).waitFor();await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('textbox',{name:'Title'}).fill('Nội dung kiểm thử');await page.getByRole('textbox',{name:'Slug'}).fill('fixture-article');await page.getByRole('textbox',{name:'Plain text'}).fill('Tiếng Việt được lưu.');await page.getByRole('textbox',{name:'Category'}).fill('Learning');await page.getByRole('button',{name:'+ Heading',exact:true}).click();await page.getByRole('textbox',{name:'Heading 2'}).fill('Kiến trúc');await page.getByText('Table of contents',{exact:true}).waitFor();await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Draft saved to the CMS database.').waitFor();await page.getByText('Content list not loaded').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();assert.deepEqual(await page.locator('.stats .stat strong').allTextContents(),['106','63','43']);await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:/Nội dung kiểm thử/}).click();await page.waitForFunction(()=>[...document.querySelectorAll('textarea')].some(t=>t.value==='Tiếng Việt được lưu.'));assert.equal(await page.getByRole('textbox',{name:'Plain text'}).inputValue(),'Tiếng Việt được lưu.');assert.equal(await page.getByRole('textbox',{name:'Heading 2'}).inputValue(),'Kiến trúc');assert.equal(await page.getByRole('textbox',{name:'Category'}).inputValue(),'Learning');await page.getByLabel('Choose library image').selectOption(mediaId);await page.getByRole('button',{name:'Set as cover'}).click();await page.getByRole('button',{name:'Insert image'}).click();await page.getByRole('button',{name:'Save draft'}).click();await page.getByRole('status').waitFor();assert.equal(record.body.filter(b=>b.type==='cover'||b.type==='image').length,2);await page.getByRole('navigation').getByRole('button',{name:'Projects',exact:true}).click();await page.getByRole('textbox',{name:'Project name'}).fill('Synthetic QA');await page.getByRole('textbox',{name:'Project ID / slug'}).fill('qa-project');await page.getByRole('textbox',{name:'Project code'}).fill('QAP');await page.getByRole('button',{name:'Save project'}).click();await page.getByText('Project saved to CMS.').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Projects',exact:true}).click();await page.getByRole('button',{name:/Synthetic QA/}).click();assert.equal(await page.getByRole('textbox',{name:'Project name'}).inputValue(),'Synthetic QA');await page.getByRole('navigation').getByRole('button',{name:'Pages',exact:true}).click();await page.getByLabel('Project',{exact:true}).selectOption('project-fixture');await page.getByLabel('SEO title').fill('Example landing');await page.getByRole('button',{name:'+ Add section'}).click();await page.getByLabel('Heading',{exact:true}).nth(1).fill('About');await page.getByLabel('Content',{exact:true}).nth(1).fill('Staging only');await page.getByRole('button',{name:'Save draft'}).click();await page.getByText('Landing draft saved.').waitFor();await page.reload();await page.getByText('CMS database connected').waitFor();await page.getByRole('navigation').getByRole('button',{name:'Pages',exact:true}).click();await page.getByRole('button',{name:/Example landing/}).click();await page.waitForFunction(()=>[...document.querySelectorAll('input')].some(el=>el.value==='Example landing'));assert.equal(await page.getByLabel('SEO title').inputValue(),'Example landing');assert.equal(await page.getByLabel('Content',{exact:true}).nth(1).inputValue(),'Staging only');await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:800});await page.getByRole('navigation').getByRole('button',{name:'Content records'}).click();await page.getByRole('button',{name:'VI',exact:true}).click();await page.getByRole('heading',{name:'Hồ sơ nội dung'}).first().waitFor();await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.setViewportSize({width:1280,height:800});await page.getByRole('button',{name:'EN',exact:true}).click();
await page.getByRole('navigation').getByRole('button',{name:'Project configuration',exact:true}).click();
await page.getByLabel('New team name').fill('Team fixture');await page.getByRole('button',{name:'Create team',exact:true}).click();
await page.getByLabel('Project name',{exact:true}).fill('Config fixture');await page.getByLabel('Project code',{exact:true}).fill('CFG');await page.getByRole('button',{name:'Create project draft'}).click();
await page.getByRole('heading',{name:'Config fixture'}).waitFor();await page.getByRole('button',{name:'Views',exact:true}).click();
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
assert.equal(await page.getByRole('checkbox',{name:'Second local choice',exact:true}).isDisabled(),true);
await page.getByRole('button',{name:'Plans',exact:true}).click();
await page.getByRole('button',{name:'+ Add plan definition'}).click();
await page.getByLabel('Source format').selectOption('raster-image');
assert.equal(await page.getByLabel('Locator strategy').inputValue(),'manual');
assert.equal(await page.getByLabel('Locator strategy').locator('option[value="native-vector"]').count(),0);
await page.getByRole('button',{name:'Save configuration'}).click();
await page.getByText('Configuration saved.').waitFor();
assert.equal(configDraft.lock_version,7);
tenantOnly=true;await page.reload();await page.getByRole('heading',{name:'Project configuration'}).waitFor();
assert.equal(await page.getByRole('navigation').getByRole('button',{name:'Content records'}).count(),0);
await page.getByLabel('Team',{exact:true}).selectOption(cfgTeam);await page.getByRole('button',{name:/Config fixture/}).click();await page.getByRole('button',{name:'Views',exact:true}).click();assert.equal(await page.getByRole('checkbox',{name:'Dãy',exact:true}).first().isChecked(),true);
await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);console.log('Admin Chromium fixture passed: create draft, F5, re-open, VI and mobile.');}finally{await browser.close();server.close();}

