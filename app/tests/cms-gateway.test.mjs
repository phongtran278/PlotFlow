import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cmsGateway,CMS_STAGING_ORIGIN as BASE} from '../workers/cms-gateway.mjs';
const request=(p,origin=BASE)=>new Request(origin+p);
test('CMS disabled and unavailable routes fail closed, no State API fallback',async()=>{
 let stateCalls=0;const env={STATE_API:{fetch(){stateCalls++;}}};
 for(const path of ['/site/landing','/site/landing/test','/blog','/blog/index','/blog/test-post','/v1/cms/public/posts','/admin','/admin/','/admin/assets/main.js','/v1/cms','/v1/cms/admin/me'])assert.equal((await cmsGateway(request(path),env)).status,404);
 assert.equal((await cmsGateway(request('/admin'),{...env,PLOTFLOW_CMS_ENABLED:'1'})).status,503);assert.equal(stateCalls,0);
});
test('CMS gateway passes only exact staging origin and forwards original authenticated request',async()=>{
 let calls=0;const env={PLOTFLOW_CMS_ENABLED:'1',CMS_API:{fetch(r){calls++;assert.equal(r.headers.get('Cf-Access-Jwt-Assertion'),'test-signed-assertion');return new Response('ok');}}};
 assert.equal((await cmsGateway(request('/admin','https://plotflow.phongtran.tech'),env)).status,404);
 assert.equal((await cmsGateway(new Request(BASE+'/admin',{headers:{'Cf-Access-Jwt-Assertion':'test-signed-assertion'}}),env)).status,200);assert.equal(calls,1);
});
test('workspace, public pages, state API and VGP routes are not intercepted',async()=>{
 for(const path of ['/','/pricing','/projects/vinhomes-saigon-park/detail','/du-an/vinhomes-green-paradise','/v1/projects/vinhomes-saigon-park/state','/v1/projects/vinhomes-green-paradise/inventories/vinh-tien/common','/administer','/blogger','/v1/cms-other'])assert.equal(await cmsGateway(request(path),{}),null);
});

// Cloudflare static asset SPA fallback otherwise intercepts Blog before the Worker.
import {readFileSync} from 'node:fs';
test('staging assets route all CMS routes to Worker first, including Blog and CSS',()=>{
 const config=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));
 assert.equal(config.name,'plotflow-ui-staging');
 for(const path of ['/admin','/admin/*','/v1/*','/blog','/blog/*','/site/landing','/site/landing/*'])assert.ok(config.assets.run_worker_first.includes(path),path);
});
