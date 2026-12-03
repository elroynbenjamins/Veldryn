import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationReconciliationWorker} from './notification-reconcile-worker.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 revision:1,leaseToken:'11111111-2222-4333-8444-555555555555',
 attempt:1,accountId:'99999999-2222-4333-8444-555555555555',
 action:'reconcile_subscription',originalTransactionId:'1001',transactionId:'1002'};
const owner={accountId:task.accountId,linkedAccount:true,anonymous:false,
 writeFenced:false,verifiedServerSide:true};
const receiptId='22222222-3333-4444-8555-666666666666';
const proof={kind:'durably_committed',receiptId,notificationId:task.notificationId,
 accountId:task.accountId,originalTransactionId:task.originalTransactionId,
 transactionId:task.transactionId,providerEvidenceVerified:true,ledgerCommitVerified:true};
function setup(){
 const calls=[];
 const state={task:{...task},owner:{...owner},proof:{...proof},result:'done',failFinish:false,failReconcile:false};
 const tasks={
  claimNext:async()=>{calls.push(['claim']);return state.task},
  finish:async(t,i)=>{calls.push(['finish',t,i]);if(state.failFinish)throw Error('SECRET_COMMIT');
   return state.result}
 };
 const verifyAccount=async a=>{calls.push(['owner',a]);return state.owner};
 const reconcileCurrentState=async(t,o)=>{calls.push(['reconcile',t,o]);
  if(state.failReconcile)throw Error('SECRET_PROVIDER_TIMEOUT');return state.proof};
 const create=()=>createAppleNotificationReconciliationWorker({
  config:{enabled:true,supabaseUrl:stage,workerReleased:true},tasks,verifyAccount,reconcileCurrentState
 });
 return {calls,state,tasks,verifyAccount,reconcileCurrentState,create};
}
test('verified owner and authoritative durably settled result finish the exact task once',async()=>{
 const x=setup();
 assert.deepEqual(await x.create().runOnce(),{status:'done'});
 assert.deepEqual(x.calls.map(c=>c[0]),['claim','owner','reconcile','finish']);
 assert.deepEqual(x.calls.at(-1)[2],{decision:'done',receiptId});
});
test('idle queue makes no Auth, provider or settlement requests',async()=>{
 const x=setup();x.state.task=null;
 assert.deepEqual(await x.create().runOnce(),{status:'idle'});
 assert.deepEqual(x.calls,[['claim']]);
});
test('unknown, anonymous, changed or erasure-fenced owner is reviewed, never granted',async()=>{
 for(const patch of [null,{writeFenced:true},{anonymous:true},{linkedAccount:false},
  {verifiedServerSide:false},{accountId:'different'}]){
  const x=setup();x.state.owner=patch===null?null:{...owner,...patch};
  assert.deepEqual(await x.create().runOnce(),{status:'review'});
  assert.deepEqual(x.calls.map(c=>c[0]),['claim','owner','finish']);
  assert.deepEqual(x.calls.at(-1)[2],{decision:'review',error:'owner_mismatch'});
 }
});
test('forged, mismatched and unsigned settlement receipts are quarantined',async()=>{
 for(const patch of [
  {receiptId:'wrong'},{notificationId:'other'},{accountId:'other'},
  {originalTransactionId:'other'},{transactionId:'other'},
  {providerEvidenceVerified:false},{ledgerCommitVerified:false},
  {kind:'not_entitled'}
 ]){
  const x=setup();x.state.proof={...proof,...patch};x.state.result='review';
  assert.deepEqual(await x.create().runOnce(),{status:'review'});
  assert.deepEqual(x.calls.at(-1)[2],{decision:'review',error:'unprocessable_event'});
 }
});
test('retry only on independently verified no-effect outcome',async()=>{
 const x=setup();x.state.proof={kind:'verified_no_effect',noEffectVerified:true,error:'provider_unavailable'};
 x.state.result='ready';
 assert.deepEqual(await x.create().runOnce(),{status:'retry'});
 assert.deepEqual(x.calls.at(-1)[2],{decision:'retry',verifiedNoEffect:true,error:'provider_unavailable'});
 for(const patch of [{noEffectVerified:false},{error:'SECRET'},{kind:'timeout'}]){
  const y=setup();y.state.proof={...x.state.proof,...patch};y.state.result='review';
  assert.deepEqual(await y.create().runOnce(),{status:'review'});
  assert.deepEqual(y.calls.at(-1)[2],{decision:'review',error:'unprocessable_event'});
 }
});
test('ambiguous provider or DB effects always enter review without blind retries',async()=>{
 const x=setup();x.state.failReconcile=true;x.state.result='review';
 assert.deepEqual(await x.create().runOnce(),{status:'review'});
 assert.deepEqual(x.calls.at(-1)[2],{decision:'review',error:'unprocessable_event'});
 x.state.failReconcile=false;x.state.failFinish=true;x.calls.length=0;
 await assert.rejects(x.create().runOnce(),{message:'APPLE_NOTIFICATION_WORKER_UNCERTAIN'});
 assert.equal(x.calls.filter(c=>c[0]==='reconcile').length,1);
 assert.equal(x.calls.filter(c=>c[0]==='finish').length,1);
});
test('unapproved environment, missing trusted adapters or disabled worker cannot run',()=>{
 const x=setup();
 for(const config of [{enabled:false,supabaseUrl:stage,workerReleased:true},
  {enabled:true,supabaseUrl:'https://example.invalid',workerReleased:true},
  {enabled:true,supabaseUrl:stage,workerReleased:false}]){
  assert.throws(()=>createAppleNotificationReconciliationWorker({
   config,tasks:x.tasks,verifyAccount:x.verifyAccount,
   reconcileCurrentState:x.reconcileCurrentState
  }),/WORKER_DISABLED/);
 }
});
