/** Private review over the actual ordinary-hunt settlement.
 * Optional matched candidates apply selected channels, never grant rewards.
 * Requires the authenticated active allocation to match the frozen hunt. */
import {observeCompactHuntSettlementReviewV2,advanceCompactHuntSettlementReviewV2} from '../../apps/mobile/src/core/game';
import {sameTreeKeystoneEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {CompactHuntSettlementObservationV2} from '../../apps/mobile/src/core/compact-hunt-settlement-observation-v2';
import {readGameplayTreeV2,type GameplayTalentAllocationReadV2} from './gameplay-tree-authority-v2';
import {createCompactTalentBoundaryV2,validateCompactTalentBoundaryV2,validateCompactTalentBoundaryAdvanceV2,type CompactTalentBoundaryCheckpointV2} from './compact-talent-boundary-checkpoint-v2';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {createSoloHuntTalentIntentEngineV2,type SoloHuntTalentScopeV2,type SoloHuntTalentContinuationV2} from './solo-hunt-talent-engine-v2';
type Rpc=<T>(name:string,args:Record<string,unknown>)=>Promise<T>;
type Scope=SoloHuntTalentScopeV2;
const fail=(reason:string):never=>{throw Error('compact_settlement_talent_review_'+reason);};
/** Only internal observations may be passed here; never a public payload.
 * Private review wrapper around the shared ordinary-hunt channel engine. The
 * engine itself is also used by the gated 2.0.6 production adapter, so the
 * focused suites below exercise the code that actually ships; this wrapper
 * adds only the production block that keeps the comparison endpoints private.
 * Mid-enemy histories still require a trusted in-process review. */
export function createCompactSettlementIntentReviewV2(scope:Scope,continuation?:SoloHuntTalentContinuationV2){
 if(process.env.NODE_ENV==='production')return fail('private');
 return createSoloHuntTalentIntentEngineV2(scope,continuation);
}
export function compareCompactSettlementIntentsV2(scope:Scope,events:readonly CompactHuntSettlementObservationV2[]){
 const review=createCompactSettlementIntentReviewV2(scope);for(const event of events)review.observe(event);return review.result();
}
async function authenticatedScope(rpc:Rpc,accountId:string,state:GameState,gameRevision:number):Promise<Scope>{
 if(process.env.NODE_ENV==='production')return fail('private');
 const c=state.character,a=state.activity,frozen=a?.soloHuntTreeV2;
 if(!c||a?.kind!=='combat'||!frozen?.compactSkills||a.pendingSoloHuntTreeV2||(a.progressFraction??0)!==0||a.guardCheckpointReviewV2||state.account.longTermAccountScopeId!==accountId||frozen.accountId!==accountId||frozen.characterId!==c.id)return fail('frozen_scope');
 let allocation:GameplayTalentAllocationReadV2|undefined;
 const projection=await readGameplayTreeV2(rpc,accountId,state,gameRevision,false,row=>{allocation=row;});
 if(!projection||!allocation||projection.buildRevision!==frozen.buildRevision||!sameTreeKeystoneEffectsV2(projection,frozen)||
  [...new Set([...Object.keys(projection.effects),...Object.keys(frozen.effects)])].some(k=>(projection.effects[k]??0)!==(frozen.effects[k]??0)))return fail('frozen_revision');
 return {accountId,characterId:c.id,actorId:c.id,classId:allocation.classId,level:allocation.level,revision:allocation.revision,selectedNodeIds:allocation.selectedNodeIds,policyVersion:CONSTELLATION_POLICY_VERSION_V2};
}
export async function reviewAuthenticatedCompactSettlementTalentsV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const observed=observeCompactHuntSettlementReviewV2(state,throughMs);
 return {...observed,...compareCompactSettlementIntentsV2(scope,observed.events)};
}
/** Matched private candidate applies only future-hit mitigation, not other
 * intents. No reward transaction and no durable checkpoint. */
export async function compareAuthenticatedCompactSettlementMitigationV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:review.beforeIncoming});
 return {baseline,candidate,review:review.result(),appliedChannels:['damage_reduction','enemy_damage_reduction'] as const,scope:'private-mitigation-comparison' as const};
}

/** Native shields, Mercy and Sustenance retain ownership/priority. This
 * private preview applies only incoming mitigation and secondary HP intents. */
export async function compareAuthenticatedCompactSettlementProtectionV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:review.beforeIncoming,recovery:review.recovery});
 return {baseline,candidate,review:review.result(),appliedChannels:['damage_reduction','enemy_damage_reduction','secondary_shield','secondary_heal'] as const,scope:'private-protection-comparison' as const};
}

/** Apply only bounded outgoing modifiers to original native actions. Extra
 * damage cannot create observations, resources or an earlier reward boundary. */
