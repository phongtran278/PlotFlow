// Offline generation only. Never connects to a database or runs SQL.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const source=path.resolve(import.meta.dirname,'../migrations');
const expected=['001_foundation.sql','002_media.sql','003_projects.sql','004_landing_pages.sql','005_team_configuration.sql','006_configuration_create_retry.sql','007_legacy_create_receipts.sql','008_mutation_receipts.sql','009_team_access.sql','010_team_media.sql'];
export function productionMigrations(dir=source){
 const names=fs.readdirSync(dir).filter(n=>n.endsWith('.sql')).sort();
 if(JSON.stringify(names)!==JSON.stringify(expected))throw Error('Migration set changed: review production preparation');
 return names.map(name=>{
  const original=fs.readFileSync(path.join(dir,name),'utf8');
  if(!original.includes("current_database() <> 'plotflow_cms_staging'")||!original.includes("current_user <> 'plotflow_cms_staging_migrator'")||!original.includes("to_regnamespace('plotflow')"))throw Error('Missing migration boundary: '+name);
  const sql=original.replaceAll('plotflow_cms_staging','plotflow_cms_production').replaceAll(/\bstaging\b/gi,'production');
  return {name,sql,sourceSha256:createHash('sha256').update(original).digest('hex'),sha256:createHash('sha256').update(sql).digest('hex')};
 });
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const out=process.argv[2];if(!out)throw Error('Specify a new output directory');
 const files=productionMigrations();fs.mkdirSync(out,{mode:0o700});
 for(const f of files)fs.writeFileSync(path.join(out,f.name),f.sql,{mode:0o600,flag:'wx'});
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify(files.map(({sql,...entry})=>entry),null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log('Prepared ten production-only SQL files; no database connection made.');
}
