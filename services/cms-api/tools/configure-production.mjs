// Generates production CMS deploy configuration locally; never commit the result or encode credentials.
import fs from 'node:fs';
import path from 'node:path';

const id = (process.env.CMS_PRODUCTION_HYPERDRIVE_ID || '').trim();
const team = (process.env.CMS_PRODUCTION_ACCESS_TEAM_DOMAIN || '').trim();
const audList = (process.env.CMS_PRODUCTION_ACCESS_AUD || '').split(',').map(v => v.trim()).filter(Boolean);
const mediaEndpoint = (process.env.CMS_PRODUCTION_MEDIA_ENDPOINT || '').trim();
const prodOrigin = (process.env.CMS_PRODUCTION_ORIGIN || 'https://cms.phongtran.tech').trim();

if (!/^[a-f0-9]{32}$/i.test(id)) throw Error('Missing or invalid CMS_PRODUCTION_HYPERDRIVE_ID');
if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)) throw Error('Missing or invalid CMS_PRODUCTION_ACCESS_TEAM_DOMAIN');
if (!audList.length || !audList.every(v => /^[a-f0-9]{64}$/i.test(v))) throw Error('Missing or invalid CMS_PRODUCTION_ACCESS_AUD');
if (!/^https:\/\/[a-z0-9-]+\.blob\.core\.windows\.net\/[a-z0-9-]+\/$/.test(mediaEndpoint)) throw Error('Missing or invalid CMS_PRODUCTION_MEDIA_ENDPOINT');

const dir = path.resolve(import.meta.dirname, '..');
const config = {
  name: 'plotflow-cms-api-production',
  main: 'src/index.js',
  compatibility_date: '2026-10-24',
  compatibility_flags: ['nodejs_compat'],
  workers_dev: false,
  preview_urls: false,
  keep_vars: true,
  assets: {
    directory: './dist',
    binding: 'ADMIN_ASSETS',
    html_handling: 'none',
    not_found_handling: 'none',
    run_worker_first: true,
  },
  hyperdrive: [{ binding: 'CMS_HYPERDRIVE', id }],
  vars: {
    CMS_ENV: 'production',
    CMS_ENABLED: '1',
    CMS_PRODUCTION_READY: '1',
    CMS_CONFIG_ENABLED: '1',
    CMS_INVENTORY_ENABLED: '1',
    CMS_PLAN_ENABLED: '1',
    CMS_PUBLIC_ENABLED: '0',
    CMS_TEAM_ACCESS_ENABLED: '1',
    CMS_TEAM_MEDIA_ENABLED: '1',
    CMS_MEDIA_PROVIDER: 'azure',
    CMS_MEDIA_ENABLED: '1',
    CMS_PRODUCTION_ORIGIN: prodOrigin,
    CMS_PRODUCTION_MEDIA_ENDPOINT: mediaEndpoint,
    ACCESS_TEAM_DOMAIN: team,
    ACCESS_AUD: audList.join(','),
  },
};

fs.writeFileSync(path.join(dir, 'wrangler.production.generated.json'), JSON.stringify(config, null, 2) + '\n', { mode: 0o600 });
console.log('Generated isolated production CMS config (plotflow-cms-api-production); no staging binding.');
