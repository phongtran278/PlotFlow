import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/production.mjs';

const origin = 'https://plotflow.phongtran.tech';

test('public Product and Pricing serve the marketing entry and legacy login redirects home', async () => {
  const requested = [];
  const env = { ASSETS: { fetch: async request => {
    requested.push(new URL(request.url).pathname);
    return new Response(new URL(request.url).pathname);
  } } };
  for (const path of ['/', '/pricing', '/pricing/', '/access-denied', '/session-expired?returnTo=%2Fprojects', '/du-an', '/du-an/vinhomes-saigon-park', '/du-an/vinhomes-green-paradise/', '/du-an/vinhomes-saigon-park/overview', '/du-an/vinhomes-saigon-park/detail']) {
    const page = await worker.fetch(new Request(origin + path), env);
    assert.equal(await page.text(), '/site/index.html');
    assert.equal(page.headers.get('cache-control'), 'no-store');
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
  }
  assert.equal(requested.length, 10);
  for (const path of ['/login', '/login/', '/login.html']) {
    const login = await worker.fetch(new Request(origin + path + '?return=https://example.test'), env);
    assert.equal(login.status, 308);
    assert.equal(login.headers.get('location'), origin + '/');
  }
  assert.equal((await worker.fetch(new Request('https://preview.example/'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + '/pricing', { method: 'POST' }), env)).status, 405);
});

test('only known marketing assets use the public fallback', async () => {
  const env = { ASSETS: { fetch: request => new Response(new URL(request.url).pathname) } };
  const request = (path, headers = {}) => worker.fetch(new Request(origin + path, { headers }), env);
  assert.equal((await request('/site/assets/index-build.js')).status, 200);
  assert.equal((await request('/site/missing')).status, 404);
  assert.equal((await request('/du-an/unknown')).status, 404);
  assert.equal(await (await request('/du-an/the-global-city')).text(), '/site/index.html');
  const session = await request('/site/session', { Cookie: 'CF_Authorization=invalid' });
  assert.equal(session.status, 401);
  assert.equal(session.headers.get('cache-control'), 'no-store');
  assert.equal((await request('/site/session', { 'Cf-Access-Jwt-Assertion': 'unverified-header' })).status, 401);
  for (const path of ['/projects', '/projects/sales', '/projects/vinhomes-saigon-park/overview', '/assets/editor.js', '/masterplan/masterplan.pdf', '/overview-masterplan/cached.png', '/index.html']) {
    assert.equal((await request(path)).status, 404);
    assert.equal((await request(path, { 'Cf-Access-Jwt-Assertion': 'unverified-header' })).status, 404);
  }
});

