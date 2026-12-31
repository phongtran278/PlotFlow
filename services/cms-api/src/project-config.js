// Phase 06A: draft-only configuration contract. No persistence, network,
// Engine activation, credential handling, or business-state access.
export const PROJECT_CONFIG_SCHEMA_VERSION = 1;

const ID = /^[a-z][a-z0-9_]{0,47}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const FIELD_TYPES = ['text', 'number', 'money', 'choice', 'location', 'boolean', 'date'];
const GROUPABLE = ['choice', 'location', 'boolean'];
const LEVEL_ROLES = ['area', 'row', 'building', 'floor', 'unit', 'other'];
const MODULES = ['overview', 'detail', 'export'];
const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
const identifier = value => typeof value === 'string' && ID.test(value) && !RESERVED.has(value);
const label = (value, max = 120) => typeof value === 'string' && value.trim().length > 0 &&
  value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const enumValue = (value, choices) => choices.includes(value);
const bool = value => typeof value === 'boolean';

/**
 * Validates an untrusted JSON-shaped draft. Identifiers are local to the
 * project; identity, ownership, adapter availability and revision authorization
 * must be bound independently by the server in a later increment.
 * Validation is not a provisioning or security authorization.
 */
export function validateProjectConfiguration(input) {
  const issues = [];
  const issue = (path, code) => { if (issues.length < 100) issues.push({path, code}); };
  const object = (value, path, keys) => {
    if (!record(value)) { issue(path, 'expected_object'); return false; }
    for (const key of keys) if (!Object.hasOwn(value, key)) issue(path + '.' + key, 'missing_field');
    for (const key of Object.keys(value)) if (!keys.includes(key)) {
      // Do not echo arbitrary untrusted keys (potential secrets) in diagnostics.
      issue(path, 'unknown_field'); break;
    }
    return true;
  };
  const list = (value, path, min, max) => {
    if (!Array.isArray(value) || value.length < min || value.length > max) {
      issue(path, 'invalid_list_length'); return [];
    }
    return value;
  };
  const named = (value, path, keys, seen) => {
    if (!object(value, path, keys)) return false;
    if (!identifier(value.id)) issue(path + '.id', 'invalid_id');
    else if (seen.has(value.id)) issue(path + '.id', 'duplicate_id');
    else seen.add(value.id);
    if (!label(value.label)) issue(path + '.label', 'invalid_label');
    return true;
  };
  const refs = (value, path, max, fields, filter = () => true) => {
    const seen = new Set();
    for (const [i, id] of list(value, path, 0, max).entries()) {
      const field = fields.get(id);
      if (!identifier(id) || !field || !filter(field)) issue(path + '[' + i + ']', 'invalid_field_reference');
      else if (seen.has(id)) issue(path + '[' + i + ']', 'duplicate_reference');
      else seen.add(id);
    }
    return seen;
  };

  if (!object(input, '$', ['schemaVersion','topology','fields','views','defaultViewId','inventories','plans','templates','modules'])) {
    return {valid:false, issues};
  }
  if (input.schemaVersion !== PROJECT_CONFIG_SCHEMA_VERSION) issue('$.schemaVersion', 'unsupported_schema_version');
  const levels = new Map();
  const topology = input.topology;
  if (object(topology, '$.topology', ['kind','levels'])) {
    // A mixed-use hierarchy needs multiple branches, not a misleading linear
    // approximation. Add that schema in a separately reviewed version.
    if (!enumValue(topology.kind, ['low-rise','high-rise'])) issue('$.topology.kind','unsupported_topology');
    const entries = list(topology.levels, '$.topology.levels', 2, 8);
    const ids = new Set();
    for (const [i, level] of entries.entries()) {
      const path = '$.topology.levels[' + i + ']';
      if (!named(level, path, ['id','label','role'], ids)) continue;
      if (!enumValue(level.role, LEVEL_ROLES)) issue(path + '.role','invalid_level_role');
      if (identifier(level.id)) levels.set(level.id, level);
      if ((level.role === 'unit') !== (i === entries.length - 1)) issue(path + '.role','unit_must_be_last');
    }
    if (topology.kind === 'high-rise') {
      const building = entries.findIndex(l => l?.role === 'building');
      const floor = entries.findIndex(l => l?.role === 'floor');
      if (building < 0 || floor <= building) issue('$.topology.levels','high_rise_requires_building_then_floor');
    }
  }

  const fields = new Map();
  const fieldIds = new Set();
  for (const [i, field] of list(input.fields, '$.fields', 1, 100).entries()) {
    const path = '$.fields[' + i + ']';
    if (!record(field)) { issue(path,'expected_object'); continue; }
    const base = ['id','label','type','required'];
    const keys = field.type === 'choice' ? [...base,'options'] :
      field.type === 'location' ? [...base,'levelId'] :
      field.type === 'number' ? [...base,'unit'] :
      field.type === 'money' ? [...base,'currency'] : base;
    if (!named(field,path,keys,fieldIds)) continue;
    if (identifier(field.id)) fields.set(field.id,field);
    if (!enumValue(field.type,FIELD_TYPES)) issue(path+'.type','invalid_field_type');
    if (!bool(field.required)) issue(path+'.required','expected_boolean');
    if (field.type === 'number' && !enumValue(field.unit,['m2','m','count','none'])) issue(path+'.unit','unsupported_unit');
    if (field.type === 'money' && field.currency !== 'VND') issue(path+'.currency','unsupported_currency');
    if (field.type === 'location' && (!identifier(field.levelId) || !levels.has(field.levelId) ||
        levels.get(field.levelId).role === 'unit')) issue(path+'.levelId','invalid_level_reference');
    if (field.type === 'choice') {
      const options = new Set();
      for (const [j, option] of list(field.options,path+'.options',1,100).entries()) {
        named(option,path+'.options['+j+']',['id','label'],options);
      }
    }
  }
  const code = fields.get('unit_code');
  if (!code || code.type !== 'text' || code.required !== true) issue('$.fields','required_unit_code');

  const viewIds = new Set();
  for (const [i, view] of list(input.views,'$.views',1,30).entries()) {
    const path = '$.views['+i+']';
    if (!named(view,path,['id','label','layout','groupBy','fieldIds'],viewIds)) continue;
    if (!enumValue(view.layout,['board','table','map'])) issue(path+'.layout','unsupported_layout');
    const groups = refs(view.groupBy,path+'.groupBy',2,fields,f => GROUPABLE.includes(f.type));
    if (view.layout === 'board' && groups.size === 0) issue(path+'.groupBy','board_requires_group');
    const shown = refs(view.fieldIds,path+'.fieldIds',30,fields);
    if (!shown.has('unit_code')) issue(path+'.fieldIds','view_requires_unit_code');
  }
  if (!identifier(input.defaultViewId) || !viewIds.has(input.defaultViewId)) issue('$.defaultViewId','invalid_view_reference');

  const inventoryIds = new Set();
  for (const [i, inv] of list(input.inventories,'$.inventories',1,30).entries()) {
    const path = '$.inventories['+i+']';
    if (!named(inv,path,['id','label','source'],inventoryIds)) continue;
    if (!object(inv.source,path+'.source',['kind','mapping'])) continue;
    if (!enumValue(inv.source.kind,['manual','sheet','excel'])) issue(path+'.source.kind','unsupported_source');
    const mapped = new Set(), columns = new Set();
    const mapping = list(inv.source.mapping,path+'.source.mapping',0,100);
    if (inv.source.kind === 'manual' && mapping.length) issue(path+'.source.mapping','manual_source_has_no_mapping');
    for (const [j, item] of mapping.entries()) {
      const mpath = path+'.source.mapping['+j+']';
      if (!object(item,mpath,['fieldId','column'])) continue;
      if (!identifier(item.fieldId) || !fields.has(item.fieldId)) issue(mpath+'.fieldId','invalid_field_reference');
      else if (mapped.has(item.fieldId)) issue(mpath+'.fieldId','duplicate_reference');
      else mapped.add(item.fieldId);
      // A mapping contains a header label, never a Sheets URL, formula,
      // credential, raw row, or provider connection descriptor.
      if (!label(item.column,128) || /^(?:[=+@-]|[a-z][a-z0-9+.-]*:\/\/)/i.test(item.column.trim())) {
        issue(mpath+'.column','invalid_column_label');
      } else {
        const key = item.column.trim().normalize('NFC').toLowerCase();
        if (columns.has(key)) issue(mpath+'.column','duplicate_source_column');
        else columns.add(key);
      }
    }
    // Incomplete mappings may be saved as drafts; review flags them.
  }

  const planIds = new Set();
  for (const [i, plan] of list(input.plans,'$.plans',0,40).entries()) {
    const path = '$.plans['+i+']';
    const keys = ['id','label','scopeLevelId','assetId','sourceKind','tilePolicy','locatorStrategy','codeRule'];
    if (!named(plan,path,keys,planIds)) continue;
    if (!identifier(plan.scopeLevelId) || !levels.has(plan.scopeLevelId) ||
        levels.get(plan.scopeLevelId).role === 'unit') issue(path+'.scopeLevelId','invalid_level_reference');
    if (plan.assetId !== null && (typeof plan.assetId !== 'string' || !UUID.test(plan.assetId))) issue(path+'.assetId','invalid_asset_reference');
    if (!enumValue(plan.sourceKind,['vector-pdf','raster-image','raster-pdf'])) issue(path+'.sourceKind','unsupported_plan_source');
    if (plan.tilePolicy !== 'auto-pyramid') issue(path+'.tilePolicy','unsupported_tile_policy');
    if (!enumValue(plan.locatorStrategy,['native-vector','ocr-review','manual'])) issue(path+'.locatorStrategy','unsupported_locator');
    if (plan.locatorStrategy === 'native-vector' && plan.sourceKind !== 'vector-pdf') issue(path+'.locatorStrategy','vector_source_required');
    if (!enumValue(plan.codeRule,['exact','prefix-numeric'])) issue(path+'.codeRule','unsupported_code_rule');
  }

  const templateIds = new Set();
  for (const [i, template] of list(input.templates,'$.templates',0,30).entries()) {
    const path = '$.templates['+i+']';
    if (!named(template,path,['id','label','target','adapterId','version','fieldIds'],templateIds)) continue;
    if (!enumValue(template.target,['overview','detail'])) issue(path+'.target','unsupported_template_target');
    if (!identifier(template.adapterId)) issue(path+'.adapterId','invalid_adapter_reference');
    if (!Number.isSafeInteger(template.version) || template.version < 1) issue(path+'.version','invalid_template_version');
    if (!refs(template.fieldIds,path+'.fieldIds',40,fields).has('unit_code')) issue(path+'.fieldIds','template_requires_unit_code');
  }
  const moduleIds = new Set();
  for (const [i, mod] of list(input.modules,'$.modules',1,3).entries()) {
    if (!enumValue(mod,MODULES)) issue('$.modules['+i+']','unsupported_module');
    else if (moduleIds.has(mod)) issue('$.modules['+i+']','duplicate_module');
    else moduleIds.add(mod);
  }
  return {valid:issues.length === 0,issues};
}

