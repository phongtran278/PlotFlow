import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { canUseLegacyProjectStorage, isProjectCloudKey, validateCloudSnapshot, mergeProjectCloudStorage } from '../src/project/ProjectCloudScope.js';

const source = readFileSync(new URL('../src/project/CloudProjectState.js', import.meta.url), 'utf8');
const ui = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const key = 'plotflow-design-assignments-r1';
function harness({origin=ui, env={}, local={}, responses=[]}={}) {
  const calls=[], events={}, mutations=[], data=new Map(Object.entries(local));
  class Storage {
    get length(){return data.size}
    key(i){return [...data.keys()][i]}
    getItem(k){return data.get(k)??null}
    setItem(k,v){mutations.push(k);data.set(k,String(v))}
    removeItem(k){mutations.push(k);data.delete(k)}
    clear(){data.clear()}
  }
  const window={location:new URL(origin),localStorage:new Storage(),dispatchEvent(){},addEventListener(n,f){events[n]=f},clearTimeout(){},setTimeout(){return 1}};
  const context={window,Storage,canUseLegacyProjectStorage,isProjectCloudKey,validateCloudSnapshot,mergeProjectCloudStorage,document:{addEventListener(){}},console:{info(){},warn(){}},CustomEvent:class{},URLSearchParams,AbortSignal,
    fetch:async(url,opts)=>{calls.push({url,opts});assert.ok(responses.length,'unexpected network call');const next=responses.shift();if(next instanceof Error)throw next;return next}};
  const input={VITE_PLOTFLOW_PRIVATE_STAGING:'1',VITE_STATE_API_BASE_URL:ui,...env};
  const code=source.replace(/^import[^\n]*ProjectCloudScope\.js[^\n]*\n/m, '').replaceAll('import.meta.env', JSON.stringify(input)).replaceAll('export async function','async function').replaceAll('export function','function');
  vm.runInNewContext(code,context);
  return {window,data,calls,events,mutations,bootstrap:context.bootstrapCloudProjectState,flush:context.flushCloudProjectState,review:context.getCloudConflictReview,reset:context.resetLocalCloudConflict};
}
const state={version:1,projectId:'vinhomes-saigon-park',storage:{[key]:'{}',untracked:'preserve'}};
const get=()=>new Response(JSON.stringify(state),{headers:{'x-plotflow-state-etag':'"old"'}});
test('preview cannot contact staging state API',async()=>{const h=harness({origin:'https://preview-plotflow-ui-staging.phongtran7076.workers.dev'});await h.bootstrap();assert.equal(await h.flush(),false);assert.equal(h.calls.length,0)});
test('stable staging reads and writes through the UI origin', async () => {
  const h = harness({responses:[get(), new Response('{}', {headers:{'x-plotflow-state-etag':'"next"'}})]});
  await h.bootstrap();
  h.window.localStorage.setItem(key, '{"edited":true}');
  assert.equal(await h.flush(), true);
  assert.deepEqual(h.calls.map(({url}) => url), [
    ui + '/v1/projects/vinhomes-saigon-park/state',
    ui + '/v1/projects/vinhomes-saigon-park/state',
  ]);
  assert.equal(h.calls[1].opts.headers['If-Match'], '"old"');
});
test('legacy credential disables stable staging transport',async()=>{const h=harness({env:{VITE_PROJECT_STATE_URL:'https://example.invalid/state.json'}});await h.bootstrap();assert.equal(await h.flush(),false);assert.equal(h.calls.length,0)});
test('differing local cache is preserved and writes blocked',async()=>{const h=harness({local:{[key]:'{"local":true}'},responses:[get()]});await h.bootstrap();assert.equal(h.data.get(key),'{"local":true}');assert.equal(await h.flush(),false);assert.equal(h.window.__plotflowCloudStateStatus.status,'manual_migration_required');assert.equal(h.calls.length,1)});
test('credentialed writes preserve unrelated keys and stop after stale ETag',async()=>{const h=harness({responses:[get(),new Response('{}',{headers:{'x-plotflow-state-etag':'"new"'}}),new Response('{}',{status:412})]});await h.bootstrap();h.window.localStorage.setItem(key,'{"edited":true}');assert.equal(await h.flush(),true);assert.equal(h.calls[1].opts.credentials,'include');assert.equal(h.calls[1].opts.headers['If-Match'],'"old"');assert.equal(JSON.parse(h.calls[1].opts.body).storage.untracked,'preserve');assert.equal(await h.flush(),false);assert.equal(h.calls[2].opts.headers['If-Match'],'"new"');assert.equal(h.window.__plotflowCloudStateStatus.status,'version_conflict');assert.equal(await h.flush(),false);assert.equal(h.calls.length,3)});
test('same-origin tab storage change blocks future writes',async()=>{const h=harness({responses:[get()]});await h.bootstrap();h.events.storage({storageArea:h.window.localStorage,key});assert.equal(await h.flush(),false);assert.equal(h.calls.length,1)});

