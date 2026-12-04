/** Disposable, NONPAYING settlement rehearsal. No live repository imports.
 * A future privileged transaction must lock the account/week quota and
 * shared encounter in a fixed order, including existing legacy attempts.
 * The engine review's process-local evidence is not production certification.
 */
import {readIssuedGuildReviewEvidenceV2} from './guild-owned-combat-review';
export const GUILD_WEEKLY_ATTEMPT_CAP_V2=3;
export interface GuildWeekScopeV2{
 readonly accountId:string;readonly guildId:string;readonly encounterId:string;readonly weekKey:string;
}
export interface GuildAttemptReviewV2 extends GuildWeekScopeV2{
 readonly requestId:string;readonly combatDigest:string;readonly attemptNumber:number;
 readonly state:'reserved'|'settled'|'voided';readonly resultDigest?:string;readonly creditedDamage?:number;
}
export interface GuildWeekReviewStateV2{
 readonly scope:GuildWeekScopeV2;readonly eligible:boolean;readonly open:boolean;
 readonly bossMaxHp:number;readonly bossRemainingHp:number;readonly contribution:number;
 /** Account-wide count for this weekly event window, not per character or guild. */
 readonly attemptsUsed:number;readonly otherPendingAttempt?:boolean;readonly attempts:readonly GuildAttemptReviewV2[];
}
const fail=(reason:string):never=>{throw Error('guild_weekly_review_'+reason);};
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(v);
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const same=(a:GuildWeekScopeV2,b:GuildWeekScopeV2)=>a.accountId===b.accountId&&a.guildId===b.guildId&&a.encounterId===b.encounterId&&a.weekKey===b.weekKey;
export function validateGuildWeekReviewStateV2(s:GuildWeekReviewStateV2){
 if(!s||!s.scope||![s.scope.accountId,s.scope.guildId,s.scope.encounterId,s.scope.weekKey].every(id)||typeof s.eligible!=='boolean'||typeof s.open!=='boolean'||!count(s.bossMaxHp)||s.bossMaxHp===0||!count(s.bossRemainingHp)||s.bossRemainingHp>s.bossMaxHp||!count(s.contribution)||!count(s.attemptsUsed)||s.otherPendingAttempt!==undefined&&typeof s.otherPendingAttempt!=='boolean'||!Array.isArray(s.attempts)||s.attempts.length>128||s.attempts.filter(a=>a?.state!=='voided').length>s.attemptsUsed)fail('invalid_state');
 const requests=new Set<string>(),numbers=new Set<number>(),combatDigests=new Set<string>();
 for(const a of s.attempts){
  if(!a||!same(a,s.scope)||!id(a.requestId)||!digest(a.combatDigest)||!count(a.attemptNumber)||a.attemptNumber<1||requests.has(a.requestId)||numbers.has(a.attemptNumber)||combatDigests.has(a.combatDigest)||!['reserved','settled','voided'].includes(a.state))fail('invalid_attempt');
  if((a.state==='settled'||a.state==='voided')&&(!digest(a.resultDigest)||!count(a.creditedDamage)||a.creditedDamage>s.bossMaxHp||a.state==='voided'&&a.creditedDamage!==0)||a.state==='reserved'&&(a.resultDigest!==undefined||a.creditedDamage!==undefined))fail('invalid_receipt');
  requests.add(a.requestId);numbers.add(a.attemptNumber);combatDigests.add(a.combatDigest);
 }
}
function gate(qaEnabled:boolean){if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');}
/** Pure transition under the future repository's transaction. No new attempts
 * when closed/dead/ineligible. Existing exact retries remain readable. */
export function reserveGuildWeeklyReviewV2(state:GuildWeekReviewStateV2,request:{scope:GuildWeekScopeV2;requestId:string;combatDigest:string},qaEnabled=false){
 gate(qaEnabled);validateGuildWeekReviewStateV2(state);
 if(!request||!request.scope||!same(state.scope,request.scope)||!id(request.requestId)||!digest(request.combatDigest))return fail('invalid_request');
 const prior=state.attempts.find(a=>a.requestId===request.requestId);
 if(prior){if(prior.combatDigest!==request.combatDigest)fail('request_conflict');return {state,receipt:prior,newlyReserved:false};}
 if(state.attempts.some(a=>a.combatDigest===request.combatDigest))fail('combat_already_reserved');
 if(!state.eligible||!state.open||state.bossRemainingHp===0)fail('unavailable');
 if(state.otherPendingAttempt||state.attempts.some(a=>a.state==='reserved'))fail('attempt_in_progress');
 if(state.attemptsUsed>=GUILD_WEEKLY_ATTEMPT_CAP_V2)fail('attempt_cap');
 const attemptNumber=Math.max(state.attemptsUsed,...state.attempts.map(a=>a.attemptNumber))+1;
 if(!count(attemptNumber)||state.attempts.length>=128)fail('receipt_limit');
 const receipt:GuildAttemptReviewV2={...state.scope,requestId:request.requestId,combatDigest:request.combatDigest,attemptNumber,state:'reserved'};
 return {state:{...state,attemptsUsed:state.attemptsUsed+1,attempts:[...state.attempts,receipt]},receipt,newlyReserved:true};
}
/** QA policy under review: use net boss HP lost, not displayed hit totals,
 * healing/shield numbers, or overkill. Clip to remaining shared HP. No payout.
 * If a different member has already defeated the boss, void the pending
 * attempt and restore its reserved chance exactly once. Zero damage against
 * a still-living boss consumes the attempt; retries never charge again. This policy is not activated for live guild events. */
export function settleGuildWeeklyReviewV2(state:GuildWeekReviewStateV2,requestId:string,review:unknown,qaEnabled=false){
 gate(qaEnabled);validateGuildWeekReviewStateV2(state);
 const evidence=readIssuedGuildReviewEvidenceV2(review),prior=state.attempts.find(a=>a.requestId===requestId);
 if(!prior||!evidence||evidence.accountId!==state.scope.accountId||evidence.guildId!==state.scope.guildId||evidence.encounterId!==state.scope.encounterId||evidence.combatDigest!==prior.combatDigest||!digest(evidence.resultDigest)||!Number.isFinite(evidence.bossMaxHp)||evidence.bossMaxHp!==state.bossMaxHp||!Number.isFinite(evidence.bossFinalHp)||evidence.bossFinalHp<0||evidence.bossFinalHp>evidence.bossMaxHp)return fail('unverified_outcome');
 if(prior.state!=='reserved'){if(prior.resultDigest!==evidence.resultDigest)fail('result_conflict');return {state,receipt:prior,newlySettled:false};}
 const voided=state.bossRemainingHp===0;
 const creditedDamage=Math.min(state.bossRemainingHp,Math.floor(evidence.bossMaxHp-evidence.bossFinalHp));
 if(!count(state.contribution+creditedDamage))fail('contribution_overflow');
 const receipt:GuildAttemptReviewV2={...prior,state:voided?'voided':'settled',resultDigest:evidence.resultDigest,creditedDamage};
 return {state:{...state,attemptsUsed:state.attemptsUsed-(voided?1:0),bossRemainingHp:state.bossRemainingHp-creditedDamage,contribution:state.contribution+creditedDamage,attempts:state.attempts.map(a=>a.requestId===requestId?receipt:a)},receipt,newlySettled:true};
}
