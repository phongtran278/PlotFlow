import test from 'node:test';
import assert from 'node:assert/strict';
import seed from '../src/master-data/isp-2026-12-29.js';
import {sourceBytes,readVerifiedOriginal,handleProjectMaster,stagedOriginalBytes,readMasterAssetCommand} from '../src/project-master.js';
import {createHash} from 'node:crypto';
import {createCms,STAGING_ORIGIN} from '../src/api.js';
import {masterRows,polygonPoints,matchMasterOriginals,syncMasterOriginal} from '../../../app/src/project/master-data.mjs';
const units=seed.units.map(([unit_code,key,floor,record_origin,floor_label_status])=>({...seed.records[key],unit_code,floor,record_origin,floor_label_status}));
test('ISP source snapshot has 922 unique mapped units and real asset references',()=>{
 assert.equal(units.length,922);assert.equal(new Set(units.map(u=>u.unit_code)).size,922);
 assert.equal(units.filter(u=>u.tower==='A').length,468);
 assert.equal(units.filter(u=>u.tower==='B').length,454);
 assert.equal(units.filter(u=>u.layout_asset).length,922);
 assert.equal(seed.assets.length,46);
 const ids=new Set(seed.assets.map(a=>a.asset_id));
 for(const u of units){assert.ok(ids.has(u.floor_asset));assert.ok(ids.has(u.tower_asset));assert.ok(ids.has(u.layout_asset));assert.ok(u.points_combined_normalized.length>=3);for(const p of u.points_combined_normalized)assert.ok(p.every(n=>n>=0&&n<=1));}
 assert.equal(units.find(u=>u.unit_code==='A.11.18').position_id,'pos_a_19');
 assert.equal(units.find(u=>u.unit_code==='A.19.12').layout_asset.startsWith('ISP_LAYOUT_B3_FLIP_'),true);
 assert.ok(polygonPoints(units[0],2000,1363).startsWith('798,'));
});
test('master specs never fabricate sales prices and match actual inventory by unit code',()=>{
 const rows=masterRows({units},[{values:{unit_code:'a.07.01',price:'123',gross_area:0}}]);
 assert.equal(rows.find(r=>r.master.unit_code==='A.07.01').values.price,'123');
 assert.equal(rows.find(r=>r.master.unit_code==='A.07.01').values.gross_area,70.4);
 assert.equal(rows.find(r=>r.master.unit_code==='B.07.07').values.price,undefined);
});

