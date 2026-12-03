import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/index.js';
import { profileView, readWorkflow, updateArtwork, WORKFLOW_KEY } from '../src/artwork-workflow.js';

const lin = { id: 'linh', name: 'Linh' };
const rev = { id: 'phong', name: 'Phong' };
const at = '2026-12-01T02:30:00Z';
const payload = (action, unit = 'AS85-34', digit = '1', firstPrice = '12.5 tỷ') => ({
  action, unit, revision: digit.repeat(64), prices: [firstPrice, '', '', '', ''],
});

test('badges count approvals by a teammate, five distinct first-pass units, and approved price updates', () => {
  const w = readWorkflow({});
  for (let i = 1; i <= 5; i++) {
    const unit = 'AS85-' + i;
    assert.equal(updateArtwork(w, payload('submit', unit), lin, at).status, 200);
    assert.equal(updateArtwork(w, payload('approve', unit), rev, at).status, 200);
  }
  assert.deepEqual(profileView(w, lin, 'editor').badges, ['first_approval', 'first_pass_five']);
  assert.equal(updateArtwork(w, payload('submit', 'AS85-1'), lin, at).status, 409);
  assert.equal(updateArtwork(w, payload('submit', 'AS85-1', '2', '12.8 tỷ'), lin, at).status, 200);
  assert.equal(updateArtwork(w, payload('approve', 'AS85-1', '2'), rev, at).status, 409);
  assert.equal(updateArtwork(w, payload('approve', 'AS85-1', '2', '12.8 tỷ'), rev, at).status, 200);
  assert.deepEqual(profileView(w, lin, 'editor').badges, ['first_approval', 'first_pass_five', 'price_refresh']);
  assert.equal(profileView(w, rev, 'editor', 'AS85-1').artwork.approved.approvedBy.name, 'Phong');
});

test('returns and self approvals break the first-pass streak', () => {
  const w = readWorkflow({});
  for (let i = 1; i <= 5; i++) {
    const unit = 'AS85-' + i;
    updateArtwork(w, payload('submit', unit), lin, at);
    updateArtwork(w, payload('approve', unit), i === 3 ? lin : rev, at);
  }
  updateArtwork(w, payload('submit'), lin, at);
  assert.equal(updateArtwork(w, payload('return'), rev, at).status, 200);
  assert.equal(updateArtwork(w, payload('submit'), lin, at).status, 409);
  assert.equal(updateArtwork(w, payload('submit', 'AS85-34', '2'), lin, at).status, 200);
  assert.equal(updateArtwork(w, payload('approve', 'AS85-34', '2'), rev, at).status, 200);
  assert.deepEqual(profileView(w, lin, 'editor').badges, ['first_approval']);
});

test('staging artwork workflow uses authenticated roles and protects PostgreSQL review records', async () => {
  const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
  const url = origin + '/v1/projects/vinhomes-saigon-park/state';
  let state = { version: 1, projectId: 'vinhomes-saigon-park', storage: { layout: '{}' } };
  let version = 1;
  const etag = () => `"v${version}"`;
  const acl = JSON.stringify({ 'vinhomes-saigon-park': {
    'member@example.org': 'editor', 'reviewer@example.org': 'admin', 'viewer@example.org': 'viewer',
  } });
  const env = { PROJECT_ACL_JSON: acl, HYPERDRIVE: {}, POSTGRES_STATE_PROJECTS: 'vinhomes-saigon-park', ALLOWED_ORIGINS: origin };
  const app = createApp({
    authenticate: async req => ({ id: req.headers.get('Test-Email'), name: 'Tên đã xác thực', email: req.headers.get('Test-Email') }),
    readPostgres: async () => ({ status: 200, state, etag: etag() }),
    writePostgres: async (_env, _project, data, tag) => {
      if (tag !== etag()) return { status: 412 };
      state = data;
      version++;
      return { status: 200, etag: etag() };
    },
  });
  const send = (path, method, body, email='member@example.org', version=etag()) => app(new Request(url + path, {
    method, headers: { Origin: origin, 'Test-Email': email, 'If-Match': version },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), env);
  const viewer = await send('', 'GET', undefined, 'viewer@example.org');
  assert.equal(viewer.headers.get('x-plotflow-state-role'), 'viewer');
  const input = { ...payload('submit'), actor: { name: 'Giả mạo' } };
  assert.equal((await send('?workflow=1', 'POST', input, 'viewer@example.org')).status, 403);
  assert.equal((await send('?workflow=1', 'POST', input, 'member@example.org', '"stale"')).status, 412);
  const response = await send('?workflow=1', 'POST', input);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).artwork.pending.actor.name, 'Tên đã xác thực');
  const original = state.storage[WORKFLOW_KEY];
  assert.equal((await send('', 'PUT', { ...state, storage: { layout: '{"next":1}', [WORKFLOW_KEY]: '{"forged":true}' } })).status, 200);
  assert.equal(state.storage[WORKFLOW_KEY], original);
  const profile = await send('?workflow=1&unit=AS85-34', 'GET');
  const details = await profile.json();
  assert.equal(details.actor.name, 'Tên đã xác thực');
  assert.equal(details.contributions.length, 1);
  assert.equal((await app(new Request(url + '?workflow=1', {
    method: 'POST', headers: { 'Test-Email': 'member@example.org' },
    body: JSON.stringify(input),
  }), env)).status, 403);
  assert.equal((await send('?workflow=1', 'POST', payload('return'), 'reviewer@example.org')).status, 200);
  assert.equal((await send('?workflow=1', 'POST', payload('submit', 'AS85-34', '2'))).status, 200);
  assert.equal((await send('?workflow=1', 'POST', payload('approve', 'AS85-34', '2'), 'reviewer@example.org')).status, 200);
  const approved = await send('?workflow=1&unit=AS85-34', 'GET', undefined, 'viewer@example.org');
  assert.equal((await approved.json()).artwork.approved.revision, '2'.repeat(64));
});
