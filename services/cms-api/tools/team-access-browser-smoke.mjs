// Synthetic browser fixture only; the separate PostgreSQL test verifies actual policies.
import {createServer} from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href);
const dist=path.resolve(import.meta.dirname,'../dist');
const T='00000000-0000-0000-0000-000000000081',P='00000000-0000-0000-0000-000000000082',A='00000000-0000-0000-0000-000000000083',M='00000000-0000-0000-0000-000000000084',I='00000000-0000-0000-0000-000000000085';
let mode='owner',version=1,code,first=true,pending=[],grant=[],members=[{id:A,email:null,role:'team_admin'},{id:M,email:'fixture-member@example.invalid',role:'member'}],events=[];
const server=createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost'),p=u.pathname;
  const json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(data));};
  const body=async()=>{let raw='';for await(const c of req)raw+=c;return JSON.parse(raw);};
  if(p==='/v1/cms/admin/me')return json({environment:'staging',permissions:mode==='owner'?['owner']:[],teamAccessEnabled:true,configurationEnabled:mode!=='join'});
  if(p==='/v1/cms/admin/entries')return json({entries:[],page:1,total:0,published:0,pageSize:50});
  if(p==='/v1/cms/admin/configuration/teams')return json({teams:[{id:T,name:'Tenant fixture',can_create_project:mode==='owner'}],can_create_team:mode==='owner'});
  if(p==='/v1/cms/admin/team-access/accept'){
   const d=await body();assert.deepEqual(d,{token:code});mode='member';return json({accepted:true,team_id:T});
  }
  if(p==='/v1/cms/admin/team-access/teams/'+T){
   if(mode!=='owner')return json({error:'access_not_found'},404);
   if(req.method==='GET')return json({team_id:T,version,actor_id:A,can_manage_admins:true,members,invitations:pending,projects:[{id:P,name:'High-rise fixture',code:'HIGH'}],grants:u.searchParams.get('member')===M?grant:[],audit:events});
   const d=await body();
   if(d.action==='invite'){
    assert.equal(d.email,'guest@example.invalid');assert.equal(d.projectId,P);assert.equal(d.projectRole,'viewer');assert.match(d.token,/^[a-f0-9]{64}$/);
    if(first){first=false;code=d.token;version++;pending=[{id:I,email:d.email,team_role:d.teamRole,project_id:P,project_role:'viewer',expires_at:'2027-01-01T00:00:00Z'}];return json({error:'cms_unavailable'},503);}
    assert.equal(d.token,code);return json({id:I,version,expires_at:'2027-01-01T00:00:00Z'});
   }
   assert.equal(req.headers['if-match'],'"'+version+'"');version++;
   if(d.action==='set_project_role'){assert.equal(d.memberId,M);assert.equal(d.projectId,P);grant=[{project_id:P,role:d.role}];}
   if(d.action==='revoke_project_role')grant=[];
   if(d.action==='revoke_member')members=members.filter(x=>x.id!==M);
   if(d.action==='cancel_invite')pending=[];
   events.unshift({id:'event-'+version,actor_id:A,member_id:M,project_id:P,action:d.action,created_at:new Date().toISOString()});
   return json({version});
  }
  if(p.startsWith('/v1/'))return json({error:'not_found'},404);
  const rel=p==='/admin'||p==='/admin/'?'index.html':p.replace(/^\/admin\//,'');
  if(!['index.html'].includes(rel)&&!/^assets\/[a-zA-Z0-9_-]+\.(js|css)$/.test(rel)){res.writeHead(404);res.end();return;}
  const file=path.join(dist,rel);res.writeHead(200,{'content-type':rel.endsWith('.js')?'text/javascript':rel.endsWith('.css')?'text/css':'text/html'});res.end(await fs.readFile(file));
 }catch(e){res.writeHead(500);res.end();console.error(e);}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.PLOTFLOW_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLOTFLOW_CHROMIUM_EXECUTABLE}:{})});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('Fixture page error:',e.message);});page.on('dialog',d=>d.accept());
 await page.goto(base+'/admin');await page.getByRole('button',{name:'Teams & access',exact:true}).click();
 await page.getByRole('heading',{name:'Manage team'}).waitFor();await page.getByRole('combobox',{name:'Team',exact:true}).selectOption(T);await page.getByRole('button',{name:'Invitations',exact:true}).click();
 await page.getByLabel('Email',{exact:true}).fill('guest@example.invalid');await page.getByLabel('Project',{exact:true}).selectOption(P);
 await page.getByRole('button',{name:'Create invitation (72h)',exact:true}).click();await page.getByRole('alert').filter({hasText:'Unable to confirm the request.'}).waitFor();
 await page.getByRole('button',{name:'Create invitation (72h)',exact:true}).click();await page.getByText('Invitation created. Share the code privately with the recipient.',{exact:true}).waitFor();
 assert.equal(await page.getByLabel('Share privately; not displayed again after leaving.').inputValue(),code);
 await page.getByRole('button',{name:'Members',exact:true}).click();await page.getByLabel('Select member').selectOption(M);
 await page.getByLabel('Project',{exact:true}).selectOption(P);await page.getByLabel('Project role',{exact:true}).selectOption('project_admin');await page.getByRole('button',{name:'Set project access'}).click();
 await page.getByText('Project access updated.',{exact:true}).waitFor();await page.locator('.access-row').getByText('Project administrator',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Remove',exact:true}).click();await page.getByText('No project grants.').waitFor();
 await page.getByRole('button',{name:'Revoke membership'}).click();await page.getByText('Access updated.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Activity',exact:true}).click();await page.getByText('Membership revoked',{exact:true}).waitFor();
 await page.getByRole('button',{name:'VI',exact:true}).click();await page.getByRole('heading',{name:'Team & phân quyền'}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 mode='join';await page.reload();await page.getByRole('heading',{name:'Teams & access'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Content records'}).count(),0);assert.equal(await page.getByRole('button',{name:'Project configuration'}).count(),0);
 await page.getByLabel('Invitation code').fill(code);await page.getByRole('button',{name:'Accept invitation'}).click();
 await page.getByRole('button',{name:'Project configuration'}).waitFor();assert.equal(await page.getByRole('button',{name:'Content records'}).count(),0);
 assert.deepEqual(errors,[]);console.log('Team access browser fixture passed: issue/retry, grant/revoke, audit, join, no editorial access, mobile.');
}finally{await browser.close();server.close();}
