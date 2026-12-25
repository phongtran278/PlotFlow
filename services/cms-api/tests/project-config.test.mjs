import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateProjectConfiguration, reviewProjectConfiguration} from '../src/project-config.js';

// Synthetic configuration only; never a copy of live inventory, assets or ACLs.
const field = (id,label,type,required=false,extra={}) => ({id,label,type,required,...extra});
function lowRise(group='handover') {
  return {
    schemaVersion:1,
    topology:{kind:'low-rise',levels:[
      {id:'zone',label:'Phân khu',role:'area'},
      {id:'row',label:'Dãy nhà',role:'row'},
      {id:'lot',label:'Căn',role:'unit'},
    ]},
    fields:[
      field('unit_code','Mã căn','text',true),
      field('zone','Phân khu','location',true,{levelId:'zone'}),
      field('handover','Bàn giao','choice',true,{options:[
        {id:'shell',label:'Xây thô'},{id:'finished',label:'Hoàn thiện'},
      ]}),
      field('land','Diện tích đất','number',false,{unit:'m2'}),
      field('price','Giá bán','money',false,{currency:'VND'}),
    ],
    views:[
      {id:'overview',label:'Tổng quan',layout:'board',groupBy:[group],fieldIds:['unit_code','zone','price']},
      {id:'other',label:'Theo phân khu',layout:'table',groupBy:['zone','handover'],fieldIds:['unit_code','land']},
    ],
    defaultViewId:'overview',
    inventories:[
      {id:'common',label:'Chung',source:{kind:'sheet',mapping:[
        {fieldId:'unit_code',column:'Mã căn'},{fieldId:'zone',column:'Khu'},{fieldId:'handover',column:'Bàn giao'},
      ]}},
      {id:'exclusive',label:'Riêng',source:{kind:'excel',mapping:[
        {fieldId:'unit_code',column:'Unit ID'},{fieldId:'zone',column:'Zone'},{fieldId:'handover',column:'Condition'},
      ]}},
    ],
    plans:[{id:'main',label:'Sơ đồ thử nghiệm',scopeLevelId:'zone',assetId:null,
      sourceKind:'vector-pdf',tilePolicy:'auto-pyramid',locatorStrategy:'native-vector',codeRule:'exact'}],
    templates:[
      {id:'detail',label:'Chi tiết',target:'detail',adapterId:'demo_poster',version:1,fieldIds:['unit_code','land','price']},
      {id:'overview',label:'Tổng quan',target:'overview',adapterId:'demo_map',version:1,fieldIds:['unit_code','zone']},
    ],
    modules:['overview','detail','export'],
  };
}
const expectIssue = (config, code) => assert.ok(validateProjectConfiguration(config).issues.some(i=>i.code===code),code);
const mutate = fn => { const c=lowRise(); fn(c); return c; };
test('two low-rise projects may group the same topology by different dimensions',()=>{
  const a=lowRise('handover'), b=lowRise('zone');
  assert.deepEqual(validateProjectConfiguration(a),{valid:true,issues:[]});
  assert.deepEqual(validateProjectConfiguration(b),{valid:true,issues:[]});
  assert.deepEqual(a.topology,b.topology);
  assert.notDeepEqual(a.views[0].groupBy,b.views[0].groupBy);
  assert.notEqual(a.inventories[0].source.mapping[0].column,a.inventories[1].source.mapping[0].column);
});
test('high-rise can be described independently but is not activated',()=>{
  const c=lowRise('zone');
  c.topology={kind:'high-rise',levels:[
    {id:'zone',label:'Phân khu',role:'area'},
    {id:'tower',label:'Tòa',role:'building'},
    {id:'storey',label:'Tầng',role:'floor'},
    {id:'apartment',label:'Căn hộ',role:'unit'},
  ]};
  c.fields.push(field('tower','Tòa','location',false,{levelId:'tower'}),field('net_area','Thông thủy','number',false,{unit:'m2'}));
  c.views[0].groupBy=['tower','handover'];
  const r=reviewProjectConfiguration(c);
  assert.equal(r.valid,true);
  assert.equal(r.canActivate,false);
  assert.ok(r.blockers.some(i=>i.code==='high_rise_adapter_not_verified'));
});
test('hierarchy and references are validated; mixed-use branching is not falsely supported',()=>{
  expectIssue(mutate(c=>c.topology.kind='mixed-use'),'unsupported_topology');
  expectIssue(mutate(c=>c.topology.kind='high-rise'),'high_rise_requires_building_then_floor');
  expectIssue(mutate(c=>c.topology.levels[0].role='unit'),'unit_must_be_last');
  expectIssue(mutate(c=>c.topology.levels[1].id='zone'),'duplicate_id');
  expectIssue(mutate(c=>c.fields[1].levelId='lot'),'invalid_level_reference');
  expectIssue(mutate(c=>c.views[0].groupBy=['price']),'invalid_field_reference');
  expectIssue(mutate(c=>c.views[0].groupBy=['zone','zone']),'duplicate_reference');
  expectIssue(mutate(c=>c.views[0].groupBy=[]),'board_requires_group');
  expectIssue(mutate(c=>c.defaultViewId='missing'),'invalid_view_reference');
  expectIssue(mutate(c=>c.views[0].fieldIds=['price']),'view_requires_unit_code');
});
test('field schemas use stable ids, typed values and required unit code',()=>{
  expectIssue(mutate(c=>c.schemaVersion=2),'unsupported_schema_version');
  expectIssue(mutate(c=>c.fields[0].required=false),'required_unit_code');
  expectIssue(mutate(c=>c.fields[1].id='constructor'),'invalid_id');
  expectIssue(mutate(c=>c.fields[1].id='unit_code'),'duplicate_id');
  expectIssue(mutate(c=>c.fields[2].options.push({id:'shell',label:'Duplicate'})),'duplicate_id');
  expectIssue(mutate(c=>c.fields[3].unit='acre'),'unsupported_unit');
  expectIssue(mutate(c=>c.fields[4].currency='USD'),'unsupported_currency');
  const c=mutate(c=>c.fields.push(field('garden_area','Diện tích sân','number',false,{unit:'m2'})));
  c.views[0].fieldIds.push('garden_area');
  assert.equal(validateProjectConfiguration(c).valid,true);
});
test('inventory mapping is scoped and cannot transport credentials, formulas or raw rows',()=>{
  expectIssue(mutate(c=>c.inventories[0].source.mapping.push({fieldId:'unit_code',column:'Other'})),'duplicate_reference');
  expectIssue(mutate(c=>c.inventories[0].source.mapping[1].column=' MÃ CĂN '),'duplicate_source_column');
  expectIssue(mutate(c=>c.inventories[0].source.mapping[1].fieldId='unknown'),'invalid_field_reference');
  expectIssue(mutate(c=>c.inventories[0].source.mapping[0].column='=IMPORTRANGE()'),'invalid_column_label');
  expectIssue(mutate(c=>c.inventories[0].source.mapping[0].column='https://example.invalid/secret'),'invalid_column_label');
  const r=validateProjectConfiguration(mutate(c=>c.inventories[0].source.privateToken='SYNTHETIC_NOT_A_SECRET'));
  assert.equal(r.valid,false);
  assert.ok(r.issues.some(i=>i.code==='unknown_field'));
  assert.doesNotMatch(JSON.stringify(r),/SYNTHETIC_NOT_A_SECRET|privateToken/);
  expectIssue(mutate(c=>c.inventories[0].source.kind='manual'),'manual_source_has_no_mapping');
  const manual=mutate(c=>c.inventories[0].source={kind:'manual',mapping:[]});
  assert.equal(validateProjectConfiguration(manual).valid,true);
});
test('tile/locator/template declarations are safe references, not executable options',()=>{
  expectIssue(mutate(c=>c.plans[0].assetId='../../private/file'),'invalid_asset_reference');
  expectIssue(mutate(c=>c.plans[0].scopeLevelId='lot'),'invalid_level_reference');
  expectIssue(mutate(c=>c.plans[0].sourceKind='raster-image'),'vector_source_required');
  expectIssue(mutate(c=>c.plans[0].codeRule='(.*)+'),'unsupported_code_rule');
  expectIssue(mutate(c=>c.plans[0].tilePolicy='external-script'),'unsupported_tile_policy');
  expectIssue(mutate(c=>c.templates[0].adapterId='../runner'),'invalid_adapter_reference');
  expectIssue(mutate(c=>c.templates[0].version=0),'invalid_template_version');
  expectIssue(mutate(c=>c.templates[0].fieldIds=['land']),'template_requires_unit_code');
});
test('a valid draft is not equivalent to a provisionable workspace',()=>{
  const c=lowRise(),before=structuredClone(c);
  c.inventories[0].source.mapping.pop();
  c.plans[0].sourceKind='raster-image';
  c.plans[0].locatorStrategy='ocr-review';
  const r=reviewProjectConfiguration(c);
  assert.equal(r.valid,true);
  assert.equal(r.canActivate,false);
  for(const code of ['engine_adapter_not_connected','required_mapping_missing','plan_asset_missing','ocr_pipeline_not_verified']){
    assert.ok(r.blockers.some(b=>b.code===code),code);
  }
  assert.deepEqual(c, {...before,
    inventories:[{...before.inventories[0],source:{...before.inventories[0].source,mapping:before.inventories[0].source.mapping.slice(0,-1)}},before.inventories[1]],
    plans:[{...before.plans[0],sourceKind:'raster-image',locatorStrategy:'ocr-review'}],
  });
  const ready=lowRise();
  ready.plans[0].assetId='00000000-0000-4000-8000-000000000099';
  const good=reviewProjectConfiguration(ready);
  assert.deepEqual(good,{valid:true,issues:[],canActivate:false,blockers:[{path:'$',code:'engine_adapter_not_connected'}]});
  const missing=mutate(c=>c.plans=[]);
  assert.ok(reviewProjectConfiguration(missing).blockers.some(b=>b.code==='plan_required'));
});
test('fails closed on malformed untrusted JSON, unknown fields and oversized arrays',()=>{
  for(const x of [null,1,[],{}, {...lowRise(),topology:null}, {...lowRise(),fields:[null]}, {...lowRise(),views:[42]},
    {...lowRise(),inventories:[{id:'x',label:'x',source:null}]}, {...lowRise(),plans:[null]},
    {...lowRise(),modules:[{}]}, {...lowRise(),templates:[null]}]){
    const v=validateProjectConfiguration(x); assert.equal(v.valid,false);
    assert.equal(reviewProjectConfiguration(x).canActivate,false);
  }
  expectIssue(mutate(c=>c.fields=Array(101).fill(c.fields[0])),'invalid_list_length');
  expectIssue(mutate(c=>c.engineProjectId='other'),'unknown_field');
  expectIssue(mutate(c=>c.canActivate=true),'unknown_field');
});