test('foreign projects cannot acquire legacy VSP keys',()=>{assert.equal(isProjectCloudKey('other-project',key),false);assert.equal(isProjectCloudKey('vinhomes-saigon-park',key),true)});

test('load failure diagnostic is bounded and never enables writes or clears local data',async()=>{
  const cases=[
    [new Response('secret body',{status:401}),'authentication_required'],
    [new Response('secret body',{status:403}),'access_denied'],
    [new Response('secret body',{status:404}),'endpoint_not_found'],
    [new Response('secret body',{status:502}),'storage_unavailable'],
    [new Response('secret body',{status:503}),'service_unavailable'],
    [new Response('secret body',{status:500}),'http_error'],
    [new TypeError('secret URL'),'network_or_access'],
    [Object.assign(new Error('secret URL'),{name:'TimeoutError'}),'timeout'],
    [new Response('not JSON'),'invalid_snapshot'],
    [new Response(JSON.stringify(state)),'missing_read_version'],
  ];
  for(const [response,diagnostic] of cases){
    const h=harness({local:{[key]:'{"local":true}'},responses:[response]});
    await h.bootstrap();
    assert.equal(h.window.__plotflowCloudStateStatus.status,'load_error');
    assert.equal(h.window.__plotflowCloudStateStatus.diagnostic,diagnostic);
    assert.equal(h.data.get(key),'{"local":true}');
    assert.equal(await h.flush(),false);
    assert.equal(h.calls.length,1);
    assert.equal(h.calls[0].opts.method,'GET');
  }
});
test('staging transport mismatch reports configuration without any network request',async()=>{
  const h=harness({env:{VITE_STATE_API_BASE_URL:'https://wrong.invalid'}});
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.diagnostic,'transport_config');
  assert.equal(await h.flush(),false);
  assert.equal(h.calls.length,0);
});

test('conflict review preserves both scoped snapshots without writes or unrelated data',async()=>{
  const localOnly='plotflow:vinhomes-saigon-park:local-only';
  const remoteOnly='plotflow:vinhomes-saigon-park:remote-only';
  const same='plotflow:vinhomes-saigon-park:same';
  const foreign='plotflow:other-project:private';
  const h=harness({local:{[key]:'{"local":true}',[localOnly]:'local',[same]:'same',[foreign]:'foreign'},
    responses:[new Response(JSON.stringify({...state,storage:{...state.storage,[remoteOnly]:'remote',[same]:'same',[foreign]:'foreign'}}),{headers:{'x-plotflow-state-etag':'"old"'}})]});
  await h.bootstrap();
  const before=[...h.data];
  const review=h.review();
  assert.equal(review.projectId,state.projectId);
  assert.equal(review.local.storage[key],'{"local":true}');
  assert.equal(review.remote.storage[key],'{}');
  assert.equal(review.local.storage[foreign],undefined);
  assert.equal(review.remote.storage[foreign],undefined);
  assert.equal(review.remote.storage.untracked,undefined);
  assert.equal(review.etag,undefined);
  const map=Object.fromEntries(review.comparison.map(item=>[item.key,item.status]));
  assert.deepEqual(map,{[key]:'different',[localOnly]:'local_only',[remoteOnly]:'remote_only',[same]:'same'});
  assert.deepEqual([...h.data],before);
  h.window.localStorage.setItem(key,'{"newerLocal":true}');
  assert.equal(h.review().local.storage[key],'{"newerLocal":true}');
  assert.equal(await h.flush(),false);
  assert.equal(h.calls.length,1);
});
test('conflict review is unavailable without verified staging snapshot or a mismatch',async()=>{
  const failed=harness({responses:[new Response('{}',{status:503})]});
  await failed.bootstrap();assert.equal(failed.review(),null);
  const synced=harness({responses:[get()]});
  await synced.bootstrap();assert.equal(synced.review(),null);
  const preview=harness({origin:'https://preview-plotflow-ui-staging.phongtran7076.workers.dev'});
  await preview.bootstrap();assert.equal(preview.review(),null);
});
test('conflict review handles an empty remote scoped snapshot without enabling writes',async()=>{
  const h=harness({local:{[key]:'local'},responses:[new Response(JSON.stringify({...state,storage:{}}),{headers:{'x-plotflow-state-etag':'"old"'}})]});
  await h.bootstrap();assert.equal(h.review().comparison[0].status,'local_only');
  assert.equal(await h.flush(),false);assert.equal(h.calls.length,1);
});

