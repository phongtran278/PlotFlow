import assert from 'node:assert/strict';
import { test } from 'node:test';
import { webcrypto } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
// Run only against a verified local candidate. No real credentials or external services.
const candidateDir = process.env.PLOTFLOW_CANDIDATE_DIR;
if (!candidateDir) throw Error('Set PLOTFLOW_CANDIDATE_DIR to the extracted, verified candidate directory.');
const project='qa-synthetic-only';
const origin='https://plotflow-qa.invalid';
const route=origin+'/v1/projects/'+project+'/state';
const fakeTeam='https://plotflow-test-fixture.cloudflareaccess.com';
const audience='fixture-only';
const fakeBlob='https://fixtureonly.blob.core.windows.net/plotflow-state-private/fixture.json?sp=rw&sr=b&spr=https&sig=not-a-credential&se='+encodeURIComponent(new Date(Date.now()+86400000).toISOString());
const env={ACCESS_TEAM_DOMAIN:fakeTeam,ACCESS_AUD:audience,
  PROJECT_ACL_JSON:JSON.stringify({[project]:{'editor@example.invalid':'editor','viewer@example.invalid':'viewer'}}),
  AZURE_BLOB_URLS_JSON:JSON.stringify({[project]:fakeBlob}),ALLOWED_ORIGINS:origin};
