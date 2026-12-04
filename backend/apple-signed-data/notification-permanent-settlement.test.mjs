import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationPermanentSettlement} from './notification-permanent-settlement.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const task={notificationId:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
 revision:1,leaseToken:'11111111-2222-4333-8444-555555555555',
 accountId:'99999999-2222-4333-8444-555555555555',
 originalTransactionId:'1001',transactionId:'1002',action:'reconcile_transaction'};
const owner={accountId:task.accountId,expectedAppAccountToken:'00000000-0000-4000-8000-000000000003',
 verifiedServerSide:true,linkedAccount:true,anonymous:false,writeFenced:false};
const tx={store:'apple',environment:'Sandbox',productId:'vip',canonicalId:'vip',
 appAccountToken:owner.expectedAppAccountToken,transactionId:task.transactionId,
 originalTransactionId:task.originalTransactionId,purchaseDate:1800000000000,
 signedDate:1800000001000,revocationDate:null,expiresDate:null};
const proof={kind:'verified_provider_snapshot',notificationId:task.notificationId,
 accountId:task.accountId,eventTransactionId:task.transactionId,
 originalTransactionId:task.originalTransactionId,productId:'vip',
 status:null,renewal:null,currentTransaction:tx,evidenceDigest:'a'.repeat(64)};
const receipt={receiptId:'22222222-3333-4444-8555-666666666666',
 accountId:task.accountId,notificationId:task.notificationId,revision:1,
 transactionId:task.transactionId,originalTransactionId:task.originalTransactionId,
 productId:'vip',disposition:'delivered'};
