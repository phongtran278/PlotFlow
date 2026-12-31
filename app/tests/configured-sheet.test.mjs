import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareConfiguredSheet,canonicalSheetLink,fetchConfiguredSheet} from '../src/project/configured-sheet.mjs';
import {masterRows} from '../src/project/master-data.mjs';
import {draftForUnit,formatPrice} from '../src/project/detail-design.mjs';
import {requestGoogleSheetTabs,requestGoogleSheetCsv} from '../src/core/sales/googleSheetReader.js';

const fields=[
 {id:'unit_code',label:'Mã căn',type:'text',required:true},
 {id:'building',label:'Tòa',type:'location'},
 {id:'floor',label:'Tầng',type:'location'},
 {id:'unit_type',label:'Loại sản phẩm',type:'choice',options:[{id:'2br',label:'2 phòng ngủ'},{id:'3br',label:'3 phòng ngủ'}]},
 {id:'gross_area',label:'Diện tích tim tường',type:'number'},
 {id:'net_area',label:'Diện tích thông thủy',type:'number'},
 {id:'price',label:'Giá bán',type:'money',currency:'VND'},
 {id:'availability',label:'Trạng thái',type:'choice',options:[{id:'available',label:'Còn hàng'}]},
];
const model={id:'test',fields,hierarchy:[{fieldId:'building'},{fieldId:'floor'}],inventories:[{id:'general',source:{kind:'manual',mapping:[]}}]};
const units=Array.from({length:30},(_,i)=>({unit_code:'Q.'+String(i+1).padStart(2,'0')+'.01',tower:'Q',floor:i+1,unit_type:'2PN',gross_area_m2:80,net_area_m2:72,view:'Synthetic'}));
const master={units};
const header='"Mã căn","Tòa","Tầng","Loại hình SP","DT tim tường (m²)","DT thông thủy (m²)","Giá niêm yết (VNĐ)\nChưa VAT & KPBT"\r\n';
const amounts=Array.from({length:27},(_,i)=>3100000000+i*1234567);
const line=(u,p)=>[u.unit_code,'Q',u.floor,'3PN','66','75','"'+p.toLocaleString('en-US')+'"'].join(',')+'\r\n';
const input=header+units.slice(0,27).map((u,i)=>line(u,amounts[i])).join('');
const saved=[{values:{unit_code:units[29].unit_code,building:'Q',floor:30,price:1200000000,availability:'available'}},{values:{unit_code:units[0].unit_code,building:'Q',floor:1,price:1000,availability:'available'}}];

test('27 synthetic prices match exact codes; retain existing offers and physical master',()=>{
 const original=JSON.stringify(master),result=prepareConfiguredSheet(model,'general',input,saved,master);
 assert.equal(result.matched,27);
 assert.equal(result.rows.length,28);
 assert.equal(JSON.stringify(master),original);
 const detail=masterRows(master,result.rows);
 for(let i=0;i<27;i++){
  assert.equal(detail[i].values.price,amounts[i]);
  assert.equal(detail[i].values.gross_area,80);
  assert.equal(detail[i].values.net_area,72);
  assert.equal(detail[i].values.unit_type,'2PN');
  assert.equal(formatPrice(draftForUnit(model,detail[i]).prices[0].amount),amounts[i].toLocaleString('en-US'));
 }
 assert.equal(detail[0].values.availability,'available');
 assert.equal(detail[27].values.price,undefined);
 assert.equal(detail[29].values.price,1200000000);
 assert.equal(detail[29].values.availability,'available');
 assert.equal(detail.length,30);
});
test('unknown and duplicate codes, malformed data, ambiguous prices and blank prices reject before save',()=>{
 for(const [csv,error] of [
  [input+line({unit_code:'X.04.01',floor:4},1000),/sheet_unknown_code/],
  [input+line(units[0],100000),/sheet_duplicate_code/],
  [header+line(units[0],0),/sheet_invalid_price/],
  [header+'Q.01.01,Q,1,2PN,80,72,1.23\r\n',/sheet_invalid_price/],
  ['Mã căn,Giá niêm yết,Giá bán\nQ.01.01,200,300\n',/sheet_ambiguous_column/],
  ['Mã căn,Tòa\nQ.01.01,Q\n',/sheet_required_columns/],
 ])assert.throws(()=>prepareConfiguredSheet(model,'general',csv,saved,master),error);
 assert.equal(saved[1].values.price,1000);
});
test('configured non-master source maps header labels and unit choice with same parser',()=>{
 const result=prepareConfiguredSheet(model,'general','Mã căn,Tòa,Tầng,Loại hình SP,Giá bán\nQ.40.01,Q,40,2PN,1000000000\n');
 assert.equal(result.rows[0].values.price,1000000000);
 assert.equal(result.rows[0].values.unit_type,'2br');
 assert.equal(result.rows[0].values.building,'Q');
});
test('explicit configured mapping is honored',()=>{
 const mapped={...model,inventories:[{id:'general',source:{kind:'sheet',mapping:[{fieldId:'unit_code',column:'Apartment ref'},{fieldId:'price',column:'Amount'}]}}]};
 const result=prepareConfiguredSheet(mapped,'general','Apartment ref,Amount\nQ.01.01,1400000000\n',[],master);
 assert.equal(result.rows[0].values.price,1400000000);
});
test('shared transport uses same exact Google export and tab routes; private HTML/invalid links fail closed',async()=>{
 const seen=[];
 const request=async(url,opts)=>{seen.push([url,opts]);return new Response('unit_code,price\nTEST,1\n',{headers:{'content-type':'text/csv'}})};
 const signal=new AbortController().signal;
 assert.equal(canonicalSheetLink('https://docs.google.com/spreadsheets/d/TEST_ID/edit#gid=12'),'https://docs.google.com/spreadsheets/d/TEST_ID/edit#gid=12');
 assert.match(await fetchConfiguredSheet('https://docs.google.com/spreadsheets/d/TEST_ID/edit?format=csv&gid=12',signal,request),/TEST,1/);
 assert.equal(seen[0][0],'https://docs.google.com/spreadsheets/d/TEST_ID/export?format=csv&gid=12');
 assert.equal(seen[0][1].cache,'no-store');
 assert.equal(seen[0][1].signal,signal);
 await assert.rejects(fetchConfiguredSheet('https://evil.invalid/spreadsheets/d/TEST_ID/edit#gid=12',signal,request),/invalid_sheet_tab/);
 assert.equal(seen.length,1);
 await assert.rejects(fetchConfiguredSheet('https://docs.google.com/spreadsheets/d/TEST_ID/edit#gid=12',signal,async()=>new Response('<html>Sign in</html>',{headers:{'content-type':'text/html'}})),/sheet_access/);
 await requestGoogleSheetCsv('https://docs.google.com/example',signal,request);
 const tabs=await requestGoogleSheetTabs('TEST_ID',signal,async(url,opts)=>{
  assert.equal(url,'/v1/google-sheet-tabs?id=TEST_ID');assert.equal(opts.signal,signal);
  return Response.json({tabs:[{gid:'12',name:'Synthetic tab'}]});
 });
 assert.deepEqual(tabs,[{gid:'12',name:'Synthetic tab'}]);
});