const initial={version:1,projectId:project,storage:{fixture:'original'}};
let state=structuredClone(initial), revision=1, blobReads=0, blobWrites=0, certReads=0, otherCalls=0;
const etag=()=>'"fixture-'+revision+'"';
const keyPair=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await webcrypto.subtle.exportKey('jwk',keyPair.publicKey),kid:'fixture-key',alg:'RS256',use:'sig'};
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
async function issue(email,aud=audience){
  const segments=[encode({alg:'RS256',kid:'fixture-key'}),encode({iss:fakeTeam,aud,exp:Math.floor(Date.now()/1000)+300,sub:email,email})];
  return [...segments,Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',keyPair.privateKey,new TextEncoder().encode(segments.join('.')))).toString('base64url')].join('.');
}
const editor=await issue('editor@example.invalid'), viewer=await issue('viewer@example.invalid'), outsider=await issue('outsider@example.invalid'), wrongAud=await issue('editor@example.invalid','wrong');
globalThis.fetch=async (url,opts={})=>{
  const u=String(url);
  if(u===fakeTeam+'/cdn-cgi/access/certs'){certReads++;return Response.json({keys:[jwk]});}
  if(u===fakeBlob || (new URL(u).hostname==='fixtureonly.blob.core.windows.net'&&new URL(u).pathname==='/plotflow-state-private/fixture.json')){
    if(opts.method==='GET'){blobReads++;return Response.json(state,{headers:{etag:etag()}});}
    if(opts.method==='PUT'){
      const h=new Headers(opts.headers);
      if(h.get('If-Match')!==etag())return new Response(null,{status:412});
      blobWrites++;state=JSON.parse(opts.body);revision++;
      return new Response(null,{status:201,headers:{etag:etag()}});
    }
  }
  otherCalls++;throw Error('Network disabled: unexpected external destination');
};
const worker=await import(pathToFileURL(resolve(candidateDir,'bundle/index.js')).href);
assert.equal(typeof worker.default.fetch,'function');
assert.equal(typeof worker.createApp,'function');
assert.equal(typeof worker.UnitPresenceRoom,'function');
assert.equal(typeof worker.WorkspaceRecords,'function');
const call=(method,path=route,token=editor,headers={},body,e=env,handler=worker.default.fetch)=>{
  const h=new Headers({Origin:origin,...headers});if(token)h.set('Cf-Access-Jwt-Assertion',token);
  return handler(new Request(path,{method,headers:h,...(body===undefined?{}:{body:JSON.stringify(body)})}),e);
};
async function status(res,want,error){assert.equal(res.status,want);if(error)assert.equal((await res.json()).error,error);}
test('exact bundle boots and responds to health without any credential or storage',async()=>{const r=await call('GET',origin+'/health',null);assert.equal(r.status,200);assert.equal((await r.json()).ok,true);});
test('unauthenticated request is denied',async()=>status(await call('GET',route,null),401,'unauthorized'));
test('signed JWT with wrong audience is denied',async()=>status(await call('GET',route,wrongAud),401,'unauthorized'));
test('valid signed outsider JWT cannot read fixture',async()=>status(await call('GET',route,outsider),403,'forbidden'));
test('editor reads fixture with strong version and CORS',async()=>{const r=await call('GET');assert.equal(r.status,200);assert.deepEqual(await r.json(),initial);assert.equal(r.headers.get('etag'),etag());assert.equal(r.headers.get('x-plotflow-state-role'),'editor');assert.equal(r.headers.get('access-control-allow-origin'),origin);});
test('viewer reads, but cannot write',async()=>{await status(await call('GET',route,viewer),200);await status(await call('PUT',route,viewer,{'If-Match':etag()},initial),403,'forbidden');});
test('missing or wildcard version prevented',async()=>{await status(await call('PUT',route,editor,{},initial),428,'etag_required');await status(await call('PUT',route,editor,{'If-Match':'*'},initial),428,'etag_required');assert.equal(blobWrites,0);});
test('editor saves then reloads, stale update cannot overwrite',async()=>{const old=etag(),next={...initial,storage:{fixture:'updated'}};const r=await call('PUT',route,editor,{'If-Match':old},next);assert.equal(r.status,200);assert.equal(r.headers.get('etag'),etag());assert.notEqual(etag(),old);await status(await call('PUT',route,editor,{'If-Match':old},initial),412,'version_conflict');assert.deepEqual(await (await call('GET')).json(),next);assert.equal(blobWrites,1);});
test('client conditional read receives 304',async()=>status(await call('GET',route,editor,{'If-None-Match':etag()}),304));
test('foreign origin and malformed payload are rejected',async()=>{await status(await call('GET',route,editor,{Origin:'https://untrusted.invalid'}),403,'origin_not_allowed');await status(await call('PUT',route,editor,{'If-Match':etag()},{...initial,projectId:'wrong'}),400,'invalid_state');});
test('preview specifically blocks reads and writes before storage access',async()=>{const before=blobReads+blobWrites;const preview={...env,PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS:'1'};await status(await call('GET',route,editor,{},undefined,preview),503,'preview_state_disabled');await status(await call('PUT',route,editor,{'If-Match':etag()},initial,preview),503,'preview_state_disabled');assert.equal(blobReads+blobWrites,before);});
test('PostgreSQL-selected project fails closed when connection absent',async()=>{const before=blobReads;await status(await call('GET',route,editor,{},undefined,{...env,POSTGRES_STATE_PROJECTS:project}),503,'postgres_not_configured');assert.equal(blobReads,before);});
test('selected PostgreSQL path uses injected fixture store; never falls back to blob on error',async()=>{let pgReads=0,pgWrites=0;let pgState=structuredClone(initial),pgTag='"pg-fixture-1"';const pgEnv={...env,POSTGRES_STATE_PROJECTS:project,HYPERDRIVE:{fixture:'in-memory only'}};
  const before=blobReads+blobWrites; const app=worker.createApp({authenticate:async()=>({email:'editor@example.invalid',id:'synthetic'}),
    readPostgres:async(h,p)=>{assert.equal(h.fixture,'in-memory only');assert.equal(p,project);pgReads++;return {status:200,etag:pgTag,state:pgState};},
    writePostgres:async(h,p,data,tag)=>{assert.equal(p,project);assert.equal(h.fixture,'in-memory only');if(tag!==pgTag)return {status:412};pgWrites++;pgTag='"pg-fixture-2"';pgState=data;return {status:200,etag:pgTag};},
    read:async()=>{throw Error('unexpected blob fallback');},write:async()=>{throw Error('unexpected blob fallback');}});
  assert.deepEqual(await (await call('GET',route,editor,{},undefined,pgEnv,app)).json(),initial);
  await status(await call('PUT',route,editor,{'If-Match':'"pg-fixture-1"'},{...initial,storage:{fixture:'pg-updated'}},pgEnv,app),200);
  await status(await call('PUT',route,editor,{'If-Match':'"pg-fixture-1"'},initial,pgEnv,app),412,'version_conflict');
  assert.equal((await (await call('GET',route,editor,{},undefined,pgEnv,app)).json()).storage.fixture,'pg-updated');assert.ok(pgReads>=2);assert.equal(pgWrites,1);
  const failing=worker.createApp({authenticate:async()=>({email:'editor@example.invalid',id:'synthetic'}),readPostgres:async()=>{throw Error('fixture outage');},read:async()=>{throw Error('unexpected blob fallback');}});
  await status(await call('GET',route,editor,{},undefined,pgEnv,failing),502,'storage_unavailable');assert.equal(blobReads+blobWrites,before);
});
test('no call ever left fixture network; writes isolated in memory',()=>{assert.equal(otherCalls,0);assert.ok(certReads>0);assert.equal(blobWrites,1);});
