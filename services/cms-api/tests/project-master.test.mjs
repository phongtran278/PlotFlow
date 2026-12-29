import test from 'node:test';
import assert from 'node:assert/strict';
import seed from '../src/master-data/isp-2026-12-29.js';
import {sourceBytes} from '../src/project-master.js';
import {createHash} from 'node:crypto';
import {masterRows,polygonPoints} from '../../../app/src/project/master-data.mjs';
const units=seed.units.map(([unit_code,key,floor,record_origin,floor_label_status])=>({...seed.records[key],unit_code,floor,record_origin,floor_label_status}));
test('ISP source snapshot has 922 unique mapped units and real asset references',()=>{
 assert.equal(units.length,922);assert.equal(new Set(units.map(u=>u.unit_code)).size,922);
 assert.equal(units.filter(u=>u.tower==='A').length,468);
 assert.equal(units.filter(u=>u.tower==='B').length,454);
 assert.equal(units.filter(u=>u.layout_asset).length,593);
 assert.equal(seed.assets.length,30);
 const ids=new Set(seed.assets.map(a=>a.asset_id));
 for(const u of units){assert.ok(ids.has(u.floor_asset));assert.ok(ids.has(u.tower_asset));if(u.layout_asset)assert.ok(ids.has(u.layout_asset));assert.ok(u.points_combined_normalized.length>=3);for(const p of u.points_combined_normalized)assert.ok(p.every(n=>n>=0&&n<=1));}
 assert.equal(units.find(u=>u.unit_code==='A.11.18').position_id,'pos_a_19');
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
});
test('source transport errors have an explicit safe code',async()=>{
 await assert.rejects(sourceBytes(seed.assets[0],async()=>{throw new TypeError('native fetch failed')}),{message:'master_asset_source_transport'});
 await assert.rejects(sourceBytes(seed.assets[0],async()=>new Response('unavailable',{status:503})),{message:'master_asset_source_unavailable'});
});
