import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/production.mjs';

const origin = 'https://plotflow.phongtran.tech';

test('production root and legacy login serve the public landing page', async () => {
  const requested = [];
  const env = { ASSETS: { fetch: async (request) => {
    requested.push(new URL(request.url).pathname);
    return new Response(new URL(request.url).pathname);
  } } };
  const root = await worker.fetch(new Request(origin + '/'), env);
  assert.equal(await root.text(), '/login.html');
  assert.equal(root.headers.get('cache-control'), 'no-store');
  assert.equal(root.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(root.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  const login = await worker.fetch(new Request(origin + '/login'), env);
  assert.equal(await login.text(), '/login.html');
  assert.deepEqual(requested, ['/login.html', '/login.html']);
  assert.equal((await worker.fetch(new Request('https://preview.example/'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + '/', { method: 'POST' }), env)).status, 405);
  assert.equal((await worker.fetch(new Request(origin + '/login', { method: 'POST' }), env)).status, 405);
});

test('public landing signs in through the Workspace app and returns to projects', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../homepage/login.html', import.meta.url), 'utf8');
  const match = html.match(/<a href="([^"]+)">Sign in with Google<\/a>/);
  assert.ok(match);
  const url = new URL(match[1].replaceAll('&amp;', '&'));
  assert.equal(url.origin, 'https://white-flower-20f9.cloudflareaccess.com');
  assert.equal(url.pathname, '/cdn-cgi/access/login/plotflow.phongtran.tech');
  assert.equal(url.searchParams.get('kid'), 'efbb9635b383824c6c92ad9bc7dbcd591ef8557c15507c355aa06050e55f22b3');
  assert.equal(url.searchParams.get('redirect_url'), '/projects');
});

test('a production state request reaches the binding with its original authentication and ETag', async () => {
  const request = new Request(origin + '/v1/projects/vinhomes-saigon-park/state', {
    method: 'PUT',
    headers: { 'Cf-Access-Jwt-Assertion': 'test-assertion', 'If-Match': '"v1"' },
    body: '{}',
  });
  const env = { STATE_API: { fetch: async (received) => {
    assert.equal(received, request);
    return new Response(null, { headers: { 'x-plotflow-state-etag': '"v2"' } });
  } } };
  const response = await worker.fetch(request, env);
  assert.equal(response.headers.get('x-plotflow-state-etag'), '"v2"');
  assert.equal((await worker.fetch(new Request(origin + '/v1/other'), env)).status, 404);
});

test('production forwards collaboration only for valid VSP unit paths', async () => {
  const root = origin + '/v1/projects/vinhomes-saigon-park/units/TL6-23/';
  const forwarded = [];
  const env = { STATE_API: { fetch: request => {
    forwarded.push(request);
    return new Response(null, { status: 204 });
  } } };
  const presence = new Request(root + 'presence', { method: 'POST' });
  const cursor = new Request(root + 'cursor', { headers: { Upgrade: 'websocket' } });
  assert.equal((await worker.fetch(presence, env)).status, 204);
  assert.equal((await worker.fetch(cursor, env)).status, 204);
  assert.equal((await worker.fetch(new Request(root.replace('TL6-23', 'tl6-23') + 'presence'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(root.replace('vinhomes-saigon-park', 'other') + 'cursor'), env)).status, 404);
  assert.deepEqual(forwarded, [presence, cursor]);
});

test('login defaults to English and remembers Vietnamese on the same hostname', async () => {
  const env = { ASSETS: { fetch: request => new Response(new URL(request.url).pathname) } };
  const english = await worker.fetch(new Request(origin + "/"), env);
  assert.equal(await english.text(), "/login.html");
  const vietnamese = await worker.fetch(new Request(origin + "/?lang=vi"), env);
  assert.equal(await vietnamese.text(), "/login.vi.html");
  assert.match(vietnamese.headers.get("Set-Cookie"), /^plotflow_language=vi; Path=\//);
  const saved = await worker.fetch(new Request(origin + "/", { headers: { Cookie: "another=1; plotflow_language=vi" } }), env);
  assert.equal(await saved.text(), "/login.vi.html");
});
