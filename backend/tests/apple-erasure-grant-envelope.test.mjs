import test from 'node:test';
import assert from 'node:assert/strict';
import {sealAppleErasureGrant,openAppleErasureGrant,appleErasureDisposition} from '../supabase/functions/_shared/apple-erasure-grant-envelope.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',r='00000000-0000-4000-8000-000000000003';
const c={accountId:a,requestId:r,subject:'fixture-apple-subject'};
const g={subject:c.subject,token:'synthetic-refresh-token',tokenType:'refresh_token'};
const gen=()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
test('encrypted round trip, no cleartext, unique nonces',async()=>{
 const key=await gen(),e=await sealAppleErasureGrant(c,g,'key-1',key),e2=await sealAppleErasureGrant(c,g,'key-1',key);
 assert.notEqual(e.nonce,e2.nonce);
 assert.ok(!JSON.stringify(e).includes(g.token));assert.ok(!JSON.stringify(e).includes(c.subject));
 assert.deepEqual(await openAppleErasureGrant(c,e,async()=>key),g);
});
test('account, request, subject and key version binding',async()=>{
 const key=await gen(),e=await sealAppleErasureGrant(c,g,'key-1',key);
 for(const wrong of [{...c,accountId:b},{...c,requestId:b},{...c,subject:'different'}])
  await assert.rejects(openAppleErasureGrant(wrong,e,async()=>key),/APPLE_GRANT_ENVELOPE_INVALID/);
 await assert.rejects(openAppleErasureGrant(c,{...e,keyId:'key-2'},async()=>key),/APPLE_GRANT_ENVELOPE_INVALID/);
});
test('tampering, wrong key and missing key fail closed',async()=>{
 const key=await gen(),other=await gen(),e=await sealAppleErasureGrant(c,g,'key-1',key);
 const changed=(e.ciphertext[0]==='A'?'B':'A')+e.ciphertext.slice(1);
 for(const bad of [{...e,ciphertext:changed},{...e,version:2},{...e,nonce:'bad'}])
  await assert.rejects(openAppleErasureGrant(c,bad,async()=>key),/APPLE_GRANT_ENVELOPE_INVALID/);
 await assert.rejects(openAppleErasureGrant(c,e,async()=>other),/APPLE_GRANT_ENVELOPE_INVALID/);
 await assert.rejects(openAppleErasureGrant(c,e,async()=>{throw Error(g.token)}),e=>e.message==='APPLE_GRANT_ENVELOPE_INVALID');
});
test('invalid input or extractable keys rejected',async()=>{
 const key=await gen(),extractable=await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']);
 await assert.rejects(sealAppleErasureGrant(c,g,'key-1',extractable),/APPLE_GRANT_ENVELOPE_INVALID/);
 await assert.rejects(sealAppleErasureGrant(c,{...g,subject:'different'},'key-1',key),/APPLE_GRANT_ENVELOPE_INVALID/);
 await assert.rejects(sealAppleErasureGrant(c,{...g,tokenType:'id_token'},'key-1',key),/APPLE_GRANT_ENVELOPE_INVALID/);
});
test('key resolver supports old key during rotation',async()=>{
 const old=await gen(),current=await gen(),e=await sealAppleErasureGrant(c,g,'old',old);
 assert.deepEqual(await openAppleErasureGrant(c,e,async id=>id==='old'?old:current),g);
});
test('provider acknowledgment must be durable before advancing',()=>{
 assert.deepEqual(appleErasureDisposition({kind:'revocation_acknowledged',serverVerified:true}),{action:'reconcile'});
 assert.equal(appleErasureDisposition({kind:'revocation_acknowledged',serverVerified:true,durableReceipt:true}).providerDisposition,'revoked');
 assert.equal(appleErasureDisposition({kind:'revocation_ambiguous'}).action,'reconcile');
 assert.equal(appleErasureDisposition({kind:'exchange_ambiguous'}).action,'fresh_authorization_or_reconcile');
 assert.equal(appleErasureDisposition({kind:'provider_unavailable'}).action,'retry');
});
test('fallback is explicit, never based only on transient failure',()=>{
 const full={kind:'credentials_unavailable',serverVerified:true,recoveryExhausted:true,permanentUnavailabilityVerified:true,manualFallbackApproved:true,userGuidanceRecorded:true};
 for(const k of Object.keys(full).filter(k=>k!=='kind'))assert.equal(appleErasureDisposition({...full,[k]:false}).action,'review');
 assert.equal(appleErasureDisposition(full).providerDisposition,'unavailable_documented');
 assert.equal(appleErasureDisposition({kind:'not_linked',serverVerified:true}).action,'review');
 assert.equal(appleErasureDisposition({kind:'not_linked',serverVerified:true,identityInventoryComplete:true}).providerDisposition,'not_linked');
});
