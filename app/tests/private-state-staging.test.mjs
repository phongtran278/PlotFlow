import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createDesignDraft } from '../src/project/DesignDraft.js';
import { captureDesignScope, designScopeKey, discardDesignScope, isOverviewDesignKey } from '../src/project/DesignSaveScope.js';
import { runQueuedDesignSave } from '../src/project/DesignSaveRequest.js';
import { isDesignStorageKey } from '../../services/state-api/src/design-storage.js';
import { canUseLegacyProjectStorage, isProjectCloudKey, validateCloudSnapshot, mergeProjectCloudStorage, reconcileProjectStorage, collectVspUnitChanges, recoverMissingProjectDraft } from '../src/project/ProjectCloudScope.js';

const source = readFileSync(new URL('../src/project/CloudProjectState.js', import.meta.url), 'utf8');
const ui = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const key = 'plotflow-design-assignments-r1';
function harness({origin=ui, env={}, local={}, responses=[], server}={}) {
  const calls=[], events={}, mutations=[], statuses=[], emitted=[], retryDelays=[], data=new Map(Object.entries(local));
  class Storage {
    get length(){return data.size}
    key(i){return [...data.keys()][i]}
    getItem(k){return data.get(k)??null}
    setItem(k,v){mutations.push(k);data.set(k,String(v))}
    removeItem(k){mutations.push(k);data.delete(k)}
    clear(){data.clear()}
  }
  const window={location:new URL(origin),localStorage:new Storage(),dispatchEvent(event){emitted.push(event.type);if(window.__plotflowCloudStateStatus)statuses.push(window.__plotflowCloudStateStatus.status)},addEventListener(n,f){events[n]=f},clearTimeout(){},setTimeout(fn,delay){if(delay===750||delay===1750){retryDelays.push(delay);Promise.resolve().then(fn)}return 1}};
  const context={window,Storage,Event,createDesignDraft,captureDesignScope,designScopeKey,discardDesignScope,isOverviewDesignKey,runQueuedDesignSave,recoverMissingProjectDraft,isDesignStorageKey,canUseLegacyProjectStorage,isProjectCloudKey,validateCloudSnapshot,mergeProjectCloudStorage,reconcileProjectStorage,collectVspUnitChanges,document:{addEventListener(){}},console:{info(){},warn(){}},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init?.detail}},URLSearchParams,AbortSignal,
    fetch:async(url,opts)=>{calls.push({url,opts});if(server)return server(opts);assert.ok(responses.length,'unexpected network call');const next=responses.shift();if(next instanceof Error)throw next;return next}};
  const input={VITE_PLOTFLOW_PRIVATE_STAGING:'1',VITE_STATE_API_BASE_URL:ui,...env};
  const code=source.replace(/^import .*\n/gm, '').replaceAll('import.meta.env', JSON.stringify(input)).replaceAll('export async function','async function').replaceAll('export function','function');
  vm.runInNewContext(code,context);
  return {window,data,calls,events,mutations,statuses,emitted,retryDelays,bootstrap:context.bootstrapCloudProjectState,flush:context.flushCloudProjectState,review:context.getCloudConflictReview,reset:context.resetLocalCloudConflict,useLatest:context.useLatestCloudVersion,drafts:context.readCloudRecoveryDrafts,saveDesign:context.saveDesignDraft,designStatus:context.getDesignDraftStatus,setPoster:context.setDesignDraftPoster,setView:context.setDesignDraftView,discardCurrent:context.discardCurrentDesignDraft,refresh:context.refreshCloudProjectState};
}
const state={version:1,projectId:'vinhomes-saigon-park',storage:{[key]:'{}',untracked:'preserve'}};
const get=()=>new Response(JSON.stringify(state),{headers:{'x-plotflow-state-etag':'"old"'}});
test('preview cannot contact staging state API',async()=>{const h=harness({origin:'https://preview-plotflow-ui-staging.phongtran7076.workers.dev'});await h.bootstrap();assert.equal(await h.flush(),false);assert.equal(h.calls.length,0)});
test('stable staging rejects the old API Worker used by production', async () => {
  const h = harness({ env: { VITE_STATE_API_BASE_URL: 'https://plotflow-state-api-staging.phongtran7076.workers.dev' } });
  await h.bootstrap();
  assert.equal(h.calls.length, 0);
  assert.equal(await h.flush(), false);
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
    const transient = ['storage_unavailable','service_unavailable','http_error','network_or_access','timeout'].includes(diagnostic);
    const h=harness({local:{[key]:'{"local":true}'},responses:Array.from({length:transient?3:1},()=>response instanceof Response?response.clone():response)});
    await h.bootstrap();
    assert.equal(h.window.__plotflowCloudStateStatus.status,'load_error');
    assert.equal(h.window.__plotflowCloudStateStatus.diagnostic,diagnostic);
    assert.equal(h.data.get(key),'{"local":true}');
    assert.equal(await h.flush(),false);
    assert.equal(h.calls.length,transient?3:1);
    assert.ok(h.calls.every(call=>call.opts.method==='GET'));
    assert.deepEqual(h.retryDelays,transient?[750,1750]:[]);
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
  const failed=harness({responses:Array.from({length:3},()=>new Response('{}',{status:503}))});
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

const pinKey = 'plotflow-unit-pin-layouts-v1';
const cropKey = 'plotflow-floorplan-overrides-v6';
const overlayKey = 'plotflow-lot-overlays-r1-v9';
const a = 'AS48-42';
const b = 'TL38-37';

function teamServer(storage) {
  let version = 1;
  let snapshot = { ...state, storage };
  return {
    read: () => snapshot.storage,
    handle({ method, headers, body }) {
      const responseHeaders = { 'x-plotflow-state-etag': `"${version}"` };
      if (method === 'GET') return new Response(JSON.stringify(snapshot), { headers: responseHeaders });
      if (headers['If-Match'] !== responseHeaders['x-plotflow-state-etag']) return new Response('{}', { status: 412 });
      snapshot = JSON.parse(body);
      version += 1;
      return new Response('{}', { headers: { 'x-plotflow-state-etag': `"${version}"` } });
    },
  };
}

for (const field of [
  [pinKey, { x: 1 }, { x: 2 }],
  [key, { houseId: 'HOUSE_A' }, { houseId: 'HOUSE_B' }],
  [overlayKey, { shape: { points: [[1, 2]] } }, { shape: { points: [[3, 4]] } }],
]) {
  test(`two sessions can both save different units in ${field[0]}`, async () => {
    const [group, first, second] = field;
    const server = teamServer({ [group]: '{}' });
    const one = harness({ server: server.handle });
    const two = harness({ server: server.handle });
    await Promise.all([one.bootstrap(), two.bootstrap()]);
    one.window.localStorage.setItem(group, JSON.stringify({ [a]: first }));
    two.window.localStorage.setItem(group, JSON.stringify({ [b]: second }));
    assert.equal(await one.flush(), true);
    assert.equal(await two.flush(), true);
    assert.deepEqual(two.calls.map(call => call.opts.method), ['GET', 'PUT', 'GET', 'PUT']);
    assert.deepEqual(two.calls.filter(call => call.opts.method === 'PUT').map(call => call.opts.headers['If-Match']), ['"1"', '"2"']);
    const expected = { [a]: first, [b]: second };
    assert.deepEqual(JSON.parse(server.read()[group]), expected);
    assert.deepEqual(JSON.parse(two.data.get(group)), expected);

    const refreshed = harness({ server: server.handle, local: Object.fromEntries(one.data) });
    await refreshed.bootstrap();
    assert.deepEqual(JSON.parse(refreshed.data.get(group)), expected);
  });
}

test('the same unit and pin report an exact conflict and preserve both copies', async () => {
  const server = teamServer({ [pinKey]: JSON.stringify({ [a]: { x: 0 } }) });
  const one = harness({ server: server.handle });
  const two = harness({ server: server.handle });
  await Promise.all([one.bootstrap(), two.bootstrap()]);
  one.window.localStorage.setItem(pinKey, JSON.stringify({ [a]: { x: 1 } }));
  two.window.localStorage.setItem(pinKey, JSON.stringify({ [a]: { x: 2 } }));
  assert.equal(await one.flush(), true);
  assert.equal(await two.flush(), false);
  const status = two.window.__plotflowCloudStateStatus;
  assert.equal(status.status, 'manual_migration_required');
  assert.deepEqual(JSON.parse(JSON.stringify(status.conflicts)), [{
    unitCode: a, section: 'Vị trí và kích thước ghim',
  }]);
  assert.equal(JSON.parse(two.review().local.storage[pinKey])[a].x, 2);
  assert.equal(JSON.parse(two.review().remote.storage[pinKey])[a].x, 1);
  assert.deepEqual(two.calls.map(call => call.opts.method), ['GET', 'PUT', 'GET']);
});

test('a crop and highlight cannot be independently merged for the same unit', () => {
  const empty = { [cropKey]: '{}', [overlayKey]: '{}' };
  const result = reconcileProjectStorage(empty, {
    ...empty, [cropKey]: JSON.stringify({ [a]: { selectedMatchIndex: 1 } }),
  }, {
    ...empty, [overlayKey]: JSON.stringify({ [a]: { cropSignature: 'other-view' } }),
  }, { live: true });
  assert.equal(result.storage, null);
  assert.deepEqual(result.conflicts, [{ unitCode: a, section: 'Khung bản đồ và vùng tô lô' }]);
});

test('changes to different sections of the same unit merge independently', () => {
  const base = { [key]: '{}', [pinKey]: '{}' };
  const local = { ...base, [key]: JSON.stringify({ [a]: { houseId: 'HOUSE_A' } }) };
  const cloud = { ...base, [pinKey]: JSON.stringify({ [a]: { x: 12 } }) };
  const result = reconcileProjectStorage(base, local, cloud, { live: true });
  assert.deepEqual({ ...result.storage }, { [key]: local[key], [pinKey]: cloud[pinKey] });
});

test('unit deletion is preserved when another session edits a different unit', () => {
  const oldPins = { [a]: { x: 1 }, [b]: { x: 2 } };
  const latestPins = { ...oldPins, [b]: { x: 3 } };
  const result = reconcileProjectStorage(
    { [pinKey]: JSON.stringify(oldPins) },
    { [pinKey]: JSON.stringify({ [b]: oldPins[b] }) },
    { [pinKey]: JSON.stringify(latestPins) },
    { live: true },
  );
  assert.deepEqual(JSON.parse(result.storage[pinKey]), { [b]: { x: 3 } });
});

test('production patches a single versioned unit and reports a stale-unit conflict', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const revision = '310501ac-a996-445d-8009-69ae9b2e1390';
  const current = {
    ...state,
    storage: { ...state.storage, [key]: JSON.stringify({ 'TL6-23': { pin: 1 } }) },
    unitRevisions: { 'TL6-23': revision },
  };
  const h = harness({
    origin,
    env: { VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin },
    responses: [
      new Response(JSON.stringify(current), {headers: {'x-plotflow-state-etag': '"pg-unit-confirmed"', 'x-plotflow-state-role': 'editor'}}),
      new Response(JSON.stringify({error: 'unit_conflict', unitCodes: ['TL6-23']}), {status: 412}),
      new Response(JSON.stringify({ ...current, storage: { ...current.storage, [key]: '{"TL6-23":{"pin":3}}' } }),
        { headers: { 'x-plotflow-state-etag': '"pg-unit-newer"', 'x-plotflow-state-role': 'editor' } }),
    ],
  });
  await h.bootstrap();
  h.window.localStorage.setItem(key, JSON.stringify({ 'TL6-23': { pin: 2 } }));
  assert.equal(await h.flush(), false);
  assert.equal(h.calls[1].opts.method, 'PATCH');
  assert.deepEqual(JSON.parse(h.calls[1].opts.body), {
    changes: [{code: 'TL6-23', revision, data: { [key]: { pin: 2 } }}],
  });
  assert.equal(h.window.__plotflowCloudStateStatus.conflicts[0].unitCode, 'TL6-23');
  assert.equal(h.data.get(key), '{"TL6-23":{"pin":2}}');
  assert.deepEqual(h.calls.map(call => call.opts.method), ['GET', 'PATCH', 'GET']);
});

test('production can switch to a fresh cloud version while keeping its unsynced draft locally', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const local = '{"local":true}';
  const latest = '{"cloud":true}';
  const response = new Response(JSON.stringify({...state, storage: {...state.storage, [key]: latest}}), {
    headers: {'x-plotflow-state-etag': '"latest"', 'x-plotflow-state-role': 'editor'},
  });
  const h = harness({
    origin, env: {VITE_PLOTFLOW_PRIVATE_STAGING: '', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin},
    local: {[key]: local}, responses: [get(), response],
  });
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'manual_migration_required');
  const switching = h.useLatest();
  assert.equal(await h.useLatest(), false);
  assert.equal(await switching, true);
  assert.equal(h.data.get(key), latest);
  assert.equal(h.drafts().at(-1).storage[key], local);
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'recovery_archived');
  assert.deepEqual(h.calls.map(call => call.opts.method), ['GET', 'GET']);
});

