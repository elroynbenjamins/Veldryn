/**
 * Veldryn Party Events V96 — TEST-ONLY deterministic Day 8 replay gate.
 *
 * This does NOT mint or sign a V87 victory/tier certificate and cannot
 * authorize a chest, wallet, inventory, inbox or activity-point mutation.
 * Both simulations must bind to the same privately verified frozen event
 * and equipped-copy revisions; any replay divergence fails closed.
 */
import {visualFrameDigestV2,type VisualStateFrameReviewV2} from '../combat/v2/visual-state-frames-review';
import {projectGroupVisualReviewV2} from '../combat/v2/group-visual-replay-review';
import type {CombatInput,CombatResult} from '../combat/types';
import {derivePartyFamilyObjective23,type PartyObjectiveRoute23} from './weekly-party-family-objective-23-review';
import type {VerifiedV2EquipmentEffectSource} from
 '../combat/v2/equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {
 simulateFrozenPartyEventEquipmentV92,
 type FrozenPartyEventV92Witness,type VerifiedPartyEventV92Ports,type PartyReactiveSetBattleReview23,
} from './weekly-party-event-eq2-traits-v92';
import {
 reviewPartyEventCombatResultV95,
 type PartyEventCombatReviewV95,
} from './weekly-party-event-result-audit-v95';

export const PARTY_EVENT_REPLAY_V96_RELEASED=false;
export const PARTY_EVENT_REPLAY_V96_VERSION='party-event-replay-v96' as const;

export interface NonpayingPartyEventReplayV96 {
 readonly version:typeof PARTY_EVENT_REPLAY_V96_VERSION;
 readonly status:'deterministic_qa_replay';
 readonly replayCount:2;
 readonly identicalReplay:true;
 readonly independentlyCertified:false;
 readonly claimable:false;
 readonly rewardGranted:false;
 readonly sourceDigest:string;
 readonly audit:PartyEventCombatReviewV95;
}

// Process-local QA provenance only. A JSON round-trip or caller-created
// envelope is not a replay issued by this module. This is deliberately not
// a durable signature, identity check, or V87 settlement certificate.
const issuedReplayDigests=new WeakMap<NonpayingPartyEventReplayV96,string>();
export function isIntactIssuedPartyReviewV96(replay:unknown):boolean{
 if(!replay||typeof replay!=='object')return false;
 const issued=issuedReplayDigests.get(replay as NonpayingPartyEventReplayV96);
 if(!issued)return false;
 try{return enemyV2SnapshotDigest(replay)===issued;}catch{return false;}
}

/** No HTTP/Edge handler calls this. The injected callback is a QA contract,
 * not a real independently authenticated DB witness. */
