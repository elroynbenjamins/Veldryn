import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleProviderAdapter,createAppleSandboxProvider} from './provider-api.mjs';
import {APPLE_BUNDLE_ID} from '../supabase/functions/_shared/apple-commerce-policy.mjs';
const now=1800000000000;
const owner={accountId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',expectedAppAccountToken:'00000000-0000-4000-8000-000000000003',live:true,writeFenced:false};
const tx={store:'apple',environment:'Sandbox',productId:'Supporter',canonicalId:'supporter_monthly',transactionId:'101',originalTransactionId:'100',appAccountToken:owner.expectedAppAccountToken,purchaseDate:now-1000,signedDate:now,expiresDate:now+1000,revocationDate:null};
const renewal={environment:'Sandbox',originalTransactionId:'100',productId:'Supporter',autoRenewProductId:'Supporter',autoRenewStatus:1,signedDate:now};
const entry={originalTransactionId:'100',status:1,signedTransactionInfo:'a.b.c',signedRenewalInfo:'d.e.f'};
function setup(){
 const calls=[];
 const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',supporterConfirmed:true};
 const response={environment:'Sandbox',bundleId:APPLE_BUNDLE_ID,data:[{lastTransactions:[entry]}]};
 const d={config,now:()=>now,client:{getTransactionInfo:async id=>{calls.push(['tx',id]);return {signedTransactionInfo:'a.b.c'}},getAllSubscriptionStatuses:async id=>{calls.push(['statuses',id]);return response}},verifier:{transaction:async(s,o)=>{calls.push(['verify',s,o.accountId]);return tx},renewal:async s=>{calls.push(['renewal',s]);return renewal}},allocateSequence:async b=>{calls.push(['allocate',b]);return 7}};
 return {d,calls,response};
}
test('real SDK factory fails closed on disabled or missing secret configuration',()=>{
 const {d}=setup();assert.throws(()=>createAppleSandboxProvider({...d.config,enabled:false},d),/disabled/);
 assert.throws(()=>createAppleSandboxProvider(d.config,d),/apple_provider_configuration/);
});
test('transaction lookup uses only exact numeric transaction ID and returns JWS',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 await assert.rejects(p.getTransactionInfo('bad'),/invalid_transaction_id/);
 assert.equal(await p.getTransactionInfo('101'),'a.b.c');assert.deepEqual(calls,[['tx','101']]);
});
test('durable sequence before provider status, independently verify both nested JWS',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 const evidence=await p.getVerifiedSubscriptionEvidence(tx,owner);
 assert.equal(evidence.requestSequence,7);assert.equal(evidence.status,1);assert.equal(evidence.observedAt,now);
 assert.deepEqual(calls.map(x=>x[0]),['allocate','statuses','verify','renewal']);
 assert.equal(calls[0][1].sessionId,owner.sessionId);
});
test('missing, duplicate, wrong-environment or malformed status fails closed',async()=>{
 const {d,response}=setup();const p=createAppleProviderAdapter(d);
 for(const patch of [{environment:'Production'},{bundleId:'wrong'},{data:[]},{data:[{lastTransactions:[entry,entry]}]},{data:[{lastTransactions:[{...entry,status:99}]}]}]){
  d.client.getAllSubscriptionStatuses=async()=>({...response,...patch});
  await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/provider_response_binding|subscription_chain_ambiguous|subscription_evidence_missing/);
 }
});
test('wrong signed ownership, renewal SKU and provider error never grant',async()=>{
 const {d}=setup();const p=createAppleProviderAdapter(d);
 d.verifier.transaction=async()=>({...tx,appAccountToken:owner.accountId});
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/transaction_binding/);
 d.verifier.transaction=async()=>tx;d.verifier.renewal=async()=>({...renewal,productId:'supporter'});
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),/renewal_binding/);
 d.client.getAllSubscriptionStatuses=async()=>{throw Error('SECRET_PROVIDER_DETAIL')};
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,owner),{message:'apple_provider_unavailable'});
});
test('no provider request before successful sequence or for fenced owner',async()=>{
 const {d,calls}=setup(),p=createAppleProviderAdapter(d);
 await assert.rejects(p.getVerifiedSubscriptionEvidence(tx,{...owner,writeFenced:true}),/subscription_binding/);
 d.allocateSequence=async()=>0;
 const unavailable=createAppleProviderAdapter(d);
 await assert.rejects(unavailable.getVerifiedSubscriptionEvidence(tx,owner),/sequence_unavailable/);
 assert.equal(calls.length,0);
});

test('notification API reads current Sandbox subscription chains without requiring a live device session',async()=>{
 const {d,calls,response}=setup();const provider=createAppleProviderAdapter(d);
 await assert.rejects(provider.getAllSubscriptionStatuses('bad'),/invalid_transaction_id/);
 const status=await provider.getAllSubscriptionStatuses('100');
 assert.equal(status,response);assert.deepEqual(calls,[['statuses','100']]);
 assert.equal(status.environment,'Sandbox');assert.equal(status.bundleId,APPLE_BUNDLE_ID);
});
test('notification status response rejects forged environment, bundle or unbounded groups',async()=>{
 for(const patch of [
  {environment:'Production'}, {bundleId:'invalid'}, {data:null},
  {data:[{lastTransactions:null}]},
  {data:Array.from({length:101},()=>({lastTransactions:[]}))}
 ]){
  const {d,response}=setup();
  d.client.getAllSubscriptionStatuses=async()=>({...response,...patch});
  await assert.rejects(createAppleProviderAdapter(d).getAllSubscriptionStatuses('100'),
   /provider_response_binding|provider_response_invalid/);
 }
});
