import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleSandboxSupporterNotificationWorker} from './notification-supporter-runtime.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const accountId='00000000-0000-4000-8000-000000000001';
const token='00000000-0000-4000-8000-000000000003';
const notificationId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const leaseToken='11111111-2222-4333-8444-555555555555';
const receiptId='22222222-3333-4444-8555-666666666666';
const now=1800000000000;
const task={notificationId,accountId,leaseToken,revision:1,attempt:1,
 originalTransactionId:'1001',transactionId:'1002',action:'reconcile_subscription'};
const tx={store:'apple',environment:'Sandbox',productId:'Supporter',
 canonicalId:'supporter_monthly',appAccountToken:token,
 transactionId:'1005',originalTransactionId:'1001',
 purchaseDate:now-120000,signedDate:now-60000,
 expiresDate:now+3600000,revocationDate:null};
const event={...tx,transactionId:'1002',purchaseDate:now-200000,signedDate:now-150000};
const renewal={environment:'Sandbox',productId:'Supporter',
 originalTransactionId:'1001',appAccountToken:token,
 autoRenewProductId:'Supporter',autoRenewStatus:1,
 signedDate:now-30000,isInBillingRetryPeriod:false};
function fixture(){
 const calls=[];
 const state={task:{...task},ownerKnown:true,ownerFenced:false,
  current:{...tx},event:{...event},renewal:{...renewal},
  providerFailure:false,commit:'COMMIT',preflightFailure:false};
 const config={enabled:true,supabaseUrl:stage,workerReleased:true,preflightVerified:true,writerIdentityVerified:true,queueIdentityVerified:true,readerIdentityVerified:true,
  providerVerified:true,verifierReady:true,supporterConfirmed:true,
  subscriptionSettlementVerified:true};
 const db={connect:async()=>({query:async(sql,args)=>{
  if(sql.includes('current_user::text'))return {rows:state.readerIdentity??[{role_name:'veldryn_apple_notification_reader_candidate',login_name:'veldryn_apple_notification_reader_login'}]};
  if(sql==='COMMIT')return {command:'COMMIT'};
  if(!sql.includes('private.apple_notification_owner_'))return {command:sql};
  calls.push(['ownerRead',args]);
  return {rows:state.ownerKnown?[{account_id:accountId,app_account_token:token,
   fenced:state.ownerFenced,is_anonymous:false}]:[]};
 },release(){}})};
 const pool={connect:async()=>{let kind='';return {
  async query(sql,args){
   if(sql.includes('current_user::text'))return {rows:state.queueIdentity??[{role_name:'veldryn_apple_notification_queue_candidate',login_name:'veldryn_apple_notification_queue_login'}]};
   if(sql.includes('apple_notification_queue_claim_candidate')){
    kind='claim';calls.push(['claim',args]);return {rows:[{claim:state.task}]};
   }
   if(sql.includes('apple_notification_commit_supporter_candidate')){
    kind='settlement';calls.push(['settlement',args]);
    return {rows:[{receipt:{receiptId,accountId,notificationId,revision:1,
     transactionId:'1002',currentTransactionId:'1005',
     originalTransactionId:'1001',productId:'Supporter',disposition:'delivered'}}]};
   }
   if(sql.includes('apple_notification_queue_finish_candidate')){
    kind='finish';calls.push(['finish',args]);
    return {rows:[{state:args[3]==='done'?'done':'review'}]};
   }
   if(sql==='COMMIT'){calls.push(['commit',kind]);
    return {command:kind==='settlement'?state.commit:'COMMIT'}}
   return {command:sql};
  },release:discard=>calls.push(['release',discard])
 }}};
 // Separate mock connection with an independently attested writer identity.
 const settlementPool={connect:async()=>{
  const conn=await pool.connect();
  return {...conn,async query(sql,args){
   if(sql.includes('current_user::text'))return {rows:state.writerIdentity??[{role_name:'veldryn_apple_supporter_writer_candidate',login_name:'veldryn_apple_supporter_writer_login'}]};
   return conn.query(sql,args);
  }};
 }};
 const preflightPool={connect:async()=>({
  async query(sql,args){
   if(sql.includes('current_user::text'))return {rows:[{
    role_name:'veldryn_apple_notification_preflight_candidate',
    login_name:'veldryn_apple_notification_preflight_login'
   }]};
   if(sql.includes('apple_notification_executor_preflight_candidate')){
    calls.push(['preflight',args]);
    if(state.preflightFailure)throw Error('SECRET_PREFLIGHT_GUARD');
    return {rows:[{preflight:{accountId,notificationId,revision:1,action:state.task.action}}]};
   }
   if(sql==='COMMIT'){calls.push(['commit','preflight']);return {command:'COMMIT'}}
   return {command:sql};
  },release:discard=>calls.push(['releasePreflight',discard])
 })};
 const provider={
  getTransactionInfo:async()=>{calls.push(['providerTx']);
   if(state.providerFailure)throw Error('SECRET_APPLE');return 'signed.event.transaction'},
  getAllSubscriptionStatuses:async()=>{calls.push(['providerStatus']);
   if(state.providerFailure)throw Error('SECRET_APPLE');
   return {environment:'Sandbox',bundleId:'com.elroybenjamins.veldryn',
    data:[{lastTransactions:[{originalTransactionId:'1001',status:1,
     signedTransactionInfo:'signed.current.transaction',
     signedRenewalInfo:'signed.current.renewal'}]}]}}
 };
 const verifier={
  transaction:async signed=>{calls.push(['verifyJWS',signed]);
   return signed==='signed.event.transaction'?state.event:state.current},
  renewal:async()=>{calls.push(['verifyRenewal']);return state.renewal}
 };
 const create=()=>createAppleSandboxSupporterNotificationWorker({
  config,db,pool,preflightPool,settlementPool,provider,verifier,now:()=>now});
 return {calls,state,config,db,pool,preflightPool,settlementPool,provider,verifier,create};
}
test('sessionless Supporter worker verifies history and fresh renewal then commits badge/ledger receipt',async()=>{
 const x=fixture();assert.deepEqual(await x.create().runOnce(),{status:'done'});
 const kinds=x.calls.map(c=>c[0]);
 assert.ok(kinds.indexOf('claim')<kinds.indexOf('preflight'));
 assert.ok(kinds.indexOf('preflight')<kinds.indexOf('ownerRead'));
 assert.ok(kinds.indexOf('ownerRead')<kinds.indexOf('providerTx'));
 assert.ok(kinds.indexOf('providerStatus')<kinds.indexOf('verifyRenewal'));
 assert.ok(kinds.indexOf('verifyRenewal')<kinds.indexOf('settlement'));
 assert.ok(kinds.indexOf('settlement')<kinds.indexOf('finish'));
 assert.deepEqual(x.calls.find(c=>c[0]==='claim')[1],['reconcile_subscription']);
 assert.deepEqual(x.calls.find(c=>c[0]==='finish')[1].slice(0,5),
  [notificationId,1,leaseToken,'done',receiptId]);
 assert.ok(x.calls.filter(c=>c[0]==='commit').length===4);
});
test('unknown or erasure-fenced account is quarantined without contacting Apple',async()=>{
 for(const patch of [{ownerKnown:false},{ownerFenced:true}]){
  const x=fixture();Object.assign(x.state,patch);
  assert.deepEqual(await x.create().runOnce(),{status:'review'});
  assert.equal(x.calls.filter(c=>c[0]==='providerTx').length,0);
  assert.equal(x.calls.filter(c=>c[0]==='settlement').length,0);
  assert.equal(x.calls.find(c=>c[0]==='finish')[1][3],'review');
 }
});
test('unknown current provider response and invalid renewal cannot settle Supporter',async()=>{
 for(const patch of [{providerFailure:true},
  {current:{...tx,appAccountToken:accountId}},
  {renewal:{...renewal,productId:'vip'}}]){
  const x=fixture();Object.assign(x.state,patch);
  assert.deepEqual(await x.create().runOnce(),{status:'review'});
  assert.equal(x.calls.filter(c=>c[0]==='settlement').length,0);
 }
});
test('uncertain settlement COMMIT cannot finish as done or retry blindly',async()=>{
 const x=fixture();x.state.commit='ROLLBACK';
 assert.deepEqual(await x.create().runOnce(),{status:'review'});
 assert.equal(x.calls.filter(c=>c[0]==='settlement').length,1);
 assert.equal(x.calls.find(c=>c[0]==='finish')[1][3],'review');
});
test('Supporter worker refuses a permanent transaction task even if queue misroutes it',async()=>{
 const x=fixture();x.state.task={...task,action:'reconcile_transaction'};
 await assert.rejects(x.create().runOnce(),/APPLE_NOTIFICATION_QUEUE_UNAVAILABLE/);
 assert.equal(x.calls.filter(c=>c[0]==='ownerRead').length,0);
 assert.equal(x.calls.filter(c=>c[0]==='providerTx').length,0);
});
test('failed restricted preflight cannot contact Apple or settle any ledger receipt',async()=>{
 const x=fixture();x.state.preflightFailure=true;
 await assert.rejects(x.create().runOnce(),/APPLE_NOTIFICATION_PREFLIGHT_UNAVAILABLE/);
 assert.equal(x.calls.filter(c=>c[0]==='preflight').length,1);
 assert.equal(x.calls.filter(c=>c[0]==='ownerRead').length,0);
 assert.equal(x.calls.filter(c=>c[0]==='providerTx').length,0);
 assert.equal(x.calls.filter(c=>c[0]==='settlement').length,0);
 assert.equal(x.calls.filter(c=>c[0]==='finish').length,0);
});
test('same read/write pool or missing preflight grants cannot construct worker',()=>{
 const x=fixture();
 assert.throws(()=>createAppleSandboxSupporterNotificationWorker({
  config:x.config,db:x.db,pool:x.pool,preflightPool:x.pool,settlementPool:x.settlementPool,
  provider:x.provider,verifier:x.verifier,now:()=>now
 }),/DISABLED/);
 assert.throws(()=>createAppleSandboxSupporterNotificationWorker({
  config:x.config,db:x.db,pool:x.pool,settlementPool:x.settlementPool,
  provider:x.provider,verifier:x.verifier,now:()=>now
 }),/DISABLED/);
});
test('missing source, verifier or Supporter release attestation disables composed worker',()=>{
 const x=fixture();
 for(const patch of [{workerReleased:false},{providerVerified:false},
  {verifierReady:false},{supporterConfirmed:false},
  {subscriptionSettlementVerified:false},{preflightVerified:false},{writerIdentityVerified:false},{queueIdentityVerified:false},{supabaseUrl:'https://example.invalid'}]){
  assert.throws(()=>createAppleSandboxSupporterNotificationWorker({
   config:{...x.config,...patch},db:x.db,pool:x.pool,preflightPool:x.preflightPool,settlementPool:x.settlementPool,provider:x.provider,
   verifier:x.verifier,now:()=>now}),/DISABLED/);
 }
 assert.equal(x.calls.length,0);
});

