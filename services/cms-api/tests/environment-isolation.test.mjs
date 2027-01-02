import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCms, PRODUCTION_ORIGIN, STAGING_ORIGIN } from '../src/api.js';
import { azureMediaConfigured, azureMediaEndpoint, createAzureMediaStore } from '../src/azure-media.js';

const UUID = '00000000-0000-0000-0000-000000000001';
const prodEnv = {
  CMS_ENV: 'production',
  CMS_ENABLED: '1',
  CMS_PRODUCTION_READY: '1',
  CMS_PRODUCTION_ORIGIN: 'https://cms.phongtran.tech',
  CMS_PRODUCTION_MEDIA_ENDPOINT: 'https://plotflowphong.blob.core.windows.net/plotflow-cms-media-production/',
  CMS_MEDIA_PROVIDER: 'azure',
  CMS_MEDIA_ENABLED: '1',
  CMS_AZURE_TENANT_ID: UUID,
  CMS_AZURE_CLIENT_ID: UUID,
  CMS_AZURE_CLIENT_SECRET: 'fixture-prod-secret',
  ACCESS_TEAM_DOMAIN: 'https://white-flower-20f9.cloudflareaccess.com',
  ADMIN_ASSETS: { fetch: async () => new Response('admin') },
};

test('production CMS isolates origins and rejects staging origin', async () => {
  const repo = { publicList: async () => [], permissions: async () => ['owner'], hasOwner: async () => true, list: async () => [] };
  const api = createCms({
    authenticate: async (req) => req.headers.get('Cf-Access-Jwt-Assertion') ? { id: 'u1', email: 'owner@example.invalid' } : null,
    repositoryFactory: async () => repo,
  });

  const prodReq = new Request(PRODUCTION_ORIGIN + '/v1/cms/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': 'ok' } });
  const adminReq = new Request('https://cms.phongtran.tech/v1/cms/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': 'ok' } });
  const stagingReq = new Request(STAGING_ORIGIN + '/v1/cms/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': 'ok' } });

  assert.equal((await api.fetch(prodReq, prodEnv)).status, 200);
  assert.equal((await api.fetch(adminReq, prodEnv)).status, 200);
  assert.equal((await api.fetch(stagingReq, prodEnv)).status, 404);
  assert.equal((await api.fetch(prodReq, { ...prodEnv, CMS_PRODUCTION_READY: '0' })).status, 404);
});

test('production Azure media store targets only the isolated production container', async () => {
  assert.equal(azureMediaConfigured(prodEnv), true);
  assert.equal(azureMediaEndpoint(prodEnv), 'https://plotflowphong.blob.core.windows.net/plotflow-cms-media-production/');
  assert.equal(azureMediaConfigured({ ...prodEnv, CMS_PRODUCTION_MEDIA_ENDPOINT: '' }), false);

  const requestedUrls = [];
  const store = createAzureMediaStore(prodEnv, async (url) => {
    requestedUrls.push(url);
    if (url.startsWith('https://login.microsoftonline.com/')) {
      return Response.json({ access_token: 'prod-token', expires_in: 3600 });
    }
    return new Response(null, { status: 404 });
  });
  assert.equal(await store.get('images/' + UUID + '.webp'), null);
  assert.equal(
    requestedUrls.find((u) => u.includes('blob.core.windows.net')),
    'https://plotflowphong.blob.core.windows.net/plotflow-cms-media-production/images/' + UUID + '.webp'
  );
});


test('staging CMS rejects production origins even with a stale compatibility flag', async () => {
  const repo = { publicList: async () => [], permissions: async () => ['owner'], hasOwner: async () => true, list: async () => [] };
  const api = createCms({
    authenticate: async () => ({ id: 'u1', email: 'owner@example.invalid' }),
    repositoryFactory: async () => repo,
  });
  const env = { ...prodEnv, CMS_ENV: 'staging', CMS_PRODUCTION_ENABLED: '1' };
  const request = origin => new Request(origin + '/v1/cms/admin/me', { headers: { 'Cf-Access-Jwt-Assertion': 'ok' } });
  assert.equal((await api.fetch(request(STAGING_ORIGIN), env)).status, 200);
  assert.equal((await api.fetch(request(PRODUCTION_ORIGIN), env)).status, 404);
  assert.equal((await api.fetch(request('https://cms.phongtran.tech'), env)).status, 404);
});
