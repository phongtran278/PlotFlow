import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/index.js';
import { WorkspaceRecords } from '../src/workspace-records.js';

const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const project = 'vinhomes-saigon-park';
const admin = 'admin@example.com';
const editor = 'editor@example.com';
const viewer = 'viewer@example.com';

function fixture() {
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
