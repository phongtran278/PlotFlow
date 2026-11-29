import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/production.mjs';

const origin = 'https://plotflow.phongtran.tech';

test('production login serves the standalone page and refuses a different host', async () => {
  const env = { ASSETS: { fetch: async (request) => new Response(new URL(request.url).pathname) } };
  const login = await worker.fetch(new Request(origin + '/login'), env);
  assert.equal(await login.text(), '/login.html');
  assert.equal(login.headers.get('cache-control'), 'no-store');
  assert.equal((await worker.fetch(new Request('https://preview.example/login'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + '/login', { method: 'POST' }), env)).status, 405);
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
