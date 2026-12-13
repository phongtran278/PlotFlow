import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/index.js';
import { validateInventory } from '../src/project-inventory.js';

const projectId = 'vinhomes-green-paradise';
const account = 'employee@example.com';
const origin = 'https://plotflow-ui-staging.phongtran7076.workers.dev';
const url = `${origin}/v1/projects/${projectId}/inventories/vinh-ngoc/common`;
const sheetUrl = 'https://docs.google.com/spreadsheets/d/test-sheet/edit?gid=0';
const rows = [{ unit: { unitCode: 'A1-01' }, offer: { handover: '', policyReference: '', prices: { priceStandard: '100' } } }];
const env = role => ({
  HYPERDRIVE: {},
  PLOTFLOW_ISOLATED_VSP: '1',
  PROJECT_ACL_JSON: JSON.stringify({ 'vinhomes-saigon-park': { [account]: 'admin' }, [projectId]: { [account]: role } }),
});
const result = { status: 200, inventory: { sheetUrl, rows }, etag: '"inventory-empty"' };

function save(options = {}, body = { sheetUrl, rows }) {
  return new Request(url, {
    method: 'PUT',
    headers: { Origin: origin, 'If-Match': '"inventory-empty"', ...options },
    body: JSON.stringify(body),
  });
}

test('the isolated staging inventory API checks project membership and routes only the requested scope', async () => {
  let reads = 0;
  const app = createApp({
    authenticate: async () => ({ email: account }),
    readInventory: async (_binding, scope) => {
      reads++;
      assert.deepEqual(scope, [projectId, 'vinh-ngoc', 'common']);
      return result;
    },
    writeInventory: async () => assert.fail('viewer cannot write'),
  });
  assert.equal((await app(new Request(url.replace(projectId, 'vinhomes-saigon-park')), env('admin'))).status, 404);
  assert.equal((await app(new Request(url), { ...env('admin'), PROJECT_ACL_JSON: '{}' })).status, 403);
  assert.equal((await app(new Request(url.replace(origin, 'https://plotflow.phongtran.tech')), env('admin'))).status, 404);
  const response = await app(new Request(url), env('viewer'));
  assert.equal(response.headers.get('ETag'), result.etag);
  assert.equal((await response.json()).canWrite, false);
  assert.equal((await app(save(), env('viewer'))).status, 403);
  assert.equal(reads, 1);
});

test('imports require the loaded revision and fail without calling storage on duplicate rows', async () => {
  let writes = 0;
  const app = createApp({
    authenticate: async () => ({ email: account }),
    writeInventory: async (_binding, scope, inventory, revision) => {
      writes++;
      assert.deepEqual(scope, [projectId, 'vinh-ngoc', 'common']);
      assert.equal(inventory.rows[0].unit_code, 'A1-01');
      assert.equal(revision, '"inventory-empty"');
      return { status: 412, error: 'inventory_changed' };
    },
  });
  assert.equal((await app(save({ 'If-Match': '*' }), env('editor'))).status, 428);
  assert.equal((await app(save({ 'Sec-Fetch-Site': 'cross-site' }), env('editor'))).status, 403);
  const duplicate = await app(save({}, { sheetUrl, rows: [...rows, ...rows] }), env('editor'));
  assert.equal(duplicate.status, 400);
  assert.deepEqual(await duplicate.json(), { error: 'duplicate_unit_code', unitCode: 'A1-01' });
  assert.equal((await app(save(), env('editor'))).status, 412);
  assert.equal(writes, 1);
});

test('inventory accepts a canonical Sheet link and rejects invalid codes, URL origins and prices', () => {
  assert.ok(validateInventory({ sheetUrl, rows }).inventory);
  assert.ok(validateInventory({ sheetUrl: sheetUrl.replace('docs.google.com', 'example.com'), rows }).error);
  assert.ok(validateInventory({ sheetUrl, rows: [{ ...rows[0], unit: { unitCode: 'a1-01' } }] }).error);
  assert.ok(validateInventory({
    sheetUrl, rows: [{ ...rows[0], offer: { ...rows[0].offer, prices: { priceStandard: '1,000' } } }],
  }).error);
});

test('isolated staging may grant Green Paradise editor access without replacing the project ACL', async () => {
  const app = createApp({
    authenticate: async () => ({ email: account }),
    readInventory: async () => result,
  });
  const approved = { ...env(undefined), GREEN_PARADISE_STAGING_EDITOR_EMAILS: account.toUpperCase() };
  const response = await app(new Request(url), approved);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).canWrite, true);
  assert.equal((await app(new Request(url), { ...approved, PLOTFLOW_ISOLATED_VSP: '0' })).status, 403);
  assert.equal((await app(new Request(url), { ...approved, GREEN_PARADISE_STAGING_EDITOR_EMAILS: 'other@example.com' })).status, 403);
  const viewer = await app(new Request(url), { ...approved, PROJECT_ACL_JSON: env('viewer').PROJECT_ACL_JSON });
  assert.equal((await viewer.json()).canWrite, false);
});
