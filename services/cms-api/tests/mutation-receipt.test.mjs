import {test} from 'node:test';
import assert from 'node:assert/strict';
import {withMutationReceipt} from '../src/mutation-receipt.js';
import {mutationWithRetryKey} from '../../../app/cms-admin/configuration-create.mjs';
test('mutation receipt retries once, rejects changed payload and never overwrites a later version',async()=>{
 let prior,version=1,writes=0,ready=true;
 const c={query:async sql=>({rows:sql.includes('to_regclass')?[{ready}]:sql.startsWith('SELECT payload')?(prior?[prior]:[]):[]})};
 const query=c.query;c.query=async(sql,args)=>{if(sql.startsWith('INSERT INTO'))prior={payload_hash:args[3],result_version:args[4]};return query(sql);};
 const call=payload=>withMutationReceipt(c,'actor','entry.edit','key','id',1,payload,async()=>{writes++;return {lock_version:++version};},async()=>({lock_version:version}));
 ready=false;await assert.rejects(call({title:'edit'}),{code:'mutation_retry_unavailable'});ready=true;
 assert.equal((await call({title:'edit'})).lock_version,2);
 assert.equal((await call({title:'edit'})).lock_version,2);assert.equal(writes,1);
 await assert.rejects(call({title:'other'}),{code:'idempotency_key_conflict'});
 version++;await assert.rejects(call({title:'edit'}),{code:'revision_conflict'});assert.equal(writes,1);
});
test('browser retains update key on lost acknowledgement and verifies response version',async()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 const keys=[];let count=0;
 const api=async(_,o)=>{keys.push(o.requestKey);if(++count===1)throw new TypeError('offline');return {id:'record',lock_version:count===2?5:4};};
 const call=()=>mutationWithRetryKey(api,'/entries/record',{method:'PATCH',version:3,body:{title:'same'}},storage);
 await assert.rejects(call(),{message:'mutation_unconfirmed'});await assert.rejects(call(),{message:'mutation_unconfirmed'});
 assert.equal((await call()).lock_version,4);assert.equal(new Set(keys).size,1);assert.equal(map.size,0);
});
