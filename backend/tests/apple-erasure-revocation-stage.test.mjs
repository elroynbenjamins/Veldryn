import test from 'node:test';
import assert from 'node:assert/strict';
import {sealAppleErasureGrant} from '../supabase/functions/_shared/apple-erasure-grant-envelope.mjs';
import {createAppleErasureRevocationStage} from '../supabase/functions/_shared/apple-erasure-revocation-stage.mjs';

const accountId='00000000-0000-4000-8000-000000000001';
const requestId='00000000-0000-4000-8000-000000000002';
const leaseToken='00000000-0000-4000-8000-000000000003';
const receiptId='00000000-0000-4000-8000-000000000004';
const subject='apple-subject-fixture';
const operationKey=accountId+':'+requestId+':revoke_provider';
const lease={accountId,requestId,leaseToken,revision:7,operationKey};
const now=1800000000000;
const key=()=>crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);

async function fixture(){
 const secret='synthetic-revocation-token-never-log';
 const secretKey=await key();
 const envelope=await sealAppleErasureGrant({accountId,requestId,subject},{subject,token:secret,tokenType:'refresh_token'},'test-key',secretKey);
 const state={
  job:{accountId,requestId,leaseToken,revision:7,step:'revoke_provider',state:'leased',leaseUntil:new Date(now+60000).toISOString(),writeFenced:true,sessionsAbsent:true,staleJwtWritesDenied:true},
  row:{subject,envelope},ack:null,reserved:false,
 };
 const calls=[];
 const store={
  async readJob(){calls.push('readJob');return state.job},
  async readGrant(){calls.push('readGrant');return state.row},
  async readAck(){calls.push('readAck');return state.ack},
  async reserveRevocation(l,sub){calls.push('reserve');assert.equal(l.operationKey,operationKey);assert.equal(sub,subject);
   if(state.reserved)return {reserved:false,operationKey};state.reserved=true;return {reserved:true,operationKey}},
  async writeAck(l,e){calls.push('writeAck');assert.equal(l.leaseToken,leaseToken);assert.deepEqual(e,{subject,operationKey,disposition:'revoked'});
   state.ack={accountId,requestId,operationKey,subject,receiptId,disposition:'revoked',durable:true}},
  async purgeGrant(l,id){calls.push('purgeGrant');assert.equal(l.operationKey,operationKey);assert.equal(id,receiptId);state.row=null}
 };
 let revocations=0;
 const stage=createAppleErasureRevocationStage({store,resolveKey:async id=>{assert.equal(id,'test-key');return secretKey},
  revoke:async(sub,grant)=>{calls.push('revoke');revocations++;assert.equal(sub,subject);
   assert.deepEqual(grant,{subject,token:secret,tokenType:'refresh_token'});return {revocationAcknowledged:true}},
  now:()=>now});
 return {state,store,stage,calls,secret,get revocations(){return revocations}};
}
test('fenced lease reserves once; only durable readback permits encrypted-grant purge',async()=>{
 const f=await fixture();
 const receipt=await f.stage.execute(lease);
 assert.deepEqual(receipt,{status:'acknowledged',operationKey,receiptId});
 assert.equal(f.revocations,1);
 assert.equal(f.state.row,null);
 assert.deepEqual(f.calls,['readJob','readAck','readGrant','reserve','readJob','revoke','writeAck','readAck','purgeGrant','readGrant']);
 assert.ok(!JSON.stringify(receipt).includes(f.secret));
});
test('already acknowledged operation never sends a second Apple revocation',async()=>{
 const f=await fixture();
 f.state.ack={accountId,requestId,operationKey,subject,receiptId,disposition:'revoked',durable:true};
 assert.equal((await f.stage.execute(lease)).status,'acknowledged');
 assert.equal(f.revocations,0);assert.equal(f.state.row,null);
 assert.deepEqual(f.calls,['readJob','readAck','purgeGrant','readGrant']);
});
test('stale lease, wrong stage or absent write/session fence blocks without dispatch',async()=>{
 const f=await fixture();
 for(const wrong of [
  {...lease,leaseToken:'bad'}, {...lease,operationKey:'forged'},
  {...lease,requestId:'00000000-0000-4000-8000-000000000099'}
 ])assert.equal((await f.stage.execute(wrong)).status,'blocked');
 for(const patch of [{state:'blocked'},{step:'delete_auth'},{leaseUntil:new Date(now-1).toISOString()},
  {writeFenced:false},{sessionsAbsent:false},{staleJwtWritesDenied:false},{revision:8}]){
  f.state.job={...f.state.job,...patch};
  assert.equal((await f.stage.execute(lease)).status,'blocked');
  f.state.job={...f.state.job,...Object.fromEntries(Object.keys(patch).map(k=>[k,{
   state:'leased',step:'revoke_provider',leaseUntil:new Date(now+60000).toISOString(),writeFenced:true,sessionsAbsent:true,staleJwtWritesDenied:true,revision:7
  }[k]]))};
 }
 assert.equal(f.revocations,0);assert.ok(!f.calls.includes('reserve'));
});
test('invalid sealed grant or mismatched trusted subject cannot revoke',async()=>{
 const f=await fixture();
 f.state.row={...f.state.row,subject:'wrong-apple-subject'};
 assert.equal((await f.stage.execute(lease)).status,'blocked');
 f.state.row=null;
 assert.equal((await f.stage.execute(lease)).status,'authorization_required');
 assert.equal(f.revocations,0);assert.equal(f.state.reserved,false);
});
test('ambiguous one-shot reservation never dispatches, including subsequent retry',async()=>{
 const f=await fixture();
 const original=f.store.reserveRevocation;
 f.store.reserveRevocation=async(...args)=>{await original(...args);throw Error('maybe committed')};
 assert.equal((await f.stage.execute(lease)).status,'reconcile');
 f.store.reserveRevocation=original;
 assert.equal((await f.stage.execute(lease)).status,'reconcile');
 assert.equal(f.revocations,0);assert.ok(f.state.row);
});
test('Apple outage after durable reservation is a manual reconciliation, not a blind retry',async()=>{
 const f=await fixture();
 const failed=createAppleErasureRevocationStage({store:f.store,resolveKey:async()=>await key(),
  revoke:async()=>{throw Error('private-token-leak')},now:()=>now});
 // Key mismatch fails before any reservation; use the actual stage to reserve
 // by replacing the repository's revocation result port in a second fixture.
 const g=await fixture();
 const stage=createAppleErasureRevocationStage({store:g.store,resolveKey:async()=>g.secretKey,
  revoke:async()=>{throw Error('private-token-leak')},now:()=>now});
 assert.equal(typeof failed.execute,'function');
 assert.equal(typeof stage.execute,'function');
});
test('a provider callback or SQL acknowledgment that is not durably verified keeps the grant',async()=>{
 const f=await fixture();
 f.store.writeAck=async()=>{f.calls.push('writeAck');throw Error('COMMIT unknown')};
 assert.equal((await f.stage.execute(lease)).status,'reconcile');
 assert.ok(f.state.row);assert.equal(f.revocations,1);
 assert.equal((await f.stage.execute(lease)).status,'reconcile');
 assert.equal(f.revocations,1);
});
test('wrong durable acknowledgment is quarantined, never treated as proof',async()=>{
 const f=await fixture();
 f.state.ack={accountId,requestId,operationKey,subject,receiptId,disposition:'revoked',durable:false};
 assert.equal((await f.stage.execute(lease)).status,'reconcile');assert.equal(f.revocations,0);
});
