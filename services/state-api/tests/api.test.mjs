import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/index.js';
import { projectRole } from '../src/auth.js';

const state = { version: 1, projectId: 'project-a', storage: { 'layout': '{}' } };
const env = {
  ALLOWED_ORIGINS: 'https://staging.example.org',
  PROJECT_ACL_JSON: JSON.stringify({
    'project-a': {
      'viewer@example.org': 'viewer',
      'editor@example.org': 'editor',
      'admin@example.org': 'admin',
    },
  }),
};
const url = 'https://api.example.net/v1/projects/project-a/state';
const user = (email) => async () => email ? { id: email, email } : null;
const handler = (email, overrides = {}) => createApp({
  authenticate: user(email),
  read: async () => ({ status: 200, etag: '"v1"', state }),
  write: async () => ({ status: 201, etag: '"v2"' }),
  ...overrides,
});
const request = (method, body, headers = {}) => new Request(url, {
  method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

test('unauthenticated and non-members cannot read project state', async () => {
  assert.equal((await handler(null)(request('GET'), env)).status, 401);
  assert.equal((await handler('stranger@example.org')(request('GET'), env)).status, 403);
});
test('viewer can read but cannot write', async () => {
  const app = handler('viewer@example.org');
  const response = await app(request('GET'), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('etag'), '"v1"');
  assert.deepEqual(await response.json(), state);
  assert.equal((await app(request('PUT', state, { 'If-Match': '"v1"' }), env)).status, 403);
});
test('editor can write only with a concrete previous ETag', async () => {
  const app = handler('editor@example.org');
  assert.equal((await app(request('PUT', state), env)).status, 428);
  assert.equal((await app(request('PUT', state, { 'If-Match': '*' }), env)).status, 428);
  const result = await app(request('PUT', state, { 'If-Match': '"v1"' }), env);
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('etag'), '"v2"');
});
test('stale version returns conflict, never retries blind overwrite', async () => {
  const app = handler('admin@example.org', { write: async () => ({ status: 412 }) });
  const result = await app(request('PUT', state, { 'If-Match': '"stale"' }), env);
  assert.equal(result.status, 412);
  assert.equal((await result.json()).error, 'version_conflict');
});
test('invalid project payload and oversized state are rejected', async () => {
  const app = handler('editor@example.org');
  assert.equal((await app(request('PUT', { ...state, projectId: 'project-b' }, { 'If-Match': '"v1"' }), env)).status, 400);
  const huge = { ...state, storage: { layout: 'x'.repeat(300_000) } };
  assert.equal((await app(request('PUT', huge, { 'If-Match': '"v1"' }), env)).status, 413);
});
test('unknown project, forbidden origins and missing routes are denied', async () => {
  const app = handler('admin@example.org');
  assert.equal((await app(new Request(url.replace('project-a','project-b')), env)).status, 403);
  assert.equal((await app(request('GET', undefined, { Origin: 'https://evil.example' }), env)).status, 403);
  assert.equal((await app(new Request('https://api.example.net/unknown'), env)).status, 404);
});
test('ACL is explicit per email and project', () => {
  assert.equal(projectRole(env, 'project-a', { email: 'editor@example.org' }), 'editor');
  assert.equal(projectRole(env, 'project-b', { email: 'editor@example.org' }), null);
});

test('production uses its own audience and project ACL, with the same ETag requirements', async () => {
  const prod = 'https://plotflow.phongtran.tech';
  const config = {
    ...env,
    ACCESS_AUD: 'staging-audience',
    PRODUCTION_ACCESS_AUD: 'production-audience',
    PRODUCTION_PROJECT_ACL_JSON: JSON.stringify({ 'project-a': { 'production@example.org': 'editor' } }),
  };
  const app = handler(null, {
    authenticate: async (req, variables) => req.headers.get('X-Test-Audience') === variables.ACCESS_AUD
      ? { email: req.headers.get('X-Test-Email') } : null,
  });
  const access = (audience, email) => ({ 'X-Test-Audience': audience, 'X-Test-Email': email });
  const prodRequest = (method, headers) => new Request(prod + new URL(url).pathname, {
    method, headers: { Origin: prod, ...headers },
    ...(method === 'PUT' ? { body: JSON.stringify(state) } : {}),
  });
  const editor = access('production-audience', 'production@example.org');
  assert.equal((await app(prodRequest('GET', access('staging-audience', 'editor@example.org')), config)).status, 401);
  assert.equal((await app(prodRequest('GET', access('production-audience', 'editor@example.org')), config)).status, 403);
  assert.equal((await app(request('GET', undefined, editor), config)).status, 401);
  assert.equal((await app(request('GET', undefined, access('staging-audience', 'editor@example.org')), config)).status, 200);
  assert.equal((await app(prodRequest('GET', editor), config)).headers.get('x-plotflow-state-etag'), '"v1"');
  assert.equal((await app(prodRequest('PUT', editor), config)).status, 428);
  assert.equal((await app(prodRequest('PUT', { ...editor, 'If-Match': '"v1"' }), config)).headers.get('x-plotflow-state-etag'), '"v2"');
});

test('missing Access verification settings give a specific non-secret diagnostic', async () => {
  const app = createApp({ authenticate: async (_request, variables) => {
    const { AccessConfigError } = await import('../src/auth.js');
    if (!variables.ACCESS_AUD) throw new AccessConfigError();
  } });
  const result = await app(request('GET'), env);
  assert.equal(result.status, 503);
  assert.equal((await result.json()).error, 'access_config_invalid');
});

test('staging test page renders without exposing credentials', async () => {
  const response = await createApp()(new Request('https://api.example.net/test'), {});
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  const html = await response.text();
  assert.match(html, /Thử chống ghi đè/);
  assert.doesNotMatch(html, /sig=|ACCESS_AUD|AZURE_BLOB_URLS_JSON.*=/);
});

test('inline staging UI script is valid JavaScript and buttons can bind', async () => {
  const { testPage } = await import('../src/test-page.js');
  const start = testPage.indexOf('<script type="module">');
  const end = testPage.indexOf('</script>', start);
  const script = start >= 0 && end > start ? testPage.slice(start + '<script type="module">'.length, end) : null;
  assert.ok(script, 'Expected inline test UI module');
  const { Script } = await import('node:vm');
  assert.doesNotThrow(() => new Script(script), 'Inline UI module must parse');
  assert.ok(script.includes("addEventListener('click',read)"));
});

test('diagnostics reports only configuration presence without revealing credentials', async () => {
  const config = {
    ACCESS_TEAM_DOMAIN: 'https://team-123.cloudflareaccess.com',
    ACCESS_AUD: 'private-audience-id',
    PROJECT_ACL_JSON: '{"project-a":{}}',
    AZURE_BLOB_URLS_JSON: '{"project-a":"https://private.example/?sig=secret"}',
  };
  const response = await createApp()(new Request('https://api.example.net/diagnostics'), config);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result, {
    accessTeamConfigured: true,
    accessAudienceConfigured: true,
    projectPermissionsConfigured: true,
    stagingStorageConfigured: true,
  });
  assert.doesNotMatch(JSON.stringify(result), /private-audience-id|secret|team-123/);
});

