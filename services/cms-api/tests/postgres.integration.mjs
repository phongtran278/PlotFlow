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