test('explicit local reset removes only backed-up scoped keys and never calls PUT',async()=>{
  const other='plotflow:other-project:private';
  const localOnly='plotflow:vinhomes-saigon-park:local-only';
  const h=harness({local:{[key]:'local',[localOnly]:'extra',[other]:'preserve',unrelated:'preserve'},responses:[get()]});
  await h.bootstrap();
  const snapshot=h.review();
  assert.equal(h.reset(snapshot.local.storage),'reset');
  assert.deepEqual(Object.fromEntries(h.data),{[other]:'preserve',unrelated:'preserve'});
  assert.equal(await h.flush(),false);
  assert.equal(h.calls.length,1);
  assert.equal(h.reset(snapshot.local.storage),'unavailable');
  const fresh=harness({local:Object.fromEntries(h.data),responses:[get()]});
  await fresh.bootstrap();
  assert.equal(fresh.data.get(key),'{}');
  assert.equal(fresh.data.get(other),'preserve');
  assert.equal(fresh.calls.length,1);
});
test('reset rejects changed cache and cross-tab conflict after backup',async()=>{
  const h=harness({local:{[key]:'local'},responses:[get()]});
  await h.bootstrap();
  const snapshot=h.review();
  h.window.localStorage.setItem(key,'changed');
  assert.equal(h.reset(snapshot.local.storage),'backup_stale');
  assert.equal(h.data.get(key),'changed');
  h.events.storage({storageArea:h.window.localStorage,key});
  assert.equal(h.reset(h.review().local.storage),'unavailable');
  assert.equal(await h.flush(),false);
  assert.equal(h.calls.length,1);
});
test('reset is unavailable without a verified conflicting staging snapshot',async()=>{
  const h=harness({responses:[get()]});await h.bootstrap();
  assert.equal(h.reset({[key]:'{}'}),'unavailable');
  assert.equal(h.data.get(key),'{}');
  const preview=harness({origin:'https://preview-plotflow-ui-staging.phongtran7076.workers.dev',local:{[key]:'keep'}});
  await preview.bootstrap();assert.equal(preview.reset({[key]:'keep'}),'unavailable');assert.equal(preview.data.get(key),'keep');
});

test('a production tab opens the latest shared state when its cache had already been confirmed', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const env = { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin };
  const editor = harness({ origin, env, responses: [get(), new Response('{}', {
    headers: { 'x-plotflow-state-etag': '"next"' },
  })] });
  await editor.bootstrap();
  editor.window.localStorage.setItem(key, '{"latest":true}');
  assert.equal(await editor.flush(), true);
  assert.equal(editor.calls[1].opts.headers['If-Match'], '"old"');
  const response = () => new Response(editor.calls[1].opts.body, {
    headers: { 'x-plotflow-state-etag': '"next"' },
  });
  const other = harness({ origin, env, responses: [response()] });
  await other.bootstrap();
  assert.equal(other.data.get(key), '{"latest":true}');
  const stale = harness({
    origin, env,
    local: {
      [key]: '{}',
      'plotflow-confirmed-cloud-cache:vinhomes-saigon-park': JSON.stringify([[key, '{}']]),
    },
    responses: [response()],
  });
  await stale.bootstrap();
  assert.equal(stale.data.get(key), '{"latest":true}');
  assert.equal(stale.calls.length, 1);
});

