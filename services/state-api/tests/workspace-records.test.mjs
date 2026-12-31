import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/index.js';
import { WorkspaceRecords } from '../src/workspace-records.js';

const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const project = 'vinhomes-saigon-park';
const admin = 'admin@example.com';
const editor = 'editor@example.com';
const viewer = 'viewer@example.com';

function fixture(approvals = {}) {
  const objects = new Map();
  const namespace = {
    idFromName: key => key,
    get(key) {
      if (!objects.has(key)) {
        const rows = new Map();
        const store = {
          async get(key) {
            return Array.isArray(key) ? new Map(key.filter(item => rows.has(item)).map(item => [item, rows.get(item)])) : rows.get(key);
          },
          async put(key, value) {
            for (const [name, data] of typeof key === 'string' ? [[key, value]] : Object.entries(key)) rows.set(name, data);
          },
          async list({ prefix, startAfter, limit }) {
            return new Map([...rows].sort(([a], [b]) => a.localeCompare(b)).filter(([key]) =>
              key.startsWith(prefix) && (!startAfter || key > startAfter)).slice(0, limit));
          },
          async delete(key) { return rows.delete(key); },
          transaction: callback => callback(store),
        };
        objects.set(key, new WorkspaceRecords({ storage: store }));
      }
      return { fetch: (url, options) => objects.get(key).fetch(new Request(url, options)) };
    },
  };
  const env = {
    WORKSPACE_RECORDS: namespace,
    PLOTFLOW_ISOLATED_VSP: '1',
    PROJECT_ACL_JSON: JSON.stringify({ [project]: { [admin]: 'admin', [editor]: 'editor', [viewer]: 'viewer' } }),
  };
  const app = createApp({
    authenticate: async request => {
      const email = request.headers.get('X-Test-Email');
      return email ? { email, id: email } : null;
    },
    read: async () => ({ status: 200, etag: '"example"', state: { version: 1, projectId: project, storage: {} } }),
    readPostgres: async () => ({ status: 200, state: { storage: {
      'plotflow-artwork-workflow-v1': JSON.stringify({ units: approvals }),
    } } }),
  });
  return (path, email, { method = 'GET', body, requestOrigin = origin, host = origin, headers = {} } = {}) => app(
    new Request(`${host}/v1/projects/${project}/${path}`, {
      method, body: body instanceof Uint8Array ? body : body && JSON.stringify(body),
      headers: { ...headers, ...(email && { 'X-Test-Email': email }), ...(method !== 'GET' && { Origin: requestOrigin }) },
    }),
    env,
  );
}

test('members update only their own profile and see their effective role', async () => {
  const request = fixture();
  assert.equal((await request('profile', null)).status, 401);
  assert.equal((await request('profile', 'outsider@example.com')).status, 403);
  assert.equal((await request('profile', editor, { host: 'https://example.com' })).status, 404);
  const profile = { name: 'Hà Nguyễn', avatar: 'rings', language: 'vi', role: 'admin', email: admin };
  assert.equal((await request('profile', viewer, { method: 'POST', body: profile, requestOrigin: 'https://example.com' })).status, 403);
  assert.equal((await request('profile', viewer, { method: 'POST', body: { ...profile, avatar: 'unknown' } })).status, 400);
  const saved = await request('profile', viewer, { method: 'POST', body: profile });
  assert.deepEqual(await saved.json(), { email: viewer, name: 'Hà Nguyễn', avatar: 'rings', language: 'vi', role: 'viewer' });
  assert.deepEqual(await (await request('profile', viewer)).json(), { email: viewer, name: 'Hà Nguyễn', avatar: 'rings', language: 'vi', role: 'viewer' });
  assert.equal((await (await request('profile', admin)).json()).name, 'admin');
});

test('only admin manages the allowlist and revocation applies to subsequent workspace requests', async () => {
  const request = fixture();
  assert.equal((await request('members', editor)).status, 403);
  const change = (email, role) => request('members', admin, { method: 'POST', body: { email, role } });
  assert.equal((await change(admin, 'revoked')).status, 400);
  assert.equal((await change('unknown@example.com', 'editor')).status, 400);
  assert.equal((await change(editor, 'viewer')).status, 200);
  assert.equal((await (await request('profile', editor)).json()).role, 'viewer');
  assert.equal((await change(editor, 'revoked')).status, 200);
  assert.equal((await request('state', editor)).status, 403);
  assert.equal((await request('profile', editor)).status, 403);
  assert.equal((await change(editor, 'editor')).status, 200);
  assert.equal((await request('state', editor)).status, 200);
});

