import test from 'node:test';
import assert from 'node:assert/strict';
import {settleApplePurchase,restoreApplePurchases} from './purchase-settlement.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',s='00000000-0000-4000-8000-000000000003';
const owner={accountId:a,sessionId:s,expectedAppAccountToken:b,live:true,writeFenced:false};
const now=1800000000000;
const fact={store:'apple',environment:'Sandbox',productId:'vip',canonicalId:'vip',appAccountToken:b,transactionId:'1234',originalTransactionId:'1234',purchaseDate:now-1000,signedDate:now-500,expiresDate:null,revocationDate:null};
const jws='a.b.c',fresh='d.e.f';
function setup(){
 const calls=[];
 const d={config:{enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co'},now:()=>now,
 sessions:{resolve:async()=>({...owner})},
 verifier:{transaction:async(j)=>{calls.push(j);return {...fact,signedDate:j===fresh?now:fact.signedDate}}},
 provider:{getTransactionInfo:async id=>{assert.equal(id,fact.transactionId);return fresh}},
 ledger:{commitVerifiedSettlement:async input=>{calls.push('commit');assert.equal(input.transaction.signedDate,now);return {durablyCommitted:true,accountId:a,transactionId:'1234',productId:'vip',disposition:'delivered'}}}};
 return {d,calls};
}
test('verify submitted and provider evidence before durable delivery',async()=>{
 const {d,calls}=setup();
 assert.deepEqual(await settleApplePurchase(jws,'credential',d),{accountId:a,sessionId:s,durablyCommitted:true,transactionId:'1234',productId:'vip',disposition:'delivered',mayFinish:true});
 assert.deepEqual(calls,[jws,fresh,'commit']);
});
test('disabled, fenced or invalid input cannot settle',async()=>{
 const {d,calls}=setup();d.config.enabled=false;
 await assert.rejects(settleApplePurchase(jws,'credential',d),/disabled/);
 d.config.enabled=true;d.sessions.resolve=async()=>({...owner,writeFenced:true});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/session_required/);
 await assert.rejects(settleApplePurchase('bad','credential',d),/invalid_input/);assert.deepEqual(calls,[]);
});
test('provider refresh required and exact transaction binding enforced',async()=>{
 const {d}=setup();d.provider.getTransactionInfo=async()=>null;
 await assert.rejects(settleApplePurchase(jws,'credential',d),/provider_evidence_missing/);
 d.provider.getTransactionInfo=async()=>fresh;
 d.verifier.transaction=async j=>({...fact,transactionId:j===fresh?'9999':'1234'});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/provider_evidence_conflict/);
});
test('account or session change before commit blocks settlement',async()=>{
 const {d,calls}=setup();let n=0;d.sessions.resolve=async()=>({...owner,sessionId:++n===1?s:b});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/account_changed/);
 assert.ok(!calls.includes('commit'));
});
test('uncertain, mismatched and refunded results cannot finish',async()=>{
 const {d}=setup();
 d.ledger.commitVerifiedSettlement=async()=>({durablyCommitted:false});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/settlement_unconfirmed/);
 d.ledger.commitVerifiedSettlement=async()=>({durablyCommitted:true,accountId:b,transactionId:'1234',productId:'vip',disposition:'delivered'});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/settlement_unconfirmed/);
 d.verifier.transaction=async j=>({...fact,signedDate:now,revocationDate:j===fresh?now:null});
 d.ledger.commitVerifiedSettlement=async()=>({durablyCommitted:true,accountId:a,transactionId:'1234',productId:'vip',disposition:'not_entitled'});
 assert.equal((await settleApplePurchase(jws,'credential',d)).mayFinish,false);
});
test('supporter cannot settle without explicit runtime readiness and status evidence',async()=>{
 const {d}=setup();d.verifier.transaction=async()=>({...fact,productId:'Supporter',canonicalId:'supporter_monthly',expiresDate:now+1000});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/supporter_not_ready/);
 d.config.supporterConfirmed=true;d.provider.getVerifiedSubscriptionEvidence=async()=>null;
 await assert.rejects(settleApplePurchase(jws,'credential',d),/subscription_evidence_missing/);
});
test('restore deduplicates exact payloads, returns partial results, never removes on empty',async()=>{
 const {d}=setup();const old=d.verifier.transaction;
 d.verifier.transaction=async(j,o)=>{if(j==='x.y.z')throw Error('invalid_signed_data');return old(j,o)};
 const r=await restoreApplePurchases([jws,jws,'x.y.z'],'credential',d);
 assert.equal(r.results.length,2);assert.equal(r.complete,false);assert.equal(r.results[0].mayFinish,true);assert.equal(r.results[1].mayFinish,false);
 assert.deepEqual(await restoreApplePurchases([],'credential',d),{results:[],complete:true});
 await assert.rejects(restoreApplePurchases(Array(26).fill(jws),'credential',d),/invalid_restore_batch/);
});
test('restore aborts on identity change and lost postcommit session',async()=>{
 const {d}=setup();let n=0;d.sessions.resolve=async()=>({...owner,accountId:++n<3?a:b});
 await assert.rejects(restoreApplePurchases([jws],'credential',d),/account_changed/);
 n=0;d.sessions.resolve=async()=>({...owner,live:++n<3});
 await assert.rejects(settleApplePurchase(jws,'credential',d),/account_changed/);
});
