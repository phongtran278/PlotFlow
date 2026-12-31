import {test} from 'node:test';import assert from 'node:assert/strict';
import {createWithRetryKey,creationErrorMessage} from '../../../app/cms-admin/configuration-create.mjs';
test('lost response survives helper reload and only successful response clears retry key',async()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 const keys=[];let fail=true;
 const api=async(_p,{requestKey})=>{keys.push(requestKey);if(fail)throw Error('lost response');return {id:'team'};};
 await assert.rejects(createWithRetryKey(api,'/team',{name:'A'},storage),/lost response/);
 assert.equal(m.size,1);assert.ok([...m.keys()][0].match(/^plotflow\.cms\.create\.[a-f0-9]{64}$/));
 fail=false;await createWithRetryKey(api,'/team',{name:'A'},storage);assert.equal(keys[0],keys[1]);assert.equal(m.size,0);
 await createWithRetryKey(api,'/team',{name:'A'},storage);assert.notEqual(keys[1],keys[2]);
});
test('invalid acknowledgement retains key; different payload and team use different keys',async()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)},keys=[];
 const api=async(_p,{requestKey})=>{keys.push(requestKey);return {};};
 for(const [path,body] of [['/a',{name:'A'}],['/a',{name:'B'}],['/b',{name:'A'}],['/a',{name:'A'}]])await assert.rejects(createWithRetryKey(api,path,body,storage),/creation_response_unverified/);
 assert.equal(new Set(keys).size,3);assert.equal(keys[0],keys[3]);assert.equal(m.size,3);
});

test('database validation errors explain how to correct the input in both languages',()=>{
 for(const code of ['body_too_large','invalid_text'])for(const lang of ['vi','en'])assert.ok(creationErrorMessage(new Error(code),lang));
});

test('nested blueprint key order survives reload but array order remains significant',async()=>{
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)},keys=[];
 const api=async(_p,{requestKey})=>{keys.push(requestKey);return {};};
 for(const configuration of [{fields:[{id:'a',label:'A'},{id:'b',label:'B'}]},{fields:[{label:'A',id:'a'},{label:'B',id:'b'}]},{fields:[{id:'b',label:'B'},{id:'a',label:'A'}]}]){
  await assert.rejects(createWithRetryKey(api,'/projects',{name:'Tower',configuration},storage),/creation_response_unverified/);
 }
 assert.equal(keys[0],keys[1]);assert.notEqual(keys[1],keys[2]);
});
