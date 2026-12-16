import {test} from 'node:test';import assert from 'node:assert/strict';
import {verifyAccessJwt} from '../../state-api/src/auth.js';
import {createCms,STAGING_ORIGIN} from '../src/api.js';
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
test('CMS consumes a verified Access identity, never browser role claims',async()=>{
 const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);const jwk=await crypto.subtle.exportKey('jwk',keys.publicKey);jwk.kid='fixture';jwk.alg='RS256';
 const issuer='https://fixture.cloudflareaccess.com',aud='staging-cms-fixture';
 const claims={iss:issuer,aud:[aud],exp:Math.floor(Date.now()/1000)+90,sub:'verified-subject',email:'tester@example.invalid',role:'owner'};
 async function token(c){const signed=b64({alg:'RS256',kid:'fixture'})+'.'+b64(c);return signed+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(signed))).toString('base64url');}
 const env={ACCESS_TEAM_DOMAIN:issuer,ACCESS_AUD:aud,CMS_ENV:'staging',CMS_ENABLED:'1'};
 const request=jwt=>new Request(STAGING_ORIGIN+'/v1/cms/admin/me',{headers:{'Cf-Access-Jwt-Assertion':jwt}});
 const authenticate=(r,e)=>verifyAccessJwt(r,e,async()=>Response.json({keys:[jwk]}));const api=createCms({authenticate,repositoryFactory:async()=>({permissions:async actor=>{assert.equal(actor.subject,'verified-subject');return [];},hasOwner:async()=>true})});
 const jwt=await token(claims);assert.equal((await authenticate(request(jwt),env)).id,'verified-subject');assert.equal((await api.fetch(request(jwt),env)).status,403);
 for(const invalid of [{...claims,aud:['production']},{...claims,iss:'https://other.cloudflareaccess.com'},{...claims,exp:1}])assert.equal((await api.fetch(request(await token(invalid)),env)).status,401);
});
