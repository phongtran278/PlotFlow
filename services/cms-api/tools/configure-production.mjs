// Offline production candidate generator. Creates NO route and enables NO features.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {productionOrigin,mediaEndpoint} from '../src/environment.js';
export function productionConfig(env){
 const origin=productionOrigin(env.CMS_PRODUCTION_ORIGIN);
 const id=env.CMS_PRODUCTION_HYPERDRIVE_ID||'',stagingId=env.CMS_STAGING_HYPERDRIVE_ID||'';
 const aud=env.CMS_PRODUCTION_ACCESS_AUD||'',stagingAud=env.CMS_STAGING_ACCESS_AUD||'';
 const team=env.CMS_PRODUCTION_ACCESS_TEAM_DOMAIN||'';
 const hex=(s,n)=>typeof s==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(s);
 if(!origin||!hex(id,32)||!hex(stagingId,32)||id===stagingId||!hex(aud,64)||!hex(stagingAud,64)||aud===stagingAud||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(team))throw Error('Missing or overlapping production resource configuration');
 const endpoint=mediaEndpoint({CMS_ENV:'production',CMS_PRODUCTION_MEDIA_ENDPOINT:env.CMS_PRODUCTION_MEDIA_ENDPOINT});
 if(!endpoint)throw Error('Dedicated production media endpoint required');
 return {name:'plotflow-cms-api-production',main:'src/index.js',compatibility_date:'2026-10-24',compatibility_flags:['nodejs_compat'],workers_dev:false,preview_urls:false,keep_vars:false,assets:{directory:'./dist',binding:'ADMIN_ASSETS',html_handling:'none',not_found_handling:'none',run_worker_first:true},hyperdrive:[{binding:'CMS_HYPERDRIVE',id}],vars:{CMS_ENV:'production',CMS_PRODUCTION_ORIGIN:origin,CMS_PRODUCTION_READY:'0',CMS_ENABLED:'0',CMS_PUBLIC_ENABLED:'0',CMS_CONFIG_ENABLED:'0',CMS_TEAM_ACCESS_ENABLED:'0',CMS_MEDIA_ENABLED:'0',CMS_TEAM_MEDIA_ENABLED:'0',CMS_MEDIA_PROVIDER:'azure',CMS_PRODUCTION_MEDIA_ENDPOINT:endpoint,ACCESS_TEAM_DOMAIN:team,ACCESS_AUD:aud}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const config=productionConfig(process.env);
 fs.writeFileSync(path.resolve(import.meta.dirname,'../wrangler.production.generated.json'),JSON.stringify(config,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log('Generated disabled production candidate; no route or deployment created.');
}