test('production keeps the current draft if the cloud changes cannot be fetched', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const draft = '{"local":true}';
  const h = harness({
    origin, env: {VITE_PLOTFLOW_PRIVATE_STAGING: '', VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1', VITE_STATE_API_BASE_URL: origin},
    local: {[key]: draft}, responses: [get(), new Response('{}', {status: 503})],
  });
  await h.bootstrap();
  await assert.rejects(h.useLatest());
  assert.equal(h.data.get(key), draft);
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'manual_migration_required');
});

const productionOrigin = 'https://plotflow.phongtran.tech';
for (const [origin, env] of [[ui, {}], [productionOrigin, {
  VITE_PLOTFLOW_PRIVATE_STAGING: '',
  VITE_PLOTFLOW_PRIVATE_PRODUCTION: '1',
  VITE_STATE_API_BASE_URL: productionOrigin,
}]]) {
  test(`${origin} keeps trial edits out of cloud writes until an explicit save is confirmed`, async () => {
    const headers = { 'x-plotflow-state-etag': '"old"', 'x-plotflow-state-role': 'editor', 'x-plotflow-design-save': '1' };
    const updated = '{"TL6-23":{"houseId":"new"}}';
    const meta = JSON.stringify({ by: 'Editor', at: '2026-12-10T10:00:00Z' });
    const confirmed = { ...state, storage: { ...state.storage, [key]: updated, 'plotflow-design-save-meta-v1': meta } };
    const h = harness({ origin, env, responses: [
      new Response(JSON.stringify(state), { headers }),
      new Response('{}', { headers: { 'x-plotflow-state-etag': '"autosaved"' } }),
      new Response(JSON.stringify(confirmed), { headers: { 'x-plotflow-state-etag': '"design-saved"' } }),
    ] });
    await h.bootstrap();
    h.setPoster('TL6-23');
    h.window.localStorage.setItem(key, updated);
    assert.equal(h.window.localStorage.getItem(key), updated);
    assert.equal(h.data.get(key), '{}');
    assert.equal(h.designStatus().dirty, true);
    assert.equal(await h.flush(), true);
    assert.equal(JSON.parse(h.calls[1].opts.body).storage[key], '{}');
    assert.equal(await h.saveDesign(), 'saved');
    assert.match(h.calls[2].url, /\?design-save=1$/);
    assert.equal(h.calls[2].opts.headers['If-Match'], '"autosaved"');
    assert.deepEqual(JSON.parse(h.calls[2].opts.body), { changes: { [key]: updated } });
    assert.equal(h.data.get(key), updated);
    assert.equal(h.designStatus().dirty, false);
    assert.equal(h.designStatus().lastSaved.by, 'Editor');
  });
}

