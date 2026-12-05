import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleNotificationReceiptRecovery} from './notification-receipt-recovery.mjs';

const stage='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const notificationId='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const receiptId='22222222-3333-4444-8555-666666666666';
function fixture(){
 const calls=[];
 const state={candidate:notificationId,output:{status:'recovered',notificationId,receiptId},
  failScan:false,failRecover:false,commit:'COMMIT',failCommit:false,multi:false};
 const pool={connect:async()=>({async query(sql,args){
   calls.push([sql,args]);
   if(sql.includes('current_user::text'))return {rows:state.identity??[{role_name:'veldryn_apple_notification_recovery_candidate',login_name:'veldryn_apple_notification_recovery_login'}]};
   if(sql==='COMMIT'){
    if(state.failCommit)throw Error('SECRET_COMMIT_STATUS');
    return {command:state.commit};
   }
   if(sql.includes('apple_notification_recover_receipt_candidate')){
    if(state.failRecover)throw Error('SECRET_PRIVATE_SQL');
    return {rows:state.multi?[{outcome:state.output},{outcome:state.output}]:[{outcome:state.output}]};
   }
   if(sql.includes("private.apple_notification_recovery_scan_candidate")){
    if(state.failScan)throw Error('SECRET_INBOX_SQL');
    return {rows:state.candidate===null?[]:[{notification_id:state.candidate}]};
   }
   return {command:sql};
  },release:discard=>calls.push(['release',discard])})};
 const config={enabled:true,supabaseUrl:stage,workerReleased:true,receiptRecoveryVerified:true,recoveryIdentityVerified:true};
 const create=()=>createAppleNotificationReceiptRecovery({config,pool});
 return {calls,state,pool,config,create};
}
test('recover an orphaned committed receipt only after a confirmed COMMIT',async()=>{
 const x=fixture();assert.deepEqual(await x.create().recover(notificationId),
  {status:'recovered',notificationId,receiptId});
 const query=x.calls.find(row=>String(row[0]).includes('apple_notification_recover_receipt_candidate'));
 assert.deepEqual(query[1],[notificationId]);
 assert.ok(x.calls.every(c=>!JSON.stringify(c).includes('signedPayload')));
 assert.deepEqual(x.calls.at(-2),['COMMIT',undefined]);
 assert.deepEqual(x.calls.at(-1),['release',false]);
});
test('recovery scan is server-only and invokes the SQL guard rather than repeating settlement',async()=>{
 const x=fixture();const result=await x.create().runOnce();
 assert.deepEqual(result,{status:'recovered',notificationId,receiptId});
 const actions=x.calls.map(c=>c[0]);
 assert.ok(actions.find(a=>String(a).includes('private.apple_notification_recovery_scan_candidate')));
 assert.ok(actions.find(a=>String(a).includes('apple_notification_recover_receipt_candidate')));
 assert.equal(actions.filter(a=>a==='COMMIT').length,2);
 assert.ok(actions.every(a=>!String(a).includes('apple_notification_commit_supporter_candidate')));
 assert.ok(actions.every(a=>!String(a).includes('apple_notification_commit_permanent_candidate')));
});
test('no pending committed receipts yields idle, without a second private DB call',async()=>{
 const x=fixture();x.state.candidate=null;
 assert.deepEqual(await x.create().runOnce(),{status:'idle'});
 assert.equal(x.calls.filter(c=>String(c[0]).includes('apple_notification_recover_receipt_candidate')).length,0);
});
test('already done is idempotent and a missing receipt stays manual review',async()=>{
 const x=fixture();x.state.output={status:'already_done',notificationId,receiptId};
 assert.deepEqual(await x.create().recover(notificationId),
  {status:'already_done',notificationId,receiptId});
 x.state.output={status:'receipt_missing',notificationId};
 assert.deepEqual(await x.create().recover(notificationId),
  {status:'receipt_missing',notificationId});
});
test('invalid input and forged SQL outcomes fail without returning successful receipt',async()=>{
 const x=fixture();
 await assert.rejects(x.create().recover('wrong'),/APPLE_NOTIFICATION_RECOVERY_UNAVAILABLE/);
 assert.equal(x.calls.length,0);
 for(const patch of [
  {receiptId:'wrong'},{notificationId:'different'},{status:'granted'},
  {status:'recovered',receiptId:undefined}
 ]){
  x.state.output={status:'recovered',notificationId,receiptId,...patch};
  await assert.rejects(x.create().recover(notificationId),/APPLE_NOTIFICATION_RECOVERY_UNAVAILABLE/);
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
  x.calls.length=0;
 }
 x.state.output={status:'recovered',notificationId,receiptId};x.state.multi=true;
 await assert.rejects(x.create().recover(notificationId),/APPLE_NOTIFICATION_RECOVERY_UNAVAILABLE/);
});
test('DB errors, unknown COMMIT and invalid scan output fail closed and discard pool connection',async()=>{
 for(const patch of [{failScan:true},{failRecover:true},{failCommit:true},{commit:'ROLLBACK'},
  {candidate:'not-a-uuid'}]){
  const x=fixture();Object.assign(x.state,patch);
  await assert.rejects(x.create().runOnce(),/APPLE_NOTIFICATION_RECOVERY_UNAVAILABLE/);
  assert.deepEqual(x.calls.at(-1),['release',true]);
 }
});
test('worker recovery is hard-disabled outside approved Sandbox role and readiness',()=>{
 const x=fixture();
 for(const patch of [{enabled:false},{workerReleased:false},
  {receiptRecoveryVerified:false},{recoveryIdentityVerified:false},{supabaseUrl:'https://example.invalid'}]){
  assert.throws(()=>createAppleNotificationReceiptRecovery({
   config:{...x.config,...patch},pool:x.pool
  }),/APPLE_NOTIFICATION_RECOVERY_DISABLED/);
 }
});

test('wrong recovery database identity cannot scan or recover a receipt',async()=>{
 for(const identity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_notification_recovery_candidate',login_name:'postgres'}],
  [{role_name:'postgres',login_name:'veldryn_apple_notification_recovery_login'}],
  [{role_name:'veldryn_apple_notification_queue_candidate',login_name:'veldryn_apple_notification_queue_login'}]]){
  const x=fixture();x.state.identity=identity;
  await assert.rejects(x.create().runOnce(),/RECOVERY_UNAVAILABLE/);
  await assert.rejects(x.create().recover(notificationId),/RECOVERY_UNAVAILABLE/);
  assert.ok(!x.calls.some(c=>String(c[0]).includes('private.apple_notification_')));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
  assert.ok(x.calls.some(c=>c[0]==='ROLLBACK'));
 }
});
test('bounded scan can continue after an explicitly supplied failed notification ID',async()=>{
 const x=fixture();
 const after='00000000-0000-4000-8000-000000000001';
 assert.equal((await x.create().runOnce(after)).status,'recovered');
 assert.deepEqual(x.calls.find(c=>String(c[0]).includes('apple_notification_recovery_scan_candidate'))[1],[after]);
 x.calls.length=0;
 await assert.rejects(x.create().runOnce('bad'),/RECOVERY_UNAVAILABLE/);
 assert.equal(x.calls.length,0);
 await assert.rejects(x.create().runOnce(notificationId),/RECOVERY_UNAVAILABLE/);
 assert.ok(!x.calls.some(c=>String(c[0]).includes('apple_notification_recover_receipt_candidate')));
});
