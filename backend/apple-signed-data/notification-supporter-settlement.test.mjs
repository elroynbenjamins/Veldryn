import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationSupporterSettlement} from './notification-supporter-settlement.mjs';
const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const now=1800000000000;
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 revision:1,leaseToken:'11111111-2222-4333-8444-555555555555',
 accountId:'99999999-2222-4333-8444-555555555555',
 originalTransactionId:'1001',transactionId:'1002',action:'reconcile_subscription'};
const owner={accountId:task.accountId,expectedAppAccountToken:'00000000-0000-4000-8000-000000000003',
 verifiedServerSide:true,linkedAccount:true,anonymous:false,writeFenced:false};
const tx={store:'apple',environment:'Sandbox',productId:'Supporter',
 canonicalId:'supporter_monthly',appAccountToken:owner.expectedAppAccountToken,
 transactionId:'1005',originalTransactionId:'1001',purchaseDate:now-120000,
 signedDate:now-30000,expiresDate:now+600000,revocationDate:null};
const renewal={environment:'Sandbox',originalTransactionId:'1001',
 productId:'Supporter',autoRenewProductId:'Supporter',autoRenewStatus:1,
 signedDate:now-20000,appAccountToken:owner.expectedAppAccountToken,
 isInBillingRetryPeriod:false};
const proof={kind:'verified_provider_snapshot',notificationId:task.notificationId,
 accountId:task.accountId,originalTransactionId:task.originalTransactionId,
 eventTransactionId:task.transactionId,productId:'Supporter',canonicalId:'supporter_monthly',
 status:1,renewal,currentTransaction:tx,observedAt:now-1000,evidenceDigest:'a'.repeat(64)};
const receipt={receiptId:'22222222-3333-4444-8555-666666666666',
 accountId:task.accountId,notificationId:task.notificationId,
 revision:1,transactionId:task.transactionId,currentTransactionId:'1005',
 originalTransactionId:task.originalTransactionId,productId:'Supporter',disposition:'delivered'};
