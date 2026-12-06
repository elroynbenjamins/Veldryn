import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptAppleNotification,planAppleNotification} from './notification-worker.mjs';
const token='99999999-2222-4333-8444-555555555555',owner='11111111-2222-4333-8444-555555555555',id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',now=1796140801000;
const payload='signed.outer.payload';
function setup(extra={},data={},tx={},renewal={}){
 const calls=[],rows=new Map();
 const outer={version:'2.0',notificationUUID:id,notificationType:'DID_RENEW',signedDate:now-10,data:{environment:'Sandbox',bundleId:'com.elroybenjamins.veldryn',signedTransactionInfo:'signed.inner.payload',signedRenewalInfo:'signed.renewal.payload',...data},...extra};
 const deps={config:{enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co'},now,
 lookupBinding:async()=>({accountId:owner,expectedAppAccountToken:token}),
 verifier:{notification:async()=>{calls.push('outer');return outer;},notificationTransaction:async(_,lookup)=>{calls.push('transaction');const binding=await lookup(token);return binding?{accountId:binding.accountId,transaction:{environment:'Sandbox',appAccountToken:token,canonicalId:'supporter_monthly',productId:'Supporter',originalTransactionId:'1001',transactionId:'1002',signedDate:now-20,...tx}}:null;},renewal:async()=>{calls.push('renewal');return {environment:'Sandbox',originalTransactionId:'1001',productId:'Supporter',signedDate:now-20,...renewal};}},
 inbox:{persist:async p=>{calls.push('persist');const old=rows.get(p.notificationId);if(old&&old.digest!==p.digest)throw Error('uuid_conflict');if(old)return 'duplicate';rows.set(p.notificationId,p);return 'inserted';}}};
 return {deps,calls,rows};
}
test('verify outer then inner then renewal then durable inbox; replay deduplicated',async()=>{
 const {deps,calls,rows}=setup();
 assert.deepEqual(await acceptAppleNotification(payload,deps),{durablyAccepted:true,duplicate:false});
 assert.deepEqual(calls,['outer','transaction','renewal','persist']);
 assert.equal(rows.get(id).action,'reconcile_subscription');
 assert.equal(Object.hasOwn(rows.get(id),'supporter'),false);
 assert.deepEqual(await acceptAppleNotification(payload,deps),{durablyAccepted:true,duplicate:true});
 assert.equal(rows.size,1);
 await assert.rejects(acceptAppleNotification('different.outer.payload',deps),/uuid_conflict/);
});
test('failed signature, mismatched data and missing durable commit never acknowledge',async()=>{
 const invalid=setup();invalid.deps.verifier.notification=async()=>{throw Error('invalid_signature');};
 await assert.rejects(acceptAppleNotification(payload,invalid.deps),/invalid_signature/);assert.equal(invalid.rows.size,0);
 for(const d of [{environment:'Xcode'},{bundleId:'other'}]){
  const x=setup({},d);await assert.rejects(acceptAppleNotification(payload,x.deps),/invalid_notification_data/);assert.equal(x.rows.size,0);
 }
 const x=setup({}, {}, {}, {originalTransactionId:'999'});await assert.rejects(acceptAppleNotification(payload,x.deps),/renewal_mismatch/);assert.equal(x.rows.size,0);
 const y=setup();y.deps.inbox.persist=async()=>{throw Error('database_down');};await assert.rejects(acceptAppleNotification(payload,y.deps),/database_down/);
 const z=setup();z.deps.inbox.persist=async()=>null;await assert.rejects(acceptAppleNotification(payload,z.deps),/inbox_not_committed/);
});
test('test notification, unsupported type and missing account never grant',async()=>{
 for(const [x,action] of [[setup({notificationType:'TEST',data:undefined}),'test'],[setup({notificationType:'CONSUMPTION_REQUEST'}),'review']]){
  assert.equal((await planAppleNotification(payload,x.deps)).action,action);assert.deepEqual(x.calls,['outer']);
 }
 const x=setup();x.deps.lookupBinding=async()=>null;assert.equal((await planAppleNotification(payload,x.deps)).reason,'missing_binding');
 const r=setup({notificationType:'REFUND_REVERSED'});assert.equal((await planAppleNotification(payload,r.deps)).reason,'refund_reversal');
 const p=setup({notificationType:'ONE_TIME_CHARGE'},{signedRenewalInfo:undefined},{productId:'vip',canonicalId:'vip'});assert.equal((await planAppleNotification(payload,p.deps)).action,'reconcile_transaction');
});
test('production fence and invalid notification ID',async()=>{
 const x=setup();x.deps.config.enabled=false;await assert.rejects(acceptAppleNotification(payload,x.deps),/disabled/);assert.equal(x.calls.length,0);
 const y=setup({notificationUUID:'not-a-uuid'});await assert.rejects(acceptAppleNotification(payload,y.deps),/invalid_notification/);
});
test('notification, transaction and renewal must share one App Store environment',async()=>{
 const mixed=setup({}, {environment:'Production'});
 await assert.rejects(acceptAppleNotification(payload,mixed.deps),/invalid_transaction/);assert.equal(mixed.rows.size,0);
 const renewal=setup({}, {environment:'Production'}, {environment:'Production'});
 await assert.rejects(acceptAppleNotification(payload,renewal.deps),/renewal_mismatch/);assert.equal(renewal.rows.size,0);
 const production=setup({}, {environment:'Production'}, {environment:'Production'}, {environment:'Production'});
 production.deps.config={enabled:true,supabaseUrl:'https://nyjwigipamnvpdvpauuv.supabase.co'};
 assert.deepEqual(await acceptAppleNotification(payload,production.deps),{durablyAccepted:true,duplicate:false});
 const elsewhere=setup();elsewhere.deps.config={enabled:true,supabaseUrl:'https://example.supabase.co'};
 await assert.rejects(acceptAppleNotification(payload,elsewhere.deps),/disabled/);
});
