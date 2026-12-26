import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { releaseConfig, prepare, verify, WORKER } from './verify-release.mjs';
const source = process.env.REVIEWED_CONFIG_PATH ? readFileSync(process.env.REVIEWED_CONFIG_PATH) : null;
const a = 'a'.repeat(40), b = 'b'.repeat(40);

test('unreviewed or staging config rejected', () => {
  assert.throws(() => releaseConfig('{"name":"plotflow-state-api-staging-isolated","keep_vars":true}'));
  assert.throws(() => releaseConfig('not a configuration'));
});
test('source config unchanged except entry point', {skip: !source}, () => {
  const original = JSON.parse(source);
  const actual = releaseConfig(source);
  assert.deepEqual(actual, {...original,main:'bundle/index.js'});
  assert.equal(actual.name,WORKER);
  assert.equal(actual.keep_vars,true);
  assert.throws(()=>releaseConfig(Buffer.concat([source,Buffer.from('\n')])));
});
function fixture(fn) {
  const dir=mkdtempSync(join(tmpdir(),'pf-release-'));
  try {
    mkdirSync(join(dir,'bundle'));
    writeFileSync(join(dir,'bundle','index.js'),'export default {fetch:()=>new Response("fixture")};');
    writeFileSync(join(dir,'wrangler.original.jsonc'),source);
    prepare(dir,a,b);
    writeFileSync(join(dir,'SHA256SUMS'),'fixture; transport integrity independently verified by workflow\n');
    fn(dir);
  } finally {rmSync(dir,{recursive:true,force:true});}
}
test('candidate accepts exact reviewed source and workflow SHAs', {skip: !source}, ()=>fixture(dir=>verify(dir,a,b)));
test('candidate rejects tampered bundle, config, and wrong identity', {skip: !source}, ()=>{
  fixture(dir=>{writeFileSync(join(dir,'bundle','index.js'),'tampered');assert.throws(()=>verify(dir,a,b));});
  fixture(dir=>{const p=join(dir,'wrangler.release.json'); const c=JSON.parse(readFileSync(p));c.keep_vars=false;writeFileSync(p,JSON.stringify(c));assert.throws(()=>verify(dir,a,b));});
  fixture(dir=>assert.throws(()=>verify(dir,b,b)));
});
test('candidate rejects additional modules', {skip: !source}, ()=>fixture(dir=>{
  writeFileSync(join(dir,'bundle','other.js'),'export default {}');assert.throws(()=>verify(dir,a,b));
}));