test('a missing or aliased writer pool fails before claiming work',()=>{
 const x=fixture();
 for(const settlementPool of [undefined,x.pool,x.preflightPool,x.db]){
  assert.throws(()=>createAppleSandboxSupporterNotificationWorker({
   config:x.config,db:x.db,pool:x.pool,preflightPool:x.preflightPool,settlementPool,
   provider:x.provider,verifier:x.verifier,now:()=>now}),/DISABLED/);
 }
 assert.equal(x.calls.length,0);
});
test('a privileged or wrong writer identity cannot settle or finish as done',async()=>{
 const x=fixture();x.state.writerIdentity=[{role_name:'postgres',login_name:'postgres'}];
 assert.deepEqual(await x.create().runOnce(),{status:'review'});
 assert.equal(x.calls.filter(c=>c[0]==='settlement').length,0);
 assert.equal(x.calls.find(c=>c[0]==='finish')[1][3],'review');
});

test('incorrect queue identity fails before claim, owner lookup or settlement',async()=>{
 const x=fixture();x.state.queueIdentity=[{role_name:'postgres',login_name:'postgres'}];
 await assert.rejects(x.create().runOnce(),/QUEUE_UNAVAILABLE/);
 assert.ok(!x.calls.some(c=>['claim','ownerRead','settlement','finish'].includes(c[0])));
});

test('wrong reader identity cannot reach Apple provider or settlement',async()=>{
 const x=fixture();x.state.readerIdentity=[{role_name:'postgres',login_name:'postgres'}];
 assert.deepEqual(await x.create().runOnce(),{status:'review'});
 assert.ok(!x.calls.some(c=>['ownerRead','providerTx','settlement'].includes(c[0])));
});