function fixture(){
 const calls=[];
 const state={proof:structuredClone(proof),receipt:{...receipt},
  probeError:false,failSQL:false,failCommit:false,commit:'COMMIT',clock:now};
 const client={
  async query(sql,args){
   calls.push([sql,args]);
   if(sql.includes('current_user::text'))return {rows:state.identity??[{role_name:'veldryn_apple_supporter_writer_candidate',login_name:'veldryn_apple_supporter_writer_login'}]};
   if(sql==='COMMIT'){if(state.failCommit)throw Error('SECRET_COMMIT_FAILURE');
    return {command:state.commit}}
   if(sql.includes('apple_notification_commit_supporter_candidate')){
    if(state.failSQL)throw Error('SECRET_DB');
    return {rows:[{receipt:state.receipt}]};
   }
   return {command:sql};
  },
  release:discard=>calls.push(['release',discard])
 };
 const pool={connect:async()=>client};
 const probe={inspect:async()=>{calls.push(['provider']);
  if(state.probeError)throw Error('SECRET_APPLE');return state.proof}};
 const config={enabled:true,supabaseUrl:stage,workerReleased:true,writerIdentityVerified:true,
  providerVerified:true,verifierReady:true,supporterConfirmed:true,
  subscriptionSettlementVerified:true};
 const create=()=>createAppleNotificationSupporterSettlement({
  config,pool,probe,now:()=>state.clock});
 return {calls,state,config,pool,probe,create};
}
test('newer signed Supporter transaction commits the matched event receipt only after SQL COMMIT',async()=>{
 const x=fixture();const result=await x.create()(task,owner);
 assert.deepEqual(result,{kind:'durably_committed',providerEvidenceVerified:true,
  ledgerCommitVerified:true,notificationId:task.notificationId,accountId:task.accountId,
  transactionId:task.transactionId,originalTransactionId:task.originalTransactionId,
  receiptId:receipt.receiptId});
 const sql=x.calls.find(row=>String(row[0]).includes('apple_notification_commit_supporter_candidate'));
 assert.equal(sql[1].length,17);
 assert.deepEqual(sql[1].slice(0,6),[task.notificationId,1,task.leaseToken,
  task.transactionId,'1005',task.originalTransactionId]);
 assert.equal(sql[1][11],1);assert.equal(sql[1][14],true);
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('signed expired, grace and revoked states do not fabricate lifetime Supporter access',async()=>{
 for(const item of [
  {status:2,tx:{...tx,expiresDate:now-1000},renewal:{...renewal},disposition:'not_entitled'},
  {status:4,tx:{...tx,expiresDate:now-1000},
   renewal:{...renewal,gracePeriodExpiresDate:now+7200000,isInBillingRetryPeriod:true},disposition:'delivered'},
  {status:5,tx:{...tx,signedDate:now-5000,revocationDate:now-10000},
   renewal:{...renewal},disposition:'not_entitled'}
 ]){
  const x=fixture();
  x.state.proof={...proof,status:item.status,currentTransaction:item.tx,renewal:item.renewal};
  x.state.receipt={...receipt,disposition:item.disposition};
  const settled=await x.create()(task,owner);
  assert.equal(settled.kind,'durably_committed');
  assert.equal(settled.supporterLifetime,undefined);
  const sql=x.calls.find(row=>String(row[0]).includes('commit_supporter_candidate'));
  assert.equal(sql[1][11],item.status);
  if(item.status===4){assert.equal(sql[1][13],true);assert.equal(sql[1][12],now+7200000)}
 }
});
test('signed renewal, product, account and proof validation rejects forged benefits before DB',async()=>{
 for(const patch of [
  {kind:'unverified'},{evidenceDigest:'wrong'},
  {eventTransactionId:'9999'},{accountId:'other'},
  {productId:'supporter'},{canonicalId:'bad'},{status:99},
  {currentTransaction:{...tx,appAccountToken:task.accountId}},
  {currentTransaction:{...tx,originalTransactionId:'other'}},
  {renewal:{...renewal,autoRenewProductId:'vip'}},
  {renewal:{...renewal,autoRenewStatus:2}},
  {renewal:{...renewal,isInBillingRetryPeriod:false},status:4},
  {currentTransaction:{...tx,revocationDate:now-1000},status:1}
 ]){
  const x=fixture();x.state.proof={...proof,...patch};
  await assert.rejects(x.create()(task,owner),/APPLE_SUPPORTER_SETTLEMENT_UNAVAILABLE/);
  assert.deepEqual(x.calls.map(c=>c[0]),['provider']);
 }
});
test('anonymous, fenced, changed or invalid owner never writes a ledger row',async()=>{
 for(const patch of [{anonymous:true},{linkedAccount:false},
  {writeFenced:true},{verifiedServerSide:false},{accountId:'other'},
  {expectedAppAccountToken:'invalid'}]){
  const x=fixture();
  await assert.rejects(x.create()(task,{...owner,...patch}),/UNAVAILABLE/);
  assert.deepEqual(x.calls.map(c=>c[0]),['provider']);
 }
});
test('cannot reuse sessionless Supporter adapter for permanent VIP notifications',async()=>{
 const x=fixture();
 await assert.rejects(x.create()({...task,action:'reconcile_transaction'},owner),/UNAVAILABLE/);
 assert.equal(x.calls.length,0);
});
test('unknown receipt or mismatched current transaction causes ROLLBACK and no proof',async()=>{
 for(const patch of [
  {receiptId:'not-a-uuid'},{accountId:'other'},
  {notificationId:'other'},{revision:2},{transactionId:'other'},
  {currentTransactionId:'other'},{originalTransactionId:'other'},
  {productId:'vip'},{disposition:'wrong'}
 ]){
  const x=fixture();x.state.receipt={...receipt,...patch};
  await assert.rejects(x.create()(task,owner),/UNAVAILABLE/);
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('provider/DB failure and ambiguous COMMIT never report durably committed',async()=>{
 const x=fixture();x.state.probeError=true;
 await assert.rejects(x.create()(task,owner),{message:'APPLE_SUPPORTER_SETTLEMENT_UNAVAILABLE'});
 assert.deepEqual(x.calls,[['provider']]);
 for(const patch of [{failSQL:true},{failCommit:true},{commit:'ROLLBACK'}]){
  const y=fixture();Object.assign(y.state,patch);
  await assert.rejects(y.create()(task,owner),/UNAVAILABLE/);
  assert.deepEqual(y.calls.at(-1),['release',true]);
 }
});
test('stage and server-only Supporter gates are mandatory; no production payment activation',()=>{
 const x=fixture();
 for(const patch of [{enabled:false},{workerReleased:false},{writerIdentityVerified:false},{verifierReady:false},
  {providerVerified:false},{supporterConfirmed:false},{subscriptionSettlementVerified:false},
  {supabaseUrl:'https://example.invalid'}]){
  assert.throws(()=>createAppleNotificationSupporterSettlement({
   config:{...x.config,...patch},pool:x.pool,probe:x.probe}),/DISABLED/);
 }
});

test('settlement requires the exact writer role AND login before any mutation',async()=>{
 for(const identity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_supporter_writer_candidate',login_name:'postgres'}],
  [{role_name:'postgres',login_name:'veldryn_apple_supporter_writer_login'}],
  [{role_name:'veldryn_apple_notification_preflight_candidate',login_name:'veldryn_apple_notification_preflight_login'}],
  [{role_name:'veldryn_apple_supporter_writer_candidate',login_name:'veldryn_apple_supporter_writer_login'},{}]]){
  const x=fixture();x.state.identity=identity;
  await assert.rejects(x.create()(task,owner),/UNAVAILABLE/);
  assert.ok(!x.calls.some(c=>String(c[0]).includes('apple_notification_commit_supporter_candidate')));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('multi-month Supporter renewals commit through the same Supporter ledger row',async()=>{
 for(const productId of ['SupporterQuarterly','SupporterSemiAnnual']){
  const x=fixture(),p=x.state.proof;
  p.productId=productId;p.currentTransaction.productId=productId;p.renewal.productId=productId;p.renewal.autoRenewProductId=productId;
  assert.equal((await x.create()(task,owner)).kind,'durably_committed');
  p.currentTransaction.productId='Supporter';
  await assert.rejects(x.create()(task,owner));
 }
});