function fixture(){
 const calls=[];
 const state={proof:structuredClone(proof),receipt:{...receipt},
  failCommit:false,commitCommand:'COMMIT',failSQL:false,rows:undefined,
  probeError:false,probeCount:0};
 const client={
  async query(sql,args){
   calls.push([sql,args]);
   if(sql.includes('current_user::text'))return {rows:state.identity??[{role_name:'veldryn_apple_permanent_writer_candidate',login_name:'veldryn_apple_permanent_writer_login'}]};
   if(sql==='COMMIT'){if(state.failCommit)throw Error('SECRET_COMMIT_OUTCOME');return {command:state.commitCommand}}
   if(sql.includes('apple_notification_commit_permanent_candidate')){
    if(state.failSQL)throw Error('SECRET_DB_ERROR');
    return {rows:state.rows??[{receipt:state.receipt}]};
   }
   return {command:sql};
  },
  release:discard=>calls.push(['release',discard])
 };
 const pool={connect:async()=>client};
 const probe={inspect:async()=>{state.probeCount++;if(state.probeError)throw Error('SECRET_PROVIDER');return state.proof}};
 const config={enabled:true,supabaseUrl:stage,workerReleased:true,writerIdentityVerified:true,permanentSettlementVerified:true};
 const create=()=>createAppleNotificationPermanentSettlement({config,pool,probe});
 return {calls,state,client,pool,probe,config,create};
}
test('verified permanent Apple purchase returns worker receipt only after matching SQL COMMIT',async()=>{
 const x=fixture();const result=await x.create()(task,owner);
 assert.deepEqual(result,{kind:'durably_committed',providerEvidenceVerified:true,
  ledgerCommitVerified:true,notificationId:task.notificationId,accountId:task.accountId,
  transactionId:task.transactionId,originalTransactionId:task.originalTransactionId,
  receiptId:receipt.receiptId});
 assert.equal(x.state.probeCount,1);
 const executed=x.calls.find(row=>row[0].includes('apple_notification_commit_permanent_candidate'));
 assert.deepEqual(executed[1],[task.notificationId,1,task.leaseToken,'vip','1002','1001',
  tx.purchaseDate,tx.signedDate,null,'a'.repeat(64)]);
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('revoked Apple permanent purchase receives a receipt but never a local entitlement grant',async()=>{
 const x=fixture();
 x.state.proof.currentTransaction={...tx,signedDate:1800000005000,revocationDate:1800000003000};
 x.state.receipt={...receipt,disposition:'not_entitled'};
 const result=await x.create()(task,owner);
 assert.equal(result.kind,'durably_committed');
 assert.equal(result.disposition,undefined);
 const args=x.calls.find(row=>row[0].includes('commit_permanent_candidate'))[1];
 assert.equal(args[8],1800000003000);
});
test('Supporter subscriptions and unsigned/no-current-state claims cannot trigger permanent SQL',async()=>{
 for(const patch of [
  {kind:'not_verified'},{evidenceDigest:'invalid'},{productId:'Supporter'},
  {status:1},{renewal:{}} ,{eventTransactionId:'wrong'},
  {currentTransaction:{...tx,transactionId:'wrong'}},
  {currentTransaction:{...tx,appAccountToken:task.accountId}},
  {currentTransaction:{...tx,revocationDate:1800000009000}}
 ]){
  const x=fixture();x.state.proof={...proof,...patch};
  await assert.rejects(x.create()(task,owner),/APPLE_PERMANENT_SETTLEMENT_UNAVAILABLE/);
  assert.equal(x.calls.length,0);
 }
 const x=fixture();
 await assert.rejects(x.create()({...task,action:'reconcile_subscription'},owner),/UNAVAILABLE/);
 assert.equal(x.state.probeCount,0);
});
test('anonymous, fenced or mismatched account cannot reach the SQL ledger',async()=>{
 for(const patch of [{anonymous:true},{linkedAccount:false},{writeFenced:true},
  {verifiedServerSide:false},{accountId:'invalid'},{expectedAppAccountToken:'other'}]){
  const x=fixture();await assert.rejects(x.create()(task,{...owner,...patch}),/UNAVAILABLE/);
  assert.equal(x.calls.length,0);
 }
});
test('unknown or conflicting SQL receipt cannot be used to finish the notification',async()=>{
 for(const patch of [{receiptId:'wrong'},{accountId:'other'},
  {notificationId:'other'},{revision:2},{transactionId:'2002'},
  {productId:'vipplus'},{disposition:'unknown'}]){
  const x=fixture();x.state.receipt={...receipt,...patch};
  await assert.rejects(x.create()(task,owner),/UNAVAILABLE/);
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('provider failure, SQL failure, ambiguous COMMIT cannot fake an acknowledgment',async()=>{
 const p=fixture();p.state.probeError=true;
 await assert.rejects(p.create()(task,owner),{message:'APPLE_PERMANENT_SETTLEMENT_UNAVAILABLE'});
 assert.equal(p.calls.length,0);
 for(const patch of [{failSQL:true},{failCommit:true},{commitCommand:'ROLLBACK'}]){
  const x=fixture();Object.assign(x.state,patch);
  await assert.rejects(x.create()(task,owner),/UNAVAILABLE/);
  assert.deepEqual(x.calls.at(-1),['release',true]);
  assert.ok(!JSON.stringify(x.calls).includes('SECRET'));
 }
});
test('only staging and complete trusted release attestation enables this internal adapter',()=>{
 const x=fixture();
 for(const patch of [{enabled:false},{workerReleased:false},{writerIdentityVerified:false},
  {permanentSettlementVerified:false},{supabaseUrl:'https://example.invalid'}]){
  assert.throws(()=>createAppleNotificationPermanentSettlement({
   config:{...x.config,...patch},pool:x.pool,probe:x.probe}),/DISABLED/);
 }
});

test('settlement requires the exact writer role AND login before any mutation',async()=>{
 for(const identity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_permanent_writer_candidate',login_name:'postgres'}],
  [{role_name:'postgres',login_name:'veldryn_apple_permanent_writer_login'}],
  [{role_name:'veldryn_apple_notification_preflight_candidate',login_name:'veldryn_apple_notification_preflight_login'}],
  [{role_name:'veldryn_apple_permanent_writer_candidate',login_name:'veldryn_apple_permanent_writer_login'},{}]]){
  const x=fixture();x.state.identity=identity;
  await assert.rejects(x.create()(task,owner),/UNAVAILABLE/);
  assert.ok(!x.calls.some(c=>String(c[0]).includes('apple_notification_commit_permanent_candidate')));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
