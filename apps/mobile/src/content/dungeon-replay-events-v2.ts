import type {CoopCombatReplayCueView} from '../core/coop-presentation';
import type {VisualReplayEventV2} from './combat-replay-cues-v2';
/** Convert only the already displayed prefix of an immutable server replay.
 * In particular, equal timestamps do not reveal subsequent actions.
 * Casts, phases, companion assists and unknown outcomes never become hits.
 */
export function dungeonReplayEventsV2(cues:readonly CoopCombatReplayCueView[],cueIndex:number,durationMs:number,actorIds:readonly string[]):readonly VisualReplayEventV2[]|null{
 if(!Array.isArray(cues)||cues.length>5000||!Number.isInteger(cueIndex)||cueIndex<0||cueIndex>=cues.length||
  !Number.isSafeInteger(durationMs)||durationMs<0||!Array.isArray(actorIds)||actorIds.length<2||actorIds.length>8||new Set(actorIds).size!==actorIds.length)return null;
 const ids=new Set(actorIds),out:VisualReplayEventV2[]=[];
 let last=-1;
 for(const cue of cues.slice(0,cueIndex+1)){
  if(!cue||!Number.isSafeInteger(cue.atMs)||cue.atMs<0||cue.atMs<last||cue.atMs>durationMs)return null;
  last=cue.atMs;
  if(cue.type!=='action'||!cue.actorId||!cue.targetId||!ids.has(cue.actorId)||!ids.has(cue.targetId))continue;
  const type=cue.outcome==='miss'?'miss':cue.actionKind;
  if(type!=='miss'&&type!=='damage'&&type!=='heal'&&type!=='shield')continue;
  if(type!=='miss'&&!(typeof cue.amount==='number'&&Number.isFinite(cue.amount)&&cue.amount>0))continue;
  out.push({atMs:cue.atMs,type,actorId:cue.actorId,targetId:cue.targetId,abilityId:cue.abilityId,...(type==='miss'?{}:{amount:cue.amount}),...(type==='damage'&&cue.outcome==='critical'?{critical:true}:{})});
 }
 return out;
}

/** Prepare an immutable full replay once, plus its cue-index boundary table.
 * A timestamp is not sufficient: later actions may share that timestamp. */
import {prepareReplayTimelineV2} from './combat-replay-cues-v2';
export interface DungeonPreparedTimelineV2{
 readonly events:readonly VisualReplayEventV2[];
 readonly visibleCounts:readonly number[];
}
export function prepareDungeonTimelineV2(cues:readonly CoopCombatReplayCueView[],durationMs:number,actorIds:readonly string[]):DungeonPreparedTimelineV2|null{
 if(!Array.isArray(cues)||cues.length<1||cues.length>5000||!Number.isSafeInteger(durationMs)||durationMs<0||!Array.isArray(actorIds)||actorIds.length<2||actorIds.length>8||new Set(actorIds).size!==actorIds.length)return null;
 const ids=new Set(actorIds),out:VisualReplayEventV2[]=[],counts:number[]=[];
 let last=-1;
 for(const cue of cues){
  if(!cue||!Number.isSafeInteger(cue.atMs)||cue.atMs<0||cue.atMs<last||cue.atMs>durationMs)return null;
  last=cue.atMs;
  if(cue.type==='action'&&cue.actorId&&cue.targetId&&ids.has(cue.actorId)&&ids.has(cue.targetId)){
   const type=cue.outcome==='miss'?'miss':cue.actionKind;
   if((type==='miss'||type==='damage'||type==='heal'||type==='shield')&&(type==='miss'||typeof cue.amount==='number'&&Number.isFinite(cue.amount)&&cue.amount>0))
    out.push({atMs:cue.atMs,type,actorId:cue.actorId,targetId:cue.targetId,abilityId:cue.abilityId,...(type==='miss'?{}:{amount:cue.amount}),...(type==='damage'&&cue.outcome==='critical'?{critical:true}:{})});
  }
  counts.push(out.length);
 }
 const events=prepareReplayTimelineV2(out);return events?Object.freeze({events,visibleCounts:Object.freeze(counts)}):null;
}
