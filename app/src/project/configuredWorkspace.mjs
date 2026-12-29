// Read-only adapter: saved CMS configuration -> local inventory preview.
// No storage, network, project registration, map binding or legacy state access.
import {validateProjectConfiguration} from '../../../services/cms-api/src/project-config.js';

export const MAX_CSV_BYTES=512*1024;
export const MAX_INVENTORY_ROWS=2000;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isWorkspaceId=value=>typeof value==='string'&&UUID.test(value);
const normal=value=>value.trim().normalize('NFC').toLowerCase();
const fail=code=>{throw new Error(code);};

export function workspaceFromSavedProject(row,team,project){
 if(!isWorkspaceId(team)||!isWorkspaceId(project)||row?.id!==project||row.team_id!==team||
    !Number.isSafeInteger(row.lock_version)||row.lock_version<1||typeof row.name!=='string'||
    row.kind!==row.draft?.topology?.kind||!validateProjectConfiguration(row.draft).valid)fail('invalid_workspace');
 const config=row.draft;
 const hierarchy=config.topology.levels.filter(l=>l.role!=='unit').map(level=>{
  const field=config.fields.find(f=>f.type==='location'&&f.levelId===level.id);
  return {...level,fieldId:field?.id??null};
 });
 return {id:row.id,teamId:team,name:row.name,version:row.lock_version,kind:row.kind,
  hierarchy,fields:config.fields,views:config.views,defaultViewId:config.defaultViewId, inventories:config.inventories,
  modules:config.modules,plans:config.plans,
  detailFields:config.templates.find(t=>t.target==='detail')?.fieldIds??config.fields.map(f=>f.id)};
}

// RFC 4180-style comma CSV; reject malformed quotes, oversized cells and rows.
export function parseCsv(input){
 if(typeof input!=='string'||new TextEncoder().encode(input).length>MAX_CSV_BYTES)fail('file_too_large');
 let text=input.replace(/^\uFEFF/,'');
 const records=[];let row=[],cell='',quoted=false,closed=false;
 const pushCell=()=>{if(cell.length>500)fail('cell_too_long');row.push(cell);if(row.length>100)fail('too_many_columns');cell='';closed=false;};
 const pushRow=()=>{pushCell();if(row.some(v=>v.trim()!==''))records.push(row);row=[];if(records.length>MAX_INVENTORY_ROWS+1)fail('too_many_rows');};
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;}
  else if(c===',')pushCell();
  else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;pushRow();}
  else if(closed)fail('invalid_csv');
  else if(c==='"'){if(cell)fail('invalid_csv');quoted=true;}
  else cell+=c;
  if(cell.length>500)fail('cell_too_long');
 }
 if(quoted)fail('invalid_csv');
 if(cell||closed||row.length)pushRow();
 if(records.length<2)fail('no_inventory_rows');
 return records;
}
export function inventoryColumns(workspace,inventoryId){
 const inventory=workspace.inventories.find(i=>i.id===inventoryId);
 if(!inventory)fail('invalid_inventory');
 const mapped=new Map(inventory.source.mapping.map(m=>[m.fieldId,m.column]));
 return workspace.fields.map(f=>({...f,column:mapped.get(f.id)??f.id}));
}
export function inventoryTemplate(workspace,inventoryId){
 const columns=inventoryColumns(workspace,inventoryId);
 if(new Set(columns.map(f=>normal(f.column))).size!==columns.length)fail('duplicate_columns');
 return columns.map(f=>'"'+f.column.replaceAll('"','""')+'"').join(',')+'\r\n';
}
function typed(value,field){
 const text=value.trim();
 if(!text)return null;
 if(/[\u0000-\u001f\u007f]/.test(text))fail('invalid_cell');
 if(field.type==='number'||field.type==='money'){
  if(!/^-?\d+(?:\.\d+)?$/.test(text))fail('invalid_number');
  const n=Number(text);
  if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER||field.type==='money'&&n<0)fail('invalid_number');
  return n;
 }
 if(field.type==='choice'){
  const matches=field.options.filter(o=>normal(o.id)===normal(text)||normal(o.label)===normal(text));
  if(matches.length!==1)fail('invalid_choice');
  return matches[0].id;
 }
 if(field.type==='boolean'){
  if(['true','1','yes','có'].includes(normal(text)))return true;
  if(['false','0','no','không'].includes(normal(text)))return false;
  fail('invalid_boolean');
 }
 if(field.type==='date'){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(text))fail('invalid_date');
  const date=new Date(text+'T00:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==text)fail('invalid_date');
 }
 return text;
}
export function importInventoryCsv(workspace,inventoryId,text){
 const [header,...records]=parseCsv(text),columns=inventoryColumns(workspace,inventoryId);
 const headerIds=header.map(normal);
 if(headerIds.some(v=>!v)||new Set(headerIds).size!==headerIds.length||
    new Set(columns.map(f=>normal(f.column))).size!==columns.length)fail('duplicate_columns');
 if(workspace.hierarchy.some(l=>!l.fieldId))fail('hierarchy_field_missing');
 const required=new Set(['unit_code',...workspace.hierarchy.map(l=>l.fieldId),...columns.filter(f=>f.required).map(f=>f.id)]);
 const binding=columns.map(f=>({field:f,index:headerIds.indexOf(normal(f.column))}));
 if(binding.some(({field,index})=>required.has(field.id)&&index<0))fail('required_column_missing');
 const ids=new Set();
 return records.map((record,index)=>{
  try{
   if(record.length!==header.length)fail('column_count_mismatch');
   const values=Object.fromEntries(binding.map(({field,index})=>[field.id,index<0?null:typed(record[index],field)]));
   if([...required].some(id=>values[id]===null))fail('required_value_missing');
   const key=JSON.stringify([...workspace.hierarchy.map(l=>normal(String(values[l.fieldId]))),normal(String(values.unit_code))]);
   if(ids.has(key))fail('duplicate_unit');ids.add(key);
   return {id:key,values};
  }catch(error){throw new Error(error.message+'|'+(index+2));}
 });
}
export function filterUnits(rows,filters){
 return rows.filter(row=>Object.entries(filters).every(([id,value])=>value===''||String(row.values[id]??'')===value));
}
export function groupUnits(rows,view){
 const groups=new Map();
 for(const row of rows){const values=view.groupBy.map(id=>row.values[id]??null),key=JSON.stringify(values);
  if(!groups.has(key))groups.set(key,{key,values,rows:[]});groups.get(key).rows.push(row);}
 return [...groups.values()];
}
export function displayField(field,value,lang='vi'){
 if(value===null||value===undefined)return '—';
 if(field.type==='choice')return field.options.find(o=>o.id===value)?.label??String(value);
 if(field.type==='boolean')return value?(lang==='vi'?'Có':'Yes'):(lang==='vi'?'Không':'No');
 if(field.type==='money')return new Intl.NumberFormat(lang==='vi'?'vi-VN':'en',{style:'currency',currency:field.currency}).format(value);
 if(field.type==='number')return new Intl.NumberFormat(lang==='vi'?'vi-VN':'en',{maximumFractionDigits:4}).format(value)+(field.unit==='m2'?' m²':field.unit==='m'?' m':'');
 return String(value);
}