test('native Worker fetch retains its required receiver and verifies original bytes',async t=>{
 const body=Uint8Array.of(82,73,70,70,8,0,0,0,87,69,66,80);
 const asset={...seed.assets[0],bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 t.mock.method(globalThis,'fetch',function(url,options){
  assert.equal(this,globalThis);
  assert.equal(url,asset.source_url);
  assert.equal(options.redirect,'error');
  return Promise.resolve(new Response(body));
 });
 assert.deepEqual(await sourceBytes(asset),body);
 await assert.rejects(sourceBytes({...asset,sha256:'0'.repeat(64)}),{message:'master_asset_integrity'});
 const discAsset={...seed.assets.find(a=>a.source_url.startsWith('https://discovery.imperiasensapark.vn/assets/')),bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 assert.deepEqual(await sourceBytes(discAsset,async()=>new Response(body)),body);
 await assert.rejects(sourceBytes({...discAsset,source_url:'https://evil.example/assets/x.webp'}),{message:'master_asset_source_invalid'});
});
test('source transport errors have an explicit safe code',async()=>{
 await assert.rejects(sourceBytes(seed.assets[0],async()=>{throw new TypeError('native fetch failed')}),{message:'master_asset_source_transport'});
 await assert.rejects(sourceBytes(seed.assets[0],async()=>new Response('unavailable',{status:503})),{message:'master_asset_source_unavailable'});
});

test('offline original recovery accepts only exact bytes, never a changed or oversized file',async()=>{
 const body=Uint8Array.of(82,73,70,70,8,0,0,0,87,69,66,80);
 const asset={...seed.assets[0],bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 const request=(data,type='image/webp')=>new Request('https://example.test',{method:'POST',body:data,headers:{'content-type':type}});
 assert.deepEqual(await readVerifiedOriginal(request(body),asset),body);
 await assert.rejects(readVerifiedOriginal(request(body,'image/png'),asset),{message:'master_original_webp_required'});
 await assert.rejects(readVerifiedOriginal(request(Uint8Array.of(...body,1)),asset),{message:'master_asset_integrity'});
 await assert.rejects(readVerifiedOriginal(request(Uint8Array.of(...body.slice(0,-1),1)),asset),{message:'master_asset_integrity'});
 const file=new File([body],'unrelated-cdn-name.webp');
 assert.equal((await matchMasterOriginals([asset],[file]))[0].asset.asset_id,asset.asset_id);
 await assert.rejects(matchMasterOriginals([asset],[new File([Uint8Array.of(...body.slice(0,-1),1)],'bad.webp')]),{message:'master_original_hash_mismatch'});
});
test('offline original upload remains project-admin and staging scoped',async()=>{
 const req=new Request('https://example.test',{method:'POST',headers:{'content-type':'image/webp'},body:Uint8Array.of(1)});
 const args={request:req,repo:{configurationGet:async()=>({kind:'high-rise',can_edit:false})},actor:{},team:'b568beb3-7c11-4ae2-8abf-46325270ac38',project:'1913626a-9827-4f0e-bf36-53c54033b24b',assetId:seed.assets[0].asset_id,allowedMethod:()=>{},reply:()=>{throw Error('unexpected write')}};
 await assert.rejects(handleProjectMaster({...args,env:{CMS_ENV:'production'}}),{message:'not_found'});
 await assert.rejects(handleProjectMaster({...args,env:{CMS_ENV:'staging'}}),{message:'project_admin_required'});
});

test('private staging recovery bundle verifies original bytes and stays fail-closed elsewhere',async()=>{
 const body=Uint8Array.of(82,73,70,70,8,0,0,0,87,69,66,80);
 const asset={...seed.assets[0],bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 const env={CMS_ENV:'staging',ADMIN_ASSETS:{fetch:async req=>{
  assert.equal(new URL(req.url).pathname,'/private-isp-originals/'+asset.asset_id+'.webp');
  return new Response(body,{headers:{'content-type':'image/webp'}});
 }}};
 assert.deepEqual(await stagedOriginalBytes(env,asset),body);
 assert.equal(await stagedOriginalBytes({...env,CMS_ENV:'production'},asset),null);
 assert.equal(await stagedOriginalBytes({CMS_ENV:'staging',ADMIN_ASSETS:{fetch:async()=>new Response(null,{status:404})}},asset),null);
 await assert.rejects(stagedOriginalBytes(env,{...asset,sha256:'0'.repeat(64)}),{message:'master_asset_integrity'});
});

test('private recovery bytes have no standalone CMS HTTP route',async()=>{
 const cms=createCms({authenticate:async()=>{throw Error('unexpected authentication')},repositoryFactory:async()=>{throw Error('unexpected db')}});
 const res=await cms.fetch(new Request(STAGING_ORIGIN+'/private-isp-originals/'+seed.assets[0].asset_id+'.webp'),{CMS_ENV:'staging',CMS_ENABLED:'1',ADMIN_ASSETS:{fetch:async()=>{throw Error('must be private')}}});
 assert.equal(res.status,404);
});

test('explicit sync survives service binding streams while non-WebP uploads stay rejected',async t=>{
 const body=Uint8Array.of(82,73,70,70,8,0,0,0,87,69,66,80);
 const asset={...seed.assets[0],bytes:body.length,sha256:createHash('sha256').update(body).digest('hex')};
 const request=(data,type)=>new Request('https://example.test',{method:'POST',body:data,headers:{'content-type':type}});
 assert.equal(await readMasterAssetCommand(request('', 'application/json'),asset),null);
 assert.equal(await readMasterAssetCommand(request('{}','application/json'),asset),null);
 assert.equal(await readMasterAssetCommand(request('{"action":"sync"}','application/json'),asset),null);
 assert.deepEqual(await readMasterAssetCommand(request(body,'image/webp'),asset),body);
 await assert.rejects(readMasterAssetCommand(request(body,'image/png'),asset),{message:'master_original_webp_required'});
 await assert.rejects(readMasterAssetCommand(request('{"action":"upload"}','application/json'),asset),{message:'master_original_webp_required'});
 await assert.rejects(readMasterAssetCommand(request(' '.repeat(65),'application/json'),asset),{message:'master_original_webp_required'});
 t.mock.method(globalThis,'fetch',async (url,options)=>{
  assert.equal(options.method,'POST');
  assert.equal(options.headers['content-type'],'application/json');
  assert.equal(await readMasterAssetCommand(request(options.body,options.headers['content-type']),asset),null);
  return Response.json({ok:true,assetId:asset.asset_id});
 });
 await syncMasterOriginal('/configuration/master-data',asset);
});
