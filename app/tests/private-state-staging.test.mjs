import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { canUseLegacyProjectStorage, isProjectCloudKey, validateCloudSnapshot, mergeProjectCloudStorage, reconcileProjectStorage, collectVspUnitChanges } from '../src/project/ProjectCloudScope.js';

const source = readFileSync(new URL('../src/project/CloudProjectState.js', import.meta.url), 'utf8');
const ui = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const key = 'plotflow-design-assignments-r1';
function harness({origin=ui, env={}, local={}, responses=[], server, rejectWrite = () => false}={}) {
  const calls=[], events={}, mutations=[], data=new Map(Object.entries(local));
  class Storage {
    get length(){return data.size}
    key(i){return [...data.keys()][i]}
    getItem(k){return data.get(k)??null}
    setItem(k,v){if(rejectWrite(k))throw new Error("browser storage unavailable");mutations.push(k);data.set(k,String(v))}
    removeItem(k){mutations.push(k);data.delete(k)}
    clear(){data.clear()}
  }
  const window={location:new URL(origin),localStorage:new Storage(),dispatchEvent(){},addEventListener(n,f){events[n]=f},clearTimeout(){},setTimeout(){return 1}};
  const context={window,Storage,canUseLegacyProjectStorage,isProjectCloudKey,validateCloudSnapshot,mergeProjectCloudStorage,reconcileProjectStorage,collectVspUnitChanges,document:{addEventListener(){}},console:{info(){},warn(){}},CustomEvent:class{},URLSearchParams,AbortSignal,
    fetch:async(url,opts)=>{calls.push({url,opts});if(server)return server(opts);assert.ok(responses.length,'unexpected network call');const next=responses.shift();if(next instanceof Error)throw next;return next}};
  const input={VITE_PLOTFLOW_PRIVATE_STAGING:'1',VITE_STATE_API_BASE_URL:ui,...env};
  const code=source.replace(/^import[^\n]*ProjectCloudScope\.js[^\n]*\n/m, '').replaceAll('import.meta.env', JSON.stringify(input)).replaceAll('export async function','async function').replaceAll('export function','function');
  vm.runInNewContext(code,context);
  return {window,data,calls,events,mutations,bootstrap:context.bootstrapCloudProjectState,flush:context.flushCloudProjectState,profile:context.readArtworkProfile,refresh:context.refreshCloudProjectState,recovery:context.readCloudRecoveryDrafts,adopt:context.useLatestCloudVersion,review:context.getCloudConflictReview,reset:context.resetLocalCloudConflict};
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

test('staging sends only changed unit data and adopts the other editor’s saved unit', async () => {
  const a = 'TL6-23';
  const b = 'TL38-37';
  const snapshot = (units, revisions, etag) => new Response(JSON.stringify({
    ...state, storage: { ...state.storage, [key]: JSON.stringify(units) }, unitRevisions: revisions,
  }), { headers: { 'x-plotflow-state-etag': etag } });
  const h = harness({ responses: [
    snapshot({ [a]: { houseId: 'old' }, [b]: { houseId: 'old' } }, { [a]: 'rev-a', [b]: 'rev-b' }, '"pg-old"'),
    snapshot({ [a]: { houseId: 'mine' }, [b]: { houseId: 'theirs' } }, { [a]: 'rev-a2', [b]: 'rev-b2' }, '"pg-new"'),
  ] });
  await h.bootstrap();
  h.window.localStorage.setItem(key, JSON.stringify({ [a]: { houseId: 'mine' }, [b]: { houseId: 'old' } }));
  assert.equal(await h.flush(), true);
  assert.equal(h.calls[1].opts.method, 'PATCH');
  assert.deepEqual(JSON.parse(h.calls[1].opts.body), {
    changes: [{ code: a, revision: 'rev-a', data: { [key]: { houseId: 'mine' } } }],
  });
  assert.deepEqual(JSON.parse(h.data.get(key)), { [a]: { houseId: 'mine' }, [b]: { houseId: 'theirs' } });
  assert.equal(await h.flush(), true);
  assert.equal(h.calls.length, 2);
});

test('staging keeps the local unit draft when its revision conflicts', async () => {
  const initial = { ...state, storage: { ...state.storage, [key]: '{"TL6-23":{"houseId":"old"}}' },
    unitRevisions: { 'TL6-23': 'rev-a' } };
  const h = harness({ responses: [
    new Response(JSON.stringify(initial), { headers: { 'x-plotflow-state-etag': '"pg-old"' } }),
    Response.json({ error: 'unit_conflict', unitCodes: ['TL6-23'] }, { status: 412 }),
    new Response(JSON.stringify({ ...initial,
      unitRevisions: { 'TL6-23': 'rev-b' },
      storage: { ...initial.storage, [key]: '{"TL6-23":{"houseId":"cloud change"}}' },
    }), { headers: { 'x-plotflow-state-etag': '"pg-new"' } }),
  ] });
  await h.bootstrap();
  const local = '{"TL6-23":{"houseId":"my draft"}}';
  h.window.localStorage.setItem(key, local);
  assert.equal(await h.flush(), false);
  assert.equal(h.calls[1].opts.method, 'PATCH');
  assert.equal(h.data.get(key), local);
  assert.equal(h.window.__plotflowCloudStateStatus.conflicts[0].unitCode, 'TL6-23');
  assert.equal(await h.flush(), false);
  assert.equal(h.calls.length, 3);
});

test('a partial staging cache that exactly matches its cloud values loads missing settings without a review', async () => {
  const other = 'plotflow:vinhomes-saigon-park:shared';
  const h = harness({ local: { [key]: '{}' }, responses: [new Response(JSON.stringify({
    ...state, storage: { ...state.storage, [other]: 'kept in cloud' },
  }), { headers: { 'x-plotflow-state-etag': '"old"' } })] });
  await h.bootstrap();
  assert.equal(h.data.get(other), 'kept in cloud');
  assert.equal(h.review(), null);
  assert.equal(h.calls.length, 1);
});

test('an older State API snapshot cannot crash the member profile', async () => {
  const h = harness({ responses: [get()] });
  await assert.rejects(h.profile(state.projectId), /Chưa tải được hồ sơ thành viên/);
  assert.ok(h.calls[0].url.endsWith('?workflow=1'));
});

test('a second staging browser sees a saved amenity without reloading or writing', async () => {
  const label = "TL6-23";
  const response = (etag, amenities, revision) => new Response(JSON.stringify({
    ...state,
    storage: { ...state.storage, [key]: JSON.stringify({ [label]: { amenity1Id: amenities } }) },
    unitRevisions: { [label]: revision },
  }), { headers: { "x-plotflow-state-etag": etag, "x-plotflow-state-role": "editor" } });
  const h = harness({ responses: [
    response('"before"', 'park', 'v1'), response('"after"', 'pool', 'v2'), new Response(null, { status: 304 }),
  ] });
  await h.bootstrap();
  assert.equal(await h.refresh(state.projectId), true);
  assert.equal(JSON.parse(h.data.get(key))[label].amenity1Id, 'pool');
  assert.equal(h.calls[1].opts.headers["If-None-Match"], '"before"');
  assert.equal(await h.refresh(state.projectId), false);
  assert.equal(h.calls[2].opts.headers["If-None-Match"], '"after"');
  assert.ok(h.calls.every(call => !['PATCH', 'PUT'].includes(call.opts.method)));
});

test('staging cloud refresh archives the local draft and adopts the saved value for a conflicting amenity', async () => {
  const stored = amenity1Id => ({ ...state, storage: { ...state.storage,
    [key]: JSON.stringify({ "TL6-23": { amenity1Id } }) }, unitRevisions: { "TL6-23": "rev" } });
  const headers = etag => ({ "x-plotflow-state-etag": etag });
  const h = harness({ responses: [
    new Response(JSON.stringify(stored("park")), { headers: headers('"base"') }),
    new Response(JSON.stringify(stored("pool")), { headers: headers('"remote"') }),
  ] });
  await h.bootstrap();
  const draft = stored("garden").storage[key];
  h.window.localStorage.setItem(key, draft);
  assert.equal(await h.refresh(state.projectId), true);
  assert.equal(h.data.get(key), stored("pool").storage[key]);
  assert.equal(h.recovery()[0].storage[key], draft);
  assert.equal(h.review(), null);
  assert.equal(h.window.__plotflowCloudStateStatus.status, "recovery_archived");
  assert.equal(await h.flush(), true);
  assert.equal(h.calls.length, 2);
});

test('staging opens the verified cloud version and keeps an unversioned local draft independently', async () => {
  const code = "TL6-23";
  const local = JSON.stringify({ [code]: { amenity2Id: "older device draft" } });
  const cloud = JSON.stringify({ [code]: { amenity2Id: "shared garden" } });
  const h = harness({ local: { [key]: local }, responses: [
    new Response(JSON.stringify({ ...state, storage: { [key]: cloud }, unitRevisions: { [code]: "rev-now" } }),
      { headers: { "x-plotflow-state-etag": '"latest"' } }),
  ] });
  await h.bootstrap();
  assert.equal(h.data.get(key), cloud);
  assert.equal(h.recovery()[0].storage[key], local);
  assert.equal(h.window.__plotflowCloudStateStatus.status, 'recovery_archived');
  assert.equal(h.review(), null);
  assert.equal(h.calls.length, 1);
});

test('an outdated unit PATCH merges two different amenity slots and retries the current version', async () => {
  const code = "TL6-23";
  const initial = { amenity1Id: "a", amenity2Id: "b" };
  const snapshot = (unit, revision) => new Response(JSON.stringify({
    ...state, storage: { ...state.storage, [key]: JSON.stringify({ [code]: unit }) },
    unitRevisions: { [code]: revision },
  }), { headers: { "x-plotflow-state-etag": `"${revision}"` } });
  const h = harness({ responses: [
    snapshot(initial, "base"),
    Response.json({ error: "unit_conflict", unitCodes: [code] }, { status: 412 }),
    snapshot({ ...initial, amenity2Id: "new-b" }, "remote"),
    snapshot({ amenity1Id: "new-a", amenity2Id: "new-b" }, "saved"),
  ] });
  await h.bootstrap();
  h.window.localStorage.setItem(key, JSON.stringify({ [code]: { ...initial, amenity1Id: "new-a" } }));
  assert.equal(await h.flush(), true);
  assert.equal(h.calls[3].opts.method, "PATCH");
  const change = JSON.parse(h.calls[3].opts.body).changes[0];
  assert.equal(change.revision, "remote");
  assert.deepEqual(change.data[key], { amenity1Id: "new-a", amenity2Id: "new-b" });
});

test("stale amenity PATCH keeps both browsers on the saved value and never sends the conflicting draft again", async () => {
  const code = "TL6-23";
  const storage = amenity1Id => ({ ...state.storage, [key]: JSON.stringify({ [code]: { amenity1Id } }) });
  const snapshot = (amenity1Id, revision) => Response.json({
    ...state, storage: storage(amenity1Id), unitRevisions: { [code]: revision },
  }, { headers: { "x-plotflow-state-etag": `"${revision}"`, "x-plotflow-state-role": "editor" } });
  const h = harness({ responses: [
    snapshot("park", "base"),
    Response.json({ error: "unit_conflict", unitCodes: [code] }, { status: 412 }),
    snapshot("garden", "saved"),
    snapshot("pool", "newer"),
  ] });
  await h.bootstrap();
  h.window.localStorage.setItem(key, storage("lake")[key]);
  assert.equal(await h.flush(), true);
  assert.equal(h.data.get(key), storage("garden")[key]);
  assert.equal(h.recovery()[0].storage[key], storage("lake")[key]);
  assert.equal(h.review(), null);
  assert.equal(h.calls.length, 3);
  assert.equal(await h.refresh(state.projectId), true);
  assert.equal(h.data.get(key), storage("pool")[key]);
  assert.equal(h.calls.filter(call => call.opts.method === "PATCH").length, 1);
});

test("a conflicting amenity stays in review if the browser cannot retain the draft", async () => {
  const code = "TL6-23";
  const storage = amenity2Id => ({ ...state.storage, [key]: JSON.stringify({ [code]: { amenity2Id } }) });
  const snapshot = (amenity2Id, revision) => Response.json({
    ...state, storage: storage(amenity2Id), unitRevisions: { [code]: revision },
  }, { headers: { "x-plotflow-state-etag": `"${revision}"` } });
  const h = harness({
    rejectWrite: name => name.startsWith("plotflow-cloud-recovery-drafts:"),
    responses: [snapshot("park", "base"), snapshot("garden", "saved")],
  });
  await h.bootstrap();
  h.window.localStorage.setItem(key, storage("lake")[key]);
  assert.equal(await h.refresh(state.projectId), false);
  assert.equal(h.data.get(key), storage("lake")[key]);
  assert.equal(h.review().remote.storage[key], storage("garden")[key]);
  assert.equal(h.window.__plotflowCloudStateStatus.status, "manual_migration_required");
});
