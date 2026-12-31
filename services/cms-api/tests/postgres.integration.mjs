import {test} from 'node:test';import assert from 'node:assert/strict';import {Client} from 'pg';import {PostgresRepository} from '../src/postgres.js';
const url=process.env.CMS_TEST_URL;if(!url)throw Error('CMS_TEST_URL required: use disposable CI database only');
const parsed=new URL(url);if(!['127.0.0.1','localhost'].includes(parsed.hostname)||parsed.pathname!=='/plotflow_cms_staging')throw Error('Integration test refuses non-local DB');
const owner={issuer:'https://fixture.cloudflareaccess.com',subject:'ci-owner'},draft={slug:'revision-test',locale:'vi',title:'Original',body:[{type:'paragraph',text:'Original content'}]};
const repo=new PostgresRepository(url);
async function inspect(fn){const client=new Client({connectionString:url});await client.connect();try{return await fn(client);}finally{await client.end();}}
test('real PostgreSQL: isolation, optimistic concurrency, immutable revisions, publish, restore and F5 read',async()=>{
 assert.equal(await repo.verify(),true);
 const boot=await Promise.allSettled(Array.from({length:6},()=>repo.bootstrap(owner)));assert.equal(boot.filter(x=>x.status==='fulfilled').length,1);assert.equal(boot.filter(x=>x.status==='rejected'&&x.reason.code==='owner_already_configured').length,5);
 assert.deepEqual(await repo.permissions(owner),['owner']);assert.deepEqual(await repo.permissions({...owner,subject:'other'}),[]);
 await assert.rejects(repo.create({...owner,subject:'other'},draft),{code:'cms_forbidden'});
 const first=await repo.create(owner,draft);const id=first.id;assert.equal(first.lock_version,1);assert.equal((await repo.get(id)).title,'Original');
 assert.equal(await repo.publicGet('vi',draft.slug),null);const published=await repo.publish(owner,id,1,true);assert.equal(published.lock_version,2);assert.equal(published.published_revision_id,first.draft_revision_id);
 const edits=await Promise.allSettled(Array.from({length:12},(_,i)=>repo.edit(owner,id,2,{...draft,title:'Concurrent '+i})));assert.equal(edits.filter(x=>x.status==='fulfilled').length,1);assert.equal(edits.filter(x=>x.status==='rejected'&&x.reason.code==='revision_conflict').length,11);
 assert.equal((await repo.publicGet('vi',draft.slug)).title,'Original');assert.equal((await repo.publicList('en')).length,0);const winner=edits.find(x=>x.status==='fulfilled').value,refreshed=await new PostgresRepository(url).get(id);assert.equal(refreshed.lock_version,3);assert.equal(refreshed.title,winner.title);
 await inspect(async c=>{const {rows}=await c.query('SELECT public_payload FROM cms.public_entries WHERE entry_id=$1',[id]);assert.equal(rows[0].public_payload.title,'Original');assert.equal(Object.hasOwn(rows[0].public_payload,'author_id'),false);await assert.rejects(c.query('DELETE FROM cms.revisions WHERE entry_id=$1',[id]),{code:'42501'});await assert.rejects(c.query('UPDATE cms.audit_events SET action=\'edit\''),{code:'42501'});await assert.rejects(c.query('CREATE TABLE cms.forbidden_ddl (id int)'),{code:'42501'});});
 const restored=await repo.restore(owner,id,3,first.draft_revision_id);assert.equal(restored.title,'Original');assert.equal(restored.revision_no,3);assert.notEqual(restored.draft_revision_id,first.draft_revision_id);
 const removed=await repo.publish(owner,id,4,false);assert.equal(removed.published_revision_id,null);assert.equal(await repo.publicGet('vi',draft.slug),null);assert.equal((await repo.revisions(id)).length,3);
 await inspect(async c=>{assert.equal((await c.query('SELECT count(*)::int AS n FROM cms.public_entries WHERE entry_id=$1',[id])).rows[0].n,0);assert.equal((await c.query('SELECT count(*)::int AS n FROM cms.publication_outbox WHERE entry_id=$1',[id])).rows[0].n,2);});
 const bulk=await Promise.all(Array.from({length:16},(_,i)=>repo.create(owner,{...draft,slug:'parallel-'+i})));assert.equal(new Set(bulk.map(r=>r.id)).size,16);
 const engine=new URL(url);engine.pathname='/plotflow_engine_fixture';const denied=new Client({connectionString:engine.href});try{await assert.rejects(denied.connect(),{code:'42501'});}finally{await denied.end().catch(()=>{});}
 const wrongRole=new URL(url);wrongRole.username='postgres';wrongRole.password=process.env.CMS_CI_POSTGRES_PASSWORD||'';await assert.rejects(new PostgresRepository(wrongRole.href).verify(),{code:'database_boundary_rejected'});
});

test('media DB fixture: immutable metadata, reference validation and publication gate',async()=>{
 const a={id:'00000000-0000-0000-0000-000000000031',name:'Fixture',alt:'Fixture alt',collection:'Journal',bytes:64,width:16,height:8,sha256:'a'.repeat(64)};
 await repo.mediaCheckQuota(a.bytes);await repo.mediaCreate(owner,a);
 assert.equal((await repo.mediaList()).some(x=>x.id===a.id),true);
 assert.equal(await repo.mediaGet(a.id,true),null);
 const d={slug:'media-fixture',locale:'vi',title:'Media fixture',body:[{type:'cover',text:a.id+'|Alt'}]};
 await assert.rejects(repo.create(owner,{...d,slug:'bad-media',body:[{type:'image',text:'00000000-0000-0000-0000-000000000099|Missing'}]}),{code:'unknown_media_reference'});
 const e=await repo.create(owner,d);assert.equal(await repo.mediaGet(a.id,true),null);
 await repo.publish(owner,e.id,e.lock_version,true);assert.equal((await repo.mediaGet(a.id,true)).id,a.id);
 await repo.publish(owner,e.id,e.lock_version+1,false);assert.equal(await repo.mediaGet(a.id,true),null);
 await inspect(async c=>{await assert.rejects(c.query('DELETE FROM cms.media_assets WHERE id=$1',[a.id]),{code:'42501'});});
});