type PartyReplayInputV96={
 readonly witness:FrozenPartyEventV92Witness;
 readonly combat:CombatInput;
 readonly sources:readonly VerifiedV2EquipmentEffectSource[];
 readonly ports:VerifiedPartyEventV92Ports;
 /** Optional source-bound private 2.3 reactive-set rehearsal. */
 readonly reactiveSets?:PartyReactiveSetBattleReview23;
};
function executePartyReplayV96(input:PartyReplayInputV96,qaEnabled:boolean,captureFrames=false):{review:NonpayingPartyEventReplayV96;result:CombatResult;frames?:VisualStateFrameReviewV2[]}{
 if(!qaEnabled||PARTY_EVENT_REPLAY_V96_RELEASED||
   process.env.NODE_ENV==='production')
  throw Error('party_event_v96_unreleased');
 if(!input||!input.witness||!input.combat||
   !Array.isArray(input.sources)||!input.ports)
  throw Error('party_event_v96_invalid_source');
 const sourceDigest=()=>enemyV2SnapshotDigest({
  witness:input.witness,combat:input.combat,sources:input.sources,
  ...(input.reactiveSets?{reactiveSetVersion:'party-reactive-set-23-review',
    reactiveSetSources:input.reactiveSets.sources}:{}),
 });
 const frozenDigest=sourceDigest();
 const firstFrames:VisualStateFrameReviewV2[]|undefined=captureFrames?[]:undefined,secondFrames:VisualStateFrameReviewV2[]|undefined=captureFrames?[]:undefined;
 const first=simulateFrozenPartyEventEquipmentV92(input,true,firstFrames,input.reactiveSets);
 const firstAudit=reviewPartyEventCombatResultV95({...input,result:first},true);
 if(sourceDigest()!==frozenDigest)
  throw Error('party_event_v96_frozen_source_modified');
 const second=simulateFrozenPartyEventEquipmentV92(input,true,secondFrames,input.reactiveSets);
 const secondAudit=reviewPartyEventCombatResultV95({...input,result:second},true);
 if(sourceDigest()!==frozenDigest||
   firstAudit.resultDigest!==secondAudit.resultDigest||
   firstAudit.reviewDigest!==secondAudit.reviewDigest||
   (firstFrames&&secondFrames&&visualFrameDigestV2(firstFrames)!==visualFrameDigestV2(secondFrames)))
  throw Error('party_event_v96_replay_diverged');
 const replay:NonpayingPartyEventReplayV96={
  version:PARTY_EVENT_REPLAY_V96_VERSION,
  status:'deterministic_qa_replay',
  replayCount:2,identicalReplay:true,
  independentlyCertified:false,claimable:false,rewardGranted:false,
  sourceDigest:frozenDigest,audit:firstAudit,
 };
 issuedReplayDigests.set(replay,enemyV2SnapshotDigest(replay));
 return {review:replay,result:first,frames:firstFrames};
}
export function reviewFrozenPartyEventReplayV96(input:PartyReplayInputV96,qaEnabled=false):NonpayingPartyEventReplayV96{
 return executePartyReplayV96(input,qaEnabled).review;
}
/** Separate visual QA read: exactly the same two verified simulations.
 * No changes to the V96 issued review envelope or V97 ledger digest. */
export function reviewPartyEventVisualReplayV2(input:PartyReplayInputV96,focusAccountId:string,qaEnabled=false){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_event_visual_review_disabled');
 const index=input.witness.roster.findIndex(row=>row.accountId===focusAccountId);
 if(index<0)throw Error('party_event_visual_viewer_not_in_roster');
 const {result,frames}=executePartyReplayV96(input,true,true);
 return projectGroupVisualReviewV2(input.combat,result,index,'party_event',true,frames);
}


/** 2.3 finale detail sidecar. Actual engine events only, with encounter-local
 * aliases. The legacy V96 review and V97 digest remain unchanged. */
export interface PartyFinaleCue23 {
 readonly atMs:number;
 readonly kind:'warning'|'impact'|'interrupt'|'phase';
 readonly abilityId:string;
 readonly title:string;
 readonly castTimeMs?:number;
 readonly interruptible?:boolean;
 readonly hpThresholdPct?:number;
 readonly allyId?:string;
}
const phaseNames23:Readonly<Record<string,string>>={
 PE_V90_CARAVAN_FORMATION:'Defensive Formation',
 PE_V90_CARAVAN_LAST_STAND:'Last Stand',
 PE_V90_NIGHTFALL_SHROUD:'Nightfall Shroud',
 PE_V90_NIGHTFALL_LAST_HUNT:'The Last Hunt',
 PE_V90_WARD_IGNITION:'Ward Ignition',
 PE_V90_WARD_FRACTURE:'Fractured Wards',
 PE_V90_RELIQUARY_REFLECTION:'Mirror Veil',
 PE_V90_RELIQUARY_FRACTURED_MIRROR:'Fractured Mirror',
};

/** Runs exactly the same two simulations as V96. Only the selected tier
 * captures presentation frames, avoiding a second visual replay pass.
 * The focus ID must be an authenticated roster member in any future host.
 * No private character or account IDs in the presentation sidecar. */