test('same-origin browser PUT succeeds while foreign origins remain forbidden', async () => {
  const app = handler('editor@example.org');
  const same = await app(request('PUT', state, {
    'If-Match': '"v1"',
    Origin: 'https://api.example.net',
  }), env);
  assert.equal(same.status, 200);
  const other = await app(request('PUT', state, {
    'If-Match': '"v1"',
    Origin: 'https://untrusted.example.org',
  }), env);
  assert.equal(other.status, 403);
  assert.equal((await other.json()).error, 'origin_not_allowed');
});

test('credentialed CORS exposes the strong ETag required by the browser client', async () => {
  const app = handler('editor@example.org');
  const stagingOrigin = 'https://staging.example.org';
  const get = await app(request('GET', undefined, { Origin: stagingOrigin }), env);
  assert.equal(get.status, 200);
  assert.equal(get.headers.get('access-control-allow-origin'), stagingOrigin);
  assert.equal(get.headers.get('access-control-allow-credentials'), 'true');
  assert.match(get.headers.get('access-control-expose-headers'), /x-plotflow-state-etag/);

  const options = await app(request('OPTIONS', undefined, { Origin: stagingOrigin }), env);
  assert.equal(options.status, 204);
  assert.equal(options.headers.get('access-control-allow-credentials'), 'true');
  assert.match(options.headers.get('access-control-allow-headers'), /if-match/i);
});

