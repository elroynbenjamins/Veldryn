import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationTaskStore} from './notification-task-db.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 revision:1,leaseToken:'11111111-2222-4333-8444-555555555555',
 attempt:1,accountId:'99999999-2222-4333-8444-555555555555',
 action:'reconcile_subscription',originalTransactionId:'1001',transactionId:'1002'};
const receiptId='22222222-3333-4444-8555-666666666666';
function setup(){
 const calls=[];
 const state={claim:{...task},finish:'done',failed:false,commit:'COMMIT',multiple:false};
 const client={
  async query(sql,args){
   calls.push([sql,args]);
   if(sql==='COMMIT'){if(state.failed)throw Error('SECRET_COMMIT_FAILURE');return {command:state.commit}}
   if(sql.includes('apple_notification_claim_kind_candidate'))return {rows:state.multiple?[{claim:state.claim},{claim:state.claim}]:[{claim:state.claim}]};
   if(sql.includes('apple_notification_claim_candidate'))return {rows:state.multiple?[{claim:state.claim},{claim:state.claim}]:[{claim:state.claim}]};
   if(sql.includes('apple_notification_finish_candidate'))return {rows:[{state:state.finish}]};
   return {command:sql};
  },
  release:discard=>calls.push(['release',discard]),
 };
 const pool={connect:async()=>client};
 const store=createAppleNotificationTaskStore({config:{enabled:true,supabaseUrl:stage,workerReleased:true},pool});
 return {calls,state,pool,store};
}
test('claim is returned only after durable COMMIT with exact leased work identity',async()=>{
 const x=setup();
 assert.deepEqual(await x.store.claimNext(),task);
 assert.deepEqual(x.calls[0],['BEGIN',undefined]);
 assert.ok(x.calls.some(c=>c[0].includes('apple_notification_claim_candidate')));
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('no pending tasks is a committed idle result, not a synthetic lease',async()=>{
 const x=setup();x.state.claim=null;
 assert.equal(await x.store.claimNext(),null);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('verified receipt is bound to the exact lease when marking work done',async()=>{
 const x=setup();
 assert.equal(await x.store.finish(task,{decision:'done',receiptId}),'done');
 const call=x.calls.find(c=>c[0].includes('apple_notification_finish_candidate'));
 assert.deepEqual(call[1],[task.notificationId,1,task.leaseToken,'done',receiptId,false,null]);
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
});
test('no-effect retry must be explicit, bounded by SQL attempts and fail closed',async()=>{
 const x=setup();x.state.finish='ready';
 assert.equal(await x.store.finish(task,{decision:'retry',verifiedNoEffect:true,error:'provider_unavailable'}),'ready');
 x.calls.length=0;
 for(const instruction of [
  {decision:'retry',verifiedNoEffect:false,error:'provider_unavailable'},
  {decision:'done',receiptId:'wrong'},
  {decision:'done',receiptId,error:'owner_mismatch'},
  {decision:'review',receiptId},
  {decision:'retry',verifiedNoEffect:true,error:'SECRET'},
  {decision:'grant'}
 ])await assert.rejects(x.store.finish(task,instruction),/QUEUE_UNAVAILABLE/);
 assert.equal(x.calls.length,0);
});
test('unknown commit, DB failure or invalid SQL receipt never acknowledges success',async()=>{
 for(const patch of [{failed:true},{commit:'ROLLBACK'},{multiple:true}]){
  const x=setup();Object.assign(x.state,patch);
  await assert.rejects(x.store.claimNext(),/QUEUE_UNAVAILABLE/);
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
 const x=setup();x.state.finish='ready';
 await assert.rejects(x.store.finish(task,{decision:'done',receiptId}),/QUEUE_UNAVAILABLE/);
 assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
 assert.deepEqual(x.calls.at(-1),['release',true]);
});
test('stale, invalid or cross-account task cannot initiate a database transaction',async()=>{
 const x=setup();
 for(const patch of [{notificationId:'other'},{leaseToken:'other'},
  {accountId:'other'},{revision:-1},{attempt:6},{transactionId:'SECRET'},
  {originalTransactionId:'SECRET'},{action:'grant'}]){
  await assert.rejects(x.store.finish({...task,...patch},{decision:'review'}),/QUEUE_UNAVAILABLE/);
 }
 assert.equal(x.calls.length,0);
});
test('stage and release gates are mandatory; no production task worker',()=>{
 const x=setup();
 for(const config of [{enabled:false,supabaseUrl:stage,workerReleased:true},
  {enabled:true,supabaseUrl:stage,workerReleased:false},
  {enabled:true,supabaseUrl:'https://example.invalid',workerReleased:true}]){
  assert.throws(()=>createAppleNotificationTaskStore({config,pool:x.pool}),/WORKER_DISABLED/);
 }
});

test('permanent-only worker only claims transaction tasks and never Supporter',async()=>{
 const x=setup();
 const result=await x.store.claimNext('reconcile_subscription');
 assert.equal(result.action,'reconcile_subscription');
 const claim=x.calls.find(row=>String(row[0]).includes('apple_notification_claim_kind_candidate'));
 assert.deepEqual(claim[1],['reconcile_subscription']);
 x.calls.length=0;
 x.state.claim={...task,action:'reconcile_subscription'};
 await assert.rejects(x.store.claimNext('reconcile_transaction'),/QUEUE_UNAVAILABLE/);
 assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
 x.calls.length=0;
 await assert.rejects(x.store.claimNext('unknown'),/QUEUE_UNAVAILABLE/);
 assert.equal(x.calls.length,0);
});
