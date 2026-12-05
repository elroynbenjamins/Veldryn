import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleSettlementDatabase} from './settlement-db.mjs';
const now=1800000000000;
const a='00000000-0000-4000-8000-000000000001',s='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003';
const owner={accountId:a,sessionId:s,expectedAppAccountToken:t,live:true,writeFenced:false};
const tx={store:'apple',environment:'Sandbox',productId:'vip',canonicalId:'vip',transactionId:'101',originalTransactionId:'101',appAccountToken:t,purchaseDate:now-1000,signedDate:now,expiresDate:null,revocationDate:null};
const receipt={accountId:a,transactionId:'101',productId:'vip',disposition:'delivered'};
function setup(){
 const calls=[];
 const state={receipt,commit:'COMMIT',failCommit:false,seq:'7'};
 const makePool=kind=>({connect:async()=>({query:async(sql,args)=>{
  calls.push([sql,args]);
  if(sql.includes('current_user::text'))return {rows:state.identity??[{role_name:`veldryn_apple_interactive_${kind}_candidate`,login_name:`veldryn_apple_interactive_${kind}_login`}]};
  if(sql==='COMMIT'){if(state.failCommit)throw Error('SECRET');return {command:state.commit}}
  if(sql.includes('allocate_subscription'))return {rows:[{sequence_id:state.seq}]};
  if(sql.includes('settlement_candidate')||sql.includes('commit_subscription_candidate'))return {rows:[{receipt:state.receipt}]};
  return {command:sql};
 },release:discard=>calls.push(['release',discard])})});
 const config={enabled:true,supabaseUrl:'https://iqfmmpvwanvvmxcftfxw.supabase.co',supporterConfirmed:true,interactiveIdentityVerified:true};
 const permanentPool=makePool('permanent'),supporterPool=makePool('supporter');
 return {db:createAppleSettlementDatabase({config,permanentPool,supporterPool,now:()=>now}),state,calls,config,permanentPool,supporterPool};
}
test('permanent receipt appears only after confirmed COMMIT',async()=>{
 const {db,calls}=setup();
 assert.deepEqual(await db.commitVerifiedSettlement({owner,transaction:tx,subscription:null}),{...receipt,durablyCommitted:true});
 assert.equal(calls[0][0],'BEGIN');assert.equal(calls.at(-2)[0],'COMMIT');assert.deepEqual(calls.at(-1),['release',false]);
 const q=calls.find(x=>x[0].includes('permanent_settlement_candidate'));
 assert.deepEqual(q[1],[a,s,t,'Sandbox','vip','101','101',now-1000,now,null]);
});
test('failed or rolled-back commit has no durable receipt and discards connection',async()=>{
 for(const patch of [{failCommit:true},{commit:'ROLLBACK'}]){
  const {db,state,calls}=setup();Object.assign(state,patch);
  await assert.rejects(db.commitVerifiedSettlement({owner,transaction:tx,subscription:null}),{message:'commit_unconfirmed'});
  assert.deepEqual(calls.at(-1),['release',true]);assert.equal(calls.filter(x=>x[0]==='COMMIT').length,1);
 }
});
test('mismatched receipt rolls back without committing',async()=>{
 const {db,state,calls}=setup();state.receipt={...receipt,accountId:s};
 await assert.rejects(db.commitVerifiedSettlement({owner,transaction:tx,subscription:null}),/database_unavailable/);
 assert.ok(calls.some(x=>x[0]==='ROLLBACK'));assert.ok(!calls.some(x=>x[0]==='COMMIT'));
});
test('sequence is safely parsed and committed before returning',async()=>{
 const {db,state,calls}=setup(),binding={accountId:a,sessionId:s,appAccountToken:t,originalTransactionId:'101'};
 assert.equal(await db.allocateSequence(binding),7);assert.equal(calls.at(-2)[0],'COMMIT');
 state.seq='9007199254740993';await assert.rejects(db.allocateSequence(binding),/database_unavailable/);
 assert.equal(calls.at(-2)[0],'ROLLBACK');
});
test('Supporter passes verified evidence and refuses historical mismatch',async()=>{
 const {db,state,calls}=setup();const transaction={...tx,productId:'Supporter',canonicalId:'supporter_monthly',expiresDate:now+1000};
 const subscription={transaction,renewal:{environment:'Sandbox',originalTransactionId:'101',productId:'Supporter',autoRenewProductId:'Supporter',autoRenewStatus:1,signedDate:now},status:1,requestSequence:7,observedAt:now};
 state.receipt={...receipt,productId:'Supporter'};
 assert.equal((await db.commitVerifiedSettlement({owner,transaction,subscription})).durablyCommitted,true);
 const q=calls.find(x=>x[0].includes('commit_subscription_candidate'));assert.equal(q[1][4],7);assert.equal(q[1][11],1);
 calls.length=0;await assert.rejects(db.commitVerifiedSettlement({owner,transaction,subscription:{...subscription,transaction:{...transaction,transactionId:'102'}}}),/historical_subscription_review/);assert.equal(calls.length,0);
});
test('fenced owner never opens a database transaction',async()=>{
 const {db,calls}=setup();
 await assert.rejects(db.commitVerifiedSettlement({owner:{...owner,writeFenced:true},transaction:tx,subscription:null}),/invalid_binding/);
 assert.equal(calls.length,0);
});

test('wrong product writer or privileged login cannot allocate or settle',async()=>{
 for(const identity of [[],[{role_name:'postgres',login_name:'postgres'}],
  [{role_name:'veldryn_apple_interactive_permanent_candidate',login_name:'postgres'}],
  [{role_name:'veldryn_apple_notification_queue_candidate',login_name:'veldryn_apple_notification_queue_login'}]]){
  const x=setup();x.state.identity=identity;
  await assert.rejects(x.db.commitVerifiedSettlement({owner,transaction:tx,subscription:null}),/database_unavailable/);
  await assert.rejects(x.db.allocateSequence({accountId:a,sessionId:s,appAccountToken:t,originalTransactionId:'101'}),/database_unavailable/);
  assert.ok(!x.calls.some(c=>String(c[0]).includes('private.apple_')));
  assert.ok(!x.calls.some(c=>c[0]==='COMMIT'));
 }
});
test('unverified or shared product pool cannot construct interactive settlement',()=>{
 const x=setup();
 assert.throws(()=>createAppleSettlementDatabase({config:x.config,permanentPool:x.permanentPool,supporterPool:x.permanentPool}),/database_configuration/);
 assert.throws(()=>createAppleSettlementDatabase({config:{...x.config,interactiveIdentityVerified:false},permanentPool:x.permanentPool,supporterPool:x.supporterPool}),/database_configuration/);
});
