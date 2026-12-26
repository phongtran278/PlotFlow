import {CmsError} from './api.js';
import {createPayloadHash} from './create-receipt.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
// Authorization is checked by the caller before looking up a receipt. The
// write and its receipt share one transaction; replay never repeats the write.
export async function withMutationReceipt(c,actor,scope,key,id,version,payload,apply,read){
 if(!key)return apply();
 if(!(await c.query("SELECT to_regclass('cms.mutation_receipts') IS NOT NULL AS ready")).rows[0].ready)fail(503,'mutation_retry_unavailable');
 const hash=await createPayloadHash({id,version,payload});
 await c.query("SELECT set_config('cms.mutation_actor_id',$1,true)",[actor]);
 await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['cms.mutation:'+actor+':'+scope+':'+key]);
 const previous=(await c.query('SELECT payload_hash,result_version FROM cms.mutation_receipts WHERE actor_id=$1 AND scope=$2 AND request_id=$3',[actor,scope,key])).rows[0];
 if(previous){
  if(previous.payload_hash!==hash)fail(409,'idempotency_key_conflict');
  const row=await read();
  if(row.lock_version!==previous.result_version)fail(412,'revision_conflict');
  return row;
 }
 const row=await apply();
 await c.query('INSERT INTO cms.mutation_receipts(actor_id,scope,request_id,payload_hash,result_version) VALUES($1,$2,$3,$4,$5)',[actor,scope,key,hash,row.lock_version]);
 return row;
}
