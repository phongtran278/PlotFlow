import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { verifyProductionConfig } from '../tools/verify-production-release-config.mjs';

const source = readFileSync(new URL('../wrangler.jsonc', import.meta.url));
const modified = change => {
  const config = JSON.parse(source.toString('utf8'));
  change(config);
  return JSON.stringify(config);
};

test('reviewed exact production State API config is accepted', () => {
  assert.equal(verifyProductionConfig(source), '5577ea36818709b28fed8b578bc3bcb6c761fc29');
});

test('isolated staging target is rejected', () => {
  assert.throws(() => verifyProductionConfig(modified(c => { c.name = 'plotflow-state-api-staging-isolated'; })));
});

test('changed storage binding, runtime variable protection or migration is rejected', () => {
  for (const change of [
    c => { c.hyperdrive[0].id = 'different-binding'; },
    c => { c.keep_vars = false; },
    c => { c.previews.vars.PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS = '0'; },
    c => { c.migrations.pop(); },
    c => { c.vars = {}; },
  ]) assert.throws(() => verifyProductionConfig(modified(change)));
});

test('unreviewed byte changes and invalid JSON are rejected', () => {
  assert.throws(() => verifyProductionConfig(Buffer.concat([source, Buffer.from('\n')])));
  assert.throws(() => verifyProductionConfig('not JSON'));
});
