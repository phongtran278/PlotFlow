// One-off, tenant-scoped transfer. Run from an authorized private-network terminal.
// No credentials or tenant data are committed or logged. Default mode is read-only.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
const keys = {
  identities: ['id'], grants: ['identity_id','scope','permission'],
  teams: ['id'], team_memberships: ['team_id','identity_id'],
  team_projects: ['id'], team_project_grants: ['team_id','project_id','identity_id'],
  team_config_revisions: ['team_id','project_id','version'],
  team_media_assets: ['id'],
  team_inventory_revisions: ['team_id','project_id','inventory_id','version'],
  team_plan_revisions: ['team_id','project_id','inventory_id','inventory_version','scope_key','version']
};
const tables = Object.keys(keys);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const staging = { account:'plotflowstaging', container:'plotflow-cms-media-staging', db:'plotflow_cms_staging' };
const production = { account:'plotflowphong', container:'plotflow-cms-media-production', db:'plotflow_cms_production' };
const apply = process.argv.includes('--apply');
const assert = (condition, message) => { if(!condition) throw Error(message); };
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = raw => sha(Buffer.from(raw.join('\n')));
const eq = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const env = process.env;
const team = env.PLOTFLOW_MIGRATION_TEAM_ID;
const project = env.PLOTFLOW_MIGRATION_PROJECT_ID;
const prefix = 'tenants/'+team+'/';
const help = 'Usage: node tools/migrate-cms-tenant.mjs [--apply] (default: read-only preflight). See migration runbook.';
if(process.argv.includes('--help')) { console.log(help); process.exit(0); }
assert(process.argv.slice(2).every(a=>a==='--apply'),help);
assert(uuid.test(team||'') && uuid.test(project||''),'Set the exact lowercase team and project UUIDs.');
assert(env.PLOTFLOW_MIGRATION_STAGING_DSN && env.PLOTFLOW_MIGRATION_PRODUCTION_DSN,'Set both private PostgreSQL DSNs locally.');
if(apply) assert(env.PLOTFLOW_MIGRATION_BACKUP_VERIFIED==='1' && env.PLOTFLOW_MIGRATION_NO_WRITES_CONFIRMED==='1' && env.PLOTFLOW_MIGRATION_CONFIRM_TEAM===team,'Apply requires verified backup, a temporary pause of tenant edits, and explicit team confirmation.');
const { Client } = await import('pg');
const connect = async (target, readOnly) => {
  const client = new Client({connectionString:env[target===staging?'PLOTFLOW_MIGRATION_STAGING_DSN':'PLOTFLOW_MIGRATION_PRODUCTION_DSN'],connectionTimeoutMillis:10000});
  try {
    await client.connect();
    const { rows:[row] } = await client.query("SELECT current_database() db, to_regnamespace('plotflow') IS NULL no_engine, to_regnamespace('cms') IS NOT NULL has_cms");
    assert(row.db===target.db && row.no_engine && row.has_cms,'Database boundary rejected.');
    await client.query('BEGIN ISOLATION LEVEL '+(readOnly?'REPEATABLE READ READ ONLY':'SERIALIZABLE'));
    await client.query("SET LOCAL timezone='UTC'; SET LOCAL row_security=off; SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='60s'");
    if(!readOnly) {
      await client.query('SET CONSTRAINTS ALL DEFERRED');
      const {rows:[lock]}=await client.query('SELECT pg_try_advisory_xact_lock(hashtext($1)) acquired',[team]);
      assert(lock.acquired,'Another tenant transfer is running.');
    }
    return client;
  } catch(e) { await client.end().catch(()=>{}); throw e; }
};
const close = async c => { if(c) { await c.query('ROLLBACK').catch(()=>{}); await c.end().catch(()=>{}); } };
const rows = async (c,t,where,values) => (await c.query('SELECT to_jsonb(t)::text AS raw FROM cms.'+t+' t WHERE '+where+' ORDER BY '+keys[t].map(k=>'t.'+k).join(','),values)).rows.map(r=>r.raw);
const scoped = async(c,t) => rows(c,t,t==='teams'?'t.id=$1::uuid':'t.team_id=$1::uuid',[team]);
async function snapshot(c) {
  const result={};
  for(const t of tables.slice(2)) result[t]=await scoped(c,t);
  assert(result.teams.length===1,'Source team not found.');
  assert(result.team_projects.length===1 && JSON.parse(result.team_projects[0]).id===project,'Expected exactly the requested project in this tenant; stop on other projects.');
  assert(result.team_config_revisions.length>0 && result.team_inventory_revisions.length>0,'Source project configuration or inventory missing.');
  const ids=new Set();
  for(const t of tables.slice(2)) for(const raw of result[t]) {
    const row=JSON.parse(raw);
    for(const field of ['created_by','identity_id','granted_by','actor_id','archived_by']) if(row[field]) ids.add(row[field]);
  }
  const identities=[...ids].sort();
  result.identities=await rows(c,'identities','t.id=ANY($1::uuid[])',[identities]);
  assert(result.identities.length===identities.length,'Source identity closure incomplete.');
  result.grants=await rows(c,'grants','t.identity_id=ANY($1::uuid[])',[identities]);
  return result;
}
const signature = data => tables.map(t=>digest(data[t])).join(':');
async function schema(c) {
  return (await c.query("SELECT table_name,column_name,data_type,udt_name,is_nullable,is_generated FROM information_schema.columns WHERE table_schema='cms' AND table_name=ANY($1::text[]) ORDER BY table_name,ordinal_position",[tables])).rows;
}
const match = (t) => 'SELECT to_jsonb(t)=$1::jsonb AS exact FROM cms.'+t+' t CROSS JOIN jsonb_populate_record(NULL::cms.'+t+',$1::jsonb) s WHERE '+keys[t].map(k=>'t.'+k+'=s.'+k).join(' AND ');
async function inspect(c,data,write=false) {
  for(const t of tables.slice(2)) {
    const existing=await scoped(c,t);
    const allowed=new Set(data[t]);
    assert(existing.every(r=>allowed.has(r)),'Production contains differing or extra tenant rows in '+t+'; no overwrite permitted.');
  }
  for(const t of tables) {
    let missing=0;
    for(const raw of data[t]) {
      const before=(await c.query(match(t),[raw])).rows;
      assert(before.length<=1 && (!before.length || before[0].exact),'Conflicting primary key in '+t+'; preserve UUID and stop.');
      if(t==='identities') {
        const r=JSON.parse(raw);
        const found=(await c.query('SELECT id FROM cms.identities WHERE issuer=$1 AND subject=$2',[r.issuer,r.subject])).rows;
        assert(!found.length || (found.length===1&&found[0].id===r.id),'Identity already exists with another UUID; reconcile manually, do not remap.');
      }
      if(before.length) continue;
      missing++;
      if(write) {
        await c.query('INSERT INTO cms.'+t+' SELECT (jsonb_populate_record(NULL::cms.'+t+',$1::jsonb)).* ON CONFLICT DO NOTHING',[raw]);
        const after=(await c.query(match(t),[raw])).rows;
        assert(after.length===1 && after[0].exact,'Insert conflict in '+t+'; rolling back.');
      }
    }
    console.log(t+': '+data[t].length+' source, '+missing+(write?' inserted':' missing'));
  }
}
function az(args) {
  // All arguments are constants or validated UUIDs. No blob names or credentials reach cmd.exe.
  const opts={encoding:'utf8',stdio:['ignore','pipe','ignore'],maxBuffer:32*1024*1024};
  try { return process.platform==='win32'
    ?execFileSync('cmd.exe',['/d','/s','/c','az '+args.map(a=>a==='*'?'"*"':a).join(' ')],opts).trim()
    :execFileSync('az',args,opts).trim(); }
  catch { throw Error('Azure CLI command failed; verify Entra login and container data permissions.'); }
}
function list(target) {
  const result=JSON.parse(az(['storage','blob','list','--account-name',target.account,'--container-name',target.container,'--auth-mode','login','--prefix',prefix,'--num-results','*','--only-show-errors','-o','json']));
  assert(Array.isArray(result),'Unexpected Azure list response.');
  const manifest=result.map(r=>({name:r.name,etag:r.properties?.etag}));
  assert(manifest.every(r=>typeof r.name==='string'&&r.name.startsWith(prefix)&&typeof r.etag==='string'),'Invalid or incomplete blob manifest.');
  return manifest.sort((a,b)=>a.name.localeCompare(b.name));
}
let token, tokenAt=0;
function bearer() {
  if(!token||Date.now()-tokenAt>10*60*1000) {
    token=az(['account','get-access-token','--resource','https://storage.azure.com/','--query','accessToken','-o','tsv','--only-show-errors']);
    assert(token.length>100,'Entra storage token unavailable.');
    tokenAt=Date.now();
  }
  return token;
}
function url(target,name) {
  assert(name.startsWith(prefix)&&!name.split('/').some(s=>s==='.'||s==='..'||s===''),'Invalid tenant blob name.');
  return 'https://'+target.account+'.blob.core.windows.net/'+target.container+'/'+name.split('/').map(encodeURIComponent).join('/');
}
const call = (target,name,method,headers={},body) => fetch(url(target,name),{
  method,redirect:'manual',signal:AbortSignal.timeout(60000),
  headers:{authorization:'Bearer '+bearer(),'x-ms-version':'2023-11-03','x-ms-date':new Date().toUTCString(),...headers},
  ...(body?{body}:{})
});
async function readBlob(target,item) {
  const response=await call(target,item.name,'GET',{'if-match':item.etag});
  assert(response.ok,'Blob read failed ('+target.account+', HTTP '+response.status+').');
  const bytes=Buffer.from(await response.arrayBuffer());
  const headers={};
  for(const [k,v] of response.headers) if(['content-type','content-encoding','content-language','content-disposition','cache-control'].includes(k)||k.startsWith('x-ms-meta-')) headers[k]=v;
  return {bytes,headers,hash:sha(bytes)};
}
async function verifyMedia(data,write) {
  const source=list(staging), target=list(production);
  assert(source.length>0,'Source tenant has no blobs.');
  const sourceNames=new Set(source.map(i=>i.name)), targetMap=new Map(target.map(i=>[i.name,i]));
  assert(target.every(i=>sourceNames.has(i.name)),'Production contains additional tenant blobs; stop without deleting.');
  const catalog=new Map(data.team_media_assets.map(raw=>{const r=JSON.parse(raw);return [r.storage_key,r];}));
  assert([...catalog.keys()].every(name=>sourceNames.has(name)),'Source catalog contains missing blob keys.');
  let missing=0;
  for(const item of source) {
    const original=await readBlob(staging,item);
    const asset=catalog.get(item.name);
    if(asset) assert(original.hash===asset.sha256 && original.bytes.length===asset.bytes,'Source blob does not match database SHA-256/length.');
    const previous=targetMap.get(item.name);
    if(previous) {
      const existing=await readBlob(production,previous);
      assert(existing.hash===original.hash && existing.headers['content-type']===original.headers['content-type'],'Production blob conflict; no overwrite.');
    } else {
      missing++;
      if(write) {
        const response=await call(production,item.name,'PUT',{...original.headers,'x-ms-blob-type':'BlockBlob','if-none-match':'*','content-md5':createHash('md5').update(original.bytes).digest('base64')},original.bytes);
        assert(response.status===201,'Conditional blob copy failed (HTTP '+response.status+'); no overwrite.');
        const etag=response.headers.get('etag');
        assert(etag,'Missing destination ETag.');
        const copied=await readBlob(production,{name:item.name,etag});
        assert(copied.hash===original.hash && copied.headers['content-type']===original.headers['content-type'],'Destination blob verification failed.');
      }
    }
  }
  assert(eq(source,list(staging)),'Source media changed during preflight/copy; repeat from a stable snapshot.');
  if(write) assert(eq(source.map(i=>i.name),list(production).map(i=>i.name)),'Destination blob manifest differs.');
  console.log('Media: '+source.length+' source blobs, '+missing+(write?' copied and SHA-256 verified':' missing in production'));
  return source;
}
let src,dst,fresh;
try {
  src=await connect(staging,true); dst=await connect(production,true);
  const baseline=await snapshot(src), sourceSchema=await schema(src);
  assert(sourceSchema.length>0&&eq(sourceSchema,await schema(dst)),'Source and destination table schemas differ.');
  await inspect(dst,baseline,false);
  await close(dst); dst=null;
  const manifest=await verifyMedia(baseline,apply);
  if(!apply) console.log('READ-ONLY PREFLIGHT PASSED. No data written. Apply only after reviewing conflicts, permissions, backups and the migration window.');
  else {
    dst=await connect(production,false);
    assert(eq(sourceSchema,await schema(dst)),'Production schema changed.');
    await inspect(dst,baseline,true);
    await dst.query('SET CONSTRAINTS ALL IMMEDIATE');
    fresh=await connect(staging,true);
    assert(signature(await snapshot(fresh))===signature(baseline),'Source database changed; rolling back production SQL.');
    assert(eq(manifest,list(staging)),'Source media changed; rolling back production SQL.');
    await dst.query('COMMIT');
    console.log('DATABASE TRANSACTION COMMITTED. UUIDs preserved. Verify production CMS and application before cutover.');
  }
} catch(e) {
  // PostgreSQL errors may contain row values. Never print details or DSNs.
  console.error(e.code?'Migration stopped (database error '+e.code+'); inspect securely on the authorized workstation.':String(e.message).startsWith('fetch failed')?'Migration stopped (transport error).':e.message);
  console.error('No automatic deletion or overwriting performed. If apply copied blobs before SQL failed, matching blobs remain for a verified retry.');
  process.exitCode=1;
} finally { await close(fresh); await close(dst); await close(src); }
