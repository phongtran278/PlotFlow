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

test('public landing CTA sends visitors to the protected workspace route', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../homepage/login.html', import.meta.url), 'utf8');
  assert.match(html, /<a href="\/projects">Đăng nhập bằng Google<\/a>/);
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
