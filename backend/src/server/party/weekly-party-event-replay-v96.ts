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
import type {VerifiedV2EquipmentEffectSource} from
 '../combat/v2/equipment-trait-engine-authority';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {
 simulateFrozenPartyEventEquipmentV92,
 type FrozenPartyEventV92Witness,type VerifiedPartyEventV92Ports,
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
};
function executePartyReplayV96(input:PartyReplayInputV96,qaEnabled:boolean,captureFrames=false):{review:NonpayingPartyEventReplayV96;result:CombatResult;frames?:VisualStateFrameReviewV2[]}{
 if(!qaEnabled||PARTY_EVENT_REPLAY_V96_RELEASED||
   process.env.NODE_ENV==='production')
  throw Error('party_event_v96_unreleased');
 if(!input||!input.witness||!input.combat||
   !Array.isArray(input.sources)||!input.ports)
  throw Error('party_event_v96_invalid_source');
 const frozenDigest=enemyV2SnapshotDigest({
  witness:input.witness,combat:input.combat,sources:input.sources,
 });
 const firstFrames:VisualStateFrameReviewV2[]|undefined=captureFrames?[]:undefined,secondFrames:VisualStateFrameReviewV2[]|undefined=captureFrames?[]:undefined;
 const first=simulateFrozenPartyEventEquipmentV92(input,true,firstFrames);
 const firstAudit=reviewPartyEventCombatResultV95({...input,result:first},true);
 if(enemyV2SnapshotDigest({
  witness:input.witness,combat:input.combat,sources:input.sources,
 })!==frozenDigest)
  throw Error('party_event_v96_frozen_source_modified');
 const second=simulateFrozenPartyEventEquipmentV92(input,true,secondFrames);
 const secondAudit=reviewPartyEventCombatResultV95({...input,result:second},true);
 if(enemyV2SnapshotDigest({
  witness:input.witness,combat:input.combat,sources:input.sources,
 })!==frozenDigest||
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
/** Private outcome evidence for the tier and reward projection. Still nonpaying. */
export function reviewFrozenPartyEventOutcomeV96(input:PartyReplayInputV96,qaEnabled=false){return executePartyReplayV96(input,qaEnabled);}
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