/**
 * A dry-run review only. It can never grant activation in Phase 06A.
 * Capability decisions must later come from trusted, Engine-owned adapters,
 * not a client-provided flag or a valid JSON draft.
 */
export function reviewProjectConfiguration(input) {
  const result = validateProjectConfiguration(input);
  if (!result.valid) return {...result,canActivate:false,blockers:[]};
  const blockers = [{path:'$',code:'engine_adapter_not_connected'}];
  if (input.topology.kind === 'high-rise') blockers.push({path:'$.topology',code:'high_rise_adapter_not_verified'});
  for (const [i, inv] of input.inventories.entries()) {
    if (inv.source.kind === 'manual') continue;
    const mapped = new Set(inv.source.mapping.map(item => item.fieldId));
    for (const [j,field] of input.fields.entries()) {
      if (field.required && !mapped.has(field.id)) blockers.push({path:'$.inventories['+i+'].source.mapping',code:'required_mapping_missing',fieldIndex:j});
    }
  }
  if ((input.modules.includes('overview') || input.modules.includes('detail')) && !input.plans.length) blockers.push({path:'$.plans',code:'plan_required'});
  for (const [i,plan] of input.plans.entries()) {
    if (!plan.assetId) blockers.push({path:'$.plans['+i+'].assetId',code:'plan_asset_missing'});
    if (plan.locatorStrategy === 'ocr-review') blockers.push({path:'$.plans['+i+'].locatorStrategy',code:'ocr_pipeline_not_verified'});
  }
  return {...result,canActivate:false,blockers};
}