test('project registry: protected seeds, CMS-only lifecycle, optimistic lock, immutable audit and no delete',async()=>{
 assert.equal(await repo.projectsReady(),true);const seeds=await repo.projectList();assert.deepEqual(seeds.map(x=>x.slug).sort(),['vinhomes-green-paradise','vinhomes-saigon-park']);assert.ok(seeds.every(x=>x.managed_existing));
 const p={slug:'qa-project',code:'QAP',name:'Synthetic QA',developer:'QA',location:'Staging',description:'No Engine',brand_color:'#57735D'};
 await assert.rejects(repo.projectEdit(owner,seeds[0].id,1,p),{code:'existing_project_protected'});
 await assert.rejects(repo.projectTransition(owner,seeds[0].id,1,'archive'),{code:'existing_project_protected'});
 await assert.rejects(repo.projectCreate({...owner,subject:'unknown'},p),{code:'cms_forbidden'});
 const x=await repo.projectCreate(owner,p);assert.equal(x.lifecycle,'draft');assert.equal(x.engine_project_id,null);
 await assert.rejects(repo.projectCreate(owner,p),{code:'duplicate_slug'});
 await assert.rejects(repo.projectEdit(owner,x.id,1,{...p,slug:'changed'}),{code:'immutable_project_identity'});
 const edited=await repo.projectEdit(owner,x.id,1,{...p,name:'Edited'});assert.equal(edited.lock_version,2);
 await assert.rejects(repo.projectEdit(owner,x.id,1,p),{code:'revision_conflict'});
 const active=await repo.projectTransition(owner,x.id,2,'activate');assert.equal(active.lifecycle,'active');
 const archived=await repo.projectTransition(owner,x.id,3,'archive');assert.equal(archived.lifecycle,'archived');
 await assert.rejects(repo.projectEdit(owner,x.id,4,p),{code:'archived_project'});
 const restored=await repo.projectTransition(owner,x.id,4,'restore');assert.equal(restored.lifecycle,'draft');
 assert.equal((await new PostgresRepository(url).projectGet(x.id)).name,'Edited');
 await inspect(async c=>{assert.equal((await c.query('SELECT count(*)::int AS n FROM cms.project_events WHERE project_id=$1',[x.id])).rows[0].n,5);assert.equal((await c.query("UPDATE cms.projects SET name='forbidden' WHERE id=$1",[seeds[0].id])).rowCount,0);await assert.rejects(c.query('DELETE FROM cms.projects WHERE id=$1',[x.id]),{code:'42501'});await assert.rejects(c.query('UPDATE cms.project_events SET action=\'edit\''),{code:'42501'});});
 assert.deepEqual((await repo.projectList()).filter(x=>x.managed_existing).map(x=>x.name).sort(),seeds.map(x=>x.name).sort());
});

test('landing pages: separate projects, protected seeds, snapshots, media, revisions and archive',async()=>{
 assert.equal(await repo.landingsReady(),true);
 const seeds=(await repo.projectList()).filter(p=>p.managed_existing);
 const base={locale:'vi',title:'Original landing',description:'SEO',sections:[{id:'00000000-0000-4000-8000-000000000072',type:'hero',heading:'Original',text:'Public only',images:['00000000-0000-0000-0000-000000000031']}]};
 await assert.rejects(repo.landingCreate(owner,{...base,projectId:seeds[0].id}),{code:'existing_project_protected'});
 const make=async n=>repo.projectCreate(owner,{slug:'landing-qa-'+n,code:'LAND'+n,name:'Landing QA '+n,developer:'QA',location:'Staging',description:'CMS only',brand_color:'#57735D'});
 const a=await make(1),b=await make(2);
 const d={...base,projectId:a.id},x=await repo.landingCreate(owner,d),y=await repo.landingCreate(owner,{...base,projectId:b.id,title:'Second'});
 assert.equal(await repo.landingPublic(a.slug,'vi'),null);assert.equal(await repo.mediaGet(base.sections[0].images[0],true),null);
 await assert.rejects(repo.landingPublish(owner,x.id,1,true),{code:'project_not_ready'});
 await repo.projectTransition(owner,a.id,1,'activate');await repo.projectTransition(owner,b.id,1,'activate');
 const pub=await repo.landingPublish(owner,x.id,1,true);
 const publishKey=crypto.randomUUID();const pubY=await repo.landingPublish(owner,y.id,1,true,publishKey);
 assert.equal((await repo.landingPublic(a.slug,'vi')).title,'Original landing');assert.equal((await repo.landingPublic(b.slug,'vi')).title,'Second');
 assert.equal((await repo.mediaGet(base.sections[0].images[0],true)).id,base.sections[0].images[0]);
 const ed=await repo.landingEdit(owner,x.id,pub.lock_version,{...d,title:'Draft only'});
 assert.equal((await repo.landingPublic(a.slug,'vi')).title,'Original landing');
 await assert.rejects(repo.landingEdit(owner,x.id,pub.lock_version,d),{code:'revision_conflict'});
 const restored=await repo.landingRestore(owner,x.id,ed.lock_version,1);assert.equal(restored.draft.title,'Original landing');
 await repo.landingPublish(owner,x.id,restored.lock_version,false);assert.equal(await repo.landingPublic(a.slug,'vi'),null);
 await repo.projectTransition(owner,b.id,2,'archive');assert.equal(await repo.landingPublic(b.slug,'vi'),null);assert.equal(await repo.mediaGet(base.sections[0].images[0],true),null);
 const archivedPage=await repo.landingGet(y.id);assert.equal(archivedPage.lock_version,pubY.lock_version+1);assert.equal(archivedPage.published_version,null);
 assert.equal((await repo.landingRevisions(y.id))[0].action,'unpublish');
 await assert.rejects(repo.landingPublish(owner,y.id,1,true,publishKey),{code:'revision_conflict'});
 await repo.projectTransition(owner,b.id,3,'restore');await repo.projectTransition(owner,b.id,4,'activate');assert.equal(await repo.landingPublic(b.slug,'vi'),null);
 await assert.rejects(repo.landingPublish(owner,y.id,1,true,publishKey),{code:'revision_conflict'});
 await assert.rejects(repo.landingEdit(owner,y.id,pubY.lock_version,{...base,projectId:b.id}),{code:'revision_conflict'});
 await twicePublish();
 async function twicePublish(){const key=crypto.randomUUID();const a=await repo.landingPublish(owner,y.id,archivedPage.lock_version,true,key);const b=await repo.landingPublish(owner,y.id,archivedPage.lock_version,true,key);assert.equal(a.lock_version,b.lock_version);}

 assert.equal((await repo.landingRevisions(x.id)).length,5);assert.equal((await repo.landingGet(x.id)).draft.title,'Original landing');
 await inspect(async c=>{await assert.rejects(c.query('DELETE FROM cms.landing_pages WHERE id=$1',[x.id]),{code:'42501'});await assert.rejects(c.query("UPDATE cms.landing_events SET action='edit'"),{code:'42501'});});
});

