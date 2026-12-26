import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
export function createRequestKey(request){
 const key=request.headers.get('idempotency-key');
 if(key===null)return undefined;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key))fail(422,'invalid_idempotency_key');
 return key;
}
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
export async function createPayloadHash(payload){
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(payload)))));
 return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}
// Called only inside the same transaction as the authorized create. A
// transaction-scoped lock serializes a retry even before a receipt exists.
export async function withCreateReceipt(c,actor,type,key,payload,create,read){
 if(!key)return create();
 if(!['entry','project','landing'].includes(type))throw Error('invalid_receipt_type');
 const ready=(await c.query("SELECT to_regclass('cms.create_receipts') IS NOT NULL AS ready")).rows[0].ready;
 if(!ready)fail(503,'creation_retry_unavailable');
 const hash=await createPayloadHash(payload);
 await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['cms.create:'+actor+':'+type+':'+key]);
 const previous=(await c.query('SELECT payload_hash,COALESCE(entry_id,project_id,landing_id) AS record_id FROM cms.create_receipts WHERE actor_id=$1 AND record_type=$2 AND request_id=$3',[actor,type,key])).rows[0];
 if(previous){
  if(previous.payload_hash!==hash)fail(409,'idempotency_key_conflict');
  return read(previous.record_id);
 }
 const row=await create();
 await c.query('INSERT INTO cms.create_receipts(actor_id,record_type,request_id,payload_hash,entry_id,project_id,landing_id) VALUES($1,$2,$3,$4,$5,$6,$7)',[actor,type,key,hash,type==='entry'?row.id:null,type==='project'?row.id:null,type==='landing'?row.id:null]);
 return row;
}
