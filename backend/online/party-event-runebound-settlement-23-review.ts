/** Private disposable settlement comparison. Reuses ordinary combat
 * reward application, never writes the returned GameState. No client
 * reward, clock, equipment coefficient or continuation cursor accepted.
 * A later integration must use the existing gameplay CAS/receipt authority.
 */
import type {ChestPoolV70,ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {GameState} from '../../apps/mobile/src/core/types';
import {combinedClassCombatSkillProgress} from '../../apps/mobile/src/core/class-skills';
import {eventCandyWindow} from '../../apps/mobile/src/core/live-events';
import {partyIncrementalKillBudget23,partyIncrementalMaxStepMs23,PARTY_INCREMENTAL_MAX_MS23} from '../../apps/mobile/src/core/party-hunt-incremental-limits-23';
import {offlineCapSeconds} from '../../apps/mobile/src/core/offline-cap';
import {settlePartyHuntReview23,beginPartyHuntBoundaryReview23,advancePartyHuntBoundaryReview23,projectPartyHuntBoundaryReward23,rebasePartyHuntCompletedClaimReview23,reviewPartyHuntQueueHandoff23,reviewPartyHuntQueueTail23,reviewPartyHuntMixedQueue23,reviewPartyNoncombatQueueTail23,probePartyQueueRecovery23,type PartyQueueRecoveryLaunch23,type PartySettledActivitySegment23,type PartyHuntSettlementSet23,type PartyHuntBoundaryCursor23} from '../../apps/mobile/src/core/game';
import {projectCompactRuntimeSupportV2,assertCompactRuntimeSupportV2} from '../../apps/mobile/src/core/compact-skill-runtime-v2';
import {readGameplayTreeV2,compileGameplayCompactSkillsV2,recompileQueuedGameplayBuildReview23} from './gameplay-tree-authority-v2';
import {verifyEquippedPartyCopies23} from './party-event-ordinary-loadout-23-review';
import {compileEquippedPartyEventSetsV59} from '../src/server/party/weekly-party-event-combat-v59';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
import {runPartySettlementCheckpoint23,type PartySettlementCheckpointRequest23} from './party-event-settlement-checkpoint-23-review';
import {runPartyIncrementalCheckpoint23,type PartyIncrementalCheckpointRequest23} from './party-event-incremental-checkpoint-23-review';
import {planPartyMixedCommitReview23,type PartyMixedCommitScope23} from './party-event-mixed-commit-plan-23';
import {rehearsePartyMixedAtomicCommit23} from './party-event-mixed-atomic-commit-23-review';
import {encodePartyMixedPair23,decodePartyMixedPair23} from './party-event-mixed-cursor-codec-23';
import {runPartyMixedCheckpoint23,type PartyMixedCheckpointRequest23,type PartyMixedPartition23} from './party-event-mixed-checkpoint-23-review';
import {encodePartyIncrementalPair23,decodePartyIncrementalPair23} from './party-event-incremental-cursor-codec-23';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function fail(reason:string):never{throw Error('party_runebound_settlement_23_'+reason);}
const SIGNATURE_SETS_23=['PE_RUNEBOUND_VIGIL','PE_WAYFARERS_PACT','PE_MOONFANG_PURSUIT','PE_ECHOHEART_VESTMENT'] as const;
/** Narrows the compiled hook's plain string to the accepted signature sets. */
const isSignatureSet23=(value:unknown):value is PartyHuntSettlementSet23=>
 (SIGNATURE_SETS_23 as readonly unknown[]).includes(value);
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
type SettlementPorts={
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 resolveEntropyKey(version:string):Uint8Array;
};
type SettlementScope={accountId:string;characterId:string;expectedRevision:number};
export async function reviewPartyHuntSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled);
}
export async function reviewRuneboundSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 const result=await reviewSettlement(pool,ports,scope,qaEnabled,'PE_RUNEBOUND_VIGIL');
 return {version:'party-runebound-settlement-23-review' as const,sourceRevision:result.sourceRevision,
  sourceDigest:result.sourceDigest,equipmentDigest:result.equipmentDigest,startedAtMs:result.startedAtMs,
  throughMs:result.throughMs,baseline:result.baseline,projected:result.projected,truncated:result.truncated,
  reviewOnly:result.reviewOnly,rewardsGranted:result.rewardsGranted,saveChanged:result.saveChanged};
}
export async function reviewPartyHuntSettlementCheckpoint23(pool:ChestPoolV70,ports:SettlementPorts,request:PartySettlementCheckpointRequest23,qaEnabled=false){
 if(!request)fail('invalid_checkpoint_request');
 return reviewSettlement(pool,ports,request,qaEnabled,undefined,request);
}
/** Compare a true incremental boundary cursor with an uninterrupted
 * boundary run using the same locked source and verified signature.
 * No cursor or combat clock accepted from a client. No persistence yet. */
export async function reviewPartyHuntBoundarySettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,true);
}
/** Persist only a private review cursor. No client cursor or reward accepted. */
type IncrementalReviewRequest23=PartyIncrementalCheckpointRequest23&{compareRequestId?:string};
export async function reviewPartyHuntIncrementalCheckpoint23(pool:ChestPoolV70,ports:SettlementPorts,request:IncrementalReviewRequest23,qaEnabled=false){
 if(!request||(request.compareRequestId!==undefined&&(request.kind!=='status'||typeof request.compareRequestId!=='string'||
  !/^[A-Za-z0-9:_-]{8,128}$/.test(request.compareRequestId)||request.compareRequestId===request.requestId)))fail('invalid_incremental_request');
 return reviewSettlement(pool,ports,request,qaEnabled,undefined,undefined,false,request);
}
/** Private one-handoff review under the same authoritative source fence. */
export async function reviewPartyHuntQueueSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,false,undefined,'handoff');
}
/** Private full noncombat tail review, never a new offline claim. */
export async function reviewPartyHuntQueueTailSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,false,undefined,'tail');
}
/** Stop at a newly launched hunt and recertify its actual equipped copies. */
export async function reviewPartyHuntMixedQueueSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,false,undefined,'mixed');
}
/** Multiple certified combat legs, still in one disposable transaction. */
export async function reviewPartyHuntRepeatedQueueSettlement23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope,qaEnabled=false){
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,false,undefined,'repeated');
}
/** Persist only disposable mixed-queue boundary projections. */
type MixedReviewRequest23=PartyMixedCheckpointRequest23&{compareRequestId?:string;atomicRequestId?:string};
export async function reviewPartyHuntMixedCheckpoint23(pool:ChestPoolV70,ports:SettlementPorts,request:MixedReviewRequest23,qaEnabled=false){
 if(!request||(request.compareRequestId!==undefined&&(request.kind!=='status'||typeof request.compareRequestId!=='string'||
  !/^[A-Za-z0-9:_-]{8,128}$/.test(request.compareRequestId)||request.compareRequestId===request.requestId))||
  (request.atomicRequestId!==undefined&&(request.kind!=='status'||!request.compareRequestId||typeof request.atomicRequestId!=='string'||
   !/^[A-Za-z0-9_-]{8,128}$/.test(request.atomicRequestId))))fail('invalid_mixed_checkpoint_request');
 return reviewSettlement(pool,ports,request,qaEnabled,undefined,undefined,false,undefined,undefined,request);
}
/** Two independently partitioned private claim windows. The first must
 * end at an actual encounter boundary; neither writes the online save.
 * Both comparison lanes use the same verified signature, not a balance
 * baseline. No client cursor, reward or projected save is accepted. */
