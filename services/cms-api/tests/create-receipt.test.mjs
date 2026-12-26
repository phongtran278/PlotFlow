import {test} from 'node:test';import assert from 'node:assert/strict';
import {createCms,STAGING_ORIGIN as base} from '../src/api.js';
import {createPayloadHash,withCreateReceipt} from '../src/create-receipt.js';
const key='12345678-1234-4234-8234-123456789abc',id='00000000-0000-4000-8000-000000000012',actor='actor';
const entry={title:'Fixture',slug:'fixture',locale:'vi',body:[{type:'paragraph',text:'Test'}]};
const project={slug:'fixture',code:'FIX',name:'Fixture',developer:'',location:'',description:'',brand_color:'#57735D'};
const landing={projectId:id,locale:'vi',title:'Fixture',description:'',sections:[{id,type:'hero',heading:'Fixture',text:'',images:[]}]};
test('all three create routes validate and pass a retry key; old clients remain compatible',async()=>{
 const calls=[];let rights=['owner'];
 const save=type=>async(_actor,payload,requestKey)=>{calls.push([type,payload,requestKey]);return {id,lock_version:1};};
 const api=createCms({authenticate:async()=>({id:'fixture',email:'a@example.invalid'}),repositoryFactory:async()=>({permissions:async()=>rights,hasOwner:async()=>true,projectsReady:async()=>true,landingsReady:async()=>true,create:save('entry'),projectCreate:save('project'),landingCreate:save('landing')})});
 const send=(path,body,k)=>api.fetch(new Request(base+'/v1/cms/admin/'+path,{method:'POST',headers:{origin:base,'content-type':'application/json',...(k===undefined?{}:{'idempotency-key':k})},body:JSON.stringify(body)}),{CMS_ENV:'staging',CMS_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.invalid'});
 for(const [path,payload] of [['entries',entry],['projects',project],['pages',landing]]){
  assert.equal((await send(path,payload,'bad')).status,422);
  assert.equal((await send(path,payload,key)).status,201);
  assert.equal((await send(path,payload,undefined)).status,201);
 }
 assert.deepEqual(calls.map(x=>x[2]),[key,undefined,key,undefined,key,undefined]);rights=['publisher'];assert.equal((await send('entries',entry,key)).status,403);
});
test('hash is insensitive to object order but sensitive to content and ordered arrays',async()=>{
 assert.equal(await createPayloadHash({b:[{x:1,y:2}],a:'a'}),await createPayloadHash({a:'a',b:[{y:2,x:1}]}));
 assert.notEqual(await createPayloadHash({a:[1,2]}),await createPayloadHash({a:[2,1]}));
});
test('keyed create fails closed without migration, replays only matching payload, never writes again',async()=>{
 let ready=false,receipt=null,creates=0;const c={query:async(sql,args)=>{
  if(sql.includes('to_regclass'))return {rows:[{ready}]};
  if(sql.startsWith('SELECT pg_advisory'))return{rows:[]};
  if(sql.startsWith('SELECT payload_hash'))return{rows:receipt?[receipt]:[]};
  if(sql.startsWith('INSERT INTO cms.create_receipts')){receipt={payload_hash:args[3],record_id:args[4]};return{rows:[]};}
  throw Error(sql);
 }};
 const create=async()=>{creates++;return {id};},read=async recordId=>({id:recordId,lock_version:2});
 await assert.rejects(withCreateReceipt(c,actor,'entry',key,entry,create,read),{code:'creation_retry_unavailable'});assert.equal(creates,0);
 ready=true;assert.deepEqual(await withCreateReceipt(c,actor,'entry',key,entry,create,read),{id});assert.equal(creates,1);
 assert.deepEqual(await withCreateReceipt(c,actor,'entry',key,entry,create,read),{id,lock_version:2});assert.equal(creates,1);
 await assert.rejects(withCreateReceipt(c,actor,'entry',key,{...entry,title:'changed'},create,read),{code:'idempotency_key_conflict'});assert.equal(creates,1);
});
