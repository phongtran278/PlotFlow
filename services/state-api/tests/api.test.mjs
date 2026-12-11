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

test('Postgres routing is opt-in per project and never falls back after selection', async () => {
  const postgres = { HYPERDRIVE: {}, POSTGRES_STATE_PROJECTS: 'other, project-a' };
  const calls = [];
  let blobWrites = 0;
  const app = handler('editor@example.org', {
    readPostgres: async (binding, projectId) => {
      assert.equal(binding, postgres.HYPERDRIVE);
      calls.push(projectId);
      return { status: 200, etag: '"pg-current"', state };
    },
    writePostgres: async () => { throw Error('unavailable'); },
    write: async () => { blobWrites++; return { status: 201 }; },
  });
  assert.equal((await app(request('GET'), env)).headers.get('etag'), '"v1"');
  assert.equal((await app(request('GET'), { ...env, ...postgres })).headers.get('etag'), '"pg-current"');
  assert.equal((await app(request('PUT', state, { 'If-Match': '"pg-current"' }), { ...env, ...postgres })).status, 502);
  assert.equal((await app(request('GET'), { ...env, POSTGRES_STATE_PROJECTS: 'project-a' })).status, 503);
  assert.deepEqual(calls, ['project-a']);
  assert.equal(blobWrites, 0);
});