test('legacy workspace bookmarks resume on the matching public project and view', async () => {
  const env = { ASSETS: { fetch: request => new Response(new URL(request.url).pathname) } };
  const legacy = await worker.fetch(new Request(origin + '/?workspace=1&project=vinhomes-saigon-park&mode=detail&lang=vi'), env);
  assert.equal(legacy.status, 302);
  assert.equal(legacy.headers.get('location'), origin + '/du-an/vinhomes-saigon-park/detail?lang=vi');
  const hub = await worker.fetch(new Request(origin + '/?workspace=1'), env);
  assert.equal(hub.headers.get('location'), origin + '/du-an');
  const unknown = await worker.fetch(new Request(origin + '/?project=https://example.test'), env);
  assert.equal(await unknown.text(), '/site/index.html');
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

test('production forwards profile, artwork versions and Sales only for the configured project', async () => {
  const forwarded = [];
  const env = { STATE_API: { fetch: request => {
    forwarded.push(new URL(request.url).pathname);
    return new Response(null, { status: 204 });
  } } };
  const path = '/v1/projects/vinhomes-saigon-park';
  for (const endpoint of ['/profile', '/members', '/sales', '/units/TL6-23/versions']) {
    assert.equal((await worker.fetch(new Request(origin + path + endpoint), env)).status, 204);
  }
  assert.equal(forwarded.length, 4);
  assert.equal((await worker.fetch(new Request(origin + '/v1/projects/other/profile'), env)).status, 404);
  assert.equal((await worker.fetch(new Request(origin + path + '/units/TL6-23/unknown'), env)).status, 404);
});

test('the public homepage and Google Sheets tab lookup reuse a verified Access session cookie', async (t) => {
  const team = 'https://example.cloudflareaccess.com';
  const audience = 'plotflow-workspace-test';
  const alg = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const { privateKey, publicKey } = await crypto.subtle.generateKey(alg, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', publicKey);
  const asJwtSegment = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const sign = async aud => {
    const segments = [
      asJwtSegment({ alg: 'RS256', kid: 'test-key' }),
      asJwtSegment({ iss: team, aud, sub: 'user', email: 'test@example.org', exp: Math.floor(Date.now() / 1000) + 300 }),
    ].join('.');
    const signature = await crypto.subtle.sign(alg, privateKey, Buffer.from(segments));
    return segments + '.' + Buffer.from(signature).toString('base64url');
  };

  const googleRequests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (String(url) === team + '/cdn-cgi/access/certs') return Response.json({ keys: [{ ...jwk, kid: 'test-key' }] });
    assert.equal(String(url), 'https://docs.google.com/spreadsheets/d/fixture/htmlview');
    assert.equal(options.headers, undefined);
    googleRequests.push(String(url));
    return new Response(`<script>var items = [];
items.push({name: "Giỏ chung", pageUrl: "https://docs.google.com/spreadsheets/d/fixture/htmlview/sheet?gid=72", gid: "72"});
</script>`, { headers: { 'Content-Type': 'text/html' } });
  });

  const env = {
    ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: audience,
    ASSETS: { fetch: () => new Response('<main>PlotFlow</main>') },
  };
  const request = headers => worker.fetch(new Request(origin + '/v1/google-sheet-tabs?id=fixture', { headers }), env);
  assert.equal((await request({})).status, 401);
  assert.equal((await request({ Cookie: 'CF_Authorization=invalid' })).status, 401);
  assert.equal((await request({ Cookie: 'CF_Authorization=' + await sign('other-application') })).status, 401);
  assert.equal(googleRequests.length, 0);
  const token = await sign(audience);
  const headers = { Cookie: 'CF_Authorization=' + token };
  const home = await worker.fetch(new Request(origin + '/', { headers }), env);
  assert.equal(home.status, 200);
  assert.equal(home.headers.get('set-cookie'), null);
  assert.equal((await worker.fetch(new Request(origin + '/site/session', { headers }), env)).status, 204);
  for (const [source, target] of [
    ['/du-an', '/projects'],
    ['/du-an/vinhomes-saigon-park/overview?handover=tho', '/projects/vinhomes-saigon-park/overview?handover=tho'],
  ]) {
    const guest = await worker.fetch(new Request(origin + source, {
      headers: { Cookie: 'CF_Authorization=invalid' },
    }), env);
    assert.equal(guest.status, 200);
    const signedIn = await worker.fetch(new Request(origin + source, { headers }), env);
    assert.equal(signedIn.status, 302);
    assert.equal(signedIn.headers.get('location'), origin + target);
    assert.equal(signedIn.headers.get('cache-control'), 'private, no-store');
  }
  assert.deepEqual(await (await request({ Cookie: 'other=one; CF_Authorization=' + token })).json(),
    { tabs: [{ gid: '72', name: 'Giỏ chung' }] });
  assert.equal((await request({ 'Cf-Access-Jwt-Assertion': token })).status, 200);
  assert.equal(googleRequests.length, 2);
});

test('scoped inventory requests are forwarded to the authenticated State API unchanged', async () => {
  const request = new Request(origin + '/v1/projects/vinhomes-green-paradise/inventories/vinh-ngoc/common');
  const env = { STATE_API: { fetch: received => {
    assert.equal(received, request);
    return new Response(null, { status: 204 });
  } } };
  assert.equal((await worker.fetch(request, env)).status, 204);
  assert.equal((await worker.fetch(new Request(request.url + '/TL6-23'), env)).status, 404);
});
