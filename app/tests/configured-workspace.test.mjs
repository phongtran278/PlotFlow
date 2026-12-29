import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProjectBlueprint} from '../../services/cms-api/src/project-blueprints.js';
import {workspaceFromSavedProject,inventoryTemplate,importInventoryCsv,parseCsv,filterUnits,groupUnits,displayField} from '../src/project/configuredWorkspace.mjs';
const team='00000000-0000-0000-0000-000000000001',id='00000000-0000-0000-0000-000000000002';
const record=kind=>({id,team_id:team,kind,name:'QA',lock_version:1,draft:buildProjectBlueprint(kind)});
const model=kind=>workspaceFromSavedProject(record(kind),team,id);
test('adapter binds saved identity and type, fails closed for mismatched scope and corrupt configuration',()=>{
 const r=record('high-rise');assert.deepEqual(model('high-rise').hierarchy.map(l=>l.fieldId),['building','floor']);
 assert.deepEqual(model('low-rise').hierarchy.map(l=>l.fieldId),['area','row']);
 assert.throws(()=>workspaceFromSavedProject(r,id,id),/invalid_workspace/);
 assert.throws(()=>workspaceFromSavedProject({...r,kind:'low-rise'},team,id),/invalid_workspace/);
 assert.throws(()=>workspaceFromSavedProject({...r,draft:{}},team,id),/invalid_workspace/);
 assert.throws(()=>workspaceFromSavedProject({...r,lock_version:0},team,id),/invalid_workspace/);
});
test('real high-rise inventory supports repeated local unit codes across floors and buildings, same data in Overview and Detail',()=>{
 const m=model('high-rise'),csv='unit_code,building,floor,net_area,price,unit_type\r\n01,A,10,55.5,3000000000,2 phòng ngủ\r\n01,A,11,60,3100000000,two_bed\r\n01,B,10,70,3200000000,three_bed';
 const rows=importInventoryCsv(m,'common',csv);
 assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.id)).size,3);
 const scoped=filterUnits(rows,{building:'A',floor:'10'});assert.equal(scoped.length,1);
 assert.equal(scoped[0].values.net_area,55.5);assert.equal(scoped[0].values.unit_type,'two_bed');
 assert.deepEqual(groupUnits(rows,m.views[1]).map(g=>g.values),[['A','10'],['A','11'],['B','10']]);
 assert.equal(displayField(m.fields.find(f=>f.id==='unit_type'),scoped[0].values.unit_type),'2 phòng ngủ');
 assert.throws(()=>importInventoryCsv(m,'common',csv+'\r\n01,A,10,50,2000000000,studio'),/duplicate_unit/);
});
test('low-rise works without building/floor; mappings follow saved CMS columns',()=>{
 const r=record('low-rise');r.draft.inventories[0].source={kind:'excel',mapping:[{fieldId:'unit_code',column:'Mã căn'},{fieldId:'area',column:'Khu'},{fieldId:'row',column:'Dãy nhà'}]};
 const m=workspaceFromSavedProject(r,team,id);
 assert.match(inventoryTemplate(m,'common'),/"Mã căn","Khu","Dãy nhà"/);
 assert.equal(importInventoryCsv(m,'common','Mã căn,Khu,Dãy nhà,land_area\r\nA1,K1,D1,90')[0].values.land_area,90);
 assert.throws(()=>importInventoryCsv(m,'wrong','a,b\n1,2'),/invalid_inventory/);
});
test('CSV fails closed on missing scope, duplicates, malformed quotes, invalid type and size',()=>{
 const m=model('high-rise');
 assert.throws(()=>importInventoryCsv(m,'common','unit_code,building\n01,A'),/required_column_missing/);
 assert.throws(()=>importInventoryCsv(m,'common','unit_code,building,floor\n01,A,'),/required_value_missing/);
 assert.throws(()=>importInventoryCsv(m,'common','unit_code,building,floor,net_area\n01,A,1,abc'),/invalid_number/);
 assert.throws(()=>importInventoryCsv(m,'common','unit_code,building,floor,unit_type\n01,A,1,unknown type'),/invalid_choice/);
 assert.throws(()=>parseCsv('x,y\n"oops,2'),/invalid_csv/);
 assert.throws(()=>parseCsv('x,y\n"a"z,2'),/invalid_csv/);
 assert.throws(()=>parseCsv('x'.repeat(512*1024+1)),/file_too_large/);
 assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x,y","a""b"'),[['a','b'],['x,y','a"b']]);
 assert.throws(()=>importInventoryCsv(m,'common','unit_code,building,floor,floor\n1,A,2,3'),/duplicate_columns/);
});
test('saved CMS changes alter visible fields and grouping without code changes',()=>{
 const r=record('high-rise');r.draft.views[0].groupBy=['floor'];r.draft.views[0].fieldIds=['unit_code','net_area'];r.lock_version=2;
 const m=workspaceFromSavedProject(r,team,id);assert.equal(m.version,2);
 assert.deepEqual(m.views[0].fieldIds,['unit_code','net_area']);assert.deepEqual(m.views[0].groupBy,['floor']);
});