test('initial transient read errors are retried with bounded backoff, then cloud becomes writable without any PUT', async () => {
  const headers = {'x-plotflow-state-etag':'"latest"', 'x-plotflow-state-role':'editor', 'x-plotflow-design-save':'1'};
  const h = harness({responses:[new Response('{}',{status:503}),new TypeError('network'),new Response(JSON.stringify(state),{headers})]});
  await h.bootstrap();
  assert.deepEqual(h.calls.map(call=>call.opts.method),['GET','GET','GET']);
  assert.deepEqual(h.retryDelays,[750,1750]);
  assert.equal(h.window.__plotflowCloudStateStatus.status,'connected');
  assert.equal(h.data.get(key),'{}');
  h.setPoster('TL6-23');
  assert.equal(h.designStatus().writable,true);
  assert.ok(h.statuses.includes('reconnecting'));
  const changed='{"TL6-23":{"houseId":"draft"}}';
  h.window.localStorage.setItem(key,changed);
  assert.equal(h.window.localStorage.getItem(key),changed);
  assert.equal(h.data.get(key),'{}');
  assert.equal(h.designStatus().dirty,true);
  assert.equal(h.calls.length,3);
});
test('successful retry still protects local versus cloud conflicts and does not automatically write', async () => {
  const h = harness({local:{[key]:'local'},responses:[new Response('{}',{status:502}),get()]});
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.status,'manual_migration_required');
  assert.equal(h.review().local.storage[key],'local');
  assert.equal(h.review().remote.storage[key],'{}');
  assert.equal(await h.flush(),false);
  assert.deepEqual(h.calls.map(call=>call.opts.method),['GET','GET']);
});
test('retry stops immediately if a subsequent request is denied', async () => {
  const h = harness({responses:[new Response('{}',{status:503}),new Response('{}',{status:403})]});
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.diagnostic,'access_denied');
  assert.equal(h.window.__plotflowCloudStateStatus.status,'load_error');
  assert.equal(await h.flush(),false);
  assert.deepEqual(h.calls.map(call=>call.opts.method),['GET','GET']);
  assert.deepEqual(h.retryDelays,[750]);
});
test('GET retries do not apply to unrelated HTTP errors', async () => {
  const h = harness({responses:[new Response('{}',{status:400})]});
  await h.bootstrap();
  assert.equal(h.window.__plotflowCloudStateStatus.diagnostic,'http_error');
  assert.equal(h.calls.length,1);
  assert.deepEqual(h.retryDelays,[]);
});