test('tenant configuration: row policies, scope, versioned drafts, independent project types and revocation',async()=>{
 assert.equal(await repo.configurationReady(),true);
 const a=await repo.configurationCreateTeam(owner,{name:'Fixture Team A'}),b=await repo.configurationCreateTeam(owner,{name:'Fixture Team B'});
 const p=await repo.configurationCreateProject(owner,a.id,{name:'Low rise',code:'QA',kind:'low-rise'});
 const q=await repo.configurationCreateProject(owner,b.id,{name:'High rise',code:'QA',kind:'high-rise'});
 assert.notEqual(p.id,q.id);assert.notEqual(p.draft.topology.kind,q.draft.topology.kind);
 const other=await repo.configurationCreateProject(owner,a.id,{name:'Other project',code:'OTHER',kind:'low-rise'});
 const teamAdmin={...owner,subject:'team-a-admin'},editor={...owner,subject:'team-a-editor'},viewer={...owner,subject:'team-a-viewer'},outsider={...owner,subject:'team-b-admin'};
 const adminUrl=new URL(url);adminUrl.username='postgres';adminUrl.password=process.env.CMS_CI_POSTGRES_PASSWORD||'';
 const admin=new Client({connectionString:adminUrl.href});await admin.connect();
 try{
  const ids={};
  for(const [actor,t,role] of [[teamAdmin,a,'team_admin'],[editor,a,'member'],[viewer,a,'member'],[outsider,b,'team_admin']]){
   const identity=(await admin.query('INSERT INTO cms.identities(issuer,subject) VALUES($1,$2) RETURNING id',[actor.issuer,actor.subject])).rows[0].id;ids[actor.subject]=identity;
   await admin.query('INSERT INTO cms.team_memberships(team_id,identity_id,role,granted_by) SELECT $1,$2,$3,i.id FROM cms.identities i WHERE i.issuer=$4 AND i.subject=$5',[t.id,identity,role,owner.issuer,owner.subject]);
  }
  for(const [actor,role] of [[editor,'project_admin'],[viewer,'viewer']])await admin.query('INSERT INTO cms.team_project_grants(team_id,project_id,identity_id,role,granted_by) SELECT $1,$2,$3,$4,i.id FROM cms.identities i WHERE i.issuer=$5 AND i.subject=$6',[a.id,p.id,ids[actor.subject],role,owner.issuer,owner.subject]);
  assert.deepEqual(await repo.permissions(teamAdmin),[]);assert.equal(await repo.configurationAccess(teamAdmin),true);
  assert.deepEqual((await repo.configurationTeams(teamAdmin)).teams.map(t=>t.id),[a.id]);
  assert.deepEqual((await repo.configurationProjects(editor,a.id)).map(x=>x.id),[p.id]);
  assert.equal((await repo.configurationGet(viewer,a.id,p.id)).can_edit,false);
  await assert.rejects(repo.configurationGet(editor,a.id,other.id),{code:'configuration_not_found'});
  await assert.rejects(repo.configurationGet(outsider,a.id,p.id),{code:'configuration_not_found'});
  await assert.rejects(repo.configurationGet(teamAdmin,a.id,q.id),{code:'configuration_not_found'});
  await assert.rejects(repo.configurationProjects(teamAdmin,b.id),{code:'configuration_not_found'});
  await assert.rejects(repo.configurationCreateProject(editor,a.id,{name:'No',code:'NO',kind:'low-rise'}),{code:'team_admin_required'});
  await assert.rejects(repo.configurationCreateTeam(teamAdmin,{name:'No'}),{code:'owner_required'});
  await assert.rejects(repo.configurationSave(viewer,a.id,p.id,1,p.draft),{code:'project_admin_required'});
  await assert.rejects(repo.configurationSave(editor,b.id,q.id,1,q.draft),{code:'configuration_not_found'});
  await assert.rejects(repo.configurationSave(editor,a.id,p.id,1,q.draft),{code:'immutable_project_kind'});
  const d=structuredClone(p.draft);d.views[0].groupBy=['row'];
  const concurrent=await Promise.allSettled([repo.configurationSave(editor,a.id,p.id,1,d),repo.configurationSave(teamAdmin,a.id,p.id,1,d)]);
  assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(concurrent.filter(x=>x.status==='rejected'&&x.reason.code==='revision_conflict').length,1);
  assert.deepEqual((await new PostgresRepository(url).configurationGet(editor,a.id,p.id)).draft.views[0].groupBy,['row']);
  const restored=await repo.configurationSave(editor,a.id,p.id,2,null,1);
  assert.equal(restored.lock_version,3);assert.deepEqual(restored.draft,p.draft);
  assert.equal((await repo.configurationRevisions(editor,a.id,p.id)).length,3);
  await assert.rejects(repo.configurationRevisions(editor,b.id,q.id),{code:'configuration_not_found'});
  await inspect(async c=>{
   assert.equal((await c.query('SELECT id FROM cms.team_projects')).rowCount,0);
   await c.query('BEGIN');
   await c.query("SELECT set_config('cms.config_actor_id',$1,true),set_config('cms.config_team_id',$2,true)",[ids[editor.subject],a.id]);
   assert.deepEqual((await c.query('SELECT id FROM cms.team_projects')).rows.map(r=>r.id),[p.id]);
   assert.equal((await c.query('SELECT project_id FROM cms.team_config_revisions WHERE team_id=$1',[b.id])).rowCount,0);
   assert.equal((await c.query('UPDATE cms.team_projects SET updated_at=now() WHERE id=$1',[q.id])).rowCount,0);
   await c.query('ROLLBACK');
   assert.equal((await c.query('SELECT id FROM cms.team_projects')).rowCount,0);
   await assert.rejects(c.query('DELETE FROM cms.team_config_revisions'),{code:'42501'});
   await assert.rejects(c.query('SELECT * FROM cms.team_memberships'),{code:'42501'});
  });
  await admin.query('UPDATE cms.team_memberships SET revoked_at=now() WHERE team_id=$1 AND identity_id=$2',[a.id,ids[editor.subject]]);
  assert.equal(await repo.configurationAccess(editor),false);
  await assert.rejects(repo.configurationGet(editor,a.id,p.id),{code:'configuration_not_found'});
  assert.equal((await repo.configurationGet(outsider,b.id,q.id)).lock_version,1);
 }finally{await admin.end();}
});

