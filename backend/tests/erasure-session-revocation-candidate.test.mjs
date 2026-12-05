import test from 'node:test';
import assert from 'node:assert/strict';
import {createErasureSessionRevoker,createErasureSessionPostgresStore} from '../supabase/functions/_shared/erasure-session-revocation-candidate.mjs';
const a='00000000-0000-4000-8000-000000000001',r='00000000-0000-4000-8000-000000000002',t='00000000-0000-4000-8000-000000000003',s='00000000-0000-4000-8000-000000000004',id='00000000-0000-4000-8000-000000000005';
const lease={accountId:a,requestId:r,token:t,revision:7,step:'revoke_sessions',operationKey:a+':'+r+':revoke_sessions'};
function fixture(){
 const calls=[];let gone=false,reserved=false;
 const proof={...lease,leaseCurrent:true,writeFenced:true,allWriterPathsFenced:true,newSessionsDenied:true,staleJwtWritesDenied:true};
 const store={observe:async()=>({...proof,sessionsAbsent:gone,refreshTokensAbsent:gone}),reserveCommitted:async(l,sessionId)=>{calls.push('reserve');if(reserved)return {...l,sessionId,reservationId:id,reserved:false};reserved=true;return {...l,sessionId,reservationId:id,reserved:true}},recordVerified:async(l,e)=>{calls.push('record');assert.deepEqual(e,{serverVerified:true,sessionsRevoked:true,staleJwtWritesDenied:true,operationKey:l.operationKey,revision:l.revision});return true}};
 const admin={signOut:async(token,scope)=>{assert.equal(token,'a.b.c');assert.equal(scope,'global');calls.push('signOut');gone=true}};
 const verifyBearer=async()=>({accountId:a,sessionId:s,live:true});
 return {calls,store,admin,verifyBearer,proof,setGone:x=>{gone=x}};
}
const run=(f,opts={lease,bearer:'a.b.c'})=>createErasureSessionRevoker(f)(opts);
test('durable reservation before global signout, independent absence before record',async()=>{const f=fixture();assert.equal((await run(f)).status,'session_absence_recorded');assert.deepEqual(f.calls,['reserve','signOut','record']);});
test('already absent does not require token or dispatch',async()=>{const f=fixture();f.setGone(true);assert.equal((await run(f,{lease})).status,'session_absence_recorded');assert.deepEqual(f.calls,['record']);});
test('missing authorization and cross-account token fail closed',async()=>{const f=fixture();assert.equal((await run(f,{lease})).status,'fresh_authorization_required');f.verifyBearer=async()=>({accountId:r,sessionId:s,live:true});assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,[]);});
test('stale JWT, new sessions, writers or lease without affirmative proof block',async()=>{for(const key of ['staleJwtWritesDenied','newSessionsDenied','allWriterPathsFenced','writeFenced','leaseCurrent']){const f=fixture();f.proof[key]=false;assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,[]);}});
test('lost provider acknowledgment may still have effect, independently verified',async()=>{const f=fixture();f.admin.signOut=async()=>{f.calls.push('signOut');f.setGone(true);throw Error('PRIVATE_PROVIDER_ERROR');};assert.equal((await run(f)).status,'session_absence_recorded');assert.deepEqual(f.calls,['reserve','signOut','record']);});
test('ambiguous effect never automatically redispatches',async()=>{const f=fixture();f.admin.signOut=async()=>{f.calls.push('signOut');throw Error('timeout');};assert.equal((await run(f)).status,'review_required');assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,['reserve','signOut','reserve']);});
test('provider success without independent refresh-token absence never advances',async()=>{const f=fixture();f.store.observe=async()=>({...f.proof,sessionsAbsent:true,refreshTokensAbsent:false});assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,['reserve','signOut']);});
test('uncommitted worker acknowledgment is not success',async()=>{const f=fixture();f.store.recordVerified=async()=>false;assert.equal((await run(f)).status,'review_required');});
test('wrong lease or malformed reservation never invokes provider',async()=>{const f=fixture();assert.equal((await run(f,{lease:{...lease,step:'delete_auth'},bearer:'a.b.c'})).status,'review_required');f.store.reserveCommitted=async()=>({...lease,sessionId:s,reservationId:'bad',reserved:true});assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,[]);});
test('fence lost after reservation blocks dispatch',async()=>{const f=fixture();let reads=0;f.store.observe=async()=>({...f.proof,leaseCurrent:++reads===1,sessionsAbsent:false,refreshTokensAbsent:false});assert.equal((await run(f)).status,'review_required');assert.deepEqual(f.calls,['reserve']);});

test('postgres store uses only restricted gateways and parameterized bound lease',async()=>{
 const calls=[];const responses=[{observation:{...lease}},{reservation:{reservationId:id}},{recorded:true}];
 const store=createErasureSessionPostgresStore({autocommitPool:{query:async(sql,args)=>{calls.push([sql,args]);return {rows:[responses.shift()]};}},newEvidenceId:()=>id});
 assert.deepEqual(await store.observe(lease),lease);
 assert.deepEqual(await store.reserveCommitted(lease,s),{reservationId:id});
 assert.equal(await store.recordVerified(lease,{serverVerified:true,sessionsRevoked:true,staleJwtWritesDenied:true,operationKey:lease.operationKey,revision:7}),true);
 assert.deepEqual(calls,[
 ['select private.erasure_session_worker_observe_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid) as observation',[a,r,7,t]],
 ['select private.erasure_session_worker_reserve_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as reservation',[a,r,7,t,s]],
 ['select private.erasure_session_worker_record_candidate($1::uuid,$2::uuid,$3::bigint,$4::uuid,$5::uuid) as recorded',[a,r,7,t,id]]
 ]);
});
test('postgres store rejects unexpected result shape and wrong evidence binding',async()=>{
 let count=0;const store=createErasureSessionPostgresStore({autocommitPool:{query:async()=>{count++;return {rows:[{}]};}},newEvidenceId:()=>id});
 assert.equal(await store.recordVerified(lease,{serverVerified:true,sessionsRevoked:true,staleJwtWritesDenied:true,operationKey:lease.operationKey,revision:8}),false);
 assert.equal(count,0);
 await assert.rejects(store.observe(lease),/SESSION_STORE_INVALID_RESULT/);
 assert.equal(count,1);
});
