import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

export const REVIEWED_CONFIG = '5577ea36818709b28fed8b578bc3bcb6c761fc29';
export const WORKER = 'plotflow-state-api-staging';
export const WRANGLER_VERSION = '4.102.0';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const fullSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);

export function releaseConfig(original) {
  const bytes = Buffer.from(original);
  const gitBlob = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  if (gitBlob !== REVIEWED_CONFIG) throw new Error('Unreviewed production configuration. Stop and review.');
  const config = JSON.parse(bytes.toString('utf8'));
  if (config.name !== WORKER || config.main !== 'src/index.js' || config.keep_vars !== true ||
      config.previews?.vars?.PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS !== '1') {
    throw new Error('Incorrect production target or protections.');
  }
  // Preserve every runtime setting exactly; only change the entry-point path.
  return {...config, main: 'bundle/index.js'};
}
function getFile(path) {
  if (!lstatSync(path).isFile()) throw new Error('Candidate contains a non-regular file.');
  return readFileSync(path);
}
function bundleBytes(dir) {
  const files = readdirSync(join(dir, 'bundle')).sort();
  // Fail closed if Wrangler produces any extra executable module or asset.
  if (!files.includes('index.js') || files.some(f => !['index.js','index.js.map','README.md'].includes(f))) {
    throw new Error('Unexpected Worker bundle topology; review no-bundle handling.');
  }
  for (const file of files) getFile(join(dir, 'bundle', file));
  const entry = getFile(join(dir,'bundle','index.js'));
  if (!entry.length) throw new Error('Empty Worker bundle.');
  return entry;
}
export function prepare(dir, sourceSha, workflowSha) {
  if (!fullSha(sourceSha) || !fullSha(workflowSha)) throw new Error('Exact source and workflow SHAs required.');
  const original = getFile(join(dir,'wrangler.original.jsonc'));
  const config = releaseConfig(original);
  const entry = bundleBytes(dir);
  const cfg = JSON.stringify(config, null, 2) + '\n';
  writeFileSync(join(dir,'wrangler.release.json'), cfg);
  writeFileSync(join(dir,'package.json'), '{"type":"module","private":true}\n');
  writeFileSync(join(dir,'manifest.json'), JSON.stringify({
    sourceSha, workflowSha, worker: WORKER, wrangler: WRANGLER_VERSION,
    configBlob: REVIEWED_CONFIG, configSha256: sha(cfg), bundleSha256: sha(entry)
  }, null, 2) + '\n');
}
export function verify(dir, sourceSha, workflowSha) {
  const allowed = ['SHA256SUMS','bundle','manifest.json','package.json','wrangler.original.jsonc','wrangler.release.json'];
  assert.deepEqual(readdirSync(dir).sort(), allowed, 'Unexpected candidate files');
  const original = getFile(join(dir,'wrangler.original.jsonc'));
  const config = getFile(join(dir,'wrangler.release.json'));
  const entry = bundleBytes(dir);
  assert.deepEqual(JSON.parse(config), releaseConfig(original), 'Release config diverges from reviewed source');
  assert.deepEqual(JSON.parse(getFile(join(dir,'package.json'))), { type:'module',private:true });
  const actual = JSON.parse(getFile(join(dir,'manifest.json')));
  assert.ok(fullSha(sourceSha) && fullSha(workflowSha), 'Exact source and workflow SHAs required');
  assert.deepEqual(actual, {sourceSha,workflowSha,worker:WORKER,wrangler:WRANGLER_VERSION,
    configBlob:REVIEWED_CONFIG,configSha256:sha(config),bundleSha256:sha(entry)}, 'Candidate identity or integrity mismatch');
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode, dir, sourceSha, workflowSha] = process.argv.slice(2);
    if (mode === 'prepare') prepare(dir, sourceSha, workflowSha);
    else if (mode === 'verify') verify(dir, sourceSha, workflowSha);
    else throw new Error('Invalid mode.');
    console.log('Production State API release candidate verified.');
  } catch {
    // Never include the real binding identifiers or config in CI logs.
    console.error('Candidate verification failed. No deployment is authorized.');
    process.exitCode = 1;
  }
}