test('blog admin pages reach beyond 100 and totals describe all records, including empty pages',async()=>{
 for(let start=0;start<105;start+=10)await Promise.all(Array.from({length:Math.min(10,105-start)},(_,i)=>repo.create(owner,{...draft,slug:'page-fixture-'+(start+i)})));
 const publishedFixture=await repo.create(owner,{...draft,slug:'page-published-fixture'});
 await repo.publish(owner,publishedFixture.id,publishedFixture.lock_version,true);
 const all=await inspect(async c=>(await c.query('SELECT count(*)::int AS total,count(published_revision_id)::int AS published FROM cms.entries WHERE draft_revision_id IS NOT NULL')).rows[0]);
 assert.ok(all.total>100);
 const ids=new Set();for(let page=1;page<=Math.ceil(all.total/50);page++){const r=await repo.entryPage(page);assert.equal(r.total,all.total);assert.equal(r.published,all.published);assert.equal(r.page,page);assert.equal(r.pageSize,50);assert.ok(r.entries.length<=50);for(const e of r.entries){assert.ok(!ids.has(e.id));ids.add(e.id);}}
 assert.equal(ids.size,all.total);const empty=await repo.entryPage(Math.ceil(all.total/50)+1);assert.deepEqual(empty.entries,[]);assert.equal(empty.total,all.total);
});

test('configuration creation retry: concurrent same-key writes, mismatched input and tenant scope',async()=>{
 const key=crypto.randomUUID(),data={name:'Retry team'};
 const teams=await Promise.all(Array.from({length:6},()=>repo.configurationCreateTeam(owner,data,key)));
 assert.equal(new Set(teams.map(t=>t.id)).size,1);const t=teams[0];
 await assert.rejects(repo.configurationCreateTeam(owner,{name:'Different'},key),{code:'idempotency_key_conflict'});
 assert.notEqual((await repo.configurationCreateTeam(owner,data,crypto.randomUUID())).id,t.id);
 const pKey=crypto.randomUUID(),input={name:'Retry project',code:'RETRY',kind:'low-rise'};
 const projects=await Promise.all(Array.from({length:6},()=>repo.configurationCreateProject(owner,t.id,input,pKey)));
 assert.equal(new Set(projects.map(p=>p.id)).size,1);const p=projects[0];
 assert.equal((await repo.configurationRevisions(owner,t.id,p.id)).length,1);
 await assert.rejects(repo.configurationCreateProject(owner,t.id,{...input,name:'Changed'},pKey),{code:'idempotency_key_conflict'});
 await assert.rejects(repo.configurationCreateProject(owner,t.id,input,crypto.randomUUID()),{code:'duplicate_slug'});
 const team2=await repo.configurationCreateTeam(owner,{name:'Another team'},crypto.randomUUID());
 assert.notEqual((await repo.configurationCreateProject(owner,team2.id,input,pKey)).id,p.id);
 await assert.rejects(repo.configurationCreateProject({...owner,subject:'team-b-admin'},t.id,input,pKey),{code:'configuration_not_found'});
});

test('project blueprint copy is atomic, isolated and safe to retry after later edits',async()=>{
 const t=await repo.configurationCreateTeam(owner,{name:'Blueprint copy team'},crypto.randomUUID());
 const origin=await repo.configurationCreateProject(owner,t.id,{name:'Source tower',code:'SRC',kind:'high-rise'},crypto.randomUUID());
 const configuration=structuredClone(origin.draft);
 configuration.fields[0].label='Căn hộ';
 const input={name:'Copied tower',code:'COPY',kind:'high-rise',configuration},key=crypto.randomUUID();
 const copies=await Promise.all(Array.from({length:4},()=>repo.configurationCreateProject(owner,t.id,input,key)));
 assert.equal(new Set(copies.map(p=>p.id)).size,1);
 const copy=copies[0];assert.notEqual(copy.id,origin.id);assert.deepEqual(copy.draft,configuration);
 assert.equal((await repo.configurationRevisions(owner,t.id,copy.id)).length,1);
 const changed=structuredClone(configuration);changed.fields[0].label='Edited later';
 await repo.configurationSave(owner,t.id,copy.id,1,changed);
 const replay=await repo.configurationCreateProject(owner,t.id,input,key);
 assert.equal(replay.lock_version,2);assert.deepEqual(replay.draft,changed);
 await assert.rejects(repo.configurationCreateProject(owner,t.id,{...input,configuration:changed},key),{code:'idempotency_key_conflict'});
 assert.deepEqual((await repo.configurationGet(owner,t.id,origin.id)).draft,origin.draft);
 await assert.rejects(repo.configurationCreateProject({...owner,subject:'team-b-admin'},t.id,input,crypto.randomUUID()),{code:'configuration_not_found'});
});

