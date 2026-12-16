import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppleErasurePostgresStore,createAppleErasureCaptureStore} from '../supabase/functions/_shared/apple-erasure-postgres-store.mjs';

const accountId='00000000-0000-4000-8000-000000000001';
const requestId='00000000-0000-4000-8000-000000000002';
const leaseToken='00000000-0000-4000-8000-000000000003';
const receiptId='00000000-0000-4000-8000-000000000004';
const operationKey=accountId+':'+requestId+':revoke_provider';
const lease={accountId,requestId,leaseToken,revision:7,operationKey};
const subject='apple-fixture';
const envelope={version:1,keyId:'fixture',nonce:'aaaaaaaaaaaaaaaa',ciphertext:'aaaaaaaaaaaaaaaaaaaaaaaa'};
const identity={accountId,complete:true,linkedApple:true,appleSubject:subject};
const coverage={accountId,allWritersFenced:true,staleJwtWritesDenied:true};

function fixture(){
 const calls=[];
 const state={job:{account_id:accountId,request_id:requestId,revision:'7',state:'leased',step_index:3,lease_token:leaseToken,lease_until:new Date(Date.now()+60000),fenced:true,sessions_absent:true},
  grant:{subject,envelope},ack:null,reserved:false};
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  assert.ok(sql.includes('$1::uuid'),'parameterized SQL required');
  assert.equal(args[0],accountId);assert.equal(args[1],requestId);
  if(sql.includes('from private.account_erasure_jobs_candidate'))return {rows:[state.job]};
  if(sql.includes('apple_erasure_read_grant_candidate'))return {rows:[{grant:state.grant}]};
  if(sql.includes('apple_erasure_read_ack_candidate'))return {rows:[{ack:state.ack}]};
  if(sql.includes('apple_erasure_reserve_candidate')){
   const reserved=!state.reserved&&args[4]===subject;state.reserved ||=reserved;
   return {rows:[{reservation:{reserved,operationKey}}]};
  }
  if(sql.includes('apple_erasure_record_ack_candidate')){
   state.ack={accountId,requestId,operationKey,subject,receiptId,durable:true,disposition:'revoked'};
   return {rows:[{recorded:null}]};
  }
  if(sql.includes('apple_erasure_purge_candidate')){state.grant=null;return {rows:[{purged:null}]};}
  throw Error('unexpected SQL');
 }};
 const readers={getIdentityInventory:async()=>identity,verifyWriteCoverage:async()=>coverage};
 const make=(overrides={})=>createAppleErasurePostgresStore({pool,...readers,newReceiptId:()=>receiptId,...overrides});
 return {calls,state,pool,make};
}
test('real candidate SQL bridge requires owner-scoped parameters and independent trusted readers',async()=>{
 const f=fixture(),store=f.make();
 const j=await store.readJob(lease);
 assert.equal(j.appleSubject,subject);assert.equal(j.identityInventoryVerified,true);
 assert.equal(j.staleJwtWritesDenied,true);assert.equal(j.sessionsAbsent,true);
 assert.equal(j.step,'revoke_provider');assert.equal(j.leaseToken,leaseToken);
 assert.deepEqual(await store.readGrant(lease),{subject,envelope});
 assert.equal((await store.reserveRevocation(lease,subject)).reserved,true);
 assert.equal((await store.reserveRevocation(lease,subject)).reserved,false);
 await store.writeAck(lease,{subject,operationKey,disposition:'revoked'});
 assert.equal((await store.readAck(lease)).receiptId,receiptId);
 await store.purgeGrant(lease,receiptId);
 assert.equal(await store.readGrant(lease),null);
 assert.ok(f.calls.every(c=>c.args[0]===accountId&&c.args[1]===requestId));
 assert.deepEqual(f.calls.filter(c=>c.sql.includes('apple_erasure_record_ack_candidate'))[0].args,
  [accountId,requestId,7,leaseToken,receiptId]);
});
test('unknown or unverified identity and JWT fence cannot authorize provider stage',async()=>{
 const f=fixture();
 for(const overrides of [
  {getIdentityInventory:async()=>({...identity,accountId:'other'})},
  {getIdentityInventory:async()=>({...identity,complete:false})},
  {getIdentityInventory:async()=>({...identity,linkedApple:false})},
  {verifyWriteCoverage:async()=>({...coverage,staleJwtWritesDenied:false})},
  {verifyWriteCoverage:async()=>({...coverage,allWritersFenced:false})}
 ]){const j=await f.make(overrides).readJob(lease);
   assert.ok(j.identityInventoryVerified!==true||j.staleJwtWritesDenied!==true);
 }
 f.state.job.sessions_absent=false;assert.equal((await f.make().readJob(lease)).sessionsAbsent,false);
 f.state.job.fenced=false;assert.equal((await f.make().readJob(lease)).writeFenced,false);
});
test('invalid lease and receipt IDs never reach PostgreSQL',async()=>{
 const f=fixture(),store=f.make();
 await assert.rejects(store.readJob({...lease,operationKey:'forged'}),/ERASURE_VAULT_UNAVAILABLE/);
 await assert.rejects(store.reserveRevocation({...lease,revision:-1},subject),/ERASURE_VAULT_UNAVAILABLE/);
 await assert.rejects(store.purgeGrant(lease,'bad'),/ERASURE_VAULT_UNAVAILABLE/);
 await assert.rejects(store.writeAck(lease,{subject,operationKey,disposition:'pending'}),/ERASURE_VAULT_UNAVAILABLE/);
 assert.equal(f.calls.length,0);
});
test('malformed SQL receipt and unexpected row multiplicity fail closed',async()=>{
 const f=fixture();f.pool.query=async()=>({rows:[{},{}]});
 await assert.rejects(f.make().readGrant(lease),/ERASURE_VAULT_UNAVAILABLE/);
 const g=fixture();g.pool.query=async()=>({rows:[{reservation:{reserved:true,operationKey:'other'}}]});
 await assert.rejects(g.make().reserveRevocation(lease,subject),/ERASURE_VAULT_UNAVAILABLE/);
});