export async function reviewPartyHuntExactClaimContinuation23(pool:ChestPoolV70,ports:SettlementPorts,scope:SettlementScope&{firstDurationMs:number;secondDurationMs:number},qaEnabled=false){
 if(!scope||![scope.firstDurationMs,scope.secondDurationMs].every(n=>Number.isSafeInteger(n)&&n>=1000&&n<=300000))
  fail('invalid_exact_continuation_window');
 return reviewSettlement(pool,ports,scope,qaEnabled,undefined,undefined,false,undefined,undefined,undefined,
  {firstDurationMs:scope.firstDurationMs,secondDurationMs:scope.secondDurationMs});
}
async function reviewSettlement(pool:ChestPoolV70,ports:{
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 resolveEntropyKey(version:string):Uint8Array;
},scope:SettlementScope,qaEnabled:boolean,requiredSet?:PartyHuntSettlementSet23,checkpoint?:PartySettlementCheckpointRequest23,boundaryComparison=false,incremental?:IncrementalReviewRequest23,queueHandoff?:'handoff'|'tail'|'mixed'|'repeated',mixedCheckpoint?:MixedReviewRequest23,exactContinuation?:{firstDurationMs:number;secondDurationMs:number}){
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(!scope||!uuid.test(scope.accountId)||!uuid.test(scope.characterId)||!Number.isSafeInteger(scope.expectedRevision)||scope.expectedRevision<1||
  typeof ports?.verifyDisposableFixture!=='function'||typeof ports.resolveEntropyKey!=='function')fail('invalid_scope');
 const tx=await pool.connect();let began=false;
 try{
  await tx.query('BEGIN ISOLATION LEVEL SERIALIZABLE');began=true;
  await tx.query("SET LOCAL lock_timeout='5s'");
  await tx.query("SET LOCAL statement_timeout='15s'");
  if(await ports.verifyDisposableFixture(tx)!==true)fail('disposable_fixture_required');
  const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[scope.accountId])).rows;
  if(fence.length!==1||fence[0].account_id!==scope.accountId)fail('missing_account_fence');
  const rows=(await tx.query<{revision:string;state:unknown;now_ms:string}>(
   'SELECT s.revision::text AS revision,s.state,floor(extract(epoch from clock_timestamp())*1000)::bigint::text AS now_ms FROM public.online_game_states s JOIN public.characters c ON c.account_id=s.account_id AND c.id=s.character_id WHERE s.account_id=$1::uuid AND c.id=$2::uuid FOR SHARE OF s,c',
   [scope.accountId,scope.characterId])).rows;
  if(rows.length!==1||Number(rows[0].revision)!==scope.expectedRevision)fail('stale_character');
  const state=decode<GameState>(rows[0].state),character=state.character,activity=state.activity;
  const frozen=activity?.soloHuntTreeV2,now=Number(rows[0].now_ms);
  if(!character||character.id!==scope.characterId||state.account.longTermAccountScopeId!==scope.accountId||
   activity?.kind!=='combat'||!frozen?.compactSkills||frozen.accountId!==scope.accountId||frozen.characterId!==scope.characterId||
   !Number.isSafeInteger(now)||!Number.isSafeInteger(activity.lastClaimAtMs)||now<activity.lastClaimAtMs+1000)fail('invalid_hunt_scope');
  const sourceDigest=digest(state);
  const {verified}=await verifyEquippedPartyCopies23(tx,state,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
  const compiled=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:verified.map(v=>v.piece),combatV2Enabled:true},true);
  const setId=compiled.hooks[0]?.setId;
  if(compiled.hooks.length!==1||!isSignatureSet23(setId))
   fail('verified_signature_required');
  if(requiredSet!==undefined&&setId!==requiredSet)fail('verified_signature_required');
  let lockedTreeRow:unknown;
  const tree=await readGameplayTreeV2(async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   if(name!=='read_gameplay_tree_server_v2'||args.p_account_id!==scope.accountId||args.p_character_id!==scope.characterId||args.p_expected_version!==scope.expectedRevision)fail('unexpected_tree_read');
   const result=(await tx.query<{result:unknown}>('SELECT public.read_gameplay_tree_server_v2($1::uuid,$2::uuid,$3::bigint) AS result',[scope.accountId,scope.characterId,scope.expectedRevision])).rows;
   if(result.length!==1)fail('missing_tree');
   lockedTreeRow=decode<unknown>(result[0].result);
   return lockedTreeRow as T;
  },scope.accountId,state,scope.expectedRevision,true);
  // Restrict this first candidate to unchanged build authority. A real
  // ongoing hunt may retain an older legitimate frozen build; this review
  // must not reinterpret it with today's selection.
  if(!tree?.skills||tree.buildRevision!==frozen.buildRevision||digest(tree.effects)!==digest(frozen.effects))fail('frozen_tree_not_current');
  const profile=projectCompactRuntimeSupportV2(compileGameplayCompactSkillsV2(character.classId,character.level,tree.skills),'hunt').profile;
  assertCompactRuntimeSupportV2(profile,'hunt');
  if(digest(profile)!==digest(frozen.compactSkills))fail('frozen_skills_not_current');
  const equipmentDigest=digest(verified),startedAtMs=activity.lastClaimAtMs;
  if(exactContinuation){
   const firstEnd=startedAtMs+exactContinuation.firstDurationMs,secondEnd=firstEnd+exactContinuation.secondDurationMs;
   if(secondEnd>now||secondEnd-startedAtMs>offlineCapSeconds(state)*1000)fail('exact_continuation_horizon');
   const run=(source:GameState,initial:PartyHuntBoundaryCursor23,stepMs:number)=>{
    let cursor=initial;
    while(cursor.throughMs<cursor.endMs&&!cursor.stoppedReason){
     const before=cursor.throughMs;
     cursor=advancePartyHuntBoundaryReview23(source,cursor,Math.min(cursor.endMs,before+stepMs)).cursor;
     if(cursor.throughMs<=before&&!cursor.stoppedReason)fail('exact_continuation_no_progress');
    }
    return cursor;
   };
   const summarize=(stepMs:number)=>{
    const initial=beginPartyHuntBoundaryReview23(state,firstEnd,setId),first=run(state,initial,stepMs);
    const rebased=rebasePartyHuntCompletedClaimReview23(state,first,secondEnd);
    if(rebased.cursor.completed.length||rebased.cursor.foodSpent.length||rebased.cursor.preparationEncounters||
     rebased.cursor.startMs!==firstEnd||rebased.cursor.resumeBase?.startedAtMs!==activity.startedAtMs||
     rebased.cursor.resumeBase?.sessionKills!==first.completed.length||
     digest(rebased.cursor.offensive??null)!==digest(first.offensive??null)||
     digest(rebased.cursor.barrier??null)!==digest(first.barrier??null))
     fail('exact_continuation_invalid_rebase');
    const next=run(rebased.source,rebased.cursor,stepMs);
    const settled=projectPartyHuntBoundaryReward23(rebased.source,next);
    if(!settled.state.character||!rebased.source.character||
     settled.reward.kills!==next.completed.length||
     settled.state.character.xp-rebased.source.character.xp!==settled.reward.xp||
     rebased.source.character.xp-character.xp!==rebased.firstReward.xp||
     next.completed.some(row=>row.atMs<=firstEnd))fail('exact_continuation_reward_scope');
    return {reward:settled.reward,projectedSaveDigest:digest(settled.state),characterXp:settled.state.character.xp,
     gold:settled.state.character.gold,hp:settled.state.character.currentHp,barrier:next.barrier??null,
     first:{reward:rebased.firstReward,cursorDigest:digest(first),settledSourceDigest:digest(rebased.source),throughMs:firstEnd},
     second:{cursorDigest:digest(next),throughMs:next.throughMs,sessionKillsBefore:rebased.cursor.resumeBase!.sessionKills,
      sessionChampionsBefore:rebased.cursor.resumeBase!.sessionChampions}};
   };
   const baseline=summarize(1739),projected=summarize(19031);
   if(digest(baseline)!==digest(projected)||digest(state)!==sourceDigest)fail('exact_continuation_partition_diverged');
   await tx.query('ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:secondEnd,baseline,projected,truncated:secondEnd<now,
    continuationReview:{mode:'same_signature_distinct_partitions' as const,firstEnd,secondEnd,terminalComparisonPassed:true as const,
     liveContinuationAuthorized:false as const},reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(mixedCheckpoint){
   type Lane={state:GameState;legs:number;noncombatSteps:number;tailPending:boolean;throughMs:number;done:boolean;reason:string|null;
    noncombatReceipt:string|null;auditDigest:string|null;
    lastSegment:PartySettledActivitySegment23|null;
    recovery:PartyQueueRecoveryLaunch23|null;cursor:PartyHuntBoundaryCursor23|null;
    cursorSourceDigest:string|null;cursorEquipmentDigest:string|null;
    receipt:null|{setId:PartyHuntSettlementSet23|null;cursorDigest:string;rewardDigest:string;equipmentDigest:string}};
   type Pair={baseline:Lane;projected:Lane};
   const begin=():Pair=>{
    const lane=():Lane=>({state:JSON.parse(JSON.stringify(state)),legs:0,noncombatSteps:0,tailPending:false,noncombatReceipt:null,auditDigest:null,lastSegment:null,throughMs:startedAtMs,done:false,reason:null,recovery:null,cursor:null,cursorSourceDigest:null,cursorEquipmentDigest:null,receipt:null});
    return {baseline:lane(),projected:lane()};
   };
   const validate=(pair:Pair,endMs:number)=>{
    for(const lane of [pair.baseline,pair.projected]){
     const hero=lane.state?.character,a=lane.state?.activity;
     if(!hero||hero.id!==scope.characterId||lane.state.account.longTermAccountScopeId!==scope.accountId||
      !Number.isSafeInteger(lane.legs)||lane.legs<0||lane.legs>32||
      !Number.isSafeInteger(lane.noncombatSteps)||lane.noncombatSteps<0||lane.noncombatSteps>64||typeof lane.tailPending!=='boolean'||
      (lane.legs+lane.noncombatSteps===0?lane.auditDigest!==null:typeof lane.auditDigest!=='string'||!/^[a-f0-9]{64}$/.test(lane.auditDigest))||
      (lane.legs===0?lane.receipt!==null:!lane.receipt)||(lane.noncombatSteps===0?lane.noncombatReceipt!==null:typeof lane.noncombatReceipt!=='string'||!/^[a-f0-9]{64}$/.test(lane.noncombatReceipt))||
      (lane.tailPending&&(lane.done||!a||a.kind==='combat'||a.lastClaimAtMs!==lane.throughMs||lane.throughMs>=endMs||!!lane.cursor||!!lane.recovery))||
      !Number.isSafeInteger(lane.throughMs)||lane.throughMs<startedAtMs||lane.throughMs>endMs||
      typeof lane.done!=='boolean'||(a&&a.lastClaimAtMs>endMs)||
      (!lane.done&&!lane.tailPending&&(a?.kind!=='combat'||a.startedAtMs!==a.lastClaimAtMs||(!lane.cursor&&a.lastClaimAtMs!==lane.throughMs)))||
      (lane.cursor?(lane.done||lane.recovery!==null||a?.kind!=='combat'||lane.cursor.characterId!==hero.id||
       lane.cursor.monsterId!==a.targetId||lane.cursor.startMs!==a.lastClaimAtMs||lane.cursor.endMs!==endMs||
       lane.cursor.throughMs!==lane.throughMs||lane.cursor.throughMs>=endMs||lane.cursor.stoppedReason||
       lane.cursorSourceDigest!==digest(lane.state)||!lane.cursorEquipmentDigest||
       lane.cursor.completed.length>partyIncrementalKillBudget23(endMs-a.lastClaimAtMs)):
       lane.cursorSourceDigest!==null||lane.cursorEquipmentDigest!==null||!!a&&a.lastClaimAtMs<lane.throughMs)||
      (lane.recovery&&(lane.done||a?.kind!=='combat'||a.startedAtMs!==lane.recovery.atMs||a.targetId!==lane.recovery.targetId)))
      fail('mixed_checkpoint_lane_scope');
    }
   };
   const audit=(prior:Lane,next:Lane,kind:'combat'|'noncombat')=>digest({previous:prior.auditDigest,kind,legs:next.legs,noncombatSteps:next.noncombatSteps,
    throughMs:next.throughMs,saveDigest:digest(next.state),receipt:kind==='combat'?next.receipt:next.noncombatReceipt});
   const advanceLane=async(prior:Lane,endMs:number,withSignatures:boolean,partition:PartyMixedPartition23):Promise<Lane>=>{
    if(prior.done)return prior;
    let current:GameState=JSON.parse(JSON.stringify(prior.state));
    const a=current.activity,hero=current.character;
    if(!hero||!a)fail('mixed_checkpoint_missing_activity');
    if(prior.tailPending){
     if(a.kind==='combat'||prior.noncombatSteps>=64)fail('mixed_checkpoint_tail_scope');
     const earned=recompileQueuedGameplayBuildReview23(state,current,lockedTreeRow);
     const build=projectCompactRuntimeSupportV2(earned.compactSkills,'hunt');
     assertCompactRuntimeSupportV2(build.profile,'hunt');
     const nextTree={activeFromMs:Math.max(1,startedAtMs),projection:{...tree,effects:earned.effects,compactSkills:build.profile}};
     const result=reviewPartyNoncombatQueueTail23(current,endMs,nextTree,true,1,prior.throughMs),final=result.finalState,next=final.activity;
     if(!final.character||result.segments.length!==1||
      (result.tailPending&&(!next||next.kind==='combat'||next.lastClaimAtMs<prior.throughMs||
       (next.lastClaimAtMs===prior.throughMs&&digest(final)===digest(current)))))fail('mixed_checkpoint_tail_no_progress');
     const updated:Lane={...prior,state:final,noncombatSteps:prior.noncombatSteps+1,tailPending:result.tailPending,lastSegment:result.segments[0],
      noncombatReceipt:digest({previous:prior.noncombatReceipt,segments:result.segments,save:digest(final)}),
      throughMs:next?.lastClaimAtMs??endMs,done:!result.nextCombat&&!result.tailPending,
      reason:result.nextCombat||result.tailPending?null:'terminal_projection',recovery:result.recoveryLaunch};
     return {...updated,auditDigest:audit(prior,updated,'noncombat')};
    }
    if(a.kind!=='combat')fail('mixed_checkpoint_missing_hunt');
    if(endMs-a.lastClaimAtMs<1000){
     if(prior.recovery)fail('mixed_checkpoint_pending_recovery');
     return {...prior,done:true,reason:'remaining_window_under_one_second',lastSegment:null};
    }
    const earned=prior.legs===0?{buildRevision:tree.buildRevision,effects:tree.effects,compactSkills:profile}:
     recompileQueuedGameplayBuildReview23(state,current,lockedTreeRow);
    const projectedBuild=projectCompactRuntimeSupportV2(earned.compactSkills,'hunt');
    assertCompactRuntimeSupportV2(projectedBuild.profile,'hunt');
    const old=a.soloHuntTreeV2;
    if(!old?.compactSkills||old.accountId!==scope.accountId||old.characterId!==scope.characterId||old.buildRevision!==earned.buildRevision)
     fail('mixed_checkpoint_build_scope');
    if(prior.cursor){
     if(digest(old.effects)!==digest(earned.effects)||digest(old.compactSkills)!==digest(projectedBuild.profile))
      fail('mixed_checkpoint_inflight_build_changed');
    }else if(prior.legs>0){
     const {omittedEffects:_,...frozenBuild}=old;
     current={...current,activity:{...a,soloHuntTreeV2:{...frozenBuild,effects:earned.effects,compactSkills:projectedBuild.profile,
      ...(projectedBuild.omitted.length?{omittedEffects:projectedBuild.omitted}:{})}}};
    }
    const nextTree={activeFromMs:Math.max(1,startedAtMs),projection:{...tree,effects:earned.effects,compactSkills:projectedBuild.profile}};
    const {verified:copies}=await verifyEquippedPartyCopies23(tx,current,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
    const hooks=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:copies.map(v=>v.piece),combatV2Enabled:true},true).hooks;
    if(hooks.length>1)fail('mixed_checkpoint_ambiguous_signature');
    const signature=hooks[0]?.setId??null;
    if(signature!==null&&signature!=='PE_RUNEBOUND_VIGIL'&&signature!=='PE_WAYFARERS_PACT'&&signature!=='PE_MOONFANG_PURSUIT'&&signature!=='PE_ECHOHEART_VESTMENT')fail('mixed_checkpoint_signature');
    const activeSet=withSignatures?signature:null;
    const frozenSourceDigest=digest(current),verifiedEquipmentDigest=digest(copies);
    if(prior.cursor&&(prior.cursor.setId!==activeSet||prior.cursorSourceDigest!==frozenSourceDigest||prior.cursorEquipmentDigest!==verifiedEquipmentDigest))
     fail('mixed_checkpoint_inflight_authority_changed');
    if(prior.recovery&&!probePartyQueueRecovery23(current,endMs,activeSet,prior.recovery).ready)fail('mixed_checkpoint_recovery_unsafe');
    const standardStep=endMs-startedAtMs<=300000?30000:partyIncrementalMaxStepMs23(endMs-startedAtMs);
    // Offset partitions remain large enough to complete the maximum horizon
    // within 600 advances, including bounded natural handoffs.
    const step=partition==='offset'?Math.floor(standardStep*15/16):standardStep;
    const result=reviewPartyHuntMixedQueue23(current,endMs,activeSet,nextTree,true,{previous:prior.cursor??undefined,maxAdvanceMs:step}),final=result.finalState;
    if(!final){
     const cursor=result.first.cursor;
     if(cursor.throughMs<=prior.throughMs||cursor.throughMs>=endMs||cursor.stoppedReason||result.first.goalReached)
      fail('mixed_checkpoint_invalid_partial');
     return {...prior,state:current,throughMs:cursor.throughMs,recovery:null,lastSegment:null,cursor,cursorSourceDigest:frozenSourceDigest,cursorEquipmentDigest:verifiedEquipmentDigest};
    }
    if(!final?.character||result.first.reward.kills!==result.first.cursor.completed.length||
     (prior.cursor&&(result.first.cursor.throughMs<prior.cursor.throughMs||result.first.cursor.completed.length<prior.cursor.completed.length||
      prior.cursor.completed.some((row,i)=>{const n=result.first.cursor.completed[i];return !n||row.atMs!==n.atMs||row.candy!==n.candy||row.champion!==n.champion;})))||
     (result.nextCombat&&(final.character.activityQueue?.length??0)>=(hero.activityQueue?.length??0)))fail('mixed_checkpoint_invalid_leg');
    const next=final.activity,throughMs=next?.lastClaimAtMs??endMs;
    const updated:Lane={...prior,state:final,legs:prior.legs+1,throughMs,tailPending:result.tailPending,
     lastSegment:{activity:current.activity!,reward:result.first.reward,goalReached:result.first.goalReached,settledAtMs:result.first.cursor.throughMs},done:!result.nextCombat&&!result.tailPending,reason:result.nextCombat||result.tailPending?null:'terminal_projection',
     recovery:result.recoveryLaunch,cursor:null,cursorSourceDigest:null,cursorEquipmentDigest:null,receipt:{setId:activeSet,cursorDigest:digest(result.first.cursor),rewardDigest:digest({combat:result.first.reward,noncombat:result.segments}),equipmentDigest:digest(copies)}};
    return {...updated,auditDigest:audit(prior,updated,'combat')};
   };
   const segmentOf=(prior:Lane|undefined,next:Lane)=>{
    const delta=next.legs+next.noncombatSteps-(prior?prior.legs+prior.noncombatSteps:0);
    if(delta===0)return null;
    const segment=next.lastSegment;
    if(delta!==1||!segment||!prior||segment.activity.kind!==prior.state.activity?.kind||segment.activity.targetId!==prior.state.activity.targetId||
     segment.activity.lastClaimAtMs!==prior.state.activity.lastClaimAtMs||!Number.isSafeInteger(segment.settledAtMs)||
     segment.settledAtMs<segment.activity.lastClaimAtMs||segment.settledAtMs>next.throughMs||
     !Number.isSafeInteger(segment.reward.kills)||segment.reward.kills<0||segment.reward.activityResults!==undefined||
     !Number.isFinite(segment.reward.elapsedSeconds)||segment.reward.elapsedSeconds<0||segment.reward.elapsedSeconds>(segment.settledAtMs-segment.activity.lastClaimAtMs)/1000+1e-6)
     fail('mixed_checkpoint_invalid_segment');
    if(segment.activity.kind==='combat'){
     if(!next.receipt||digest({combat:segment.reward,noncombat:[]})!==next.receipt.rewardDigest)fail('mixed_checkpoint_combat_receipt');
    }else if(digest({previous:prior.noncombatReceipt,segments:[segment],save:digest(next.state)})!==next.noncombatReceipt)fail('mixed_checkpoint_noncombat_receipt');
    return segment;
   };
   const run=(request:PartyMixedCheckpointRequest23)=>runPartyMixedCheckpoint23<Pair,PartySettledActivitySegment23>(tx,request,{sourceDigest,equipmentDigest,buildDigest:digest(lockedTreeRow),startedAtMs,now,maxDurationMs:Math.min(PARTY_INCREMENTAL_MAX_MS23,offlineCapSeconds(state)*1000)},{
    begin,validate,completed:pair=>pair.baseline.done&&pair.projected.done,
    encode:encodePartyMixedPair23,decode:decodePartyMixedPair23,
    journal:(prior,next)=>({baseline:segmentOf(prior?.baseline,next.baseline),projected:segmentOf(prior?.projected,next.projected)}),
    partitionMark:pair=>({baseline:{throughMs:pair.baseline.throughMs,legs:pair.baseline.legs,noncombat:pair.baseline.noncombatSteps},projected:{throughMs:pair.projected.throughMs,legs:pair.projected.legs,noncombat:pair.projected.noncombatSteps}}),
    advance:async(prior,endMs,partition)=>({baseline:await advanceLane(prior.baseline,endMs,false,partition),projected:await advanceLane(prior.projected,endMs,true,partition)}),
    validateTransition:(prior,next)=>{
     for(const key of ['baseline','projected'] as const){
      const a=prior[key],b=next[key];
      if(a.done){if(digest(a)!==digest(b))fail('mixed_checkpoint_terminal_changed');continue;}
      if(b.throughMs<a.throughMs||b.legs<a.legs||b.legs>a.legs+1)fail('mixed_checkpoint_transition');
      if(a.tailPending){
       if(b.legs!==a.legs||b.noncombatSteps!==a.noncombatSteps+1||!b.noncombatReceipt||b.cursor||digest(a.receipt)!==digest(b.receipt)||b.auditDigest!==audit(a,b,'noncombat'))
        fail('mixed_checkpoint_tail_transition');
       continue;
      }
      if(b.noncombatSteps!==a.noncombatSteps||b.noncombatReceipt!==a.noncombatReceipt)fail('mixed_checkpoint_tail_counter');
      if(b.legs===a.legs){
       if(a.auditDigest!==b.auditDigest)fail('mixed_checkpoint_partial_audit_changed');
       if(b.cursor){
        if(b.throughMs<=a.throughMs||digest(a.receipt)!==digest(b.receipt))fail('mixed_checkpoint_partial_progress');
        if(a.cursor&&(a.cursorSourceDigest!==b.cursorSourceDigest||a.cursorEquipmentDigest!==b.cursorEquipmentDigest||
         b.cursor.completed.length<a.cursor.completed.length||
         a.cursor.completed.some((row,i)=>{const n=b.cursor!.completed[i];return !n||row.atMs!==n.atMs||row.candy!==n.candy||row.champion!==n.champion;})))
         fail('mixed_checkpoint_partial_prefix');
       }else if(!b.done||a.cursor||digest(a.state)!==digest(b.state))fail('mixed_checkpoint_empty_transition');
      }else if(b.cursor||!b.receipt||b.auditDigest!==audit(a,b,'combat'))fail('mixed_checkpoint_invalid_completed_leg');
     }
    }
   });
   const review=await run(mixedCheckpoint);
   let terminalComparisonPassed=false;
   let commitPlan:null|{digest:string;blockers:string[];contributionCount:number;segmentCount:number;segmentPacketDigest:string;expectedWalletGold:number;nextWalletGold:number;nextRevision:number;combatXp:number;combatGold:number;combatKills:number;canonicalCommitAuthorized:false}=null;
   let atomic:Awaited<ReturnType<typeof rehearsePartyMixedAtomicCommit23>>|null=null;
   if(mixedCheckpoint.compareRequestId!==undefined){
    const peer=await run({accountId:scope.accountId,characterId:scope.characterId,expectedRevision:scope.expectedRevision,requestId:mixedCheckpoint.compareRequestId,kind:'status'});
    if(peer.wrote||!review.metadata.completed||!peer.metadata.completed||review.metadata.endMs!==peer.metadata.endMs||
     review.metadata.partition===peer.metadata.partition||review.metadata.partitionDigest===peer.metadata.partitionDigest)
     fail('mixed_checkpoint_peer_not_independent_or_complete');
    if(digest(review.projection)!==digest(peer.projection)||digest(review.journal)!==digest(peer.journal))fail('mixed_checkpoint_terminal_partition_diverged');
    terminalComparisonPassed=true;
    const commitScope:PartyMixedCommitScope23={accountId:scope.accountId,characterId:scope.characterId,expectedRevision:scope.expectedRevision,
     sourceDigest,equipmentDigest,buildDigest:digest(lockedTreeRow),startedAtMs,endMs:review.metadata.endMs};
    const plan=planPartyMixedCommitReview23(commitScope,state,review.projection.projected.state,review.journal.projected);
    commitPlan={digest:digest(plan),blockers:plan.blockers,contributionCount:plan.contributions.length,segmentCount:plan.segmentReceipts.length,segmentPacketDigest:plan.segmentPacketDigest,expectedWalletGold:plan.expectedWalletGold,
     nextWalletGold:plan.nextWalletGold,nextRevision:plan.nextRevision,combatXp:plan.combatXp,combatGold:plan.combatGold,combatKills:plan.combatKills,canonicalCommitAuthorized:false};
    if(mixedCheckpoint.atomicRequestId!==undefined){
     atomic=await rehearsePartyMixedAtomicCommit23(tx,{requestId:mixedCheckpoint.atomicRequestId,scope:commitScope,source:state,
      projected:review.projection.projected.state,journal:review.journal.projected,proof:[
       {sessionId:review.metadata.sessionId,checkpointDigest:review.metadata.checkpointDigest,partitionDigest:review.metadata.partitionDigest},
       {sessionId:peer.metadata.sessionId,checkpointDigest:peer.metadata.checkpointDigest,partitionDigest:peer.metadata.partitionDigest}
      ]});
     if(atomic.receipt.planDigest!==commitPlan.digest)fail('mixed_atomic_plan_diverged');
    }
   }
   const summarize=(lane:Lane)=>({reward:null,projectedSaveDigest:digest(lane.state),characterXp:lane.state.character?.xp??null,
    gold:lane.state.character?.gold??null,hp:lane.state.character?.currentHp??null,barrier:null,legs:lane.legs,throughMs:lane.throughMs,
    done:lane.done,reason:lane.reason,recoveryCertificationPending:!!lane.recovery,receipt:lane.receipt,
    noncombatSteps:lane.noncombatSteps,noncombatReceipt:lane.noncombatReceipt,auditDigest:lane.auditDigest,tailPending:lane.tailPending,
    inFlight:lane.cursor?{throughMs:lane.cursor.throughMs,kills:lane.cursor.completed.length,hp:lane.cursor.hp,cursorDigest:digest(lane.cursor),rewardsApplied:false as const}:null});
   const baseline=summarize(review.projection.baseline),projected=summarize(review.projection.projected);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query(review.wrote||atomic?.wrote?'COMMIT':'ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:Math.min(baseline.throughMs,projected.throughMs),baseline,projected,truncated:review.metadata.endMs<now,
    mixedCheckpoint:{...review.metadata,terminalComparisonPassed,peerComparisonRequired:!terminalComparisonPassed,
     journalDigest:digest(review.journal),baselineSettlements:review.journal.baseline.length,projectedSettlements:review.journal.projected.length,
     commitPlan,atomicShadowReceipt:atomic?{...atomic.receipt,replayed:atomic.replayed}:null},reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(queueHandoff==='repeated'){
   const endMs=Math.min(now,startedAtMs+300000);
   const treeContext={activeFromMs:Math.max(1,startedAtMs),projection:{...tree,compactSkills:profile}};
   const summarize=async(withSignatures:boolean)=>{
    let current:GameState=JSON.parse(JSON.stringify(state)),lastThrough=startedAtMs;
    let activeSet:PartyHuntSettlementSet23|null=withSignatures?setId:null;
    const legs:{targetId:string;setId:PartyHuntSettlementSet23|null;startedAtMs:number;throughMs:number;reward:unknown;
     cursorDigest:string;saveDigest:string;noncombatSegments:unknown;buildDigest:string;buildRefrozen:boolean;
     goalReached:boolean;stopReason:string|null;handoff:boolean;recoveryProbe:ReturnType<typeof probePartyQueueRecovery23>|null}[]=[];
    const limit=Math.min(32,(character.activityQueue?.length??0)+1);
    let stoppedReason:string|null=null;
    let pendingRecovery:PartyQueueRecoveryLaunch23|null=null;
    for(let i=0;i<limit&&current.activity?.kind==='combat';i++){
     const source=current.activity,hero=current.character;
     if(!hero||source.lastClaimAtMs<lastThrough||source.startedAtMs!==source.lastClaimAtMs||
      source.lastClaimAtMs>endMs)fail('repeated_queue_clock');
     if(endMs-source.lastClaimAtMs<1000){stoppedReason='remaining_window_under_one_second';break;}
     const goal=source.queueGoal;
     if(hero.activityQueueCombatRecovery||!source.queueManaged||
      (source.huntGoal&&(!['session_kills','champion_defeats','duration_seconds'].includes(source.huntGoal.kind)||!Number.isSafeInteger(source.huntGoal.value)||source.huntGoal.value<1))||
      (goal&&(!['session_kills','next_cycle','duration_seconds','character_level'].includes(goal.kind)||!Number.isSafeInteger(goal.value)||goal.value<1))){
      stoppedReason='unsupported_next_hunt';break;
     }
     if(!source.soloHuntTreeV2?.compactSkills||source.soloHuntTreeV2.buildRevision!==tree.buildRevision||
      source.soloHuntTreeV2.accountId!==scope.accountId||source.soloHuntTreeV2.characterId!==hero.id)
      fail('repeated_queue_invalid_build_scope');
     const earned=i===0?{buildRevision:tree.buildRevision,effects:tree.effects,compactSkills:profile}:
      recompileQueuedGameplayBuildReview23(state,current,lockedTreeRow);
     const projectedBuild=projectCompactRuntimeSupportV2(earned.compactSkills,'hunt'),nextProfile=projectedBuild.profile;
     assertCompactRuntimeSupportV2(nextProfile,'hunt');
     const buildRefrozen=digest(nextProfile)!==digest(source.soloHuntTreeV2.compactSkills)||digest(earned.effects)!==digest(source.soloHuntTreeV2.effects);
     if(i===0&&buildRefrozen)fail('repeated_queue_original_build_changed');
     // A new hunt has no elapsed work or runtime state. Re-freeze only at
     // this exact boundary, never reinterpret a previously settled hunt.
     if(i>0){
      const {omittedEffects:_,...prior}=source.soloHuntTreeV2;
      current={...current,activity:{...source,soloHuntTreeV2:{...prior,effects:earned.effects,compactSkills:nextProfile,
       ...(projectedBuild.omitted.length?{omittedEffects:projectedBuild.omitted}:{})}}};
     }
     const nextTreeContext={...treeContext,projection:{...treeContext.projection,effects:earned.effects,compactSkills:nextProfile}};
     const {verified:copies}=await verifyEquippedPartyCopies23(tx,current,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
     const hooks=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:copies.map(v=>v.piece),combatV2Enabled:true},true).hooks;
     if(hooks.length>1)fail('repeated_queue_ambiguous_signature');
     const verifiedSet=hooks[0]?.setId??null;
     if(verifiedSet!==null&&verifiedSet!=='PE_RUNEBOUND_VIGIL'&&verifiedSet!=='PE_WAYFARERS_PACT'&&verifiedSet!=='PE_MOONFANG_PURSUIT'&&verifiedSet!=='PE_ECHOHEART_VESTMENT')fail('repeated_queue_unsupported_signature');
     activeSet=withSignatures?verifiedSet:null;
     const recoveryProbe=pendingRecovery?probePartyQueueRecovery23(current,endMs,activeSet,pendingRecovery):null;
     // Failed certification must never expose an unverified started hunt
     // as a successful review. This entire transaction remains nonpaying.
     if(recoveryProbe&&!recoveryProbe.ready)fail('recovery_hunt_not_safe_with_verified_signature');
     pendingRecovery=null;
     const buildDigest=digest(current.activity!.soloHuntTreeV2);
     const lane=reviewPartyHuntMixedQueue23(current,endMs,activeSet,nextTreeContext,true),final=lane.finalState;
     if(!final?.character||final.character.id!==hero.id||final.account.longTermAccountScopeId!==scope.accountId||
      lane.first.cursor.throughMs<source.lastClaimAtMs||lane.first.cursor.throughMs>endMs||
      lane.first.reward.kills!==lane.first.cursor.completed.length||
      final.character.activeIdleRuleIdV40!==hero.activeIdleRuleIdV40||
      (final.activity&&(final.activity.lastClaimAtMs<lane.first.cursor.throughMs||final.activity.lastClaimAtMs>endMs)))
      fail('repeated_queue_invalid_projection');
     legs.push({targetId:source.targetId,setId:activeSet,startedAtMs:source.lastClaimAtMs,throughMs:lane.first.cursor.throughMs,
      reward:lane.first.reward,cursorDigest:digest(lane.first.cursor),saveDigest:digest(final),noncombatSegments:lane.segments,buildDigest,buildRefrozen,
      goalReached:lane.first.goalReached,stopReason:lane.first.reward.stoppedReason??null,handoff:lane.first.handoff,recoveryProbe});
     lastThrough=lane.first.cursor.throughMs;current=final;pendingRecovery=lane.recoveryLaunch;
     if(!lane.nextCombat)break;
     // Every new hunt must consume a queue entry, even for the same target.
     if((current.character?.activityQueue?.length??0)>=(hero.activityQueue?.length??0))fail('repeated_queue_no_handoff');
    }
    const next=current.activity;
    if(pendingRecovery)fail('recovery_hunt_not_certified_within_review');
    if(next?.kind==='combat'&&!stoppedReason)stoppedReason='bounded_leg_limit';
    return {reward:legs[0]?.reward??null,projectedSaveDigest:digest(current),characterXp:current.character?.xp??null,
     gold:current.character?.gold??null,hp:current.character?.currentHp??null,barrier:null,
     repeatedQueue:{legs,settledHunts:legs.length,stoppedReason,
      finalActivity:next?{kind:next.kind,targetId:next.targetId,lastClaimAtMs:next.lastClaimAtMs}:null,
      remainingQueue:current.character?.activityQueue??[],remainingMs:next?endMs-next.lastClaimAtMs:0}};
   };
   const baseline=await summarize(false),projected=await summarize(true);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query('ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:endMs,baseline,projected,truncated:endMs<now,
    queueHandoff:{mode:'repeated_certified_hunts' as const,liveSettlement:false as const},
    reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(queueHandoff==='mixed'){
   const endMs=Math.min(now,startedAtMs+300000);
   const treeContext={activeFromMs:Math.max(1,startedAtMs),projection:{...tree,compactSkills:profile}};
   const summarize=async(signature:PartyHuntSettlementSet23|null)=>{
    const lane=reviewPartyHuntMixedQueue23(state,endMs,signature,treeContext),final=lane.finalState,next=final?.activity;
    if(final&&(final.character?.id!==character.id||final.account.longTermAccountScopeId!==scope.accountId||
      (next&&next.lastClaimAtMs>endMs)))fail('invalid_mixed_queue_projection');
    let freshHunt:null|{setId:PartyHuntSettlementSet23|null;equipmentDigest:string;startedAtMs:number;targetId:string;treeDigest:string}=null;
    let nextHuntPreview:null|{throughMs:number;cursorDigest:string;kills:number;hp:number;goalReached:boolean;stoppedReason:string;reward:unknown}=null;
    if(lane.nextCombat){
     if(!final?.character||next?.kind!=='combat'||!next.soloHuntTreeV2?.compactSkills)fail('missing_fresh_hunt');
     // Recompute the profile from the authoritative selection at the new
     // character level. A progression-induced change needs a separate
     // build freeze; fail closed rather than reuse an outdated build.
     const nextProfile=projectCompactRuntimeSupportV2(compileGameplayCompactSkillsV2(final.character.classId,final.character.level,tree.skills),'hunt').profile;
     assertCompactRuntimeSupportV2(nextProfile,'hunt');
     if(combinedClassCombatSkillProgress(final.character).level!==combinedClassCombatSkillProgress(character).level||
      digest(nextProfile)!==digest(next.soloHuntTreeV2.compactSkills)||next.soloHuntTreeV2.buildRevision!==tree.buildRevision||
      digest(next.soloHuntTreeV2.effects)!==digest(tree.effects))fail('fresh_hunt_build_changed');
     const {verified:nextCopies}=await verifyEquippedPartyCopies23(tx,final,scope.accountId,scope.characterId,v=>ports.resolveEntropyKey(v),true);
     const hooks=compileEquippedPartyEventSetsV59({characterId:scope.characterId,verifiedEquipped:nextCopies.map(v=>v.piece),combatV2Enabled:true},true).hooks;
     if(hooks.length>1)fail('fresh_hunt_ambiguous_signature');
     const nextSet=hooks[0]?.setId??null;
     if(nextSet!==null&&nextSet!=='PE_RUNEBOUND_VIGIL'&&nextSet!=='PE_WAYFARERS_PACT'&&nextSet!=='PE_MOONFANG_PURSUIT'&&nextSet!=='PE_ECHOHEART_VESTMENT')fail('fresh_hunt_unsupported_signature');
     freshHunt={setId:signature===null?null:nextSet,equipmentDigest:digest(nextCopies),startedAtMs:next.startedAtMs,
      targetId:next.targetId,treeDigest:digest(next.soloHuntTreeV2)};
     // A fresh cursor uses the new activity clock and recertified set, not
     // the prior encounter's proc history. Preview only supported goals;
     // no second settlement or further handoff is applied in this pass.
     const goal=next.queueGoal;
     if(endMs-next.startedAtMs>=1000&&!next.huntGoal&&!final.character.activeIdleRuleIdV40&&
      !final.character.activityQueueCombatRecovery&&
      (!goal||((goal.kind==='session_kills'||goal.kind==='next_cycle')&&Number.isSafeInteger(goal.value)&&goal.value>0))){
      const isolated:GameState=JSON.parse(JSON.stringify(final));
      isolated.activity={...isolated.activity!,queueManaged:undefined,queueGoal:undefined};
      isolated.character={...isolated.character!,activityQueue:undefined};
      let cursor=beginPartyHuntBoundaryReview23(isolated,endMs,freshHunt.setId),goalReached=false;
      while(cursor.throughMs<endMs&&!cursor.stoppedReason){
       const prior=cursor,target=Math.min(endMs,prior.throughMs+15000);
       cursor=advancePartyHuntBoundaryReview23(isolated,prior,target).cursor;
       if(goal&&cursor.completed.length>=goal.value){
        const boundary=cursor.completed[goal.value-1].atMs;
        cursor=advancePartyHuntBoundaryReview23(isolated,prior,boundary).cursor;
        if(cursor.throughMs!==boundary||cursor.completed.length!==goal.value||cursor.partial||cursor.stoppedReason)
         fail('fresh_hunt_goal_boundary_diverged');
        goalReached=true;break;
       }
       if(cursor.throughMs===prior.throughMs&&!cursor.stoppedReason)fail('fresh_hunt_no_progress');
      }
      const projection=projectPartyHuntBoundaryReward23(isolated,cursor);
      if(projection.reward.kills!==cursor.completed.length||projection.state.activity!==null)fail('fresh_hunt_invalid_projection');
      nextHuntPreview={throughMs:cursor.throughMs,cursorDigest:digest(cursor),kills:cursor.completed.length,hp:cursor.hp,
       goalReached,stoppedReason:cursor.stoppedReason,reward:projection.reward};
     }
    }
    return {reward:lane.first.reward,projectedSaveDigest:final?digest(final):null,characterXp:final?.character?.xp??null,
     gold:final?.character?.gold??null,hp:final?.character?.currentHp??lane.first.cursor.hp,barrier:null,
     mixedQueue:{firstThroughMs:lane.first.cursor.throughMs,goalReached:lane.first.goalReached,
      noncombatSegments:lane.segments,freshHunt,nextHuntPreview,remainingMs:next?endMs-next.lastClaimAtMs:0,
      pausedReason:final?.character?.activityQueuePausedReason??null}};
   };
   const baseline=await summarize(null),projected=await summarize(setId);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query('ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:endMs,baseline,projected,truncated:endMs<now,
    queueHandoff:{mode:'mixed_queue_fresh_hunt_boundary' as const,nextHuntSettled:false as const,
     nextHuntPreviewed:!!baseline.mixedQueue.nextHuntPreview||!!projected.mixedQueue.nextHuntPreview},
    reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(queueHandoff){
   const endMs=Math.min(now,startedAtMs+300000);
   const summarize=(signature:PartyHuntSettlementSet23|null)=>{
    const tailReview=queueHandoff==='tail'?reviewPartyHuntQueueTail23(state,endMs,signature):undefined;
    const lane=tailReview?.first??reviewPartyHuntQueueHandoff23(state,endMs,signature);
    const next=lane.state?.activity,hero=lane.state?.character;
    if(lane.state&&(!hero||hero.id!==character.id||lane.state.account.longTermAccountScopeId!==scope.accountId||
     hero.xp-character.xp!==lane.reward.xp||lane.reward.kills!==lane.cursor.completed.length||
     (next&&(next.kind==='combat'||next.lastClaimAtMs!==lane.cursor.throughMs))))
     fail('invalid_queue_handoff_projection');
    const final=tailReview?.finalState;
    if(final&&(final.character?.id!==character.id||final.account.longTermAccountScopeId!==scope.accountId||
     final.activity?.kind==='combat'||(final.activity&&final.activity.lastClaimAtMs>endMs)))fail('invalid_queue_tail_projection');
    return {reward:lane.reward,projectedSaveDigest:lane.state?digest(lane.state):null,
     characterXp:hero?.xp??null,gold:hero?.gold??null,hp:hero?.currentHp??lane.cursor.hp,barrier:null,
     handoff:{throughMs:lane.cursor.throughMs,goalReached:lane.goalReached,startedNext:lane.handoff,
      nextActivity:next?{kind:next.kind,targetId:next.targetId,startedAtMs:next.startedAtMs}:null,
      remainingQueue:hero?.activityQueue??character.activityQueue,pausedReason:hero?.activityQueuePausedReason??null,
      remainingMs:endMs-lane.cursor.throughMs,cursorDigest:digest(lane.cursor)},
     ...(tailReview?{tail:{reward:tailReview.tail?.reward??null,finalSaveDigest:final?digest(final):null,
      characterXp:final?.character?.xp??null,gold:final?.character?.gold??null,hp:final?.character?.currentHp??null,
      finalActivity:final?.activity?{kind:final.activity.kind,targetId:final.activity.targetId,lastClaimAtMs:final.activity.lastClaimAtMs}:null,
      remainingQueue:final?.character?.activityQueue??null,pausedReason:final?.character?.activityQueuePausedReason??null,
      processed:!!final,activitySettled:!!tailReview.tail}}:{})};
   };
   const baseline=summarize(null),projected=summarize(setId);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query('ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:endMs,baseline,projected,truncated:endMs<now,
    queueHandoff:{mode:queueHandoff==='tail'?'noncombat_tail_review' as const:'first_noncombat_handoff' as const,
     tailReviewRequested:queueHandoff==='tail',tailSettled:queueHandoff==='tail'&&!!baseline.tail?.activitySettled&&!!projected.tail?.activitySettled},
    reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(incremental){
   type Pair={baseline:PartyHuntBoundaryCursor23;projected:PartyHuntBoundaryCursor23};
   const begin=(endMs:number):Pair=>({baseline:beginPartyHuntBoundaryReview23(state,endMs,null),projected:beginPartyHuntBoundaryReview23(state,endMs,setId)});
   const inventoryCounts=new Map<string,number>();
   for(const row of state.inventory.stacks)inventoryCounts.set(row.itemId,(inventoryCounts.get(row.itemId)??0)+row.quantity);
   const validate=(pair:Pair,target:number,endMs:number,verifiedPrefix?:Pair)=>{
    for(const [key,signature] of [['baseline',null],['projected',setId]] as const){
     const cursor=pair[key];
     if(!cursor||cursor.version!=='party-hunt-boundary-23-review'||cursor.characterId!==character.id||
      cursor.monsterId!==activity.targetId||cursor.startMs!==startedAtMs||cursor.endMs!==endMs||
      cursor.setId!==signature||!Number.isSafeInteger(cursor.throughMs)||cursor.throughMs<startedAtMs||
      cursor.throughMs>target||(!cursor.stoppedReason&&cursor.throughMs!==target)||
      !Number.isFinite(cursor.hp)||cursor.hp<1||!Array.isArray(cursor.completed)||cursor.completed.length>partyIncrementalKillBudget23(endMs-startedAtMs)||
      !Array.isArray(cursor.foodSpent)||!Number.isSafeInteger(cursor.preparationEncounters)||
      cursor.preparationEncounters!==Math.min(character.preparation?.remainingEncounters??0,cursor.completed.length)||
      typeof cursor.stoppedReason!=='string'||!Number.isFinite(cursor.enemyHp)||cursor.enemyHp<0||
      (cursor.stoppedReason&&cursor.hp!==1)||
      (signature==='PE_RUNEBOUND_VIGIL'?(!cursor.barrier||!!cursor.offensive):signature===null?(!!cursor.barrier||!!cursor.offensive):(!cursor.offensive||!!cursor.barrier||cursor.offensive.setId!==signature)))
      fail('invalid_persisted_incremental_cursor');
     const prefixCount=verifiedPrefix?.[key].completed.length??0;
     if(prefixCount>cursor.completed.length)fail('invalid_persisted_completion_prefix');
     for(let i=prefixCount;i<cursor.completed.length;i++){
      const row=cursor.completed[i];
      if(!Number.isSafeInteger(row.atMs)||row.atMs<=startedAtMs||row.atMs>cursor.throughMs||
       typeof row.candy!=='boolean'||typeof row.champion!=='boolean'||(i>0&&row.atMs<=cursor.completed[i-1].atMs))
       fail('invalid_persisted_completion_history');
     }
     const foodIds=new Set<string>();
     for(const row of cursor.foodSpent){
      const available=inventoryCounts.get(row.itemId)??0;
      if(foodIds.has(row.itemId)||!Number.isSafeInteger(row.quantity)||row.quantity<=0||row.quantity>available)
       fail('invalid_persisted_food_history');
      foodIds.add(row.itemId);
     }
    }
   };
   const validateTransition=(prior:Pair,next:Pair,decodedAppend=false)=>{
    for(const key of ['baseline','projected'] as const){
     const a=prior[key],b=next[key];
     if(a.stoppedReason){
      const {completed:oldHistory,...oldRuntime}=a,{completed:newHistory,...newRuntime}=b;
      if(oldHistory.length!==newHistory.length||digest(oldRuntime)!==digest(newRuntime)||
       (!decodedAppend&&digest(oldHistory)!==digest(newHistory)))fail('stopped_incremental_lane_changed');
      continue;
     }
     if(b.throughMs<a.throughMs||b.completed.length<a.completed.length||b.preparationEncounters<a.preparationEncounters||
      (!decodedAppend&&digest(b.completed.slice(0,a.completed.length))!==digest(a.completed))||
      (b.offensive?.castCount??0)<(a.offensive?.castCount??0)||
      (b.barrier?.lastProcAtMs??0)<(a.barrier?.lastProcAtMs??0))fail('incremental_history_regressed');
     const food=new Map(b.foodSpent.map(row=>[row.itemId,row.quantity]));
     if(a.foodSpent.some(row=>(food.get(row.itemId)??0)<row.quantity))fail('incremental_food_regressed');
    }
   };
   // Within one locked request a cursor is immutable after validation.
   // Reuse summaries for terminal comparison and the returned receipt.
   const summarizeRaw=(cursor:PartyHuntBoundaryCursor23)=>{
    const lane=projectPartyHuntBoundaryReward23(state,cursor),next=lane.state.character;
    if(!next||next.id!==character.id||lane.state.account.longTermAccountScopeId!==scope.accountId||
     lane.state.activity!==null||lane.reward.kills!==cursor.completed.length||
     next.xp-character.xp!==lane.reward.xp||next.gold-character.gold!==lane.reward.gold)
     fail('invalid_incremental_reward_projection');
    return {reward:lane.reward,projectedSaveDigest:digest(lane.state),characterXp:next.xp,gold:next.gold,
     hp:next.currentHp,barrier:null};
   };
   const summaries=new WeakMap<PartyHuntBoundaryCursor23,ReturnType<typeof summarizeRaw>>();
   const summarize=(cursor:PartyHuntBoundaryCursor23)=>{
    let summary=summaries.get(cursor);
    if(!summary){summary=summarizeRaw(cursor);summaries.set(cursor,summary);}
    return summary;
   };
   const authority={setId,sourceDigest,equipmentDigest,startedAtMs,now};
   const engine={
    begin,validate,validateTransition,encode:encodePartyIncrementalPair23,decode:decodePartyIncrementalPair23,
    advance:(prior:Pair,target:number)=>({baseline:advancePartyHuntBoundaryReview23(state,prior.baseline,target).cursor,
     projected:advancePartyHuntBoundaryReview23(state,prior.projected,target).cursor}),
    verifyTerminal:(pair:Pair,target:number,endMs:number)=>{
     const initial=begin(endMs);
     for(const key of ['baseline','projected'] as const){
      const reference=advancePartyHuntBoundaryReview23(state,initial[key],target).cursor;
      if(digest(reference)!==digest(pair[key])||digest(summarize(reference))!==digest(summarize(pair[key])))
       fail('persisted_incremental_terminal_diverged');
     }
    }
   };
   const review=await runPartyIncrementalCheckpoint23(tx,incremental,authority,engine);
   let peerComparisonPassed=false,peerSessionId:string|undefined;
   const cursors=review.projection;
   const long=review.metadata.peerComparisonRequired;
   // Long reviews do not run a multi-hour simulation under one transaction.
   // A separately advanced, differently partitioned chain is required for
   // comparison evidence. Both chains are read under this same source fence.
   if(incremental.compareRequestId!==undefined){
    if(!long||!review.metadata.completed)fail('peer_comparison_requires_completed_long_review');
    const peer=await runPartyIncrementalCheckpoint23(tx,{kind:'status',accountId:scope.accountId,
     characterId:scope.characterId,expectedRevision:scope.expectedRevision,requestId:incremental.compareRequestId},authority,engine);
    if(!peer.metadata.completed||peer.metadata.endMs!==review.metadata.endMs||
     peer.metadata.sessionId===review.metadata.sessionId||peer.metadata.partitionDigest===review.metadata.partitionDigest)
     fail('peer_comparison_requires_distinct_completed_partition');
    if(digest(peer.projection)!==digest(cursors))fail('peer_incremental_cursor_diverged');
    // Equal canonical cursor inputs imply the same reward projection; check
    // both actual summaries as well before reporting comparison success.
    if(digest(summarize(peer.projection.baseline))!==digest(summarize(cursors.baseline))||
     digest(summarize(peer.projection.projected))!==digest(summarize(cursors.projected)))
     fail('peer_incremental_reward_diverged');
    peerComparisonPassed=true;peerSessionId=peer.metadata.sessionId;
   }
   const rewardProjectionDeferred=long&&!review.metadata.completed;
   const progress=(cursor:PartyHuntBoundaryCursor23)=>({reward:null,projectedSaveDigest:null,characterXp:null,gold:null,hp:cursor.hp,barrier:null});
   const baseline=rewardProjectionDeferred?progress(cursors.baseline):summarize(cursors.baseline),
    projected=rewardProjectionDeferred?progress(cursors.projected):summarize(cursors.projected);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query(review.metadata.replayed?'ROLLBACK':'COMMIT');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:review.throughMs,baseline,projected,truncated:review.throughMs<now,
    incrementalCheckpoint:{...review.metadata,terminalComparisonPassed:review.metadata.terminalComparisonPassed||peerComparisonPassed,
     comparisonMode:peerComparisonPassed?'distinct_checkpoint_partitions':review.metadata.terminalComparisonPassed?'uninterrupted':'pending',
     peerComparisonPassed,peerSessionId,rewardProjectionDeferred,
     baselineCursorDigest:digest(cursors.baseline),projectedCursorDigest:digest(cursors.projected),
     baselineThroughMs:cursors.baseline.throughMs,projectedThroughMs:cursors.projected.throughMs,
     baselineKills:cursors.baseline.completed.length,projectedKills:cursors.projected.completed.length,
     baselineStopped:!!cursors.baseline.stoppedReason,projectedStopped:!!cursors.projected.stoppedReason},
    reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  if(boundaryComparison){
   const endMs=Math.min(now,startedAtMs+300000);
   const compare=(signature:PartyHuntSettlementSet23|null)=>{
    const initial=beginPartyHuntBoundaryReview23(state,endMs,signature);
    let cursor=initial,advances=0,partialAdvances=0;
    // Irregular, server-selected cutoffs exercise search, wind-up, combat
    // and kill boundaries without accepting a client-controlled clock.
    const windows=[1739,7013,19331,59003,11027,43781];
    const candy=eventCandyWindow(state,'combat');
    const targets=new Set<number>([endMs]);
    for(let i=0,target=startedAtMs;target<endMs;i++){
     target=Math.min(target+windows[i%windows.length],endMs);targets.add(target);
    }
    // Exercise either side of real candy edges, including the exact edge.
    // These are server-authored fixture cutoffs, never client input.
    for(const edge of candy?[candy.startsAtMs,candy.endsAtMs]:[]){
     for(const delta of [-1,0,1]){
      const target=edge+delta;
      if(Number.isSafeInteger(target)&&target>startedAtMs&&target<=endMs)targets.add(target);
     }
    }
    let previousPreparation=0,preparationTransitions=0;
    for(const target of [...targets].sort((a,b)=>a-b)){
     const step=advancePartyHuntBoundaryReview23(state,cursor,target);
     cursor=step.cursor;
     if(step.advanced){advances++;if(cursor.partial)partialAdvances++;}
     if(cursor.preparationEncounters<previousPreparation)fail('preparation_counter_regressed');
     if(cursor.preparationEncounters>previousPreparation)preparationTransitions++;
     previousPreparation=cursor.preparationEncounters;
     if(cursor.stoppedReason)break;
    }
    const uninterrupted=advancePartyHuntBoundaryReview23(state,initial,endMs).cursor;
    if(digest(cursor)!==digest(uninterrupted))fail('incremental_boundary_cursor_diverged');
    const result=projectPartyHuntBoundaryReward23(state,cursor),reference=projectPartyHuntBoundaryReward23(state,uninterrupted);
    if(digest(result)!==digest(reference))fail('incremental_boundary_reward_diverged');
    const next=result.state.character;
    if(!next||next.id!==character.id||result.state.activity!==null||
     result.reward.kills!==cursor.completed.length||next.xp-character.xp!==result.reward.xp||
     next.gold-character.gold!==result.reward.gold)fail('invalid_boundary_projection');
    return {summary:{reward:result.reward,projectedSaveDigest:digest(result.state),characterXp:next.xp,gold:next.gold,
     hp:next.currentHp,barrier:null},
     metadata:{throughMs:cursor.throughMs,advances,partialAdvances,remainingMs:endMs-cursor.throughMs,
      unfinishedEncounter:cursor.partial??null,preparationEncounters:cursor.preparationEncounters,
      preparationTransitions,candyKills:cursor.completed.filter(row=>row.candy).length,
      stoppedReason:cursor.stoppedReason,cursorDigest:digest(cursor),offensiveCheckpoint:cursor.offensive??null,
      barrierCheckpoint:cursor.barrier??null}};
   };
   const baseline=compare(null),projected=compare(setId);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   await tx.query('ROLLBACK');began=false;
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:endMs,baseline:baseline.summary,projected:projected.summary,
    truncated:endMs<now,boundaryComparison:{mode:'incremental_frozen_clock_encounters' as const,
     matchedUninterrupted:true as const,baseline:baseline.metadata,projected:projected.metadata,
     cumulativeNotAdditive:true as const},reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  const project=(throughMs:number,horizonMs:number)=>{
  const result=settlePartyHuntReview23(state,throughMs,setId,horizonMs);
  if(digest(state)!==sourceDigest)fail('source_state_mutated');
  const summarize=(lane:typeof result.baseline)=>{
   const next=lane.state.character;
   if(!next||next.id!==character.id||lane.state.account.longTermAccountScopeId!==scope.accountId||lane.state.activity!==null||
    !Number.isSafeInteger(lane.reward.kills)||lane.reward.kills<0||!Number.isFinite(next.currentHp)||next.currentHp<1||
    next.xp-character.xp!==lane.reward.xp||next.gold-character.gold!==lane.reward.gold)fail('invalid_settlement_projection');
   return {reward:lane.reward,projectedSaveDigest:digest(lane.state),characterXp:next.xp,gold:next.gold,hp:next.currentHp,barrier:lane.barrier,
    ...(lane.offensive?{offensive:lane.offensive}:{})};
  };
  const baseline=summarize(result.baseline),projected=summarize(result.projected);
  if(result.baseline.offensive!==null||result.baseline.barrier!==null)fail('unexpected_baseline_signature');
  const audit=result.projected.offensive;
  if(setId==='PE_RUNEBOUND_VIGIL'){
   if(audit!==null||!result.projected.barrier)fail('missing_defensive_audit');
  }else if(!audit||result.projected.barrier!==null||audit.setId!==setId||
   audit.completedEncounters!==projected.reward.kills||
   !Number.isSafeInteger(audit.completedCasts)||audit.completedCasts<0||
   !Number.isSafeInteger(audit.completedProcs)||audit.completedProcs<0||audit.completedProcs>audit.completedCasts||
   !Number.isSafeInteger(audit.skippedCasts)||audit.skippedCasts<0||
   !Number.isSafeInteger(audit.trimmedEncounters)||audit.trimmedEncounters<0||
   audit.trimmedEncounters>audit.completedEncounters||audit.trimmedEncounters>audit.skippedCasts||
   (audit.trimmedEncounters===0)!==(audit.skippedCasts===0)||
   (audit.completedProcs===0?audit.lastCompletedProcAtMs!==null:
    audit.lastCompletedProcAtMs===null||!Number.isSafeInteger(audit.lastCompletedProcAtMs)||
    audit.lastCompletedProcAtMs<activity.lastClaimAtMs||audit.lastCompletedProcAtMs>throughMs)||
   (setId==='PE_MOONFANG_PURSUIT'&&audit.completedProcs!==0))fail('invalid_offensive_audit');
  return {baseline,projected};
  };
  if(checkpoint){
   const review=await runPartySettlementCheckpoint23(tx,checkpoint,{setId,sourceDigest,equipmentDigest,startedAtMs,now},project);
   if(digest(state)!==sourceDigest)fail('source_state_mutated');
   // Status and exact retries have no intended writes. Roll them back.
   await tx.query(review.metadata.replayed?'ROLLBACK':'COMMIT');began=false;
   // Preserve the existing one-shot API shape. Checkpoint metadata is
   // additive and only present in the explicitly requested review lane.
   return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
    equipmentDigest,startedAtMs,throughMs:review.throughMs,...review.projection,
    truncated:review.throughMs<now,checkpoint:review.metadata,reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
  }
  const throughMs=Math.min(now,startedAtMs+300000),projection=project(throughMs,throughMs-startedAtMs);
  await tx.query('ROLLBACK');began=false;
  return {version:'party-hunt-settlement-23-review' as const,setId,sourceRevision:scope.expectedRevision,sourceDigest,
   equipmentDigest,startedAtMs,throughMs,...projection,
   truncated:throughMs<now,reviewOnly:true as const,rewardsGranted:false as const,saveChanged:false as const};
 }catch(error){if(began)await tx.query('ROLLBACK');throw error;}finally{tx.release();}
}