test('legacy creation receipts: concurrent retries return one record, no duplicate revisions or audit, scoped and immutable',async()=>{
 const key=crypto.randomUUID(),d={...draft,slug:'retry-legacy-entry'};
 const entries=await Promise.all(Array.from({length:6},()=>repo.create(owner,d,key)));
 assert.equal(new Set(entries.map(x=>x.id)).size,1);const e=entries[0];assert.equal((await repo.revisions(e.id)).length,1);
 await assert.rejects(repo.create(owner,{...d,title:'Different'},key),{code:'idempotency_key_conflict'});
 await repo.edit(owner,e.id,1,{...d,title:'Later edit'});
 const replay=await repo.create(owner,d,key);assert.equal(replay.id,e.id);assert.equal(replay.lock_version,2);assert.equal(replay.title,'Later edit');
 const p={slug:'retry-legacy-project',code:'RETRYLEG',name:'Retry project',developer:'',location:'',description:'',brand_color:'#57735D'};
 const projects=await Promise.all(Array.from({length:6},()=>repo.projectCreate(owner,p,key)));
 assert.equal(new Set(projects.map(x=>x.id)).size,1);const project=projects[0];
 await assert.rejects(repo.projectCreate(owner,{...p,name:'Different'},key),{code:'idempotency_key_conflict'});
 const l={projectId:project.id,locale:'vi',title:'Retry page',description:'',sections:[{id:crypto.randomUUID(),type:'hero',heading:'Hero',text:'',images:[]}]};
 const pages=await Promise.all(Array.from({length:6},()=>repo.landingCreate(owner,l,key)));
 assert.equal(new Set(pages.map(x=>x.id)).size,1);assert.equal((await repo.landingRevisions(pages[0].id)).length,1);
 await assert.rejects(repo.landingCreate(owner,{...l,title:'Different'},key),{code:'idempotency_key_conflict'});
 await assert.rejects(repo.create({...owner,subject:'unknown'},d,key),{code:'cms_forbidden'});
 await inspect(async c=>{
  assert.equal((await c.query('SELECT count(*)::int AS n FROM cms.create_receipts WHERE request_id=$1',[key])).rows[0].n,3);
  assert.equal((await c.query("SELECT count(*)::int AS n FROM cms.audit_events WHERE entry_id=$1 AND action='create'",[e.id])).rows[0].n,1);
  assert.equal((await c.query("SELECT count(*)::int AS n FROM cms.project_events WHERE project_id=$1 AND action='create'",[project.id])).rows[0].n,1);
  await assert.rejects(c.query('DELETE FROM cms.create_receipts'),{code:'42501'});
 });
 const editor={...owner,subject:'receipt-editor'},adminUrl=new URL(url);adminUrl.username='postgres';adminUrl.password=process.env.CMS_CI_POSTGRES_PASSWORD||'';
 const admin=new Client({connectionString:adminUrl.href});await admin.connect();
 try{
  const identity=(await admin.query('INSERT INTO cms.identities(issuer,subject) VALUES($1,$2) RETURNING id',[editor.issuer,editor.subject])).rows[0].id;
  await admin.query("INSERT INTO cms.grants(identity_id,permission) VALUES($1,'editor')",[identity]);
  const other={...d,slug:'retry-other-actor'},otherRow=await repo.create(editor,other,key);assert.notEqual(otherRow.id,e.id);
  assert.equal((await repo.create(editor,other,key)).id,otherRow.id);
  await admin.query("UPDATE cms.grants SET revoked_at=now() WHERE identity_id=$1",[identity]);
  await assert.rejects(repo.create(editor,other,key),{code:'cms_forbidden'});
 }finally{await admin.end();}
 const rollbackKey=crypto.randomUUID(),failed={...d,slug:'retry-rollback',body:[{type:'image',text:'00000000-0000-4000-8000-000000000099|Missing'}]};
 await assert.rejects(repo.create(owner,failed,rollbackKey),{code:'unknown_media_reference'});
 assert.ok((await repo.create(owner,{...failed,body:d.body},rollbackKey)).id);
});

test('media upload exact retries share metadata and object; changed descriptions remain distinct',async()=>{
 const a={id:crypto.randomUUID(),name:'Retry image',alt:'Fixture',collection:'Journal',bytes:64,width:16,height:8,sha256:'b'.repeat(64)};
 let newWrites=0;const ensure=async existing=>{if(!existing)newWrites++;};
 const results=await Promise.all(Array.from({length:5},()=>repo.mediaUpload(owner,a,ensure)));
 assert.equal(new Set(results.map(x=>x.row.id)).size,1);assert.equal(newWrites,1);
 assert.equal(results.filter(x=>!x.reused).length,1);
 const other=await repo.mediaUpload(owner,{...a,id:crypto.randomUUID(),alt:'Different'},ensure);
 assert.notEqual(other.row.id,a.id);
 await assert.rejects(repo.mediaUpload({...owner,subject:'unknown'},a,ensure),{code:'cms_forbidden'});
});

test('mutation receipts: concurrent retries, all editors, later version, mismatch and RLS',async()=>{
 const key=crypto.randomUUID(),d={...draft,slug:'mutation-retry'};
 const e=await repo.create(owner,d),edit={...d,title:'Edited'};
 const results=await Promise.all(Array.from({length:5},()=>repo.edit(owner,e.id,1,edit,key)));
 assert.ok(results.every(r=>r.lock_version===2));assert.equal((await repo.revisions(e.id)).length,2);
 await assert.rejects(repo.edit(owner,e.id,1,d,key),{code:'idempotency_key_conflict'});
 const twice=async fn=>{const a=await fn(),b=await fn();assert.equal(a.lock_version,b.lock_version);return a;};
 await twice(()=>repo.publish(owner,e.id,2,true,key));
 await assert.rejects(repo.edit(owner,e.id,1,edit,key),{code:'revision_conflict'});
 await twice(()=>repo.restore(owner,e.id,3,e.draft_revision_id,key));
 const removeKey=crypto.randomUUID();await twice(()=>repo.publish(owner,e.id,4,false,removeKey));
 const p={slug:'mutation-project',code:'MUTATION',name:'Mutation',developer:'',location:'',description:'',brand_color:'#57735D'};
 const project=await repo.projectCreate(owner,p);
 await twice(()=>repo.projectEdit(owner,project.id,1,{...p,name:'Changed'},key));
 await twice(()=>repo.projectTransition(owner,project.id,2,'activate',key));
 const l={projectId:project.id,locale:'vi',title:'Retry page',description:'',sections:[{id:crypto.randomUUID(),type:'hero',heading:'Hero',text:'',images:[]}]};
 const page=await repo.landingCreate(owner,l);
 await twice(()=>repo.landingEdit(owner,page.id,1,{...l,title:'Edited'},key));
 await twice(()=>repo.landingPublish(owner,page.id,2,true,key));
 await twice(()=>repo.landingRestore(owner,page.id,3,1,key));
 const t=await repo.configurationCreateTeam(owner,{name:'Mutation team'});
 const cp=await repo.configurationCreateProject(owner,t.id,{name:'Mutation config',code:'MUTCFG',kind:'low-rise'});
 await twice(()=>repo.configurationSave(owner,t.id,cp.id,1,cp.draft,undefined,key));
 const restoreKey=crypto.randomUUID();
 await twice(()=>repo.configurationSave(owner,t.id,cp.id,2,null,1,restoreKey));
 await assert.rejects(repo.edit({...owner,subject:'unknown'},e.id,1,edit,key),{code:'cms_forbidden'});
 await inspect(async c=>{assert.equal((await c.query('SELECT count(*)::int AS n FROM cms.mutation_receipts')).rows[0].n,0);await assert.rejects(c.query('DELETE FROM cms.mutation_receipts'),{code:'42501'});});
});