export async function compareAuthenticatedCompactSettlementOutgoingV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:()=>1,outgoing:review.outgoing});
 return {baseline,candidate,review:review.result(),appliedChannels:['outgoing_damage','nature_damage','critical_damage','ramping_periodic_damage'] as const,scope:'private-outgoing-comparison' as const};
}

/** One authenticated frozen build, matched single and partitioned previews.
 * Only the private in-process runtime and existing HUD replay projection are
 * carried. This is not a serialized/persisted talent checkpoint. */
export async function compareAuthenticatedCompactSettlementChunksV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,cuts:readonly number[]){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const started=state.activity!.lastClaimAtMs;
 if(!Array.isArray(cuts)||!cuts.length||cuts.length>64||cuts.some((at,i)=>!Number.isSafeInteger(at)||at<=(i?cuts[i-1]:started)||at-started>180000))return fail('chunk_scope');
 const wholeReview=createCompactSettlementIntentReviewV2(scope);
 const whole=observeCompactHuntSettlementReviewV2(state,cuts[cuts.length-1],wholeReview);
 const splitReview=createCompactSettlementIntentReviewV2(scope);
 let projected=state,actionOffset=0,kills=0,foodConsumed=0,last:typeof whole.outcome|undefined;
 const events:CompactHuntSettlementObservationV2[]=[];
 for(const through of cuts){
  const next=advanceCompactHuntSettlementReviewV2(projected,through,splitReview,actionOffset);
  projected=next.projected;actionOffset=next.actionOffset;last=next.outcome;
  kills+=last.kills;foodConsumed+=last.foodConsumed;events.push(...next.events);
  if(last.stoppedReason)break;
 }
 if(!last)return fail('chunk_scope');
 const split={...last,kills,foodConsumed},one=whole.outcome,oneReport=wholeReview.result(),splitReport=splitReview.result();
 const close=(a:number,b:number)=>Math.abs(a-b)<1e-5;
 const totals=(r:typeof oneReport)=>({reduction:r.reductions.reduce((n,e)=>n+e.preventedIncoming,0),healing:r.healingEvents.reduce((n,e)=>n+e.amount,0),absorption:r.barrierEvents.filter(e=>e.kind==='absorbed').reduce((n,e)=>n+e.amount,0)});
 const fullTotals=totals(oneReport),chunkTotals=totals(splitReport);
 const differences=[
  ...(!close(one.endHp,split.endHp)?['hp']:[]),...(!close(one.enemyHp,split.enemyHp)?['enemy_hp']:[]),
  ...(!close(one.nextProgressFraction,split.nextProgressFraction)?['progress']:[]),
  ...(one.kills!==split.kills?['kills']:[]),...(one.foodConsumed!==split.foodConsumed?['food']:[]),
  ...(one.stoppedReason!==split.stoppedReason?['stop']:[]),
  ...(!close(fullTotals.reduction,chunkTotals.reduction)?['reduction']:[]),
  ...(!close(fullTotals.healing,chunkTotals.healing)?['healing']:[]),
  ...(!close(fullTotals.absorption,chunkTotals.absorption)?['absorption']:[])
 ];
 return {whole:one,split,fullTotals,chunkTotals,events:events.length,parity:differences.length===0,differences,scope:'private-chunk-parity' as const};
}

/** Prepare a private successor receipt at an exact enemy boundary. A fresh
 * review starts only with zero completed enemies. A continued review needs
 * the prior server-store receipt and exact current projected state. No live
 * claim, migration, DB operation or reward issuance uses this function. */
export async function reviewCompactTalentBoundaryAdvanceV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number,receiptId:string,previous?:CompactTalentBoundaryCheckpointV2){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const a=state.activity!;
 if(!Number.isSafeInteger(throughMs)||throughMs<=a.lastClaimAtMs||gameRevision>=Number.MAX_SAFE_INTEGER)return fail('boundary_scope');
 if(!previous&&(a.sessionKills??0)!==0)return fail('missing_boundary_checkpoint');
 const prior=previous?validateCompactTalentBoundaryV2(previous,scope,state,gameRevision):undefined;
 const review=createCompactSettlementIntentReviewV2(scope,prior?{atMs:prior.claimAtMs,nextEncounter:prior.nextEncounter,nodes:prior.nodes}:undefined);
 const advanced=advanceCompactHuntSettlementReviewV2(state,throughMs,review);
 if(advanced.outcome.stoppedReason||advanced.outcome.kills<1||advanced.outcome.nextProgressFraction!==0)return fail('boundary_incomplete');
 const next=createCompactTalentBoundaryV2(scope,advanced.projected,gameRevision+1,receiptId,prior?.receiptId??null,review.boundaryNodes(throughMs));
 if(prior)validateCompactTalentBoundaryAdvanceV2(prior,next);
 return {checkpoint:next,projected:advanced.projected,outcome:advanced.outcome,review:review.result(),scope:'private-boundary-receipt-only' as const};
}