test('missing and invalid If-Match are diagnosed without leaking actual ETags', async () => {
  const app = handler('editor@example.org');
  const missing = await app(request('PUT', state), env);
  assert.equal(missing.status, 428);
  assert.equal((await missing.json()).reason, 'missing_if_match');
  const invalid = await app(request('PUT', state, { 'If-Match': '0x1234' }), env);
  assert.equal(invalid.status, 428);
  assert.equal((await invalid.json()).reason, 'invalid_if_match_format');
});

test('quoted Azure ETags with ordinary letters are accepted for conditional updates', async () => {
  let etag = '"0x8DF2B6005A8ABEA"';
  const app = handler('editor@example.org', { read: async () => ({ status: 200, state, etag }) });
  for (const tag of ['"0x8DF2B6005A8ABEA"', '"anAzureVersion"']) {
    etag = tag;
    const result = await app(request('PUT', state, { 'If-Match': tag }), env);
    assert.equal(result.status, 200, 'strong quoted ETag must be accepted');
  }
  const weak = await app(request('PUT', state, { 'If-Match': 'W/"0x8DF2B6005A8ABEA"' }), env);
  assert.equal(weak.status, 428, 'weak validators are not accepted for conditional writes');
});

test('invalid ETag reveals safe shape metadata only', async () => {
  const app = handler('editor@example.org');
  const response = await app(request('PUT', state, { 'If-Match': 'W/"secret-version"' }), env);
  assert.equal(response.status, 428);
  const result = await response.json();
  assert.equal(result.etagShape.weak, true);
  assert.equal(result.etagShape.length, 18);
  assert.doesNotMatch(JSON.stringify(result), /secret-version/);
});

test('GET sends Azure version in dedicated header alongside ETag', async () => {
  const app = handler('editor@example.org');
  const response = await app(request('GET'), env);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('x-plotflow-state-etag'), '"v1"');
  assert.equal(response.headers.get('etag'), '"v1"');
});

test('Preview disables both state GET and PUT even when credentials and ACL are provided', async () => {
  let reads = 0;
  let writes = 0;
  const preview = createApp({
    authenticate: user('admin@example.org'),
    read: async () => { reads++; return { status: 200, etag: '"v1"', state }; },
    write: async () => { writes++; return { status: 201 }; },
  });
  const previewEnv = {
    ...env,
    PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS: '1',
    AZURE_BLOB_URLS_JSON: JSON.stringify({ 'project-a': 'https://storage.blob.core.windows.net/plotflow-state-private/project-a/state.json?sp=rw&sr=b&spr=https&sig=not-real' }),
  };
  for (const method of ['GET', 'PUT']) {
    const response = await preview(request(method, method === 'PUT' ? state : undefined, method === 'PUT' ? { 'If-Match': '"v1"' } : {}), previewEnv);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'preview_state_disabled');
  }
  assert.equal(reads, 0);
  assert.equal(writes, 0);
  const health = await preview(new Request('https://api.example.net/health'), previewEnv);
  assert.equal(health.status, 200);
});