test('wire-sized blog body exceeding existing JSONB storage budget rolls back with 413',async()=>{
 const body=Array.from({length:100},()=>({type:'paragraph',text:'x'.repeat(290)}));
 const entry={...draft,slug:'jsonb-budget',body};
 // Grow one block only, keeping each below its normal length cap.
 while(Buffer.byteLength(JSON.stringify(entry))<32760)body[0].text+='x';
 assert.ok(Buffer.byteLength(JSON.stringify(entry))<=32768);
 await assert.rejects(repo.create(owner,entry),{code:'body_too_large'});
 assert.equal((await inspect(c=>c.query('SELECT count(*)::int AS n FROM cms.entries WHERE slug=$1',[entry.slug]))).rows[0].n,0);
});

test('onboarding: one-time email-bound invitations, scoped admin, no legacy grants, revocation and audit',async()=>{
 const {tokenHash}=await import('../src/team-access.js');
 assert.equal(await repo.teamAccessReady(),true);
 const a=await repo.configurationCreateTeam(owner,{name:'Access fixture A'}),b=await repo.configurationCreateTeam(owner,{name:'Access fixture B'});
 const p=await repo.configurationCreateProject(owner,a.id,{name:'Access project A',code:'A',kind:'high-rise'});
 const q=await repo.configurationCreateProject(owner,a.id,{name:'Access project B',code:'B',kind:'low-rise'});
 const outside=await repo.configurationCreateProject(owner,b.id,{name:'Other tenant',code:'A',kind:'low-rise'});
 const guest={issuer:owner.issuer,subject:'invited-member'},admin={issuer:owner.issuer,subject:'invited-admin'},stranger={issuer:owner.issuer,subject:'wrong-subject'},email='guest@example.invalid',adminEmail='admin@example.invalid';
 const code=async()=>tokenHash(Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join(''));
 const list=(actor=owner,team=a.id,member=null)=>repo.teamAccessList(actor,team,member);
 const mutate=async(actor,op,payload,team=a.id)=>repo.teamAccessMutate(actor,team,(await list(actor,team)).version,op,payload);
 const hash=await code(),inv={email,hash,teamRole:'member',projectId:p.id,projectRole:'viewer'};
 const before=await list();assert.equal(before.version,1);
 const invited=await mutate(owner,'invite',inv);assert.equal(invited.version,2);
 assert.equal((await repo.teamAccessMutate(owner,a.id,1,'invite',inv)).id,invited.id);
 assert.equal((await list()).invitations[0].email,email);assert.equal(Object.hasOwn((await list()).invitations[0],'token_hash'),false);
 await assert.rejects(repo.teamAccessMutate(owner,a.id,1,'invite',{...inv,hash:await code(),email:'other@example.invalid'}),{code:'access_conflict'});
 await assert.rejects(repo.teamAccessAccept(guest,'wrong@example.invalid',hash),{code:'invitation_not_found'});
 await assert.rejects(repo.teamAccessList(guest,a.id),{code:'access_not_found'});
 assert.equal(await repo.configurationAccess(guest),false);
 const outcomes=await Promise.allSettled([repo.teamAccessAccept(guest,email,hash),repo.teamAccessAccept(guest,email,hash)]);
 assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,2);
 await assert.rejects(repo.teamAccessAccept(stranger,email,hash),{code:'invitation_not_found'});
 const memberList=await list(),member=memberList.members.find(m=>m.email===email);
 assert.ok(member);assert.equal(member.role,'member');assert.deepEqual(await repo.permissions(guest),[]);
 assert.deepEqual((await repo.configurationTeams(guest)).teams.map(x=>x.id),[a.id]);
 assert.deepEqual((await repo.configurationProjects(guest,a.id)).map(x=>x.id),[p.id]);
 assert.equal((await repo.configurationGet(guest,a.id,p.id)).can_edit,false);
 await assert.rejects(repo.configurationGet(guest,a.id,q.id),{code:'configuration_not_found'});
 await assert.rejects(repo.configurationGet(guest,b.id,outside.id),{code:'configuration_not_found'});
 await assert.rejects(repo.teamAccessList(guest,a.id),{code:'access_not_found'});
 await assert.rejects(repo.teamAccessMutate(guest,a.id,(await list()).version,'revoke_member',{memberId:member.id}),{code:'access_not_found'});
 await assert.rejects(mutate(owner,'set_project_role',{memberId:member.id,projectId:outside.id,role:'project_admin'}),{code:'access_not_found'});
 await mutate(owner,'set_project_role',{memberId:member.id,projectId:p.id,role:'project_admin'});
 assert.equal((await repo.configurationGet(guest,a.id,p.id)).can_edit,true);
 await mutate(owner,'set_project_role',{memberId:member.id,projectId:q.id,role:'designer'});
 assert.equal((await repo.configurationGet(guest,a.id,q.id)).can_edit,false);
 assert.equal((await list(owner,a.id,member.id)).grants.length,2);
 await mutate(owner,'revoke_project_role',{memberId:member.id,projectId:q.id});
 await assert.rejects(repo.configurationGet(guest,a.id,q.id),{code:'configuration_not_found'});
 const ah=await code();await mutate(owner,'invite',{email:adminEmail,hash:ah,teamRole:'team_admin',projectId:null,projectRole:null});
 await repo.teamAccessAccept(admin,adminEmail,ah);
 const adminRow=(await list()).members.find(m=>m.email===adminEmail);
 assert.equal((await repo.configurationGet(admin,a.id,q.id)).can_edit,true);
 await assert.rejects(repo.teamAccessList(admin,b.id),{code:'access_not_found'});
 await assert.rejects(mutate(admin,'invite',{email:'bad@example.invalid',hash:await code(),teamRole:'team_admin',projectId:null,projectRole:null}),{code:'owner_required'});
 await assert.rejects(mutate(admin,'change_team_role',{memberId:member.id,role:'team_admin'}),{code:'owner_required'});
 await assert.rejects(mutate(admin,'revoke_member',{memberId:adminRow.id}),{code:'self_access_change'});
 const abandoned=await code();await mutate(admin,'invite',{email:'abandoned@example.invalid',hash:abandoned,teamRole:'member',projectId:p.id,projectRole:'viewer'});
 await mutate(owner,'revoke_member',{memberId:adminRow.id});
 await assert.rejects(repo.teamAccessAccept(stranger,'abandoned@example.invalid',abandoned),{code:'invitation_not_found'});
 await mutate(owner,'revoke_member',{memberId:member.id});
 assert.equal(await repo.configurationAccess(guest),false);await assert.rejects(repo.configurationGet(guest,a.id,p.id),{code:'configuration_not_found'});
 await assert.rejects(repo.teamAccessAccept(guest,email,hash),{code:'invitation_not_found'});
 const rejoin=await code();await mutate(owner,'invite',{email,hash:rejoin,teamRole:'member',projectId:q.id,projectRole:'viewer'});
 await repo.teamAccessAccept(guest,email,rejoin);
 await assert.rejects(repo.configurationGet(guest,a.id,p.id),{code:'configuration_not_found'});
 assert.equal((await repo.configurationGet(guest,a.id,q.id)).can_edit,false);
 const cancel=await code(),cancelled=await mutate(owner,'invite',{email:'cancel@example.invalid',hash:cancel,teamRole:'member',projectId:p.id,projectRole:'viewer'});
 await mutate(owner,'cancel_invite',{invitationId:cancelled.id});
 await assert.rejects(repo.teamAccessAccept(stranger,'cancel@example.invalid',cancel),{code:'invitation_not_found'});
 const expired=await code(),expiredInvite=await mutate(owner,'invite',{email:'expired@example.invalid',hash:expired,teamRole:'member',projectId:p.id,projectRole:'viewer'});
 const fixtureAdminUrl=new URL(url);fixtureAdminUrl.username='postgres';fixtureAdminUrl.password=process.env.CMS_CI_POSTGRES_PASSWORD||'';
 const fixtureAdmin=new Client({connectionString:fixtureAdminUrl.href});await fixtureAdmin.connect();
 try{await fixtureAdmin.query("UPDATE cms.team_invitations SET expires_at=now()-interval '1 second' WHERE id=$1",[expiredInvite.id]);}finally{await fixtureAdmin.end();}
 await assert.rejects(repo.teamAccessAccept(stranger,'expired@example.invalid',expired),{code:'invitation_not_found'});
 assert.ok(!(await list()).invitations.some(i=>i.id===expiredInvite.id));
 const events=(await list()).audit;
 assert.ok(events.some(e=>e.action==='accept'));assert.ok(events.some(e=>e.action==='revoke_member'));assert.ok(events.some(e=>e.action==='cancel_invite'));
 assert.equal(events.filter(e=>e.action==='accept'&&e.member_id===member.id).length,2);
 await inspect(async c=>{
  await assert.rejects(c.query('SELECT * FROM cms.team_invitations'),{code:'42501'});
  await assert.rejects(c.query('SELECT * FROM cms.team_access_events'),{code:'42501'});
  await assert.rejects(c.query("UPDATE cms.team_memberships SET role='team_admin'"),{code:'42501'});
  await assert.rejects(c.query('DELETE FROM cms.team_access_events'),{code:'42501'});
 });
});

