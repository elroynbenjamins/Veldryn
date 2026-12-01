import { Buffer } from 'node:buffer';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import assert from 'node:assert/strict';
import { createAppleSandboxVerifier } from '../supabase/functions/_shared/apple-commerce-verifier.ts';
const root=Deno.readFileSync(Deno.env.get('VELDRYN_APPLE_ROOT_G3')??'');
const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',appleRootG3:root};
const owner={expectedAppAccountToken:'11111111-2222-4333-8444-555555555555'};
const b64=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');

Deno.test('actual Apple G3 root is pinned and real SDK constructs Sandbox verifier',()=>{
 assert.equal(createHash('sha256').update(root).digest('hex'),'63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179');
 assert.equal(typeof createAppleSandboxVerifier(config).transaction,'function');
});
Deno.test('reject wrong environment, disable flag and tampered roots',()=>{
 for(const bad of [{...config,enabled:false},{...config,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'}]){
  assert.throws(()=>createAppleSandboxVerifier(bad),{code:'disabled'});
 }
 const mutated=root.slice();mutated[mutated.length-1]^=1;
 for(const appleRootG3 of [new Uint8Array(),mutated,new Uint8Array(500)]){
  assert.throws(()=>createAppleSandboxVerifier({...config,appleRootG3}),{code:'trust_configuration'});
 }
});
Deno.test('real verifier refuses fabricated and malformed transaction or notification JWS',async()=>{
 const api=createAppleSandboxVerifier(config);
 const key=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const claims={bundleId:'com.elroybenjamins.veldryn',environment:'Sandbox',productId:'vip',type:'Non-Consumable',quantity:1,appAccountToken:owner.expectedAppAccountToken,transactionId:'100000000000001',originalTransactionId:'100000000000001',inAppOwnershipType:'PURCHASED',purchaseDate:Date.now(),signedDate:Date.now()};
 const unsigned=b64({alg:'ES256',x5c:[Buffer.from(root).toString('base64'),Buffer.from(root).toString('base64'),Buffer.from(root).toString('base64')]})+'.'+b64(claims);
 const forged=unsigned+'.'+sign('sha256',Buffer.from(unsigned),{key:key.privateKey,dsaEncoding:'ieee-p1363'}).toString('base64url');
 for(const bad of [null,{},'abc','x'.repeat(65537),b64({alg:'none'})+'.'+b64(claims)+'.AA',forged]){
  await assert.rejects(api.transaction(bad,owner),{code:'invalid_signed_data'});
  await assert.rejects(api.notification(bad),{code:'invalid_signed_data'});
 }
});
