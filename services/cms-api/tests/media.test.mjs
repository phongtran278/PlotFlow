import {readFile} from 'node:fs/promises';
import {createWebPDecoder} from '../src/webp-decode.js';
const wasm=await WebAssembly.compile(await readFile(new URL('../node_modules/@jsquash/webp/codec/dec/webp_dec.wasm',import.meta.url)));
const decodeMedia=createWebPDecoder(wasm);
import {test} from 'node:test';import assert from 'node:assert/strict';
import {createCms,CmsError,STAGING_ORIGIN as base,validateDraft} from '../src/api.js';import {inspectWebP,MAX_MEDIA,mediaMetadata} from '../src/media.js';
import {previewResponse,blogResponse} from '../src/blog.js';
const bytes=Uint8Array.from(Buffer.from('UklGRjQAAABXRUJQVlA4ICgAAABwAQCdASoQAAgAAQAcJaACdAFAAAD+82js3/9NI//ppH/9NI+HMAAA','base64'));
const id='00000000-0000-0000-0000-000000000001';
const META=encodeURIComponent(JSON.stringify({name:'Test',alt:'Ảnh mẫu',collection:'Journal'}));
const env={CMS_ENV:'staging',CMS_ENABLED:'1',CMS_MEDIA_ENABLED:'1',ACCESS_TEAM_DOMAIN:'https://fixture.cloudflareaccess.com'};
test('static WebP framing, dimensions, metadata rejection, and size bound',()=>{
 assert.deepEqual(inspectWebP(bytes),{width:16,height:8});
 assert.throws(()=>inspectWebP(new TextEncoder().encode('<svg/>')),{code:'invalid_webp'});
 const bad=bytes.slice();bad.set(new TextEncoder().encode('EXIF'),12);assert.throws(()=>inspectWebP(bad),{code:'invalid_webp'});
 const badsize=bytes.slice();badsize[4]=0;assert.throws(()=>inspectWebP(badsize),{code:'invalid_webp'});
 assert.throws(()=>inspectWebP(new Uint8Array(MAX_MEDIA+1)),{code:'invalid_webp'});
});
test('real decoder accepts lossy, lossless and alpha pixels, rejects header-only files',async()=>{
 for(const [sample,dimensions] of [[bytes,{width:16,height:8}],[
  Buffer.from('UklGRh4AAABXRUJQVlA4TBEAAAAvBIABEAdQo8pUq4KBiOh/AAA=','base64'),{width:5,height:7}],[
  Buffer.from('UklGRlQAAABXRUJQVlA4WAoAAAAQAAAABAAABgAAQUxQSAoAAAABB1DBiAhERP8DVlA4ICQAAABQAQCdASoFAAcAAUAmJQBOgCgAAP72E18jsIbsOXXFzZDeAAA=','base64'),{width:5,height:7}]]){
  assert.deepEqual(inspectWebP(sample),dimensions);assert.deepEqual(await decodeMedia(sample),dimensions);
 }
 const fake=headerOnly();assert.deepEqual(inspectWebP(fake),{width:16,height:8});assert.equal(await decodeMedia(fake),null);
});
function headerOnly(){const b=bytes.slice(0,30),v=new DataView(b.buffer,b.byteOffset,b.byteLength);v.setUint32(4,22,true);v.setUint32(16,10,true);return b;}
test('corrupt image and decoder failure never write objects or rows',async()=>{
 let writes=0;
 const repo={permissions:async()=>['owner'],hasOwner:async()=>true,mediaCheckQuota:async()=>{},mediaCreate:async()=>{writes++;}};
 const bucket={put:async()=>{writes++;}};
 const upload=(decoder,body)=>createCms({decodeMedia:decoder,authenticate:async()=>({id:'owner',email:'fixture@invalid.example'}),repositoryFactory:async()=>repo}).fetch(new Request(base+'/v1/cms/admin/media',{method:'POST',headers:{origin:base,'content-type':'image/webp','x-cms-media':META},body}),{...env,CMS_MEDIA_TEST_STORE:bucket});
 for(const [decoder,body,status,error] of [[decodeMedia,headerOnly(),422,'invalid_webp'],[async()=>({width:1,height:1}),bytes,422,'invalid_webp'],[undefined,bytes,503,'media_decoder_unavailable'],[async()=>{throw Error('private decoder detail');},bytes,503,'media_decoder_unavailable']]){
  const r=await upload(decoder,body);assert.equal(r.status,status);assert.deepEqual(await r.json(),{error});assert.equal(writes,0);
 }
});
test('role checks, disabled flag, bounded upload, private and published-only image retrieval, checksum',async()=>{
 const rows=new Map(),objects=new Map();let published=false,failInsert=false;
 const repo={permissions:async a=>a.subject==='owner'?['owner']:a.subject==='publisher'?['publisher']:[],hasOwner:async()=>true,mediaList:async()=>[...rows.values()],mediaCheckQuota:async()=>{},mediaUpload:async(_,a,ensure)=>{const existing=rows.get(a.id);if(existing){await ensure(existing);return {row:existing,reused:true};}if(failInsert)throw new CmsError(409,'media_quota_reached');await ensure(null);rows.set(a.id,a);return {row:a,reused:false};},mediaGet:async(i,pub)=>pub&&!published?null:rows.get(i)};
 const bucket={put:async(k,v,o)=>{objects.set(k,{body:v,size:v.length,checksums:{sha256:Uint8Array.from(Buffer.from(o.sha256,'hex')).buffer}});return {};},get:async k=>objects.get(k),delete:async k=>objects.delete(k)};
 const cms=createCms({decodeMedia,authenticate:async r=>r.headers.has('x-fixture')?{id:r.headers.get('x-fixture'),email:'test@invalid.example'}:null,repositoryFactory:async()=>repo});
 const request=(path,role,method='GET',body,extra={},e=env)=>cms.fetch(new Request(base+path,{method,headers:{...(role?{'x-fixture':role}:{}),origin:base,...extra},...(body?{body}:{})}),{...e,CMS_MEDIA_TEST_STORE:bucket});
 const root='/v1/cms/admin/media',headers={'content-type':'image/webp','x-cms-media':META};
 assert.equal((await request(root,null)).status,401);assert.equal((await request(root,'other')).status,403);assert.equal((await request(root,'publisher','POST',bytes,headers)).status,403);
 assert.equal((await request(root,'owner','GET',null,{}, {...env,CMS_MEDIA_ENABLED:'0'})).status,404);
 assert.equal((await request(root,'owner','POST',bytes,{'content-type':'image/png','x-cms-media':META})).status,415);
 assert.equal((await request(root,'owner','POST',bytes,{...headers,'content-length':String(MAX_MEDIA+1)})).status,413);
 assert.equal((await request(root,'owner','POST',bytes,{...headers,origin:'https://evil.example'})).status,403);
 let r=await request(root,'owner','POST',bytes,headers);assert.equal(r.status,201);const a=await r.json();assert.equal(a.width,16);assert.equal(a.sha256.length,64);
 assert.equal((await request(root+'/'+a.id,null)).status,401);assert.equal((await request(root+'/'+a.id,'owner')).headers.get('content-type'),'image/webp');
 const publicPath='/v1/cms/public/media/'+a.id;assert.equal((await request(publicPath,null)).status,404);published=true;r=await request(publicPath,null);assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),bytes);assert.equal(r.headers.get('cache-control'),'private, no-store');published=false;assert.equal((await request(publicPath,null)).status,404);
 r=await request(root,'owner','POST',bytes,headers);assert.equal(r.status,200);assert.equal((await r.json()).id,a.id);assert.equal(rows.size,1);assert.equal(objects.size,1);
 failInsert=true;assert.equal((await request(root,'owner','POST',bytes,{...headers,'x-cms-media':encodeURIComponent(JSON.stringify({name:'Different',alt:'Alt',collection:'Journal'}))})).status,409);assert.equal(objects.size,1);
 assert.equal((await request(root+'/'+a.id,'owner','DELETE')).status,405);
});
test('image refs are typed and escaped, private preview never points to public images',async()=>{
 const image={type:'image',text:id+'|<unsafe alt>'},cover={...image,type:'cover'},entry={title:'Article',slug:'article',locale:'vi',body:[cover,image]};
 assert.equal(validateDraft(entry).body.length,2);assert.throws(()=>validateDraft({...entry,body:[image,cover]}),{code:'cover_position'});
 assert.throws(()=>validateDraft({...entry,body:[{type:'image',text:'https://evil.example/x'}]}),{code:'invalid_image_reference'});
 const priv=await previewResponse(entry,'GET').text();assert.match(priv,/\/v1\/cms\/admin\/media\//);assert.doesNotMatch(priv,/\/v1\/cms\/public\/media\//);assert.match(priv,/&lt;unsafe alt&gt;/);
 const r=await blogResponse(new Request(base+'/blog/article'),{publicGet:async()=>entry});const html=await r.text();assert.match(html,/\/v1\/cms\/public\/media\//);assert.match(html,/article-cover/);assert.match(r.headers.get('content-security-policy'),/img-src 'self'/); // CSP also checked below
});

import {canonicalCanvasWebP} from '../../../app/cms-admin/canvas-webp.mjs';
test('canvas transport removes known metadata and normalizes padding without weakening server validation',()=>{
 const chunk=(tag,data)=>{const b=Buffer.alloc(8+data.length+(data.length%2));b.write(tag,0);b.writeUInt32LE(data.length,4);Buffer.from(data).copy(b,8);return b;};
 const riff=(...parts)=>{const b=Buffer.concat([Buffer.from('RIFF0000WEBP'),...parts]);b.writeUInt32LE(b.length-8,4);return new Uint8Array(b);};
 const x=chunk('VP8X',Uint8Array.of(0x2c,0,0,0,15,0,0,7,0,0)),image=bytes.slice(12);
 const withMetadata=riff(x,chunk('ICCP',Uint8Array.of(1,2,3)),image,chunk('EXIF',Uint8Array.of(1)),chunk('XMP ',Uint8Array.of(2)));
 assert.throws(()=>inspectWebP(withMetadata),{code:'invalid_webp'});
 const normalized=canonicalCanvasWebP(withMetadata);
 assert.deepEqual(inspectWebP(normalized),{width:16,height:8});
 assert.deepEqual(normalized.slice(30),image);
 assert.deepEqual(canonicalCanvasWebP(bytes),bytes);
 assert.throws(()=>canonicalCanvasWebP(riff(chunk('VP8X',Uint8Array.of(2,0,0,0,15,0,0,7,0,0)),image)));
 assert.throws(()=>canonicalCanvasWebP(riff(image,chunk('JUNK',Uint8Array.of(1)))));
 const odd=chunk('VP8 ',image.slice(8,8+39));odd[odd.length-1]=255;
 assert.equal(canonicalCanvasWebP(riff(odd)).at(-1),0);
 assert.throws(()=>canonicalCanvasWebP(bytes.slice(0,-1)));
});

test('upload exposes only bounded error categories to authenticated owner',async()=>{
 const repo={permissions:async()=>['owner'],hasOwner:async()=>true,mediaCheckQuota:async()=>{},mediaUpload:async(_,a,ensure)=>{await ensure(null);throw Error('private driver detail')}};
 const bucket={put:async()=>{throw Error('private upstream detail')}};
 const cms=createCms({decodeMedia,authenticate:async()=>({id:'owner',email:'fixture@invalid.example'}),repositoryFactory:async()=>repo});
 const upload=()=>cms.fetch(new Request(base+'/v1/cms/admin/media',{method:'POST',headers:{origin:base,'content-type':'image/webp','x-cms-media':META},body:bytes}),{...env,CMS_MEDIA_TEST_STORE:bucket});
 let r=await upload();assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'media_storage_write_unavailable'});
 bucket.put=async()=>({});r=await upload();assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'media_database_unavailable'});
 repo.mediaUpload=async()=>{throw Error('private database detail')};r=await upload();assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'media_database_unavailable'});
});