function designServer(initial = {}) {
  let revision = 1, storage = {[key]: JSON.stringify(initial)}, fail = false;
  const headers = () => ({'x-plotflow-state-etag': '"'+revision+'"', 'x-plotflow-state-role':'editor', 'x-plotflow-design-save':'1'});
  const response = () => new Response(JSON.stringify({...state,storage}), {headers:headers()});
  return {
    read: () => JSON.parse(storage[key]), fail: value => {fail=value;},
    change: (code, value) => {storage[key]=JSON.stringify({...JSON.parse(storage[key]), [code]:value});revision++;},
    handle(opts) {
      if (!opts.method || opts.method === "GET") return response();
      if (fail) return new Response('{}',{status:503});
      if (opts.headers['If-Match'] !== headers()['x-plotflow-state-etag']) return new Response('{}',{status:412});
      Object.assign(storage, JSON.parse(opts.body).changes);
      storage['plotflow-design-save-meta-v1'] = JSON.stringify({by:'Editor',at:'2026-12-18T00:00:00Z'});
      revision++;
      return response();
    }
  };
}
function editPoster(h, code, value) {
  h.setPoster(code);
  const map = JSON.parse(h.window.localStorage.getItem(key) || '{}');
  map[code] = {...map[code],...value};
  h.window.localStorage.setItem(key, JSON.stringify(map));
}
const unitA='AS55-26', unitB='AS62-18';
test('manual design: two isolated sessions save different units without losing either',async()=>{
  const server=designServer(), a=harness({server:server.handle}), b=harness({server:server.handle});
  await Promise.all([a.bootstrap(),b.bootstrap()]);
  editPoster(a,unitA,{houseId:'A'}); editPoster(b,unitB,{houseId:'B'});
  assert.equal(await a.saveDesign(),'saved'); assert.equal(await b.saveDesign(),'saved');
  assert.deepEqual(server.read(),{[unitA]:{houseId:'A'},[unitB]:{houseId:'B'}});
  const fresh=harness({server:server.handle}); await fresh.bootstrap();
  assert.deepEqual(JSON.parse(fresh.window.localStorage.getItem(key)),server.read());
});
test('manual design: two sessions merge independent attributes on one unit',async()=>{
  const server=designServer({[unitA]:{houseId:'old',amenity1Id:'old'}}), a=harness({server:server.handle}), b=harness({server:server.handle});
  await Promise.all([a.bootstrap(),b.bootstrap()]);
  editPoster(a,unitA,{houseId:'new-house'}); editPoster(b,unitA,{amenity1Id:'new-park'});
  assert.equal(await a.saveDesign(),'saved'); assert.equal(await b.saveDesign(),'saved');
  assert.deepEqual(server.read()[unitA],{houseId:'new-house',amenity1Id:'new-park'});
});
test('manual design: overlapping edits are not overwritten and explicit field choice is version-bound',async()=>{
  const server=designServer({[unitA]:{houseId:'old'}}), a=harness({server:server.handle}), b=harness({server:server.handle});
  await Promise.all([a.bootstrap(),b.bootstrap()]);
  editPoster(a,unitA,{houseId:'A'}); editPoster(b,unitA,{houseId:'B',amenity1Id:'park'});
  assert.equal(await a.saveDesign(),'saved'); assert.equal(await b.saveDesign(),'conflict');
  assert.equal(server.read()[unitA].houseId,'A');
  const first=b.designStatus().conflicts[0]; assert.equal(first.field,'houseId'); assert.equal(first.cloud,'A'); assert.equal(first.mine,'B');
  server.change(unitA,{houseId:'C'});
  assert.equal(await b.saveDesign({[first.id]:'mine'}),'conflict');
  assert.equal(server.read()[unitA].houseId,'C');
  const second=b.designStatus().conflicts[0]; assert.notEqual(first.id,second.id);
  assert.equal(await b.saveDesign({[second.id]:'cloud'}),'saved');
  assert.deepEqual(server.read()[unitA],{houseId:'C',amenity1Id:'park'});
});
test('manual design: F5 discards ordinary trial edits; failed Save archives a retryable draft without publishing',async()=>{
  const server=designServer({[unitA]:{houseId:'old'}}), a=harness({server:server.handle});
  await a.bootstrap(); editPoster(a,unitA,{houseId:'trial'});
  const fresh=harness({server:server.handle,local:Object.fromEntries(a.data)}); await fresh.bootstrap();
  assert.equal(JSON.parse(fresh.window.localStorage.getItem(key))[unitA].houseId,'old');
  assert.equal(fresh.designStatus().dirty,false);
  server.fail(true); assert.equal(await a.saveDesign(),'failed');
  assert.equal(a.designStatus().dirty,true); assert.equal(a.designStatus().failedDraftArchive,true);
  assert.equal(JSON.parse(a.drafts().at(-1).storage[key])[unitA].houseId,'trial');
  assert.equal(server.read()[unitA].houseId,'old');
  server.fail(false); assert.equal(await a.saveDesign(),'saved');
  assert.equal(server.read()[unitA].houseId,'trial');
});
test('manual design: explicit discard on navigation does not publish and clears only current poster',async()=>{
  const server=designServer(), h=harness({server:server.handle});await h.bootstrap();
  editPoster(h,unitA,{houseId:'A'});editPoster(h,unitB,{houseId:'B'});
  assert.equal(h.discardCurrent(),true);assert.equal(h.designStatus().dirty,false);
  h.setPoster(unitA);assert.equal(h.designStatus().dirty,true);assert.equal(await h.saveDesign(),'saved');
  assert.deepEqual(server.read(),{[unitA]:{houseId:'A'}});
});
test('manual design: unrelated cross-tab cache event cannot stop a properly versioned poster save',async()=>{
  const server=designServer(), h=harness({server:server.handle});await h.bootstrap();
  editPoster(h,unitA,{houseId:'A'});
  h.events.storage({storageArea:h.window.localStorage,key:'plotflow-sheet-history-r1',newValue:'[]'});
  assert.equal(h.window.__plotflowCloudStateStatus.status,'version_conflict');
  assert.equal(h.designStatus().writable,true);
  assert.equal(await h.saveDesign(),'saved');assert.deepEqual(server.read(),{[unitA]:{houseId:'A'}});
  assert.equal(h.designStatus().writable,true);assert.equal(h.designStatus().dirty,false);
});

