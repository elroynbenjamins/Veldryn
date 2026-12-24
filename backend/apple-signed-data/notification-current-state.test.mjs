import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationCurrentStateProbe} from './notification-current-state.mjs';
import {APPLE_BUNDLE_ID} from '../supabase/functions/_shared/apple-commerce-policy.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const now=1800000000000;
const accountId='11111111-2222-4333-8444-555555555555';
const token='00000000-0000-4000-8000-000000000003';
const owner={accountId,expectedAppAccountToken:token,
 verifiedServerSide:true,linkedAccount:true,anonymous:false,writeFenced:false};
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 accountId,originalTransactionId:'1001',transactionId:'1002',
 action:'reconcile_subscription'};
const tx={store:'apple',environment:'Sandbox',productId:'Supporter',
 canonicalId:'supporter_monthly',appAccountToken:token,
 transactionId:'1002',originalTransactionId:'1001',
 purchaseDate:now-1000,signedDate:now-50,expiresDate:now+3600000,revocationDate:null};
const latest={...tx,transactionId:'1010',purchaseDate:now-500,signedDate:now-20};
const renewal={environment:'Sandbox',productId:'Supporter',
 originalTransactionId:'1001',signedDate:now-10,appAccountToken:token};
const item={originalTransactionId:'1001',status:1,
 signedTransactionInfo:'signed.current.transaction',
 signedRenewalInfo:'signed.current.renewal'};
