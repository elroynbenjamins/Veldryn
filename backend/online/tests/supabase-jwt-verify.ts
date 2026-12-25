import assert from 'node:assert/strict';
import {supabaseJwtVerifier} from '../supabase-jwt-verify';
const project='https://project.supabase.test',owner='11111111-1111-4111-8111-111111111111';
const b64=(value:string|Uint8Array)=>Buffer.from(value).toString('base64url');
type Signer={kid:string;pair:CryptoKeyPair;jwk:JsonWebKey};
const signer=async(kid:string):Promise<Signer>=>{
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']) as CryptoKeyPair;
 return {kid,pair,jwk:{...await crypto.subtle.exportKey('jwk',pair.publicKey),kid,alg:'ES256',use:'sig'} as JsonWebKey};
};
async function main(){
 let clock=1_800_000_000_000,published:JsonWebKey[]=[],online=true,reads=0;
 const one=await signer('one'),two=await signer('two');published=[one.jwk];
 const verify=supabaseJwtVerifier(project,{now:()=>clock,fetch:(async(input:unknown)=>{
  assert.equal(String(input),project+'/auth/v1/.well-known/jwks.json','keys come only from the fixed project');reads++;
  if(!online)throw Error('offline');return Response.json({keys:published});
 }) as typeof fetch});
 const claims=(change:Record<string,unknown>={})=>({iss:project+'/auth/v1',aud:'authenticated',role:'authenticated',sub:owner,iat:clock/1000-10,exp:clock/1000+3590,...change});
 const sign=async(by:Signer,payload:object=claims(),header:object={alg:'ES256',typ:'JWT',kid:by.kid})=>{
  const body=b64(JSON.stringify(header))+'.'+b64(JSON.stringify(payload));
  return body+'.'+b64(new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},by.pair.privateKey,new TextEncoder().encode(body))));
 };
 // Refusals that need no key at all.
 for(const change of [{exp:clock/1000},{exp:clock/1000-1},{exp:'later'},{exp:undefined},{iat:clock/1000+61},{iat:undefined},{nbf:clock/1000+61},{iss:'https://other.supabase.test/auth/v1'},{aud:'anon'},{aud:['authenticated','x']},{role:'service_role'},{role:'anon'},{sub:'not-an-id'},{sub:undefined}])
  assert.equal(await verify(await sign(one,claims(change))),'invalid',JSON.stringify(change));
 for(const token of ['','a.b','a.b.c','a.b.c.d','x'.repeat(9000),b64('[]')+'.'+b64('{}')+'.'+b64('x')])assert.equal(await verify(token),'invalid');
 const unsigned=b64(JSON.stringify({alg:'none'}))+'.'+b64(JSON.stringify(claims()))+'.';
 assert.equal(await verify(unsigned),'invalid');assert.equal(await verify(unsigned+'AA'),'invalid','alg none is never accepted');
 assert.equal(await verify(await sign(one,claims(),{alg:'ES256',kid:'one',crit:['b64']})),'invalid');
 assert.equal(await verify(await sign(one,claims(),{alg:'ES256'})),'invalid','a key ID is required');
 assert.equal(await verify(await sign(one,claims(),{alg:'HS256',kid:'one'})),'unknown','another algorithm is left to Auth, never accepted here');
 assert.equal(reads,0,'refused tokens never cause a key download');
 // Accepted, with one shared key download.
 const good=await sign(one);
 assert.deepEqual(await Promise.all([verify(good),verify(good),verify(good)]),Array(3).fill({accountId:owner}));
 assert.equal(reads,1);
 // Changed content, a foreign signature under a known key ID, and a damaged signature.
 const [head,,signature]=good.split('.');
 assert.equal(await verify(head+'.'+b64(JSON.stringify(claims({sub:'22222222-2222-4222-8222-222222222222'})))+'.'+signature),'invalid');
 assert.equal(await verify(await sign(two,claims(),{alg:'ES256',kid:'one'})),'invalid');
 assert.equal(await verify(good.slice(0,-8)),'invalid','a signature is exactly 64 bytes');
 assert.equal(reads,1);
 // Rotation: the new key is unknown at first, asked for at most every 30 seconds, then accepted.
 const rotated=await sign(two);
 assert.equal(await verify(rotated),'unknown');assert.equal(reads,1,'an unknown key ID cannot flood the key endpoint');
 clock+=30_000;assert.equal(await verify(rotated),'unknown');assert.equal(reads,2);
 published=[one.jwk,two.jwk,{kty:'RSA',kid:'rsa'} as JsonWebKey];
 clock+=30_000;assert.deepEqual(await verify(rotated),{accountId:owner});assert.equal(reads,3);
 assert.deepEqual(await verify(await sign(one)),{accountId:owner});
 // A withdrawn key stops working within ten minutes.
 published=[two.jwk];clock+=600_000;
 assert.equal(await verify(await sign(one)),'unknown');assert.deepEqual(await verify(await sign(two)),{accountId:owner});assert.equal(reads,4);
 // Key endpoint down: never a local yes from old keys, and no retry storm.
 online=false;clock+=600_000;const during=await sign(two);
 assert.equal(await verify(during),'unknown');assert.equal(await verify(during),'unknown');assert.equal(reads,5);
 online=true;clock+=30_000;assert.deepEqual(await verify(during),{accountId:owner},'recovers by itself');
 console.log('PASS local token check: claims, algorithms, tampering, key rotation and key endpoint outage');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
