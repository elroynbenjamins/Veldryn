import {useMemo} from 'react';
import {CombatReplayCueLayerV2} from '../CombatReplayCueLayerV2';
import {coopPortraitActorsV2} from '../../content/combat-portrait-policy-v2';
import {partyVisualAnchorsV2} from '../../content/party-visual-anchors-v2';
import type {CombatCardStateV2} from '../../content/combat-card-state-v2';
import type {CombatBossWarningV2} from '../../content/combat-boss-warning-v2';
import type {VisualReplayEventV2} from '../../content/combat-replay-cues-v2';
import type {CoopRunView,CoopCombatReplayView} from '../../core/coop-presentation';
import {playbackCombatantState,playbackCombatantStatuses} from '../../core/dungeon-combat-playback';
/** Dev-only comparison using the existing completed server replay and the host's
 * exact cue index. No new clock, combat request, settlement, or live activation.
 * Unknown identities/rosters fail closed instead of guessing by name. */
export function DungeonReplayFormationV2({run,replay,cueIndex,revision,reduceMotion,onActorPress}:{run:CoopRunView;replay:CoopCombatReplayView;cueIndex:number;revision:string;reduceMotion:boolean;onActorPress:(id:string)=>void}){
 const roster=useMemo(()=>{
  const players=coopPortraitActorsV2(run.roleSlots);
  const combatants=replay.combatants;
  if(!players||!combatants||combatants.length<2||combatants.length>8||new Set(combatants.map(a=>a.id)).size!==combatants.length)return null;
  const enemies=combatants.filter(a=>a.team==='enemies'),realPlayers=combatants.filter(a=>a.team==='players');
  if(realPlayers.length!==players.length||players.some(p=>!realPlayers.some(a=>a.id===p.id))||enemies.length<1||enemies.length>4)return null;
  const anchors=partyVisualAnchorsV2(players.map(p=>p.id),enemies.map(e=>e.id));if(!anchors)return null;
  return {anchors,actors:[...players,...enemies.map(e=>({id:e.id,identity:{kind:'enemy' as const,name:e.name}}))],enemies};
 },[run.roleSlots,replay.combatants]);
 const events=useMemo(()=>{
  if(!roster||!Array.isArray(replay.cues)||replay.cues.length>5000)return null;
  const ids=new Set(roster.actors.map(a=>a.id)),out:VisualReplayEventV2[]=[];
  let last=-1;
  for(const cue of replay.cues.slice(0,cueIndex+1)){
   if(!Number.isSafeInteger(cue.atMs)||cue.atMs<last||cue.atMs>replay.durationMs)return null;
   last=cue.atMs;
   if(cue.type!=='action'||!cue.actorId||!cue.targetId||!ids.has(cue.actorId)||!ids.has(cue.targetId))continue;
   const type=cue.outcome==='miss'?'miss':cue.actionKind;
   if(type!=='miss'&&type!=='damage'&&type!=='heal'&&type!=='shield')continue;
   if(type!=='miss'&&!(typeof cue.amount==='number'&&Number.isFinite(cue.amount)&&cue.amount>0))continue;
   out.push({atMs:cue.atMs,type,actorId:cue.actorId,targetId:cue.targetId,abilityId:cue.abilityId,...(type==='miss'?{}:{amount:cue.amount}),...(type==='damage'&&cue.outcome==='critical'?{critical:true}:{})});
  }
  return out;
 },[roster,replay.cues,replay.durationMs,cueIndex]);
 if(!roster||!events||!Number.isInteger(cueIndex)||cueIndex<0||cueIndex>=replay.cues.length)return null;
 const cue=replay.cues[cueIndex],serverCursorMs=cue.atMs,encounterId=run.runId+':'+replay.nodeId;
 const states:CombatCardStateV2[]=roster.actors.flatMap(a=>{
  const state=playbackCombatantState(replay,cueIndex,a.id);
  if(!state)return [];
  const statuses=playbackCombatantStatuses(replay,cueIndex,a.id);
  return [{encounterId,revision,actorId:a.id,atMs:serverCursorMs,hp:state.hp,maxHp:state.maxHp,shield:state.shield,downed:state.hp===0,buffs:statuses.filter(s=>s.kind==='buff'||s.kind==='hot').map(s=>s.label),debuffs:statuses.filter(s=>s.kind==='debuff'||s.kind==='dot').map(s=>s.label)}];
 });
 const hasBoss=roster.enemies.some(e=>e.boss);
 const castDef=cue.type==='cast'?run.bossMechanic?.telegraph?.castAbilities.find(a=>a.id===cue.abilityId):undefined;
 const warning:CombatBossWarningV2|undefined=cue.type==='cast'&&cue.actorId&&roster.enemies.some(e=>e.id===cue.actorId&&e.boss)&&cue.abilityName?{encounterId,revision,atMs:serverCursorMs,actorId:cue.actorId,abilityId:cue.abilityId,label:cue.abilityName,durationMs:cue.durationMs,interruptible:castDef?.interruptible,targetLabel:cue.targetName}:undefined;
 return <CombatReplayCueLayerV2 encounterId={encounterId} revision={revision} actors={roster.actors} anchors={roster.anchors} events={events} serverCursorMs={serverCursorMs} actorStates={states} showBossWarning={hasBoss} bossWarning={warning} reduceMotionSetting={reduceMotion} onActorPress={onActorPress}/>;
}