test('manual design: visible refresh detects overlap before save and preserves local preview',async()=>{
  const server=designServer({[unitA]:{houseId:'old'}}), a=harness({server:server.handle}), b=harness({server:server.handle});
  await Promise.all([a.bootstrap(),b.bootstrap()]);
  editPoster(a,unitA,{houseId:'A'});editPoster(b,unitA,{houseId:'B'});
  assert.equal(await a.saveDesign(),'saved');
  await b.refresh(state.projectId);
  assert.equal(b.designStatus().dirty,true);
  const conflict=b.designStatus().conflicts[0];
  assert.equal(conflict.cloud,'A');assert.equal(conflict.mine,'B');
  assert.equal(JSON.parse(b.window.localStorage.getItem(key))[unitA].houseId,'B');
  assert.equal(await b.saveDesign({[conflict.id]:'mine'}),'saved');
  await a.refresh(state.projectId);
  assert.equal(JSON.parse(a.window.localStorage.getItem(key))[unitA].houseId,'B');
  assert.equal(a.designStatus().dirty,false);
});
test('manual design: refresh emits reconciliation even when another tab already updated native cache',async()=>{
  const server=designServer({[unitA]:{houseId:'old'}}), a=harness({server:server.handle});
  await a.bootstrap();a.setPoster(unitA);a.emitted.length=0;
  server.change(unitA,{houseId:'new'});
  a.data.set(key,JSON.stringify(server.read()));
  await a.refresh(state.projectId);
  assert.ok(a.emitted.includes('plotflow-unit-settings-reconciled'));
  assert.equal(JSON.parse(a.window.localStorage.getItem(key))[unitA].houseId,'new');
  assert.equal(a.designStatus().dirty,false);
});
test('manual design: incoming independent changes compose with draft and subsequent editing',async()=>{
  const server=designServer({[unitA]:{houseId:'old',amenity1Id:'old'}}),a=harness({server:server.handle}),b=harness({server:server.handle});
  await Promise.all([a.bootstrap(),b.bootstrap()]);
  editPoster(a,unitA,{houseId:'A'});editPoster(b,unitA,{amenity1Id:'park'});
  assert.equal(await a.saveDesign(),'saved');await b.refresh(state.projectId);
  assert.equal(b.designStatus().conflicts.length,0);
  assert.deepEqual(JSON.parse(b.window.localStorage.getItem(key))[unitA],{houseId:'A',amenity1Id:'park'});
  editPoster(b,unitA,{amenity2Id:'lake'});
  assert.equal(await b.saveDesign(),'saved');
  assert.deepEqual(server.read()[unitA],{houseId:'A',amenity1Id:'park',amenity2Id:'lake'});
});
test('manual design: a newer incoming cloud version invalidates old conflict selection',async()=>{
  const server=designServer({[unitA]:{houseId:'old'}}),a=harness({server:server.handle});
  await a.bootstrap();editPoster(a,unitA,{houseId:'mine'});
  server.change(unitA,{houseId:'first'});await a.refresh(state.projectId);
  const first=a.designStatus().conflicts[0];
  server.change(unitA,{houseId:'second'});await a.refresh(state.projectId);
  assert.notEqual(a.designStatus().conflicts[0].id,first.id);
  assert.equal(await a.saveDesign({[first.id]:'mine'}),'conflict');
  assert.equal(server.read()[unitA].houseId,'second');
  server.change(unitA,{houseId:'mine'});await a.refresh(state.projectId);
  assert.equal(a.designStatus().conflicts.length,0);
});


