import webpDecoder from '@jsquash/webp/codec/dec/webp_dec.js';
import {initEmscriptenModule} from '@jsquash/webp/utils.js';

// The Worker imports a precompiled WASM module. Initialize lazily so read-only
// routes remain independent of the decoder. Do not retain decoded pixel buffers.
export function createWebPDecoder(wasm){
 let ready;
 return async function decodeWebP(bytes){
  ready??=initEmscriptenModule(webpDecoder,wasm).catch(error=>{ready=undefined;throw error;});
  const decoder=await ready;
  try{
   const image=decoder.decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
   if(!image||image.data?.byteLength!==image.width*image.height*4)return null;
   return {width:image.width,height:image.height};
  }catch{return null;}
 };
}