test('upload recovers a private object after an unknown DB outcome without writing a duplicate',async()=>{
 const objects=new Map();let row,failCommit=true,writes=0;
 const repo={permissions:async()=>['owner'],mediaUpload:async(_,a,ensure)=>{
  if(row){await ensure(row);return {row,reused:true};}
  await ensure(null);
  if(failCommit){failCommit=false;throw Error('connection lost');}
  row=a;return {row,reused:false};
 }};
 const store={put:async(k,v,o)=>{if(objects.has(k))return null;writes++;objects.set(k,{body:v,size:v.length,checksums:{sha256:Uint8Array.from(Buffer.from(o.sha256,'hex')).buffer}});return {};},get:async k=>objects.get(k),delete:async()=>{throw Error('must not delete');}};
 const cms=createCms({decodeMedia,authenticate:async()=>({id:'owner',email:'fixture@invalid.example'}),repositoryFactory:async()=>repo});
 const upload=()=>cms.fetch(new Request(base+'/v1/cms/admin/media',{method:'POST',headers:{origin:base,'content-type':'image/webp','x-cms-media':META},body:bytes}),{...env,CMS_MEDIA_TEST_STORE:store});
 assert.equal((await upload()).status,503);assert.equal(objects.size,1);
 const retry=await upload();assert.equal(retry.status,201);assert.equal((await retry.json()).id,row.id);
 const replay=await upload();assert.equal(replay.status,200);assert.equal((await replay.json()).id,row.id);
 assert.equal(writes,1);assert.equal(objects.size,1);
 // A corrupt/missing committed blob is never served or silently overwritten.
 objects.clear();const missing=await upload();assert.equal(missing.status,503);assert.equal(writes,1);
});

test('image metadata rejects unpaired Unicode before object storage, accepts valid emoji',()=>{
 const raw=name=>encodeURIComponent(JSON.stringify({name,alt:'Fixture',collection:'Journal'}));
 for(const invalid of ['bad\ud800','bad\udc00','bad\u0000'])assert.throws(()=>mediaMetadata(raw(invalid)),{code:'invalid_media_metadata'});
 assert.equal(mediaMetadata(raw('Ảnh 😀')).name,'Ảnh 😀');
});
