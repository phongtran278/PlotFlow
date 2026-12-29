import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cmsRouteId,isCmsProjectRoute,cmsProductEnabled,cmsCatalogItem,loadCmsCatalog} from '../src/product/cmsProjectCatalog.mjs';
const A='12345678-1234-1234-1234-123456789abc',B='23456789-2345-2345-2345-23456789abcd',P='34567890-3456-3456-3456-34567890abcd';
const project={id:P,team_id:A,name:'Example',code:'EX',kind:'high-rise',can_edit:true};
test('stable non-legacy route and exact staging gate',()=>{
 assert.equal(cmsRouteId(P),'cms-'+P);assert.ok(isCmsProjectRoute('cms-'+P));assert.equal(cmsRouteId('vinhomes-saigon-park'),'');
 assert.equal(cmsProductEnabled('plotflow-ui-staging.phongtran7076.workers.dev'),true);
 assert.equal(cmsProductEnabled('plotflow.vn'),false);assert.equal(cmsProductEnabled('plotflow-ui-staging.phongtran7076.workers.dev.example.com'),false);
});
test('reject mismatched team, unsupported kind, invalid identifiers',()=>{
 assert.equal(cmsCatalogItem({id:B},project),null);
 assert.equal(cmsCatalogItem({id:A},{...project,kind:'invalid'}),null);
 assert.equal(cmsCatalogItem({id:A},{...project,id:'123'}),null);
 assert.equal(cmsCatalogItem({id:A},project).cmsWorkspace.canEdit,true);
 assert.equal(cmsCatalogItem({id:A},{...project,can_edit:false}).cmsWorkspace.canEdit,false);
});
test('catalog uses only authorized list endpoints and never legacy profile',async()=>{
 const paths=[];const api=async(path)=>{paths.push(path);return path.endsWith('/teams')?{teams:[{id:A},{id:B}]}:{projects:path.includes(A)?[project]:[{...project,team_id:A}]}};
 const items=await loadCmsCatalog(api);
 assert.equal(items.length,1);assert.equal(items[0].id,'cms-'+P);assert.deepEqual(items[0].profile,{});
 assert.deepEqual(paths,['/configuration/teams','/configuration/teams/'+A+'/projects','/configuration/teams/'+B+'/projects']);
});
test('catalog access failure does not create fallback project',async()=>{
 await assert.rejects(loadCmsCatalog(async()=>{throw Error('forbidden')}),/forbidden/);
});