for (const [origin, env] of [[ui, {}], [productionOrigin, {VITE_PLOTFLOW_PRIVATE_STAGING:'', VITE_PLOTFLOW_PRIVATE_PRODUCTION:'1', VITE_STATE_API_BASE_URL:productionOrigin}]]) {
 test(origin+' manual design: view switching retains independent drafts and publishes only captured save scope', async () => {
  const overviewKey = 'phongflow-overview-card-layout-v2';
  const server = designServer({[unitA]: {houseId:'old'}, [unitB]: {houseId:'other'}});
  const h = harness({origin,env,server:server.handle});
  await h.bootstrap();
  const overview = {mode:'overview',projectId:state.projectId,inventoryId:'common',inventoryLabel:'Giỏ hàng chung',group:'Giãn xây'};
  const detail = {...overview, mode:'detail'};
  h.setView(detail);
  editPoster(h, unitA, {houseId:'draft'});
  assert.equal(h.designStatus().dirty,true);
  h.setView(overview);
  assert.equal(h.designStatus().dirty,false);
  assert.equal(h.designStatus().allDirty,true);
  h.window.localStorage.setItem(overviewKey, '{"AS55-26":{"left":100}}');
  assert.equal(h.designStatus().dirty,true);
  assert.equal(await h.saveDesign(),'saved');
  assert.deepEqual(Object.keys(JSON.parse(h.calls.at(-1).opts.body).changes),[overviewKey]);
  assert.equal(server.read()[unitA].houseId,'old');
  assert.equal(h.designStatus().dirty,false);
  assert.equal(h.designStatus().lastSaved.by,'Editor');
  h.setView(detail);
  assert.equal(h.designStatus().dirty,true);
  assert.equal(h.designStatus().lastSaved,null);
  assert.equal(JSON.parse(h.window.localStorage.getItem(key))[unitA].houseId,'draft');
  assert.equal(await h.saveDesign(),'saved');
  assert.deepEqual(Object.keys(JSON.parse(h.calls.at(-1).opts.body).changes),[key]);
  assert.deepEqual(server.read(),{[unitA]:{houseId:'draft'},[unitB]:{houseId:'other'}});
  assert.equal(h.designStatus().allDirty,false);
});
}