test('tenant media: isolated keys, role matrix, idempotent retry, archive quota release and RLS',async()=>{
 const {teamMediaKey}=await import('../src/team-media.js');
 const {tokenHash}=await import('../src/team-access.js');
 assert.equal(await repo.teamMediaReady(),true);
 const teamA=await repo.configurationCreateTeam(owner,{name:'Media tenant A'});
 const teamB=await repo.configurationCreateTeam(owner,{name:'Media tenant B'});
 const projA=await repo.configurationCreateProject(owner,teamA.id,{name:'Media project A',code:'MA',kind:'high-rise'});
 const projB=await repo.configurationCreateProject(owner,teamB.id,{name:'Media project B',code:'MB',kind:'low-rise'});
 const viewer={issuer:owner.issuer,subject:'media-viewer'},projAdmin={issuer:owner.issuer,subject:'media-proj-admin'},teamBAdmin={issuer:owner.issuer,subject:'media-team-b-admin'};
 const invite=async(team,email,teamRole,projectId,projectRole)=>{
  const raw=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  const hash=await tokenHash(raw);
  const v=(await repo.teamAccessList(owner,team)).version;
  await repo.teamAccessMutate(owner,team,v,'invite',{email,hash,teamRole,projectId,projectRole});
  return hash;
 };
 await repo.teamAccessAccept(viewer,'mv@example.invalid',await invite(teamA.id,'mv@example.invalid','member',projA.id,'viewer'));
 await repo.teamAccessAccept(projAdmin,'mpa@example.invalid',await invite(teamA.id,'mpa@example.invalid','member',projA.id,'project_admin'));
 await repo.teamAccessAccept(teamBAdmin,'mtb@example.invalid',await invite(teamB.id,'mtb@example.invalid','team_admin',null,null));

 const id1=crypto.randomUUID();
 const asset1={id:id1,name:'Masterplan v1',alt:'Masterplan overview',category:'masterplan',bytes:1024,width:16,height:16,sha256:'a'.repeat(64),storageKey:teamMediaKey(teamA.id,projA.id,id1)};
 let writes=0;const ensure=async reused=>{if(!reused)writes++;};

 // Project admin can upload; concurrent identical retries write once and reuse
 const ups=await Promise.all(Array.from({length:4},()=>repo.teamMediaUpload(projAdmin,teamA.id,projA.id,asset1,ensure)));
 assert.equal(writes,1);
 assert.equal(ups.filter(x=>!x.reused).length,1);
 assert.equal(new Set(ups.map(x=>x.row.id)).size,1);

 // Viewer can list and get, but cannot upload or archive
 const vList=await repo.teamMediaList(viewer,teamA.id,projA.id);
 assert.equal(vList.can_write,false);
 assert.equal(vList.assets.length,1);
 assert.equal(vList.quota.team_assets,1);
 assert.equal(vList.quota.team_bytes,1024);
 assert.equal((await repo.teamMediaGet(viewer,teamA.id,projA.id,id1)).storage_key,asset1.storageKey);
 const id2=crypto.randomUUID();
 await assert.rejects(repo.teamMediaUpload(viewer,teamA.id,projA.id,{...asset1,id:id2,storageKey:teamMediaKey(teamA.id,projA.id,id2)},ensure),{code:'team_media_forbidden'});
 await assert.rejects(repo.teamMediaArchive(viewer,teamA.id,projA.id,id1),{code:'team_media_forbidden'});

 // Cross-tenant isolation: Team B admin cannot list, get, upload, or archive Team A media
 await assert.rejects(repo.teamMediaList(teamBAdmin,teamA.id,projA.id),{code:'team_media_not_found'});
 await assert.rejects(repo.teamMediaGet(teamBAdmin,teamA.id,projA.id,id1),{code:'team_media_not_found'});
 await assert.rejects(repo.teamMediaUpload(teamBAdmin,teamA.id,projA.id,{...asset1,id:id2,storageKey:teamMediaKey(teamA.id,projA.id,id2)},ensure),{code:'team_media_not_found'});
 await assert.rejects(repo.teamMediaArchive(teamBAdmin,teamA.id,projA.id,id1),{code:'team_media_not_found'});
 // Team B admin CAN access their own project
 assert.equal((await repo.teamMediaList(teamBAdmin,teamB.id,projB.id)).can_write,true);

 // Archive hides asset and releases quota; re-upload restores it cleanly
 await repo.teamMediaArchive(projAdmin,teamA.id,projA.id,id1);
 const afterArch=await repo.teamMediaList(projAdmin,teamA.id,projA.id);
 assert.equal(afterArch.assets.length,0);
 assert.equal(afterArch.quota.team_assets,0);
 assert.equal(afterArch.quota.team_bytes,0);
 await assert.rejects(repo.teamMediaGet(projAdmin,teamA.id,projA.id,id1),{code:'media_not_found'});
 const restored=await repo.teamMediaUpload(projAdmin,teamA.id,projA.id,asset1,ensure);
 assert.equal(restored.reused,false);
 assert.equal((await repo.teamMediaList(projAdmin,teamA.id,projA.id)).assets.length,1);

 // Direct table access denied by RLS/privileges
 await inspect(async c=>{
  await assert.rejects(c.query('SELECT * FROM cms.team_media_assets'),{code:'42501'});
  await assert.rejects(c.query('DELETE FROM cms.team_media_assets'),{code:'42501'});
 });
});



