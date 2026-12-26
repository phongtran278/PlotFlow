// Synthetic browser fixture only; the separate PostgreSQL test verifies actual policies.
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {chromium}=await import(pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href);
const dist=path.resolve(import.meta.dirname,'../dist');
const T='00000000-0000-0000-0000-000000000091',P='00000000-0000-0000-0000-000000000092',A='00000000-0000-0000-0000-000000000093';

let canWrite=true;
let assets=[];
let storedBytes=null;

const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname;
  const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
  if(p==='/v1/cms/admin/me')return json({environment:'staging',permissions:[],configurationEnabled:true,teamMediaEnabled:true});
  if(p==='/v1/cms/admin/configuration/teams')return json({teams:[{id:T,name:'Tenant media fixture',can_create_project:false}],can_create_team:false});
  if(p===`/v1/cms/admin/configuration/teams/${T}/projects`)return json({projects:[{id:P,name:'Tower A',code:'TOWERA'}]});
  if(p===`/v1/cms/admin/team-media/teams/${T}/projects/${P}`){
   if(req.method==='GET'){
    const bytes=assets.reduce((s,x)=>s+x.bytes,0);
    return json({team_id:T,project_id:P,can_write:canWrite,quota:{max_assets:500,max_bytes:104857600,max_project_assets:200,team_assets:assets.length,team_bytes:bytes,project_assets:assets.length},assets});
   }
   if(req.method==='POST'){
    const chunks=[];for await(const c of req)chunks.push(c);
    storedBytes=Buffer.concat(chunks);
    const meta=JSON.parse(decodeURIComponent(req.headers['x-cms-team-media']||''));
    const existing=assets.find(x=>x.name===meta.name&&x.alt===meta.alt&&x.category===meta.category);
    if(existing)return json(existing,200);
    const row={id:A,team_id:T,project_id:P,name:meta.name,alt:meta.alt,category:meta.category,bytes:storedBytes.length,width:16,height:16,sha256:'a'.repeat(64),created_at:'2026-12-26T00:00:00Z'};
    assets=[row,...assets];
    return json(row,201);
   }
  }
  if(p===`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${A}`){
   res.writeHead(200,{'content-type':'image/webp','cache-control':'private, no-store'});
   return res.end(storedBytes||Buffer.alloc(0));
  }
  if(p===`/v1/cms/admin/team-media/teams/${T}/projects/${P}/${A}/archive`&&req.method==='POST'){
   assets=assets.filter(x=>x.id!==A);
   return json({id:A,archived:true});
  }
  if(p.startsWith('/v1/'))return json({error:'not_found'},404);
  const rel=p==='/admin'||p==='/admin/'?'index.html':p.replace(/^\/admin\//,'');
  if(!['index.html'].includes(rel)&&!/^assets\/[a-zA-Z0-9_-]+\.(js|css)$/.test(rel)){res.writeHead(404);res.end();return;}
  const file=path.join(dist,rel);
  res.writeHead(200,{'content-type':rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':'text/html'});
  res.end(await fs.readFile(file));
 }catch(e){res.writeHead(500);res.end();console.error(e);}
});

await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PLOTFLOW_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLOTFLOW_CHROMIUM_EXECUTABLE}:{})});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Fixture page error:',e.message);});
 page.on('dialog',d=>d.accept());

 // Create a tiny valid PNG buffer via canvas in browser context to upload
 await page.goto(base+'/admin');
 await page.getByRole('button',{name:'Team media',exact:true}).click();
 await page.getByRole('heading',{name:'Tower A'}).waitFor();
 await page.getByText('0 / 500').waitFor();

 // Generate a 16x16 PNG in-page and set it on file input
 const pngBase64=await page.evaluate(()=>{
  const c=document.createElement('canvas');c.width=16;c.height=16;
  const ctx=c.getContext('2d');ctx.fillStyle='#57735D';ctx.fillRect(0,0,16,16);
  return c.toDataURL('image/png').split(',')[1];
 });
 await page.locator('input[type="file"]').setInputFiles({name:'tower-plan.png',mimeType:'image/png',buffer:Buffer.from(pngBase64,'base64')});
 await page.getByLabel('Asset name',{exact:true}).fill('Tower A Masterplan');
 await page.getByLabel('Alt text',{exact:true}).fill('Aerial view of Tower A');
 await page.getByLabel('Category',{exact:true}).selectOption('masterplan');
 await page.getByRole('button',{name:'Upload project asset',exact:true}).click();
 await page.getByText('Project asset saved to isolated tenant storage.').waitFor();
 await page.getByText('1 / 500').waitFor();
 await page.getByText('Tower A Masterplan',{exact:true}).waitFor();

 // Archive asset and verify quota resets
 await page.getByRole('button',{name:'Archive',exact:true}).click();
 await page.getByText('Asset archived.').waitFor();
 await page.getByText('0 / 500').waitFor();

 // Bilingual VI toggle & mobile 390px overflow check
 await page.getByRole('button',{name:'VI',exact:true}).click();
 await page.getByRole('heading',{name:'Media dự án'}).waitFor();
 await page.setViewportSize({width:390,height:844});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);

 // Read-only mode hides upload & archive controls
 canWrite=false;
 await page.reload();
 await page.getByRole('button',{name:'Team media',exact:true}).click();
 await page.getByText('Read-only access for this project.').waitFor();
 assert.equal(await page.getByRole('button',{name:'Upload project asset'}).count(),0);

 assert.deepEqual(errors,[]);
 console.log('Team media browser fixture passed: upload, quota, archive, VI/EN, mobile, read-only.');
}finally{await browser.close();server.close();}