test('capture store uses owner-bound parameters and returns only a public challenge at issuance',async()=>{
 const session={accountId,sessionId:leaseToken},challengeId=receiptId,rawNonce='a'.repeat(64),expiresAt=new Date(Date.now()+300000).toISOString();
 const calls=[],receipt={committed:true,accountId,requestId,challengeId};
 const pool={query:async(sql,args)=>{
  calls.push({sql,args});
  assert.equal(args[0],accountId);assert.equal(args[1],session.sessionId);
  if(sql.includes('reserve_attempt'))return {rows:[{attempt:'allowed'}]};
  if(sql.includes('issue_challenge'))return {rows:[{challenge:{challengeId,rawNonce,expiresAt,subject}}]};
  if(sql.includes('consume_challenge'))return {rows:[{challenge:{...session,challengeId,rawNonce,requestId,subject,revision:7,consumed:true}}]};
  if(sql.includes('persist_challenge'))return {rows:[{receipt}]};
  if(sql.includes('challenge_receipt'))return {rows:[{receipt:{...receipt,subject}}]};
  throw Error('unexpected SQL');
 }};
 const store=createAppleErasureCaptureStore({pool,newChallengeId:()=>challengeId,newNonce:()=>rawNonce});
 assert.equal(await store.reserveAttempt(session,'capture'),'allowed');
 assert.deepEqual(await store.issueChallenge(session),{challengeId,rawNonce,expiresAt});
 assert.equal((await store.consumeChallenge({...session,challengeId})).subject,subject);
 assert.deepEqual(await store.persistGrant({...session,challengeId,requestId,revision:7,subject,envelope}),receipt);
 assert.deepEqual(await store.readCaptureReceipt({...session,challengeId}),receipt);
 assert.deepEqual(calls.map(x=>x.args),[[accountId,leaseToken,'capture'],[accountId,leaseToken,challengeId,rawNonce],[accountId,leaseToken,challengeId],[accountId,leaseToken,challengeId,requestId,7,subject,JSON.stringify(envelope)],[accountId,leaseToken,challengeId]]);
 await assert.rejects(store.issueChallenge({...session,sessionId:'bad'}),/ERASURE_VAULT_UNAVAILABLE/);
 assert.equal(calls.length,5);
});