test('high-rise inventory snapshots: exact scope, repeat safety, concurrent writes, config revision and rollback isolation',async()=>{
 const t=await repo.configurationCreateTeam(owner,{name:'Inventory snapshot fixture'},crypto.randomUUID());
 const p=await repo.configurationCreateProject(owner,t.id,{name:'Tower snapshot',code:'TOWERSNAP',kind:'high-rise'},crypto.randomUUID());
 const i='common',csv='unit_code,building,floor,net_area\n01,A,10,55.5\n01,A,11,60';
 const input={configurationVersion:1,expectedVersion:0,csv};
 assert.equal((await repo.inventoryGet(owner,t.id,p.id,i)).version,0);
 const first=await repo.inventorySave(owner,t.id,p.id,i,input);assert.equal(first.version,1);assert.equal(first.rowCount,2);
 assert.deepEqual(await repo.inventorySave(owner,t.id,p.id,i,input),first);
 await assert.rejects(repo.inventorySave(owner,t.id,p.id,i,{...input,csv:csv+'\n02,A,11,78'}),{code:'revision_conflict'});
 await assert.rejects(repo.inventorySave(owner,t.id,p.id,i,{...input,expectedVersion:1,csv:'unit_code,building,floor,private_column\n01,A,10,unmapped'}),{code:'invalid_inventory_csv'});
 const concurrent=await Promise.allSettled([repo.inventorySave(owner,t.id,p.id,i,{...input,expectedVersion:1,csv:csv+'\n02,A,11,78'}),repo.inventorySave(owner,t.id,p.id,i,{...input,expectedVersion:1,csv:csv+'\n03,A,11,80'})]);
 assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
 assert.equal(concurrent.filter(x=>x.status==='rejected'&&x.reason.code==='revision_conflict').length,1);
 assert.equal((await repo.inventoryGet(owner,t.id,p.id,i)).version,2);
 await assert.rejects(repo.inventoryGet({...owner,subject:'team-b-admin'},t.id,p.id,i),{code:'configuration_not_found'});
 const {teamMediaKey}=await import('../src/team-media.js');
 const assetId=crypto.randomUUID();
 const asset={id:assetId,name:'Tower floorplan',alt:'Floorplan',category:'floorplan',bytes:1024,width:16,height:16,sha256:'c'.repeat(64),storageKey:teamMediaKey(t.id,p.id,assetId)};
 await repo.teamMediaUpload(owner,t.id,p.id,asset,async()=>{});
 const scope=['A','10'],pin={id:JSON.stringify(['a','10','01']),x:20,y:50};
 const plan={scope,configurationVersion:1,inventoryVersion:2,expectedVersion:0,assetId,pins:[pin]};
 assert.equal((await repo.planGet(owner,t.id,p.id,i,scope)).version,0);
 assert.equal((await repo.planSave(owner,t.id,p.id,i,plan)).version,1);
 assert.deepEqual((await repo.planGet(owner,t.id,p.id,i,scope)).pins,[pin]);
 assert.equal((await repo.planGet(owner,t.id,p.id,i,['A','11'])).version,0);
 assert.equal((await repo.planSave(owner,t.id,p.id,i,plan)).version,1);
 await assert.rejects(repo.planSave(owner,t.id,p.id,i,{...plan,pins:[{...pin,x:25}]}),{code:'revision_conflict'});
 await assert.rejects(repo.planSave(owner,t.id,p.id,i,{...plan,expectedVersion:1,pins:[{...pin,id:JSON.stringify(['a','11','01'])}]}),{code:'invalid_plan'});
 await assert.rejects(repo.planSave(owner,t.id,p.id,i,{...plan,expectedVersion:1,assetId:crypto.randomUUID()}),{code:'invalid_plan_asset'});
 await assert.rejects(repo.planGet({...owner,subject:'team-b-admin'},t.id,p.id,i,scope),{code:'configuration_not_found'});
 const attempts=await Promise.allSettled([repo.planSave(owner,t.id,p.id,i,{...plan,expectedVersion:1,pins:[{...pin,x:21}]}),repo.planSave(owner,t.id,p.id,i,{...plan,expectedVersion:1,pins:[{...pin,x:22}]})]);
 assert.equal(attempts.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(attempts.filter(r=>r.status==='rejected'&&r.reason.code==='revision_conflict').length,1);
 const change=structuredClone(p.draft);change.fields[0].label='Unit number';
 await repo.configurationSave(owner,t.id,p.id,1,change);
 await assert.rejects(repo.planGet(owner,t.id,p.id,i,scope),{code:'saved_inventory_required'});
 const stale=await repo.inventoryGet(owner,t.id,p.id,i);assert.equal(stale.configurationVersion,2);assert.equal(stale.storedConfigurationVersion,1);
 await assert.rejects(repo.inventorySave(owner,t.id,p.id,i,{...input,expectedVersion:2}),{code:'configuration_changed'});
 assert.equal((await repo.inventorySave(owner,t.id,p.id,i,{...input,configurationVersion:2,expectedVersion:2})).version,3);
});