test('production preserves a previously unconfirmed cache and allows a guarded local reset', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const h = harness({
    origin,
    env: { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin },
    local: { [key]: '{"local":true}' },
    responses: [get()],
  });
  await h.bootstrap();
  assert.equal(h.data.get(key), '{"local":true}');
  assert.equal(await h.flush(), false);
  const backup = h.review();
  assert.equal(backup.local.storage[key], '{"local":true}');
  assert.equal(h.reset(backup.local.storage), 'reset');
  assert.equal(h.calls.length, 1);
});

test('opening another production tab leaves an identical shared cache in place', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const h = harness({
    origin,
    env: { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin },
    local: { [key]: '{}' },
    responses: [get()],
  });
  await h.bootstrap();
  assert.equal(h.data.get(key), '{}');
  assert.equal(h.mutations.includes(key), false);
  assert.equal(h.calls.length, 1);
});

test('production recovers disjoint edits from a confirmed base with the latest ETag', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const env = { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin };
  const other = 'plotflow:vinhomes-saigon-park:other';
  const cache = 'plotflow-confirmed-cloud-cache:vinhomes-saigon-park';
  const h = harness({
    origin, env,
    local: { [key]: 'pending', [other]: 'base', [cache]: JSON.stringify([[key, '{}'], [other, 'base']]) },
    responses: [
      new Response(JSON.stringify({ ...state, storage: { ...state.storage, [other]: 'remote' } }), {
        headers: { 'x-plotflow-state-etag': '"remote"' },
      }),
      new Response('{}', { headers: { 'x-plotflow-state-etag': '"recovered"' } }),
    ],
  });
  await h.bootstrap();
  assert.equal(h.data.get(key), 'pending');
  assert.equal(h.data.get(other), 'remote');
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'recovering');
  assert.equal(h.calls.length, 1);
  assert.equal(await h.flush(), true);
  assert.equal(h.calls[1].opts.headers['If-Match'], '"remote"');
  assert.deepEqual(JSON.parse(h.calls[1].opts.body).storage, { [key]: 'pending', [other]: 'remote', untracked: 'preserve' });
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'saved');
});

test('production keeps both copies when the same confirmed setting was edited in both places', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const env = { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin };
  const cache = 'plotflow-confirmed-cloud-cache:vinhomes-saigon-park';
  const h = harness({
    origin, env,
    local: { [key]: 'local', [cache]: JSON.stringify([[key, 'base']]) },
    responses: [get()],
  });
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'manual_migration_required');
  assert.equal(h.review().local.storage[key], 'local');
  assert.equal(h.review().remote.storage[key], '{}');
  assert.equal(await h.flush(), false);
  assert.equal(h.calls.length, 1);
});

test('production recovers a local deletion and blocks if the cloud changed during the retry', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const env = { VITE_PLOTFLOW_PRIVATE_STAGING: '0', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin };
  const cache = 'plotflow-confirmed-cloud-cache:vinhomes-saigon-park';
  const h = harness({
    origin, env,
    local: { [cache]: JSON.stringify([[key, '{}']]) },
    responses: [get(), new Response('{}', { status: 412 })],
  });
  await h.bootstrap();
  assert.equal(h.data.has(key), false);
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'recovering');
  assert.equal(await h.flush(), false);
  assert.deepEqual(JSON.parse(h.calls[1].opts.body).storage, { untracked: 'preserve' });
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'version_conflict');
  assert.equal(await h.flush(), false);
  assert.equal(h.calls.length, 2);
});
