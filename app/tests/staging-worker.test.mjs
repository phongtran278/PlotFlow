import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../workers/staging.mjs';

test('only the stable staging project route forwards the original request', async () => {
  const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
  const path = '/v1/projects/vinhomes-saigon-park/state';
  const env = {
    ASSETS: { fetch: () => new Response('app') },
    STATE_API: { fetch: (request) => {
      assert.equal(request, original);
      return new Response(null, { status: 412, headers: { 'x-plotflow-state-etag': '"fresh"' } });
    } },
  };
  const original = new Request(origin + path, { method: 'PUT', headers: {
    'Cf-Access-Jwt-Assertion': 'fixture-assertion', 'If-Match': '"previous"',
  } });
  const response = await worker.fetch(original, env);
  assert.equal(response.status, 412);
  assert.equal(response.headers.get('x-plotflow-state-etag'), '"fresh"');
  assert.equal((await worker.fetch(new Request(origin + '/projects'), env)).status, 200);
  assert.equal((await worker.fetch(new Request(origin + '/v1/projects/other/state'), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://preview.example' + path), env)).status, 404);
});

test('the staging release review forwards unchanged to the authorized records service', async () => {
  const request = new Request('https://plotflow-ui-staging.phongtran7076.workers.dev/v1/projects/vinhomes-saigon-park/release-review');
  const env = { STATE_API: { fetch: incoming => {
    assert.equal(incoming, request);
    return Response.json({ revision: 0, items: null });
  } } };
  assert.deepEqual(await (await worker.fetch(request, env)).json(), { revision: 0, items: null });
  assert.equal((await worker.fetch(new Request(request.url.replace('vinhomes-saigon-park', 'other-project')), env)).status, 404);
});

test('Green Paradise inventory forwards only on the stable staging origin', async () => {
  const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
  const path = '/v1/projects/vinhomes-green-paradise/inventories/vinh-ngoc/common';
  const request = new Request(origin + path);
  const env = { STATE_API: { fetch: incoming => {
    assert.equal(incoming, request);
    return Response.json({ rows: [] });
  } } };
  assert.deepEqual(await (await worker.fetch(request, env)).json(), { rows: [] });
  assert.equal((await worker.fetch(new Request('https://preview.example' + path), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + path.replace('vinhomes-green-paradise', 'vinhomes-saigon-park')), env)).status, 404);
});
