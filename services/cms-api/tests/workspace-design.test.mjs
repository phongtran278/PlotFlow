import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handleDesign,validDesign} from '../src/workspace-design.js';
import {configurationRoute} from '../src/configuration.js';
const team='b568beb3-7c11-4ae2-8abf-46325270ac38',project='1913626a-9827-4f0e-bf36-53c54033b24b';
const data={units:{'A.07.01':{fields:{view:'Test'},points:[[0,0],[1,0],[1,1]]}},layouts:{'A.07.01':[.3,.4]}};
test('design content is scoped to real unit codes, normalized points, and editable fields',()=>{
 assert.equal(configurationRoute('/v1/cms/admin/configuration/teams/'+team+'/projects/'+project+'/design/main')[3],'design');
 assert.ok(validDesign(data));
 for(const bad of [{fields:{code:'A.07.02'}},{points:[[2,0],[0,1],[1,1]]},{count:7},{csv:'raw'}])
  assert.equal(validDesign({units:{'A.07.01':bad},layouts:{}}),false);
 assert.equal(validDesign({units:{fake:{}},layouts:{}}),false);
});
test('independent design create, reload, conditional update, stale revision and permission checks',async t=>{
 let stored,tag=null,writes=0,canEdit=true;
 const env={CMS_ENV:'staging',CMS_MEDIA_PROVIDER:'azure',CMS_INVENTORY_ENABLED:'1',CMS_AZURE_CLIENT_ID:team,CMS_AZURE_TENANT_ID:team,CMS_AZURE_CLIENT_SECRET:'fixture-only'};
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.startsWith('https://login.microsoftonline.com/'))return Response.json({access_token:'fixture',expires_in:3600});
  assert.ok(url.endsWith('/tenants/'+team+'/projects/'+project+'/designs/main/v2-3.json'));
  if(opts.method==='GET')return stored?new Response(stored,{headers:{'content-length':String(stored.length),'content-type':'application/json',etag:tag}}):new Response(null,{status:404});
  assert.equal(opts.method,'PUT');
  if(tag)assert.equal(opts.headers['if-match'],tag);else assert.equal(opts.headers['if-none-match'],'*');
  stored=opts.body;tag='"r'+(++writes)+'"';
  return new Response(null,{status:201,headers:{'content-md5':opts.headers['content-md5']}});
 });
 const run=body=>handleDesign({request:{method:body?'PUT':'GET'},env,repo:{inventoryGet:async()=>({canEdit,configurationVersion:2,version:3})},
  actor:{},team,project,inventory:'main',reply:x=>x,allowedMethod(){},readJson:async()=>body});
 const start=await run();assert.equal(start.etag,null);
 const saved=await run({...start,data});assert.deepEqual((await run()).data,data);
 await assert.rejects(run({...start,data}),/revision_conflict/);
 await run({...saved,data:{units:{},layouts:{}}});
 canEdit=false;
 await assert.rejects(run(saved),/project_admin_required/);
 assert.equal(writes,2);
});
