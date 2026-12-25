import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// This is the reviewed production State API configuration blob at
// 2aef5c2111cf8c76f48b207d86566fe0443d4b28. Any config change requires
// a separate review against the authorized live dashboard before updating it.
const REVIEWED_CONFIG_BLOB = '5577ea36818709b28fed8b578bc3bcb6c761fc29';

export function verifyProductionConfig(bytes) {
  const content = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const blob = createHash('sha1').update(`blob ${content.length}\0`).update(content).digest('hex');
  // Never echo the configuration or binding identifiers in CI.
  if (blob !== REVIEWED_CONFIG_BLOB) {
    throw new Error('State API configuration differs from the reviewed production baseline.');
  }
  const config = JSON.parse(content.toString('utf8'));
  if (config.name !== 'plotflow-state-api-staging' ||
      config.main !== 'src/index.js' || config.keep_vars !== true ||
      config.previews?.vars?.PLOTFLOW_PREVIEW_DISABLE_STATE_ACCESS !== '1' ||
      config.durable_objects?.bindings?.length !== 2 ||
      config.hyperdrive?.length !== 1 ||
      config.hyperdrive[0].binding !== 'HYPERDRIVE' ||
      config.migrations?.length !== 2) {
    throw new Error('State API target or runtime protections do not match the production baseline.');
  }
  return blob;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    verifyProductionConfig(readFileSync(new URL('../wrangler.jsonc', import.meta.url)));
    console.log('Reviewed production State API configuration verified.');
  } catch {
    console.error('Production State API configuration verification failed. Review the baseline and target before proceeding.');
    process.exitCode = 1;
  }
}
