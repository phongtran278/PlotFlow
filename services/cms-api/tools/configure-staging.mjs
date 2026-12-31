// Generates deploy configuration locally; never commit the result or encode credentials.
import fs from 'node:fs';
import path from 'node:path';
const id=process.env.CMS_STAGING_HYPERDRIVE_ID||'';
const team=process.env.CMS_STAGING_ACCESS_TEAM_DOMAIN||'';
const aud=process.env.CMS_STAGING_ACCESS_AUD||'';
const prodAud=(process.env.CMS_PRODUCTION_ACCESS_AUD||'').trim();
if(!/^[a-f0-9]{32}$/i.test(id)||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)||!/^[a-f0-9]{64}$/i.test(aud))throw Error('Missing or invalid staging CMS resource configuration');
if(prodAud&&!/^[a-f0-9]{64}$/i.test(prodAud))throw Error('Invalid production CMS Access AUD');
const dir=path.resolve(import.meta.dirname,'..');
const config={name:'plotflow-cms-api-staging',main:'src/index.js',compatibility_date:'2026-10-24',compatibility_flags:['nodejs_compat'],workers_dev:false,preview_urls:false,keep_vars:true,assets:{directory:'./dist',binding:'ADMIN_ASSETS',html_handling:'none',not_found_handling:'none',run_worker_first:true},hyperdrive:[{binding:'CMS_HYPERDRIVE',id}],vars:{CMS_ENV:'staging',CMS_ENABLED:'1',ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:prodAud?`${aud},${prodAud}`:aud,...(prodAud?{CMS_PRODUCTION_ENABLED:'1'}:{})}};
// Explicit opt-in after separate CMS DB migration and private Azure container, Entra identity and Worker secret provisioning.
if(process.env.CMS_STAGING_MEDIA_ENABLED==='1'){
 config.vars.CMS_MEDIA_PROVIDER='azure';
 // Entra tenant/client ID and secret are independently configured as Worker secrets. Never print or commit credentials.
 config.vars.CMS_MEDIA_ENABLED='1';
}else config.vars.CMS_MEDIA_ENABLED='0';
fs.writeFileSync(path.join(dir,'wrangler.staging.generated.json'),JSON.stringify(config,null,2)+'\n',{mode:0o600});
console.log('Generated staging CMS config; no production binding.');
