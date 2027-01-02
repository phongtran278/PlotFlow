import {Client} from 'pg';
import {withMutationReceipt} from './mutation-receipt.js';
import {withCreateReceipt} from './create-receipt.js';
import {configMethods} from './configuration-repository.js';
import {teamAccessMethods} from './team-access-repository.js';
import {teamMediaMethods} from './team-media-repository.js';
import {CmsError} from './api.js';
import {nextLifecycle} from './projects.js';
import {landingMediaIds,landingPayload} from './landing.js';
import {mediaIds} from './blog-content.js';
async function verifyMedia(c,body){const ids=mediaIds(body);if(!ids.length)return;const {rows}=await c.query('SELECT id FROM cms.media_assets WHERE id=ANY($1::uuid[])',[ids]);if(rows.length!==ids.length)fail(422,'unknown_media_reference');}
const MEDIA_FIELDS='id,name,alt,collection,bytes,width,height,sha256,created_at';
async function mediaQuota(c,bytes){const {rows}=await c.query('SELECT count(*)::int AS n,COALESCE(sum(bytes),0)::int AS total FROM cms.media_assets');if(rows[0].n>=100||rows[0].total+bytes>200*1024*1024)fail(409,'media_quota_reached');}
const fail=(status,code)=>{throw new CmsError(status,code);};
const VIEW=`SELECT e.id,e.slug,e.locale,e.lock_version,e.published_revision_id,e.updated_at,
 r.id AS draft_revision_id,r.title,r.body,r.revision_no
 FROM cms.entries e JOIN cms.revisions r ON r.id=e.draft_revision_id AND r.entry_id=e.id`;
