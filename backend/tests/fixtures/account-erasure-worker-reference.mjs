// DISPOSABLE REFERENCE ONLY. No Supabase, network, credentials or deletion adapters.
// The trusted server must persist job transitions with atomic compare-and-swap.
// Never use client payloads as approval, evidence, account identifiers or fencing.
export const STEPS=Object.freeze([
 'fence_writes','revoke_sessions','reconcile_shared_state','revoke_provider',
 'resolve_private_dependencies','verify_predelete','delete_auth','verify_erasure'
]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=x=>typeof x==='string'&&UUID.test(x);
const REASONS=new Set(['dependency_unresolved','provider_retry','storage_retry','fence_unverified','verification_failed','operator_review']);
function requireThat(ok,reason){if(!ok)throw new Error(reason)}
export function createApprovedJob(intake,approval){
 requireThat(intake?.status==='pending_review'&&validId(intake.accountId)&&validId(intake.requestId),'INVALID_INTAKE');
 requireThat(approval?.accountId===intake.accountId&&approval?.requestId===intake.requestId&&
  approval?.freshReauthVerified===true&&approval?.trustedApproval===true,'APPROVAL_REQUIRED');
 // Compound identity: intake request IDs are not globally unique.
 return {accountId:intake.accountId,requestId:intake.requestId,revision:0,stepIndex:0,state:'ready',reason:null};
}
export function nextStep(job){
 requireThat(job&&validId(job.accountId)&&validId(job.requestId)&&Number.isSafeInteger(job.revision)&&job.revision>=0&&
  Number.isInteger(job.stepIndex)&&job.stepIndex>=0&&job.stepIndex<=STEPS.length&&
  ['ready','blocked','completed'].includes(job.state)&&
  (job.state==='completed')===(job.stepIndex===STEPS.length),'INVALID_JOB');
 if(job.state!=='ready')return null;
 const step=STEPS[job.stepIndex];
 return {accountId:job.accountId,requestId:job.requestId,revision:job.revision,step,
  operationKey:[job.accountId,job.requestId,step].join(':')};
}
export function recordOutcome(job,expected,evidence){
 const current=nextStep(job);
 requireThat(current&&expected&&Object.keys(current).every(k=>current[k]===expected[k]),'STALE_OR_WRONG_JOB');
 requireThat(evidence?.operationKey===current.operationKey&&evidence?.revision===current.revision&&
  evidence?.serverVerified===true,'UNVERIFIED_EVIDENCE');
 if(evidence.outcome==='retry'||evidence.outcome==='blocked'){
  requireThat(REASONS.has(evidence.reason),'INVALID_REASON');
  return {...job,revision:job.revision+1,state:evidence.outcome==='blocked'?'blocked':'ready',reason:evidence.reason};
 }
 requireThat(evidence.outcome==='verified','INVALID_OUTCOME');
 // Specific affirmative proofs; missing or false is never equivalent to success.
 const required={
  fence_writes:['allWriterPathsFenced'],
  revoke_sessions:['sessionsRevoked','staleJwtWritesDenied'],
  reconcile_shared_state:['sharedRecordsPreserved','otherPlayerRewardsPreserved','noActiveSharedDependencies'],
  revoke_provider:['providerDispositionVerified'],
  resolve_private_dependencies:['storageResolved','retentionPolicyApplied','ownershipResolved'],
  verify_predelete:['fenceStillActive','noBlockingDependencies','settlementVerified'],
  delete_auth:['authAccountAbsent'],
  verify_erasure:['authAccountAbsent','residualOwnershipAbsent','otherPlayerRecordsPreserved']
 }[current.step];
 requireThat(required.every(k=>evidence[k]===true),'INCOMPLETE_PROOF');
 if(current.step==='revoke_provider')requireThat(['revoked','not_linked','unavailable_documented'].includes(evidence.providerDisposition),'INVALID_PROVIDER_DISPOSITION');
 const index=job.stepIndex+1;
 return {...job,revision:job.revision+1,stepIndex:index,state:index===STEPS.length?'completed':'ready',reason:null};
}
export function resumeBlocked(job,approval){
 requireThat(job?.state==='blocked'&&approval?.trustedApproval===true&&approval?.accountId===job.accountId&&
  approval?.requestId===job.requestId&&approval?.revision===job.revision,'RESUME_APPROVAL_REQUIRED');
 return {...job,revision:job.revision+1,state:'ready',reason:null};
}
