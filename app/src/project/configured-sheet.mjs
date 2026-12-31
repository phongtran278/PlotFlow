import {googleSheetSelection,googleSheetTabUrl} from '../core/sales/googleSheetTabs.js';
import {requestGoogleSheetCsv} from '../core/sales/googleSheetReader.js';
import {inventoryColumns,importInventoryCsv,parseCsv,MAX_CSV_BYTES} from './configuredWorkspace.mjs';

const key=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/gi,'d').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const code=value=>String(value??'').trim().toUpperCase();
const aliases={
 unit_code:['ma can','ma can ho','unit code'],
 building:['toa','thap','toa nha','building','tower'],
 tower:['toa','thap','toa nha','building','tower'],
 floor:['tang','floor'],
 unit_type:['loai hinh sp','loai hinh san pham','loai san pham','loai hinh'],
 gross_area:['dt tim tuong','dt tim tuong m2','dien tich tim tuong','dien tich tim tuong m2'],
 net_area:['dt thong thuy','dt thong thuy m2','dien tich thong thuy','dien tich thong thuy m2'],
 price:['gia niem yet','gia niem yet vnd chua vat kpbt','gia niem yet chua bao gom vat kpbt','gia niem yet chua vat kpbt','gia ban','gia ban vnd','gia niem yet vnd'],
 bedrooms:['so phong ngu'],
 availability:['trang thai'],
};
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
const encode=records=>records.map(row=>row.map(quote).join(',')).join('\r\n')+'\r\n';

export function canonicalSheetLink(input,gid){
 const sel=googleSheetSelection(input);
 if(!sel || (gid===undefined?sel.gid:gid)===null || !/^\d+$/.test(String(gid??sel.gid)))throw Error('invalid_sheet_tab');
 return googleSheetTabUrl(sel.id,String(gid??sel.gid));
}
export async function fetchConfiguredSheet(input,signal,request=fetch){
 const link=canonicalSheetLink(input);
 const sel=googleSheetSelection(link);
 // Restrict network to Google's known export endpoint regardless of pasted URL params.
 const response=await requestGoogleSheetCsv('https://docs.google.com/spreadsheets/d/'+sel.id+'/export?format=csv&gid='+sel.gid,signal,request);
 if(!response.ok || response.headers.get('content-type')?.includes('text/html'))throw Error('sheet_access');
 if(Number(response.headers.get('content-length'))>MAX_CSV_BYTES)throw Error('file_too_large');
 const csv=await response.text();
 if(new TextEncoder().encode(csv).length>MAX_CSV_BYTES)throw Error('file_too_large');
 return csv;
}
function columnIndex(header,field){
 const exact=header.map(key);
 const explicit=key(field.column);
 const direct=exact.map((v,i)=>v===explicit?i:-1).filter(i=>i>=0);
 if(direct.length>1)throw Error('sheet_ambiguous_column');
 if(direct.length)return direct[0];
 const names=new Set([key(field.id),key(field.label),...(aliases[field.id]??[])]);
 const matches=exact.map((v,i)=>names.has(v)?i:-1).filter(i=>i>=0);
 if(matches.length>1)throw Error('sheet_ambiguous_column');
 return matches[0]??-1;
}
function readPrice(value){
 const raw=String(value??'').trim();
 const digits=/^\d+$/.test(raw)?raw:/^\d{1,3}(?:,\d{3})+$/.test(raw)?raw.replaceAll(',',''):/^\d{1,3}(?:\.\d{3})+$/.test(raw)?raw.replaceAll('.',''):'';
 const n=Number(digits);
 if(!digits||!Number.isSafeInteger(n)||n<=0)throw Error('sheet_invalid_price');
 return n;
}
function choiceValue(field,value){
 if(field.type!=='choice'||!value)return value;
 const n=key(value);
 const matching=field.options?.find(o=>key(o.id)===n||key(o.label)===n);
 if(matching)return matching.id;
 const pn=n.match(/^([1-9])\s*(?:pn|phong ngu)$/);
 if(pn)return field.options?.find(o=>key(o.label)===pn[1]+' phong ngu')?.id??value;
 return value;
}
function fromMaster(field,unit){
 switch(field.id){
 case 'unit_code':return unit.unit_code;
 case 'building':case 'tower':return unit.tower;
 case 'floor':return unit.floor;
 case 'unit_type':{const v=choiceValue(field,unit.unit_type);return field.type!=='choice'||field.options?.some(o=>o.id===v||o.label===v)?v:'';}
 case 'gross_area':return unit.gross_area_m2;
 case 'net_area':return unit.net_area_m2;
 case 'bedrooms':return String(unit.unit_type??'').match(/^(\d+)\s*PN$/i)?.[1]??'';
 case 'balcony_direction':return unit.balcony;
 case 'view_name':return unit.view;
 }
 return '';
}
// For master-backed high-rise inventory, Sheets are an offer price overlay only.
// Match exact normalized unit code; never replace the master or unrelated stored offers.
// Non-master configurations use their canonical fields and configured source mapping.
export function prepareConfiguredSheet(workspace,inventoryId,sourceCsv,storedRows=[],master=null){
 const columns=inventoryColumns(workspace,inventoryId);
 const [header,...data]=parseCsv(sourceCsv);
 const codeField=columns.find(f=>f.id==='unit_code'),priceField=columns.find(f=>f.id==='price'&&f.type==='money');
 if(!codeField||!priceField)throw Error('sheet_price_schema_missing');
 const codeIndex=columnIndex(header,codeField),priceIndex=columnIndex(header,priceField);
 if(codeIndex<0||priceIndex<0)throw Error('sheet_required_columns');
 const saved=new Map();
 for(const row of storedRows){
  const id=code(row.values.unit_code);
  if(!id||saved.has(id))throw Error('sheet_duplicate_code');
  saved.set(id,{...row.values});
 }
 const units=master?new Map(master.units.map(u=>[code(u.unit_code),u])):null;
 if(master&&units.size!==master.units.length)throw Error('sheet_duplicate_code');
 const bindings=master?null:columns.map(f=>[f,columnIndex(header,f)]);
 const seen=new Set();
 for(const record of data){
  if(record.length!==header.length)throw Error('column_count_mismatch');
  const id=code(record[codeIndex]);
  if(!id||seen.has(id))throw Error('sheet_duplicate_code');
  const price=readPrice(record[priceIndex]);
  seen.add(id);
  if(units){
   const unit=units.get(id);
   if(!unit)throw Error('sheet_unknown_code');
   const values=saved.get(id)??Object.fromEntries(columns.map(f=>[f.id,fromMaster(f,unit)]));
   saved.set(id,{...values,unit_code:unit.unit_code,price});
  }else{
   const mapped=Object.fromEntries(bindings.filter(([,i])=>i>=0).map(([f,i])=>[f.id,choiceValue(f,record[i])]));
   saved.set(id,{...saved.get(id),...mapped,unit_code:record[codeIndex].trim(),price});
  }
 }
 const csv=encode([columns.map(f=>f.column),...Array.from(saved.values(),row=>columns.map(f=>row[f.id]??''))]);
 const rows=importInventoryCsv(workspace,inventoryId,csv);
 if(rows.length!==saved.size)throw Error('sheet_row_count');
 return {csv,rows,matched:seen.size};
}