export function reviewPartyFinaleTierDetail23(
 input:PartyReplayInputV96,focusAccountId:string|null,qaEnabled=false,
 objectiveRoute?:PartyObjectiveRoute23,
){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('party_finale_detail_23_unreleased');
 const focus=focusAccountId===null?-1:input.witness.roster.findIndex(row=>row.accountId===focusAccountId);
 if(focusAccountId!==null&&focus<0)throw Error('party_finale_detail_23_viewer_not_in_roster');
 const routeDigest=objectiveRoute?enemyV2SnapshotDigest(objectiveRoute):null;
 const {review,result,frames}=executePartyReplayV96(input,true,focus>=0);
 if(objectiveRoute&&enemyV2SnapshotDigest(objectiveRoute)!==routeDigest)
  throw Error('party_finale_detail_23_objective_route_modified');
 const objective=objectiveRoute?derivePartyFamilyObjective23(input.witness.family,objectiveRoute,input.combat,result,true):null;
 const boss=input.combat.enemies[0];
 const abilities=new Map(boss.abilities.map(a=>[a.id,a]));
 const phases=new Map((boss.phases??[]).map(p=>[p.id,p]));
 const aliases=new Map(input.combat.players.map((a,i)=>[a.id,'ally-'+(i+1)]));
 const cues:PartyFinaleCue23[]=[];
 // Track one boss cast at a time; don't invent a successful interrupt
 // for a different actor or a cast that was never started.
 let casting:string|null=null;
 for(const e of result.events){
  const a=e.abilityId?abilities.get(e.abilityId):undefined;
  if(e.actorId===boss.id&&e.type==='cast_start'&&a){
   casting=a.id;
   cues.push({atMs:e.atMs,kind:'warning',abilityId:a.id,title:a.name,
    castTimeMs:a.castTimeMs,interruptible:a.interruptible===true});
  }else if(e.actorId===boss.id&&e.type==='cast_complete'&&a){
   if(casting===a.id)casting=null;
   cues.push({atMs:e.atMs,kind:'impact',abilityId:a.id,title:a.name});
  }else if(e.type==='interrupt'&&e.targetId===boss.id&&e.interruptedAbilityId===casting&&casting!==null){
   const interrupted=abilities.get(casting);
   const allyId=e.actorId?aliases.get(e.actorId):undefined;
   if(interrupted&&allyId)cues.push({atMs:e.atMs,kind:'interrupt',
    abilityId:interrupted.id,title:interrupted.name,allyId});
   casting=null;
  }else if(e.actorId===boss.id&&e.type==='phase'&&e.abilityId){
   const phase=phases.get(e.abilityId);
   if(phase)cues.push({atMs:e.atMs,kind:'phase',abilityId:phase.id,
    title:phaseNames23[phase.id]??phase.id,
    hpThresholdPct:Math.round(phase.hpPct*100)});
  }
 }
 if(cues.length>1024)throw Error('party_finale_detail_23_cue_limit');
 const finalBoss=result.enemies[0];
 if(!finalBoss||!Number.isFinite(finalBoss.hp)||finalBoss.hp<0||
  finalBoss.hp>boss.stats.maxHp||!Number.isFinite(boss.stats.maxHp)||boss.stats.maxHp<=0)
  throw Error('party_finale_detail_23_invalid_boss_state');
 const contributions=review.audit.contributions.map((row,i)=>{
  const role=input.combat.players[i].role;
  if(role==='enemy')throw Error('party_finale_detail_23_invalid_role');
  return {allyId:'ally-'+(i+1),role,damageDone:row.damageDone,
   healingDone:row.healingDone,shieldsCreated:row.shieldsCreated,
   damageTaken:row.damageTaken,interrupts:row.interrupts};
 });
 const details={bossMaxHp:boss.stats.maxHp,bossRemainingHp:finalBoss.hp,
  contributions,cues,...(objective?{objective}: {})};
 const detailsDigest=enemyV2SnapshotDigest({resultDigest:review.audit.resultDigest,...details});
 const visual=focus<0?null:projectGroupVisualReviewV2(input.combat,result,focus,'party_event',true,frames);
 return {review,details,detailsDigest,visual};
}