test('named PNG versions are immutable, retry-safe and specific to a lot', async () => {
  const request = fixture();
  const bytes = new Uint8Array(620_000);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = new DataView(bytes.buffer);
  png.setUint32(8, 13);
  png.setUint32(12, 0x49484452);
  png.setUint32(16, 1080);
  png.setUint32(20, 1920);
  const route = 'units/TL6-23/versions';
  const id = crypto.randomUUID();
  const save = (email, name, body = bytes) => request(route, email, {
    method: 'POST', headers: { 'Content-Type': 'image/png', 'X-PlotFlow-Version': id, 'X-PlotFlow-Version-Name': encodeURIComponent(name) },
    body,
  });
  assert.equal((await save(viewer, 'Bản gửi sales')).status, 403);
  assert.equal((await save(editor, 'Bản gửi sales', new Uint8Array(4))).status, 400);
  const version = await (await save(editor, 'Bản gửi sales')).json();
  assert.equal(version.name, 'Bản gửi sales');
  assert.deepEqual(await (await save(editor, 'Tên khác')).json(), version);
  assert.equal((await save(admin, 'Ảnh khác')).status, 409);
  const list = await (await request(route, viewer)).json();
  assert.deepEqual(list.versions, [version]);
  assert.equal((await request('units/TL6-24/versions/' + id, viewer)).status, 404);
  const image = await request(route + '/' + id, viewer);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(new Uint8Array(await image.arrayBuffer()), bytes);
});


test('Sales can only retrieve the published approved PNG and loses access when the price changes', async () => {
  const revision = 'a'.repeat(64);
  const prices = ['4.123', '5.123', '—', '—', '—'];
  const approvals = {};
  const request = fixture(approvals);
  assert.equal((await request('members', admin, { method: 'POST', body: { email: viewer, role: 'sales' } })).status, 200);
  assert.equal((await request('state', viewer)).status, 403);
  assert.equal((await request('units/TL6-23/versions', viewer)).status, 403);
  const id = crypto.randomUUID();
  const release = { action: 'publish', id, code: 'TL6-23', currentRevision: revision };
  const publish = body => request('sales', editor, { method: 'POST', body });
  assert.equal((await request('sales', viewer, { method: 'POST', body: release })).status, 403);
  const bytes = new Uint8Array(33);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = new DataView(bytes.buffer);
  png.setUint32(8, 13); png.setUint32(12, 0x49484452);
  png.setUint32(16, 1080); png.setUint32(20, 1920);
  const save = await request('units/TL6-23/versions', editor, {
    method: 'POST', body: bytes, headers: { 'Content-Type': 'image/png', 'X-PlotFlow-Version': id,
      'X-PlotFlow-Version-Name': 'Customer', 'X-PlotFlow-Artwork-Revision': revision },
  });
  assert.equal(save.status, 201);
  assert.equal((await publish(release)).status, 409);
  approvals['TL6-23'] = { approved: { revision, prices } };
  assert.equal((await publish({ ...release, currentRevision: 'b'.repeat(64) })).status, 409);
  assert.equal((await request('sales/TL6-23/' + id, viewer)).status, 404);
  assert.equal((await publish(release)).status, 200);
  assert.equal((await (await request('sales', viewer)).json()).items.length, 1);
  assert.deepEqual(new Uint8Array(await (await request('sales/TL6-23/' + id, viewer)).arrayBuffer()), bytes);
  assert.equal((await publish({ action: 'check-prices', entries: [{ code: 'TL6-23', id, prices }] })).status, 200);
  assert.equal((await request('sales/TL6-23/' + id, viewer)).status, 200);
  assert.equal((await publish({ action: 'check-prices', entries: [{ code: 'TL6-23', id, prices: ['4.124', ...prices.slice(1)] }] })).status, 200);
  assert.equal((await request('sales/TL6-23/' + id, viewer)).status, 404);
  assert.equal((await request('units/TL6-23/versions/' + id, editor)).status, 200);
});

test('staging release review is admin-only and rejects stale or incomplete approvals', async () => {
  const request = fixture();
  const path = 'release-review';
  const item = { id: 'sharp-export', title: 'Xuất nét', screen: 'detail', status: 'review',
    notes: 'Xem nét chữ khi xuất 2×', checks: [{ label: 'Chữ rõ', done: false }] };
  const save = (email, revision, update, options = {}) =>
    request(path, email, { method: 'POST', body: { revision, items: [update] }, ...options });
  assert.deepEqual(await (await request(path, admin)).json(), { revision: 0, items: null });
  assert.equal((await request(path, null)).status, 401);
  assert.equal((await request(path, viewer)).status, 403);
  assert.equal((await request(path, admin, { host: 'https://plotflow.phongtran.tech' })).status, 404);
  assert.equal((await save(editor, 0, item)).status, 403);
  assert.equal((await save(admin, 0, item, { requestOrigin: 'https://example.org' })).status, 403);
  assert.equal((await save(admin, 0, { ...item, status: 'approved' })).status, 400);
  const first = await (await save(admin, 0, item)).json();
  assert.equal(first.revision, 1);
  assert.equal(first.updatedBy, 'admin');
  assert.equal((await save(admin, 0, { ...item, notes: 'stale overwrite' })).status, 409);
  const approved = { ...item, status: 'approved', checks: [{ label: 'Chữ rõ', done: true }] };
  assert.equal((await save(admin, 1, approved)).status, 200);
  const latest = await (await request(path, admin)).json();
  assert.equal(latest.revision, 2);
  assert.deepEqual(latest.items, [approved]);
});
