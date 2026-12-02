import test from 'node:test';
import assert from 'node:assert/strict';
import {STEPS,createApprovedJob,nextStep,recordOutcome,resumeBlocked} from './account-erasure-worker-reference.mjs';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',r='00000000-0000-4000-8000-000000000003';
const intake={accountId:a,requestId:r,status:'pending_review'};
const approval={accountId:a,requestId:r,freshReauthVerified:true,trustedApproval:true};
const start=()=>createApprovedJob(intake,approval);
const proof={allWriterPathsFenced:true,sessionsRevoked:true,staleJwtWritesDenied:true,sharedRecordsPreserved:true,otherPlayerRewardsPreserved:true,noActiveSharedDependencies:true,providerDispositionVerified:true,providerDisposition:'revoked',storageResolved:true,retentionPolicyApplied:true,ownershipResolved:true,fenceStillActive:true,noBlockingDependencies:true,settlementVerified:true,authAccountAbsent:true,residualOwnershipAbsent:true,otherPlayerRecordsPreserved:true};
const ev=(s,extra={})=>({...proof,operationKey:s.operationKey,revision:s.revision,serverVerified:true,outcome:'verified',...extra});
const advance=j=>{const s=nextStep(j);return recordOutcome(j,s,ev(s))};
test('only approved matching fresh request can start',()=>{
 for(const bad of [{...approval,accountId:b},{...approval,freshReauthVerified:false},{...approval,trustedApproval:false}])
  assert.throws(()=>createApprovedJob(intake,bad),/APPROVAL_REQUIRED/);
 assert.throws(()=>createApprovedJob({...intake,status:'cancelled'},approval),/INVALID_INTAKE/);
});
test('ordered steps; only final verified absence completes',()=>{
 let j=start();
 for(const step of STEPS){assert.equal(nextStep(j).step,step);assert.notEqual(j.state,'completed');j=advance(j)}
 assert.equal(j.state,'completed');assert.equal(nextStep(j),null);
});
test('cross account, stale revisions, and unverified evidence rejected',()=>{
 const j=start(),s=nextStep(j);
 const other=createApprovedJob({...intake,accountId:b},{...approval,accountId:b});
 assert.notEqual(nextStep(other).operationKey,s.operationKey);
 assert.throws(()=>recordOutcome(other,s,ev(s)),/STALE_OR_WRONG_JOB/);
 assert.throws(()=>recordOutcome(j,s,ev(s,{serverVerified:false})),/UNVERIFIED_EVIDENCE/);
 assert.throws(()=>recordOutcome(advance(j),s,ev(s)),/STALE_OR_WRONG_JOB/);
});
test('retry preserves operation key but rejects stale attempt',()=>{
 const j=start(),s=nextStep(j);
 const retry=recordOutcome(j,s,ev(s,{outcome:'retry',reason:'fence_unverified'}));
 assert.equal(nextStep(retry).operationKey,s.operationKey);
 assert.throws(()=>recordOutcome(retry,nextStep(retry),ev(s)),/UNVERIFIED_EVIDENCE/);
 assert.equal(advance(retry).stepIndex,1);
});
test('dependency block requires explicit matching resume, never skips step',()=>{
 const j=advance(advance(start())),s=nextStep(j);
 assert.throws(()=>recordOutcome(j,s,ev(s,{otherPlayerRewardsPreserved:false})),/INCOMPLETE_PROOF/);
 const blocked=recordOutcome(j,s,ev(s,{outcome:'blocked',reason:'dependency_unresolved'}));
 assert.equal(nextStep(blocked),null);
 assert.throws(()=>resumeBlocked(blocked,{...approval,revision:j.revision}),/RESUME_APPROVAL_REQUIRED/);
 const resumed=resumeBlocked(blocked,{...approval,revision:blocked.revision});
 assert.equal(nextStep(resumed).operationKey,s.operationKey);
});
test('provider fallback must be explicitly verified; no blind success',()=>{
 const j=advance(advance(advance(start()))),s=nextStep(j);
 assert.throws(()=>recordOutcome(j,s,ev(s,{providerDisposition:'unknown'})),/INVALID_PROVIDER_DISPOSITION/);
 assert.throws(()=>recordOutcome(j,s,ev(s,{providerDisposition:'unavailable_documented',providerDispositionVerified:false})),/INCOMPLETE_PROOF/);
 assert.equal(recordOutcome(j,s,ev(s,{providerDisposition:'unavailable_documented'})).stepIndex,4);
});
test('missing predelete or final proof cannot complete',()=>{
 let j=start();while(nextStep(j).step!=='verify_predelete')j=advance(j);
 let s=nextStep(j);assert.throws(()=>recordOutcome(j,s,ev(s,{fenceStillActive:false})),/INCOMPLETE_PROOF/);
 j=advance(j);j=advance(j);s=nextStep(j);
 assert.throws(()=>recordOutcome(j,s,ev(s,{residualOwnershipAbsent:false})),/INCOMPLETE_PROOF/);
});