test('Postgres write diagnostics require project write access and stay disabled in previews', async () => {
  const probe = new Request(url.replace(/state$/, 'diagnostics/postgres'), { method: 'POST' });
  const scope = { ...env, HYPERDRIVE: {} };
  const result = { ok: true, read: 200, write: 200, stale: 412, rolledBack: true };
  const checkState = async () => result;
  assert.equal((await handler('viewer@example.org', { checkState })(probe, scope)).status, 403);
  assert.equal((await handler('editor@example.org', { checkState })(probe, {
    ...scope, PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS: '1',
  })).status, 503);
  assert.deepEqual(await (await handler('editor@example.org', { checkState })(probe, scope)).json(), result);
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
  const app = handler('editor@example.org');
  for (const tag of ['"0x8DF2B6005A8ABEA"', '"anAzureVersion"']) {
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

test('VSP unit verification is read-only and reports aggregate counts to authorized members', async () => {
  const project = 'vinhomes-saigon-park';
  const endpoint = new URL(`/v1/projects/${project}/diagnostics/postgres/units`, url);
  const probe = new Request(endpoint);
  const scope = {
    ...env,
    HYPERDRIVE: {},
    POSTGRES_STATE_PROJECTS: project,
    PROJECT_ACL_JSON: JSON.stringify({ [project]: {
      'viewer@example.org': 'viewer', 'editor@example.org': 'editor',
    } }),
  };
  let calls = 0;
  const result = { ok: true, expectedUnits: 13, storedUnits: 13, matchingUnits: 13 };
  const checkUnitState = async (binding) => {
    assert.equal(binding, scope.HYPERDRIVE);
    calls += 1;
    return result;
  };
  const editor = handler('editor@example.org', { checkUnitState });
  assert.equal((await handler(null, { checkUnitState })(probe, scope)).status, 401);
  assert.equal((await handler('viewer@example.org', { checkUnitState })(probe, scope)).status, 403);
  assert.equal((await editor(new Request(endpoint, { method: 'POST' }), scope)).status, 405);
  assert.equal((await editor(probe, { ...scope, PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS: '1' })).status, 503);
  assert.equal((await editor(probe, { ...scope, POSTGRES_STATE_PROJECTS: '' })).status, 503);
  assert.equal(calls, 0);

  const verified = await editor(probe, scope);
  assert.equal(verified.status, 200);
  assert.equal(verified.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await verified.json(), result);

  const drift = { ...result, ok: false, matchingUnits: 12 };
  const mismatch = await handler('editor@example.org', { checkUnitState: async () => drift })(probe, scope);
  assert.equal(mismatch.status, 409);
  assert.deepEqual(await mismatch.json(), drift);
});

test('unit PATCH requires a VSP editor, valid revisions and unit fields', async () => {
  const project = 'vinhomes-saigon-park';
  const endpoint = new URL(`/v1/projects/${project}/state`, url);
  const scope = {
    ...env, HYPERDRIVE: {}, POSTGRES_STATE_PROJECTS: project,
    PROJECT_ACL_JSON: JSON.stringify({ [project]: {
      'viewer@example.org': 'viewer', 'editor@example.org': 'editor',
    } }),
  };
  const revision = '123e4567-e89b-42d3-a456-426614174000';
  const changes = [{ code: 'TL6-23', revision, data: { 'plotflow-design-assignments-r1': { houseId: 'new' } } }];
  const patch = body => new Request(endpoint, { method: 'PATCH', body: JSON.stringify(body) });
  const updated = { version: 1, projectId: project, storage: {}, unitRevisions: {} };
  let calls = 0;
  const writeUnits = async (binding, actual) => {
    calls++;
    assert.equal(binding, scope.HYPERDRIVE);
    assert.deepEqual(actual, changes);
    return { status: 200, state: updated, etag: '"pg-next"' };
  };
  const editor = handler('editor@example.org', { writeUnits });
  assert.equal((await handler(null, { writeUnits })(patch({ changes }), scope)).status, 401);
  assert.equal((await handler('viewer@example.org', { writeUnits })(patch({ changes }), scope)).status, 403);
  assert.equal((await editor(patch({ changes }), { ...scope, PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS: '1' })).status, 503);
  assert.equal((await editor(patch({ changes: [changes[0], changes[0]] }), scope)).status, 400);
  assert.equal((await editor(patch({ changes: [{ ...changes[0], revision: 'bad' }] }), scope)).status, 400);
  assert.equal((await editor(patch({ changes: [{ ...changes[0], data: { project: {} } }] }), scope)).status, 400);
  assert.equal(calls, 0);
  const saved = await editor(patch({ changes }), scope);
  assert.equal(saved.status, 200);
  assert.equal(saved.headers.get('x-plotflow-state-etag'), '"pg-next"');
  assert.deepEqual(await saved.json(), updated);
  const stale = await handler('editor@example.org', {
    writeUnits: async () => ({ status: 412, conflicts: ['TL6-23'] }),
  })(patch({ changes }), scope);
  assert.equal(stale.status, 412);
  assert.deepEqual(await stale.json(), { error: 'unit_conflict', unitCodes: ['TL6-23'] });
});

test('additional VSP editors are scoped to staging and preserve existing members', async () => {
  const project = 'vinhomes-saigon-park';
  const editor = { email: 'new-editor@example.org' };
  const admin = { email: 'project-admin@example.org' };
  const viewer = { email: 'project-viewer@example.org' };
  const scope = {
    STAGING_UI_ACCESS_AUD: 'staging-aud',
    VSP_STAGING_EDITOR_EMAILS: ' NEW-EDITOR@example.org\nproject-admin@example.org',
    PROJECT_ACL_JSON: JSON.stringify({ [project]: {
      [admin.email]: 'admin', [viewer.email]: 'viewer',
    } }),
  };
  assert.equal(projectRole(scope, project, editor), 'editor');
  assert.equal(projectRole(scope, project, admin), 'admin');
  assert.equal(projectRole(scope, project, viewer), 'viewer');
  assert.equal(projectRole(scope, 'other-project', editor), null);
  assert.equal(projectRole({ ...scope, STAGING_UI_ACCESS_AUD: '' }, project, editor), null);
  assert.equal(projectRole(scope, project, { email: 'prefix-new-editor@example.org' }), null);

  const endpoint = new Request(`https://api.example.net/v1/projects/${project}/state`, {
    method: 'PUT',
    headers: { 'If-Match': '"old"' },
    body: JSON.stringify({ ...state, projectId: project }),
  });
  const updated = await handler(editor.email)(endpoint, scope);
  assert.equal(updated.status, 200);
});

test('production artwork uses its exact project ACL and denies writes by a viewer', async () => {
  const origin = 'https://plotflow.phongtran.tech';
  const project = 'vinhomes-saigon-park';
  const target = origin + '/v1/projects/' + project + '/state?workflow=1';
  const settings = {
    ...env, POSTGRES_STATE_PROJECTS: project, HYPERDRIVE: {},
    PRODUCTION_PROJECT_ACL_JSON: JSON.stringify({ [project]: {
      'viewer@example.org': 'viewer', 'editor@example.org': 'editor',
    } }),
    PROJECT_ACL_JSON: JSON.stringify({ [project]: { 'viewer@example.org': 'editor', 'other@example.org': 'admin' } }),
    STAGING_UI_ACCESS_AUD: 'staging',
    VSP_STAGING_EDITOR_EMAILS: 'other@example.org,viewer@example.org',
  };
  function app(email) {
    return handler(email, {
      readPostgres: async () => ({ status: 200, etag: '"current"', state: { ...state, projectId: project } }),
    });
  }
  const loaded = await app('viewer@example.org')(new Request(target), settings);
  assert.equal(loaded.status, 200);
  assert.equal((await loaded.json()).actor.role, 'viewer');
  const action = new Request(target, { method: 'POST', headers: { Origin: origin } });
  assert.equal((await app('viewer@example.org')(action, settings)).status, 403);
  assert.equal((await app('editor@example.org')(action, settings)).status, 428);
  assert.equal((await app('other@example.org')(new Request(target), settings)).status, 403);
  assert.equal((await app('viewer@example.org')(new Request(target), { ...settings, PRODUCTION_PROJECT_ACL_JSON: '' })).status, 403);
});

test('Access uses each PlotFlow hostname audience without falling back for production', async () => {
  const settings = {
    ACCESS_AUD: 'legacy-api-aud',
    STAGING_UI_ACCESS_AUD: 'staging-ui-aud',
    PRODUCTION_UI_ACCESS_AUD: 'production-ui-aud',
  };
  const observed = [];
  const app = createApp({ authenticate: (request, env) => {
    observed.push(env.ACCESS_AUD);
    return null;
  } });
  for (const hostname of [
    'plotflow.phongtran.tech',
    'plotflow-ui-staging.phongtran7076.workers.dev',
    'plotflow-state-api-staging.phongtran7076.workers.dev',
  ]) {
    const response = await app(new Request(`https://${hostname}/v1/projects/vinhomes-saigon-park/state`), settings);
    assert.equal(response.status, 401);
  }
  await app(new Request('https://plotflow.phongtran.tech/v1/projects/vinhomes-saigon-park/state'), {
    ...settings, PRODUCTION_UI_ACCESS_AUD: undefined,
  });
  assert.deepEqual(observed, ['production-ui-aud', 'staging-ui-aud', 'legacy-api-aud', undefined]);
});

test('explicit design save attributes the authenticated editor and preserves sales state', async () => {
  const projectId = 'vinhomes-saigon-park';
  const endpoint = 'https://plotflow.phongtran.tech/v1/projects/' + projectId + '/state';
  const key = 'plotflow-lot-overlays-r1-v9';
  const sales = 'plotflow:' + projectId + ':sales-source:v1';
  const meta = 'plotflow-design-save-meta-v1';
  const settings = {
    ...env, HYPERDRIVE: {}, POSTGRES_STATE_PROJECTS: projectId,
    PRODUCTION_PROJECT_ACL_JSON: JSON.stringify({ [projectId]: { 'editor@example.org': 'editor', 'viewer@example.org': 'viewer' } }),
  };
  let stored = { version: 1, projectId, storage: { [key]: '{}', [sales]: 'current sales' } };
  let etag = '"initial"';
  let writes = 0;
  const methods = {
    readPostgres: async () => ({ status: 200, state: stored, etag }),
    writePostgres: async (_binding, project, patch, version) => {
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