const requireEntry=async(client,id)=>{const {rows}=await client.query(VIEW+' WHERE e.id=$1',[id]);if(!rows[0])fail(404,'entry_not_found');return rows[0];};
const log=(client,actor,action,id=null)=>client.query('INSERT INTO cms.audit_events(actor_id,action,entry_id) VALUES($1,$2,$3)',[actor,action,id]);
async function rights(client,actor,permissions){
 const {rows}=await client.query(`SELECT i.id,g.permission FROM cms.identities i JOIN cms.grants g ON g.identity_id=i.id
   WHERE i.issuer=$1 AND i.subject=$2 AND g.scope='site' AND g.revoked_at IS NULL`,[actor.issuer,actor.subject]);
 if(permissions&&!rows.some(x=>permissions.includes(x.permission)))fail(403,'cms_forbidden');
 return rows;
}
async function newRevision(client,id,actor,title,body){
 await verifyMedia(client,body);
 const encoded=JSON.stringify(body);
 // PostgreSQL JSONB adds separators to its text representation. The wire
 // request can fit 32 KiB while the stored body exceeds its existing limit.
 if((await client.query('SELECT octet_length($1::jsonb::text) AS bytes',[encoded])).rows[0].bytes>32768)fail(413,'body_too_large');
 const {rows}=await client.query(`INSERT INTO cms.revisions(entry_id,revision_no,title,body,author_id)
 SELECT $1,COALESCE(MAX(revision_no),0)+1,$2,$3::jsonb,$4 FROM cms.revisions WHERE entry_id=$1 RETURNING id`,[id,title,encoded,actor]);
 return rows[0].id;
}
async function lockEntry(client,id,expected){const {rows}=await client.query('SELECT * FROM cms.entries WHERE id=$1 FOR UPDATE',[id]);if(!rows[0])fail(404,'entry_not_found');if(rows[0].lock_version!==expected)fail(412,'revision_conflict');return rows[0];}
async function saveDraft(client,row,actor,title,body,action){const rev=await newRevision(client,row.id,actor,title,body);await client.query('UPDATE cms.entries SET draft_revision_id=$2,lock_version=lock_version+1,updated_at=now() WHERE id=$1',[row.id,rev]);await log(client,actor,action,row.id);return requireEntry(client,row.id);}
const PROJECT_FIELDS='id,slug,code,name,developer,location,description,brand_color,lifecycle,engine_project_id,managed_existing,lock_version,updated_at';
async function projectRow(c,id,lock=false){const {rows}=await c.query('SELECT '+PROJECT_FIELDS+' FROM cms.projects WHERE id=$1'+(lock?' FOR UPDATE':''),[id]);if(!rows[0])fail(404,'project_not_found');return rows[0];}
async function projectLock(c,id,version){const observed=await projectRow(c,id);if(observed.managed_existing)fail(403,'existing_project_protected');const row=await projectRow(c,id,true);if(row.lock_version!==version)fail(412,'revision_conflict');return row;}
async function projectLog(c,actor,action,row){await c.query('INSERT INTO cms.project_events(project_id,actor_id,action,version,snapshot) VALUES($1,$2,$3,$4,$5::jsonb)',[row.id,actor,action,row.lock_version,JSON.stringify(row)]);}
async function landingReady(c){const r=await c.query("SELECT to_regclass('cms.landing_schema_version') IS NOT NULL AS ready");return r.rows[0].ready&&(await c.query('SELECT version FROM cms.landing_schema_version')).rows[0]?.version===1;}
const LANDING_VIEW='SELECT l.id,l.project_id,l.locale,l.draft,l.lock_version,l.updated_at,p.slug,p.name AS project_name,p.lifecycle,p.brand_color,s.published_version FROM cms.landing_pages l JOIN cms.projects p ON p.id=l.project_id LEFT JOIN cms.public_landings s ON s.page_id=l.id';
async function landingRow(c,id){const r=await c.query(LANDING_VIEW+' WHERE l.id=$1',[id]);if(!r.rows[0])fail(404,'landing_not_found');return r.rows[0];}
async function landingProject(c,id){const observed=await projectRow(c,id);if(observed.managed_existing)fail(403,'existing_project_protected');const p=await projectRow(c,id,true);if(p.lifecycle==='archived')fail(409,'archived_project');return p;}
async function landingLocked(c,id,version){const observed=await landingRow(c,id);const p=await landingProject(c,observed.project_id);const r=await c.query('SELECT id,project_id,locale,draft,lock_version FROM cms.landing_pages WHERE id=$1 FOR UPDATE',[id]);const l=r.rows[0];if(!l)fail(404,'landing_not_found');if(l.lock_version!==version)fail(412,'revision_conflict');return {l,p};}
async function verifyLandingMedia(c,draft){const ids=landingMediaIds(draft);if(ids.length&&(await c.query('SELECT id FROM cms.media_assets WHERE id=ANY($1::uuid[])',[ids])).rows.length!==ids.length)fail(422,'unknown_media_reference');}
async function landingLog(c,actor,action,id,version,draft){await c.query('INSERT INTO cms.landing_events(page_id,version,actor_id,action,snapshot) VALUES($1,$2,$3,$4,$5::jsonb)',[id,version,actor,action,JSON.stringify(draft)]);}
async function touchLanding(c,id,draft){return (await c.query('UPDATE cms.landing_pages SET draft=$2::jsonb,lock_version=lock_version+1,updated_at=now() WHERE id=$1 RETURNING lock_version',[id,JSON.stringify(draft)])).rows[0].lock_version;}
export class PostgresRepository {
 constructor(connectionString,cmsEnv='staging'){if(!connectionString)fail(503,'database_not_configured');this.connectionString=connectionString;this.cmsEnv=cmsEnv==='production'?'production':'staging';}
 async withClient(fn,transaction=false){
  const client=new Client({connectionString:this.connectionString,connectionTimeoutMillis:5000,query_timeout:8000,statement_timeout:8000});
  try {await client.connect();
   const {rows}=await client.query(`SELECT current_database() AS db,current_user AS role,to_regnamespace('plotflow') IS NULL AS no_engine,
   to_regclass('cms.schema_version') IS NOT NULL AS has_cms`);
   const expectedDb=this.cmsEnv==='production'?'plotflow_cms_production':'plotflow_cms_staging';
   const expectedRole=this.cmsEnv==='production'?'plotflow_cms_production_app':'plotflow_cms_staging_app';
   const info=rows[0];if(info.db!==expectedDb||info.role!==expectedRole||!info.no_engine||!info.has_cms)fail(503,'database_boundary_rejected');
   const schema=await client.query('SELECT version FROM cms.schema_version');if(schema.rows.length!==1||schema.rows[0].version!==1)fail(503,'schema_version_rejected');
   if(transaction)await client.query('BEGIN');
   try{const result=await fn(client);if(transaction)await client.query('COMMIT');return result;}
   catch(error){if(transaction)await client.query('ROLLBACK').catch(()=>{});throw error;}
  }catch(error){if(error?.code==='23505')fail(409,'duplicate_slug');throw error;}
  finally{await client.end().catch(()=>{});}
 }
 verify(){return this.withClient(()=>true);}
 projectsReady(){return this.withClient(async c=>{const r=await c.query("SELECT to_regclass('cms.project_schema_version') IS NOT NULL AS ready");return r.rows[0].ready&&(await c.query('SELECT version FROM cms.project_schema_version')).rows[0]?.version===1;});}
 landingsReady(){return this.withClient(landingReady);}
 landingList(){return this.withClient(async c=>(await c.query(LANDING_VIEW+' ORDER BY l.updated_at DESC,l.id LIMIT 200')).rows);}
 landingGet(id){return this.withClient(c=>landingRow(c,id));}
 landingCreate(actor,d,requestKey){return this.withClient(async c=>{const a=(await rights(c,actor,['owner','editor']))[0].id;return withCreateReceipt(c,a,'landing',requestKey,d,async()=>{await landingProject(c,d.projectId);await verifyLandingMedia(c,d);const r=(await c.query('INSERT INTO cms.landing_pages(project_id,locale,draft) VALUES($1,$2,$3::jsonb) RETURNING id',[d.projectId,d.locale,JSON.stringify(d)])).rows[0];await landingLog(c,a,'create',r.id,1,d);return landingRow(c,r.id);},id=>landingRow(c,id));},true);}
 landingEdit(actor,id,version,d,requestKey){return this.withClient(async c=>{const a=(await rights(c,actor,['owner','editor']))[0].id;return withMutationReceipt(c,a,'landing.edit',requestKey,id,version,d,async()=>{const {l}=await landingLocked(c,id,version);if(l.project_id!==d.projectId||l.locale!==d.locale)fail(409,'immutable_landing_identity');await verifyLandingMedia(c,d);const v=await touchLanding(c,id,d);await landingLog(c,a,'edit',id,v,d);return landingRow(c,id);},()=>landingRow(c,id));},true);}
 landingRevisions(id){return this.withClient(async c=>{await landingRow(c,id);return (await c.query('SELECT version,action,created_at FROM cms.landing_events WHERE page_id=$1 ORDER BY version DESC LIMIT 100',[id])).rows;});}
 landingRestore(actor,id,version,restoreVersion,requestKey){return this.withClient(async c=>{const a=(await rights(c,actor,['owner','editor']))[0].id;return withMutationReceipt(c,a,'landing.restore',requestKey,id,version,restoreVersion,async()=>{await landingLocked(c,id,version);const d=(await c.query('SELECT snapshot FROM cms.landing_events WHERE page_id=$1 AND version=$2',[id,restoreVersion])).rows[0]?.snapshot;if(!d)fail(404,'revision_not_found');await verifyLandingMedia(c,d);const v=await touchLanding(c,id,d);await landingLog(c,a,'restore',id,v,d);return landingRow(c,id);},()=>landingRow(c,id));},true);}
 landingPublish(actor,id,version,publish,requestKey){return this.withClient(async c=>{const a=(await rights(c,actor,['owner','publisher']))[0].id;return withMutationReceipt(c,a,'landing.publish',requestKey,id,version,publish,async()=>{const {l,p}=await landingLocked(c,id,version);if(publish&&p.lifecycle!=='active')fail(409,'project_not_ready');if(publish){await verifyLandingMedia(c,l.draft);const dto=landingPayload(l.draft,p);await c.query('INSERT INTO cms.public_landings(page_id,slug,locale,payload,published_version) VALUES($1,$2,$3,$4::jsonb,$5) ON CONFLICT(page_id) DO UPDATE SET payload=EXCLUDED.payload,published_version=EXCLUDED.published_version,published_at=now()',[id,p.slug,l.locale,JSON.stringify(dto),version]);}else{const r=await c.query('DELETE FROM cms.public_landings WHERE page_id=$1',[id]);if(r.rowCount!==1)fail(409,'not_published');}const v=await touchLanding(c,id,l.draft);await landingLog(c,a,publish?'publish':'unpublish',id,v,l.draft);return landingRow(c,id);},()=>landingRow(c,id));},true);}
 landingPreview(id){return this.withClient(async c=>{const l=await landingRow(c,id);return landingPayload(l.draft,{slug:l.slug,name:l.project_name,brand_color:l.brand_color});});}
 landingPublic(slug,locale){return this.withClient(async c=>(await c.query("SELECT s.payload FROM cms.public_landings s JOIN cms.projects p ON p.slug=s.slug WHERE s.slug=$1 AND s.locale=$2 AND p.lifecycle='active' AND NOT p.managed_existing",[slug,locale])).rows[0]?.payload||null);}
 projectList(){return this.withClient(async c=>(await c.query('SELECT '+PROJECT_FIELDS+' FROM cms.projects ORDER BY managed_existing DESC,updated_at DESC,id LIMIT 100')).rows);}
 projectGet(id){return this.withClient(c=>projectRow(c,id));}
 projectCreate(actor,p,requestKey){return this.withClient(async c=>{const actorId=(await rights(c,actor,['owner','editor']))[0].id;return withCreateReceipt(c,actorId,'project',requestKey,p,async()=>{await c.query('SELECT pg_advisory_xact_lock(47218303)');if((await c.query('SELECT count(*)::int AS n FROM cms.projects')).rows[0].n>=100)fail(409,'project_quota_reached');const row=(await c.query('INSERT INTO cms.projects(slug,code,name,developer,location,description,brand_color,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+PROJECT_FIELDS,[p.slug,p.code,p.name,p.developer,p.location,p.description,p.brand_color,actorId])).rows[0];await projectLog(c,actorId,'create',row);return row;},id=>projectRow(c,id));},true);}
 projectEdit(actor,id,version,p,requestKey){return this.withClient(async c=>{const actorId=(await rights(c,actor,['owner','editor']))[0].id;return withMutationReceipt(c,actorId,'project.edit',requestKey,id,version,p,async()=>{const old=await projectLock(c,id,version);if(old.slug!==p.slug||old.code!==p.code)fail(409,'immutable_project_identity');if(old.lifecycle==='archived')fail(409,'archived_project');const row=(await c.query('UPDATE cms.projects SET name=$2,developer=$3,location=$4,description=$5,brand_color=$6,lock_version=lock_version+1,updated_at=now() WHERE id=$1 RETURNING '+PROJECT_FIELDS,[id,p.name,p.developer,p.location,p.description,p.brand_color])).rows[0];await projectLog(c,actorId,'edit',row);return row;},()=>projectRow(c,id));},true);}
 projectTransition(actor,id,version,action,requestKey){return this.withClient(async c=>{const actorId=(await rights(c,actor,['owner']))[0].id;return withMutationReceipt(c,actorId,'project.transition',requestKey,id,version,action,async()=>{const old=await projectLock(c,id,version);const next=nextLifecycle(old.lifecycle,action);if(next==='archived'&&await landingReady(c)){
 // Archiving is also an implicit unpublish. Invalidate each published page's
 // optimistic version and record the same event as a manual unpublish before
 // changing project lifecycle (the existing RLS then prevents page updates).
 const removed=await c.query('DELETE FROM cms.public_landings WHERE page_id IN (SELECT id FROM cms.landing_pages WHERE project_id=$1) RETURNING page_id',[id]);
 for(const {page_id} of removed.rows){
  const l=await landingRow(c,page_id),v=await touchLanding(c,page_id,l.draft);
  await landingLog(c,actorId,'unpublish',page_id,v,l.draft);
 }
}const row=(await c.query('UPDATE cms.projects SET lifecycle=$2,lock_version=lock_version+1,updated_at=now() WHERE id=$1 RETURNING '+PROJECT_FIELDS,[id,next])).rows[0];await projectLog(c,actorId,action,row);return row;},()=>projectRow(c,id));},true);}

 mediaList(){return this.withClient(async c=>(await c.query('SELECT '+MEDIA_FIELDS+' FROM cms.media_assets ORDER BY created_at DESC,id LIMIT 100')).rows);}
 mediaCheckQuota(bytes){return this.withClient(c=>mediaQuota(c,bytes));}
 mediaCreate(actor,a){return this.withClient(async c=>{const actorId=(await rights(c,actor,['owner','editor']))[0].id;await c.query('SELECT pg_advisory_xact_lock(47218302)');await mediaQuota(c,a.bytes);const {rows}=await c.query('INSERT INTO cms.media_assets(id,name,alt,collection,bytes,width,height,sha256,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING '+MEDIA_FIELDS,[a.id,a.name,a.alt,a.collection,a.bytes,a.width,a.height,a.sha256,actorId]);return rows[0];},true);}
 mediaUpload(actor,a,ensureObject){return this.withClient(async c=>{
  const actorId=(await rights(c,actor,['owner','editor']))[0].id;
  // Serialize quota checks and exact matches, including legacy random IDs.
  await c.query('SELECT pg_advisory_xact_lock(47218302)');
  const existing=(await c.query('SELECT '+MEDIA_FIELDS+' FROM cms.media_assets WHERE sha256=$1 AND name=$2 AND alt=$3 AND collection=$4 AND bytes=$5 AND width=$6 AND height=$7 ORDER BY created_at,id LIMIT 1',[a.sha256,a.name,a.alt,a.collection,a.bytes,a.width,a.height])).rows[0];
  if(existing){await ensureObject(existing);return {row:existing,reused:true};}
  await mediaQuota(c,a.bytes);
  await ensureObject(null);
  const row=(await c.query('INSERT INTO cms.media_assets(id,name,alt,collection,bytes,width,height,sha256,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING '+MEDIA_FIELDS,[a.id,a.name,a.alt,a.collection,a.bytes,a.width,a.height,a.sha256,actorId])).rows[0];
  return {row,reused:false};
 },true);}

 mediaGet(id,isPublic){return this.withClient(async c=>{const row=(await c.query('SELECT '+MEDIA_FIELDS+' FROM cms.media_assets WHERE id=$1'+(isPublic?` AND EXISTS(SELECT 1 FROM cms.public_entries p CROSS JOIN LATERAL jsonb_array_elements(p.public_payload->'body') b WHERE b->>'type' IN ('image','cover') AND split_part(b->>'text','|',1)=$1::text)`: ''),[id])).rows[0];if(row||!isPublic||!await landingReady(c))return row||null;return (await c.query('SELECT '+MEDIA_FIELDS+" FROM cms.media_assets WHERE id=$1 AND EXISTS(SELECT 1 FROM cms.public_landings s JOIN cms.projects p ON p.slug=s.slug CROSS JOIN LATERAL jsonb_array_elements(s.payload->'sections') b WHERE p.lifecycle='active' AND NOT p.managed_existing AND b->'images' ? $1::text)",[id])).rows[0]||null;});}

 // Read only immutable published snapshots. No joins to draft/revision/identity tables.
 publicList(locale){return this.withClient(async c=>(await c.query(`SELECT slug,locale,public_payload->>'title' AS title,public_payload->'body' AS body,published_at FROM cms.public_entries WHERE locale=$1 ORDER BY published_at DESC,slug LIMIT 100`,[locale])).rows);}
 publicGet(locale,slug){return this.withClient(async c=>(await c.query(`SELECT slug,locale,public_payload->>'title' AS title,public_payload->'body' AS body,published_at FROM cms.public_entries WHERE locale=$1 AND slug=$2`,[locale,slug])).rows[0]||null);}
 async permissions(actor){return this.withClient(async c=>(await rights(c,actor)).map(x=>x.permission));}
 hasOwner(){return this.withClient(async c=>(await c.query("SELECT EXISTS(SELECT FROM cms.grants WHERE permission='owner') AS present")).rows[0].present);}
 bootstrap(actor){return this.withClient(async c=>{
  // One-time owner bootstrap; concurrent attempts serialize. Revocation does not reopen bootstrap.
  await c.query('SELECT pg_advisory_xact_lock(47218301)');
  if((await c.query("SELECT EXISTS(SELECT FROM cms.grants WHERE permission='owner') AS present")).rows[0].present)fail(409,'owner_already_configured');
  const {rows}=await c.query('INSERT INTO cms.identities(issuer,subject) VALUES($1,$2) ON CONFLICT(issuer,subject) DO NOTHING RETURNING id',[actor.issuer,actor.subject]);
  const id=rows[0]?.id??(await c.query('SELECT id FROM cms.identities WHERE issuer=$1 AND subject=$2',[actor.issuer,actor.subject])).rows[0].id;
  await c.query("INSERT INTO cms.grants(identity_id,permission) VALUES($1,'owner')",[id]);await log(c,id,'bootstrap');
 },true);}
 list(){return this.withClient(async c=>(await c.query(`SELECT e.id,e.slug,e.locale,e.lock_version,e.published_revision_id,e.updated_at,r.title AS title FROM cms.entries e JOIN cms.revisions r ON r.id=e.draft_revision_id AND r.entry_id=e.id ORDER BY e.updated_at DESC,e.id LIMIT 100`)).rows);}
 // Count every visible draft record and page it in one database snapshot.
 entryPage(page){return this.withClient(async c=>{
  const pageSize=50;
  const {rows:[row]}=await c.query(`WITH records AS (
    SELECT e.id,e.slug,e.locale,e.lock_version,e.published_revision_id,e.updated_at,r.title
    FROM cms.entries e JOIN cms.revisions r ON r.id=e.draft_revision_id AND r.entry_id=e.id
   ), page_rows AS (SELECT * FROM records ORDER BY updated_at DESC,id LIMIT $1 OFFSET $2)
   SELECT (SELECT count(*)::int FROM records) AS total,
          (SELECT count(*)::int FROM records WHERE published_revision_id IS NOT NULL) AS published,
          COALESCE((SELECT json_agg(page_rows ORDER BY updated_at DESC,id) FROM page_rows),'[]'::json) AS entries`,[pageSize,(page-1)*pageSize]);
  return {...row,page,pageSize};
 });}
 get(id){return this.withClient(c=>requireEntry(c,id));}
 revisions(id){return this.withClient(async c=>{await requireEntry(c,id);return (await c.query('SELECT id,revision_no,title,created_at FROM cms.revisions WHERE entry_id=$1 ORDER BY revision_no DESC LIMIT 100',[id])).rows;});}
 create(actor,draft,requestKey){return this.withClient(async c=>{
  const id=(await rights(c,actor,['owner','editor']))[0].id;
  return withCreateReceipt(c,id,'entry',requestKey,draft,async()=>{
  const row=(await c.query('INSERT INTO cms.entries(slug,locale,created_by) VALUES($1,$2,$3) RETURNING id',[draft.slug,draft.locale,id])).rows[0];
  const rev=await newRevision(c,row.id,id,draft.title,draft.body);
  await c.query('UPDATE cms.entries SET draft_revision_id=$2 WHERE id=$1',[row.id,rev]);await log(c,id,'create',row.id);return requireEntry(c,row.id);
  },entryId=>requireEntry(c,entryId));
 },true);}
 edit(actor,id,expected,draft,requestKey){return this.withClient(async c=>{
  const actorId=(await rights(c,actor,['owner','editor']))[0].id;return withMutationReceipt(c,actorId,'entry.edit',requestKey,id,expected,draft,async()=>{const row=await lockEntry(c,id,expected);
  if(row.slug!==draft.slug||row.locale!==draft.locale)fail(409,'immutable_slug_locale');
  return saveDraft(c,row,actorId,draft.title,draft.body,'edit');
 },()=>requireEntry(c,id));},true);}
 restore(actor,id,expected,revisionId,requestKey){return this.withClient(async c=>{
  const actorId=(await rights(c,actor,['owner','editor']))[0].id;return withMutationReceipt(c,actorId,'entry.restore',requestKey,id,expected,revisionId,async()=>{const row=await lockEntry(c,id,expected);
  const {rows}=await c.query('SELECT title,body FROM cms.revisions WHERE entry_id=$1 AND id=$2',[id,revisionId]);if(!rows[0])fail(404,'revision_not_found');
  return saveDraft(c,row,actorId,rows[0].title,rows[0].body,'restore');
 },()=>requireEntry(c,id));},true);}
 publish(actor,id,expected,publish,requestKey){return this.withClient(async c=>{
  const actorId=(await rights(c,actor,['owner','publisher']))[0].id;return withMutationReceipt(c,actorId,'entry.publish',requestKey,id,expected,publish,async()=>{const row=await lockEntry(c,id,expected),entry=await requireEntry(c,id);
  if(!publish&&!row.published_revision_id)fail(409,'not_published');
  const revision=publish?entry.draft_revision_id:row.published_revision_id;
  if(publish){await verifyMedia(c,entry.body);const dto={slug:entry.slug,locale:entry.locale,title:entry.title,body:entry.body,schemaVersion:1};
   await c.query(`INSERT INTO cms.public_entries(entry_id,revision_id,slug,locale,public_payload) VALUES($1,$2,$3,$4,$5::jsonb)
     ON CONFLICT(entry_id) DO UPDATE SET revision_id=EXCLUDED.revision_id,public_payload=EXCLUDED.public_payload,published_at=now()`,[id,revision,entry.slug,entry.locale,JSON.stringify(dto)]);
  }else await c.query('DELETE FROM cms.public_entries WHERE entry_id=$1',[id]);
  await c.query('UPDATE cms.entries SET published_revision_id=$2,lock_version=lock_version+1,updated_at=now() WHERE id=$1',[id,publish?revision:null]);
  const action=publish?'publish':'unpublish';await log(c,actorId,action,id);
  await c.query('INSERT INTO cms.publication_outbox(entry_id,revision_id,action) VALUES($1,$2,$3)',[id,revision,action]);return requireEntry(c,id);
 },()=>requireEntry(c,id));},true);}
}

Object.assign(PostgresRepository.prototype,configMethods,teamAccessMethods,teamMediaMethods);
