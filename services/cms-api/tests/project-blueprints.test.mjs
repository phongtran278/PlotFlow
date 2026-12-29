import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProjectBlueprint} from '../src/project-blueprints.js';
import {starter,projectInput} from '../src/configuration.js';
import {reviewProjectConfiguration} from '../src/project-config.js';
import {jsonBodyTooLarge} from '../src/json-body.js';

test('low and high rise blueprints support distinct hierarchy, fields, views and plans without activating',()=>{
 for(const kind of ['low-rise','high-rise']){
  const d=buildProjectBlueprint(kind),high=kind==='high-rise';
  assert.deepEqual(d.topology.levels.map(l=>l.role),high?['building','floor','unit']:['area','row','unit']);
  assert.equal(d.fields.some(f=>f.id==='bedrooms'),high);
  assert.equal(d.fields.some(f=>f.id==='land_area'),!high);
  assert.deepEqual(d.views[1].groupBy,high?['building','floor']:['area','row']);
  assert.deepEqual(d.plans.map(p=>p.scopeLevelId),d.views[1].groupBy);
  assert.ok(d.plans.every(p=>p.assetId===null));
  assert.equal(reviewProjectConfiguration(d).valid,true);
  assert.equal(reviewProjectConfiguration(d).canActivate,false);
  assert.equal(jsonBodyTooLarge(d),false);
  assert.deepEqual(starter(kind),d);
 }
 assert.throws(()=>buildProjectBlueprint('mixed-use'),RangeError);
});
test('fresh defaults do not share mutable state with another project or view',()=>{
 const first=starter('high-rise'),second=starter('high-rise');
 first.fields[0].label='Changed';first.views[0].fieldIds.pop();
 assert.equal(second.fields[0].label,'Mã căn');
 assert.notEqual(first.views[0].fieldIds.length,first.views[1].fieldIds.length);
 assert.deepEqual(second,starter('high-rise'));
});
test('copied draft is accepted only for matching type and safe configuration, never asset ids or credentials',()=>{
 const base={name:'New tower',code:'NEW',kind:'high-rise'},configuration=starter(base.kind);
 assert.deepEqual(projectInput({...base,configuration}),{...base,configuration});
 assert.deepEqual(projectInput(base),base);
 assert.throws(()=>projectInput({...base,configuration:starter('low-rise')}),{code:'immutable_project_kind'});
 const asset=structuredClone(configuration);asset.plans[0].assetId='00000000-0000-0000-0000-000000000001';
 assert.throws(()=>projectInput({...base,configuration:asset}),{code:'tenant_assets_not_available'});
 assert.throws(()=>projectInput({...base,configuration:{...configuration,secret:'not allowed'}}),{code:'invalid_configuration'});
 assert.throws(()=>projectInput({...base,configuration:null}),{code:'invalid_configuration'});
});