function fixture(){
 const calls=[];
 const state={event:{...tx},current:{...latest},renewal:{...renewal},
  item:{...item},bundleId:APPLE_BUNDLE_ID,environment:'Sandbox',
  groups:undefined,serverError:false,clock:now,apiCalls:0};
 const provider={
  getTransactionInfo:async id=>{calls.push(['event',id]);state.apiCalls++;
   if(state.serverError)throw Error('SECRET_APPLE_PROVIDER');return 'signed.event.transaction'},
  getAllSubscriptionStatuses:async id=>{calls.push(['statuses',id]);state.apiCalls++;
   if(state.serverError)throw Error('SECRET_APPLE_PROVIDER');
   return {environment:state.environment,bundleId:state.bundleId,
    data:state.groups??[{lastTransactions:[state.item]}]}}
 };
 const verifier={
  transaction:async(jws,expected)=>{calls.push(['verify',jws,expected.expectedAppAccountToken]);
   assert.equal(expected.expectedAppAccountToken,token);
   return jws==='signed.event.transaction'?state.event:state.current},
  renewal:async jws=>{calls.push(['renewal',jws]);return state.renewal}
 };
 const config={enabled:true,supabaseUrl:stage,providerVerified:true,verifierReady:true};
 const create=()=>createAppleNotificationCurrentStateProbe({
  config,provider,verifier,now:()=>state.clock});
 return {calls,state,provider,verifier,config,create};
}
test('verified current Supporter chain allows newer renewal transaction, no ledger receipt',async()=>{
 const x=fixture();const proof=await x.create().inspect(task,owner);
 assert.equal(proof.kind,'verified_provider_snapshot');
 assert.equal(proof.eventTransactionId,'1002');
 assert.equal(proof.currentTransaction.transactionId,'1010');
 assert.equal(proof.status,1);
 assert.equal(proof.renewal.originalTransactionId,'1001');
 assert.match(proof.evidenceDigest,/^[a-f0-9]{64}$/);
 assert.equal(proof.durablyCommitted,undefined);
 assert.equal(proof.receiptId,undefined);
 assert.deepEqual(x.calls.map(c=>c[0]),['event','verify','statuses','verify','renewal']);
});
test('nonconsumable reads fresh signed transaction but never assumes entitlement',async()=>{
 const x=fixture();
 x.state.event={...tx,productId:'vipplus',canonicalId:'vip_plus',expiresDate:null};
 const evidence=await x.create().inspect({...task,action:'reconcile_transaction'},owner);
 assert.equal(evidence.kind,'verified_provider_snapshot');
 assert.equal(evidence.status,null);assert.equal(evidence.currentTransaction.transactionId,'1002');
 assert.deepEqual(x.calls.map(c=>c[0]),['event','verify']);
});
test('missing verified owner, wrong transaction or action mismatch fail before settlement',async()=>{
 const x=fixture(),probe=x.create();
 for(const wrong of [
  {...owner,writeFenced:true},{...owner,anonymous:true},
  {...owner,linkedAccount:false},{...owner,verifiedServerSide:false},
  {...owner,accountId:'invalid'}
 ])await assert.rejects(probe.inspect(task,wrong),/APPLE_CURRENT_STATE_UNAVAILABLE/);
 assert.equal(x.state.apiCalls,0);
 // The private owner inventory is verified before this adapter; a valid UUID
 // with mismatched Apple token is rejected when the signed JWS is verified.
 await assert.rejects(probe.inspect(task,{...owner,expectedAppAccountToken:accountId}),/APPLE_CURRENT_STATE_UNAVAILABLE/);
 assert.equal(x.state.apiCalls,1);
 x.state.event={...tx,transactionId:'9999'};
 await assert.rejects(probe.inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
 x.state.event={...tx};
 await assert.rejects(probe.inspect({...task,action:'reconcile_transaction'},owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
});
test('untrusted account token, wrong environment, bundle or SKU prevent snapshot',async()=>{
 const x=fixture(),probe=x.create();
 for(const patch of [
  {appAccountToken:accountId},{environment:'Production'},
  {productId:'supporter'},{canonicalId:'unknown'},
  {originalTransactionId:'9999'}]){
  x.state.current={...latest,...patch};
  await assert.rejects(probe.inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
  x.state.current={...latest};
 }
 for(const patch of [{bundleId:'wrong'},{environment:'Production'},
  {groups:[]},{groups:[{lastTransactions:[item,item]}]}]){
  Object.assign(x.state,patch);
  await assert.rejects(probe.inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
  Object.assign(x.state,{bundleId:APPLE_BUNDLE_ID,environment:'Sandbox',groups:undefined});
 }
});
test('wrong renewal binding, product or timestamp fails without any ledger write',async()=>{
 const x=fixture(),probe=x.create();
 for(const patch of [
  {originalTransactionId:'other'},{productId:'vip'},{environment:'Production'},
  {appAccountToken:accountId},{signedDate:now+120000}]){
  x.state.renewal={...renewal,...patch};
  await assert.rejects(probe.inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
 }
});
test('provider errors and ambiguous subscription state never imply verified no-effect',async()=>{
 const x=fixture();x.state.serverError=true;
 await assert.rejects(x.create().inspect(task,owner),{message:'APPLE_CURRENT_STATE_UNAVAILABLE'});
 const y=fixture();y.state.item={...item,status:99};
 await assert.rejects(y.create().inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
 const z=fixture();
 // A snapshot that spans a stale request must never be treated as current.
 z.provider.getAllSubscriptionStatuses=async()=>{z.state.clock=now+180000;return {environment:'Sandbox',bundleId:APPLE_BUNDLE_ID,data:[{lastTransactions:[item]}]}};
 await assert.rejects(z.create().inspect(task,owner),/APPLE_CURRENT_STATE_UNAVAILABLE/);
});
test('production or missing trusted verifier APIs cannot create a provider probe',()=>{
 const x=fixture();
 for(const patch of [{enabled:false},{supabaseUrl:'https://example.invalid'},
  {providerVerified:false},{verifierReady:false}]){
  assert.throws(()=>createAppleNotificationCurrentStateProbe({
   config:{...x.config,...patch},provider:x.provider,verifier:x.verifier
  }),/APPLE_CURRENT_STATE_DISABLED/);
 }
});
test('multi-month Supporter renewals are read like monthly ones, but plans never mix',async()=>{
 for(const productId of ['SupporterQuarterly','SupporterSemiAnnual']){
  const x=fixture();x.state.event.productId=productId;x.state.current.productId=productId;x.state.renewal.productId=productId;
  assert.equal((await x.create().inspect(task,owner)).productId,productId);
  x.state.renewal.productId='Supporter';
  await assert.rejects(x.create().inspect(task,owner));
 }
});