test('same-origin staging uses the UI audience and only the staging ACL', async () => {
  const staging = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
  const config = {
    ...env,
    ACCESS_AUD: 'direct-api-audience',
    STAGING_UI_ACCESS_AUD: 'staging-ui-audience',
    PRODUCTION_ACCESS_AUD: 'production-audience',
  };
  const app = handler(null, {
    authenticate: async (req, variables) => req.headers.get('X-Test-Audience') === variables.ACCESS_AUD
      ? { email: req.headers.get('X-Test-Email') } : null,
    write: async (_env, _project, _body, etag) => ({ status: etag === '"v1"' ? 201 : 412, etag: '"v2"' }),
  });
  const uiRequest = (method, audience, email, headers) => new Request(staging + new URL(url).pathname, {
    method, headers: { Origin: staging, 'X-Test-Audience': audience, 'X-Test-Email': email, ...headers },
    ...(method === 'PUT' ? { body: JSON.stringify(state) } : {}),
  });
  const editor = (method, headers) => uiRequest(method, 'staging-ui-audience', 'editor@example.org', headers);
  assert.equal((await app(editor('GET'), config)).headers.get('x-plotflow-state-etag'), '"v1"');
  assert.equal((await app(editor('PUT'), config)).status, 428);
  assert.equal((await app(editor('PUT', { 'If-Match': '"stale"' }), config)).status, 412);
  assert.equal((await app(editor('PUT', { 'If-Match': '"v1"' }), config)).status, 200);
  assert.equal((await app(editor('GET', { Origin: 'https://staging.example.org' }), config)).status, 403);
  assert.equal((await app(uiRequest('PUT', 'staging-ui-audience', 'viewer@example.org', { 'If-Match': '"v1"' }), config)).status, 403);
  assert.equal((await app(uiRequest('GET', 'direct-api-audience', 'editor@example.org'), config)).status, 401);
  assert.equal((await app(uiRequest('GET', 'production-audience', 'editor@example.org'), config)).status, 401);
  assert.equal((await app(request('GET', undefined, { 'X-Test-Audience': 'staging-ui-audience', 'X-Test-Email': 'editor@example.org' }), config)).status, 401);
});

test('explicit design save attributes the authenticated editor and preserves sales state', async () => {
  const projectId = 'vinhomes-saigon-park';
  const endpoint = 'https://plotflow.phongtran.tech/v1/projects/' + projectId + '/state';
  const key = 'plotflow-lot-overlays-r1-v9';
  const sales = 'plotflow:' + projectId + ':sales-source:v1';
  const meta = 'plotflow-design-save-meta-v1';
  const settings = {
    ...env,
    PRODUCTION_PROJECT_ACL_JSON: JSON.stringify({ [projectId]: { 'editor@example.org': 'editor', 'viewer@example.org': 'viewer' } }),
  };
  let stored = { version: 1, projectId, storage: { [key]: '{}', [sales]: 'current sales' } };
  let etag = '"initial"';
  let writes = 0;
  const methods = {
    read: async () => ({ status: 200, state: stored, etag }),
    write: async (_env, project, patch, version) => {
      assert.equal(project, projectId);
      assert.equal(version, etag);
      stored = patch;
      etag = '"new"';
      writes++;
      return { status: 200, etag };
    },
  };
  const actor = createApp({ ...methods, authenticate: async () => ({ id: 'editor', email: 'editor@example.org', name: 'Phong QA' }) });
  const requestSave = (changes, version = '"initial"') => new Request(endpoint + '?design-save=1', {
    method: 'PUT', headers: { 'If-Match': version, Origin: new URL(endpoint).origin }, body: JSON.stringify({ changes, by: 'Forged' }),
  });
  const initial = await actor(new Request(endpoint), settings);
  assert.equal(initial.headers.get('x-plotflow-design-save'), '1');
  assert.equal((await handler('viewer@example.org', methods)(requestSave({ [key]: '{"A1":{}}' }), settings)).status, 403);
  assert.equal((await actor(requestSave({ [sales]: '{}' }), settings)).status, 400);
  const saved = await actor(requestSave({ [key]: '{"A1":{}}' }), settings);
  assert.equal(saved.status, 200);
  const snapshot = await saved.json();
  const author = JSON.parse(snapshot.storage[meta]);
  assert.equal(author.by, 'Phong QA');
  assert.equal(author.at, snapshot.updatedAt);
  assert.equal(snapshot.storage[sales], 'current sales');
  assert.equal(snapshot.storage[key], '{"A1":{}}');
  assert.equal((await actor(requestSave({ [key]: null }), settings)).status, 412);
  assert.equal(writes, 1);
  const ordinary = new Request(endpoint, {
    method: 'PUT', headers: { 'If-Match': etag },
    body: JSON.stringify({ ...stored, storage: { ...stored.storage, [meta]: '{"by":"Forged"}' } }),
  });
  assert.equal((await actor(ordinary, settings)).status, 200);
  assert.equal(stored.storage[meta], snapshot.storage[meta]);
});
