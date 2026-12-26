/** Compact, truthful B replay only. HP comes from actual completed engine
 * ticks, not reconstructed damage deltas or client-side estimates. */
import type {CombatEvent,CombatResult} from '../combat/types';
import type {PartyEventHealthFrameV1} from '../combat/v2/party-event-target-authority-v1';
import {PARTY_EVENT_FORMATION_VERSION,type PartyEventFormationV1,type PartyEventFormationEnemyV1,type PartyEventTargetOrderV1} from './weekly-party-formation-v1';
export type PartyFormationReplayBeatKindV1='damage'|'dot_tick'|'miss'|'heal'|'hot_tick'|'shield'|'cast_complete'|'phase'|'interrupt'|'death'|'down'|'combat_end';
const replayKinds:readonly PartyFormationReplayBeatKindV1[]=['damage','dot_tick','miss','heal','hot_tick','shield','cast_complete','phase','interrupt','death','down','combat_end'];
export interface PartyFormationReplayBeatV1{
 readonly t:number;readonly k:PartyFormationReplayBeatKindV1;readonly actorId?:string;readonly targetId?:string;readonly abilityId?:string;readonly amount?:number;
 /** HP thousandths at the end of the completed combat tick. */
 readonly enemyHp:readonly number[];readonly partyHp:readonly number[];
}
export interface PartyFormationReplayV1{
 readonly version:typeof PARTY_EVENT_FORMATION_VERSION;readonly targetOrder:PartyEventTargetOrderV1;
 readonly enemies:readonly (PartyEventFormationEnemyV1&{maxHp:number;finalHp:number})[];
 readonly partyActorIds:readonly string[];readonly beats:readonly PartyFormationReplayBeatV1[];
 readonly sampledEvents:number;readonly totalEvents:number;
}
export function buildPartyFormationReplayV1(formation:PartyEventFormationV1,order:PartyEventTargetOrderV1,result:CombatResult&{formationFrames:readonly PartyEventHealthFrameV1[]},maxBeats:number):PartyFormationReplayV1{
 const limit=Math.max(3,Math.min(96,Math.floor(maxBeats)));
 const enemies=result.enemies.map((e,i)=>{
  const descriptor=formation.enemies[i];
  if(!descriptor||descriptor.enemyId!==e.definition.id)throw Error('party_event_formation_replay_scope');
  return {...descriptor,maxHp:e.definition.stats.maxHp,finalHp:e.hp};
 });
 if(enemies.length!==3||!result.formationFrames.length)throw Error('party_event_formation_replay_scope');
 const actors=new Set([...result.players,...result.enemies].map(a=>a.definition.id));
 const frames=result.formationFrames,candidates:{event:CombatEvent;index:number;frame:PartyEventHealthFrameV1}[]=[];
 let frameIndex=0;
 for(const [index,event] of result.events.entries()){
  if(!replayKinds.includes(event.type as PartyFormationReplayBeatKindV1)||event.type==='combat_end')continue;
  if((event.actorId&&!actors.has(event.actorId))||(event.targetId&&!actors.has(event.targetId)))continue;
  while(frameIndex+1<frames.length&&frames[frameIndex]!.eventCount<=index)frameIndex++;
  const frame=frames[frameIndex]!;
  if(frame.eventCount<=index||frame.atMs!==event.atMs)throw Error('party_event_formation_replay_frame_scope');
  candidates.push({event,index,frame});
 }
 // Retain deaths/down and authored enemy casts preferentially, then spread
 // ordinary recorded effects evenly. Final authoritative state always stays.
 const room=limit-1,high=candidates.filter(c=>c.event.type==='death'||c.event.type==='down'||c.event.type==='phase'||c.event.type==='interrupt'||c.event.type==='cast_complete'&&formation.enemies.some(e=>e.enemyId===c.event.actorId));
 const takeEvenly=<T>(values:readonly T[],count:number)=>Array.from({length:Math.min(count,values.length)},(_,i)=>values[Math.floor((i+1)*values.length/Math.min(count,values.length))-1]!);
 const selected=new Set(takeEvenly(high,Math.ceil(room/2)));
 // One actual miss, when present, keeps avoidance visible without flooding the
 // bounded replay or displacing the reserved authored-cast/defeat cues.
 const misses=candidates.filter(c=>c.event.type==='miss'&&!selected.has(c));
 if(selected.size<room&&misses.length)selected.add(takeEvenly(misses,1)[0]!);
 for(const row of takeEvenly(candidates.filter(c=>!selected.has(c)),room-selected.size))selected.add(row);
 const beats:PartyFormationReplayBeatV1[]=[...selected].sort((a,b)=>a.index-b.index).map(({event,frame})=>({
  t:event.atMs,k:event.type as PartyFormationReplayBeatKindV1,...(event.actorId?{actorId:event.actorId}:{}),...(event.targetId?{targetId:event.targetId}:{}),
  ...(event.abilityId?{abilityId:event.abilityId}:{}),...(Number.isFinite(event.amount)?{amount:event.amount}:{}),enemyHp:frame.enemyHp,partyHp:frame.partyHp,
 }));
 const final=frames.at(-1)!;
 if(final.atMs!==result.durationMs)throw Error('party_event_formation_replay_terminal_scope');
 beats.push({t:result.durationMs,k:'combat_end',enemyHp:final.enemyHp,partyHp:final.partyHp});
 return {version:PARTY_EVENT_FORMATION_VERSION,targetOrder:order,enemies,partyActorIds:result.players.map(p=>p.definition.id),beats,sampledEvents:beats.length,totalEvents:candidates.length+1};
}
