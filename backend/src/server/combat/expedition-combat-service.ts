import { createHash } from 'node:crypto';
import { persistentPlayerState, simulateCombat, simulateCombatWithServerAuthoritiesV2 } from './engine';
import {combineStatTreeGrantsV2,issueFrozenStatTreeGrantV2,statTreeEffectGemAuthorityEnabledV2} from './v2/effect-gem-private-damage-authority';
import type { CombatantDefinition, CombatResult, EncounterBossTuning, PersistentActorState } from './types';
import { EXPEDITION_ENCOUNTERS } from './content/expedition-encounters';
import {pveEncounterPreview,type PveEncounterPreview} from './pve-encounter-identity';
import {buildPveSimulationTelemetry,type PveSimulationTelemetry} from './pve-simulation-telemetry';
import {pveBossTelegraph,type PveBossTelegraph} from './pve-encounter-identity';
import {applyCoopRoomModifier} from '../expeditions/coop-room-modifiers';
import {applyDungeonCompanionCounters,type DungeonCompanionCounter} from '../coop/dungeon-companion-counters';

export interface BuildExpeditionEncounterInput {
  encounterId:string;
  enemyAttackMultiplier?:number;
  enemyHpMultiplier?:number;
  enemyDefenseMultiplier?:number;
  /** Optional trusted event-boss shield scaling; absent for all old/regular runs. */
  enemyShieldMultiplier?:number;
  bossTuning?:EncounterBossTuning;
  enemyLevel?:number;
  enemyDamageProfile?:'qmode-v1';
  /** Deterministic, server-selected modifier on a combat route node. */
  roomModifierId?:string;
  roomModifierElite?:boolean;
}
export interface ResolveExpeditionCombatInput extends BuildExpeditionEncounterInput {
  runId:string;
  nodeIndex:number;
  serverSeed:string;
  players:CombatantDefinition[];
  /** Server-classified disconnected players. Their client actions are replaced
   * by deterministic basic attacks plus safe defensive abilities. */
  safetyAiPlayerIds?:readonly string[];
  maxDurationMs?:number;
  initialPlayerState?:Record<string,PersistentActorState>;
  /** Keystone grants frozen onto each party member's attested loadout
   * snapshot. Absent for every run made before the keystone lane opened, and
   * ignored while the grant's own release gate is unset — in both cases this
   * encounter resolves on exactly the path it resolves on today. */
  statTreeGrants?:readonly ExpeditionStatTreeGrantV2[];
}
/** One member's frozen keystone grant. `buildDigest` is the server's own
 * attestation of the snapshot the families were frozen with, so an edit made
 * after the run started cannot change what the run executes. */
export interface ExpeditionStatTreeGrantV2{
  readonly actorId:string;
  readonly buildDigest:string;
  readonly families:readonly string[];
}
export type ExpeditionCombatReplayCueType='action'|'phase'|'cast'|'interrupt'|'down'|'assist'|'victory'|'wipe'|'timeout';
export interface ExpeditionCombatReplayState{ id:string; hp:number; shield:number; }
export interface ExpeditionCombatReplayStatus{ targetId:string; sourceId?:string; kind:'buff'|'debuff'|'dot'|'hot'; tag:string; label:string; abilityId?:string; startsAtMs:number; expiresAtMs:number; }
export interface ExpeditionCombatReplayGemState{ targetId:string; tag:string; expiriesAtMs:number[]; }
export interface ExpeditionCombatReplayGemSnapshot{ atMs:number; states:ExpeditionCombatReplayGemState[]; }
export interface ExpeditionCombatReplayCombatant{ id:string; name:string; team:'players'|'enemies'; maxHp:number; startHp:number; startShield:number; boss:boolean; }
export interface ExpeditionCombatReplayCue{
  atMs:number;
  type:ExpeditionCombatReplayCueType;
  actorId?:string;
  actorName?:string;
  targetId?:string;
  targetName?:string;
  abilityId?:string;
  abilityName?:string;
  durationMs?:number;
  actionKind?:'damage'|'heal'|'shield';
  outcome?:'critical'|'miss';
  absorbed?:number;
  gemProc?:boolean;
  amount?:number;
  states?:ExpeditionCombatReplayState[];
}
export interface ExpeditionCombatCommitPayload {
  success:boolean;
  resultJson:{reason:string;durationMs:number;downs:string[];playerHp:Record<string,number>;enemyHp:Record<string,number>;damage:Record<string,number>;healing:Record<string,number>;damageTaken:Record<string,number>;interrupts:Record<string,number>;eventDigest:string;eventCount:number;bossPhaseIds:string[];bossCastAbilityIds:string[];encounterIdentity?:PveEncounterPreview;companionCounters?:DungeonCompanionCounter[];pveTelemetry:PveSimulationTelemetry;replayCombatants:ExpeditionCombatReplayCombatant[];replayStatuses:ExpeditionCombatReplayStatus[];replayGemStates:ExpeditionCombatReplayGemSnapshot[];replayCues:ExpeditionCombatReplayCue[]};
  debugEvents?:CombatResult['events'];
  endingPlayerState:Record<string,PersistentActorState>;
}

export function expeditionEncounterPreview(encounterId:string,enemyLevel?:number):PveEncounterPreview|undefined{
  const factory=EXPEDITION_ENCOUNTERS[encounterId];
  return factory?pveEncounterPreview(enemyLevel===undefined?factory():buildExpeditionEncounter({encounterId,enemyLevel})):undefined;
}
export function expeditionBossTelegraph(encounterId:string):PveBossTelegraph|undefined{
 const factory=EXPEDITION_ENCOUNTERS[encounterId];return factory?pveBossTelegraph(factory()):undefined;
}

/** Scale only flat boss shield values; no change to damage or other ability effects. */
function withScaledBossShields(enemy:CombatantDefinition,scale:number):CombatantDefinition{
 if(!enemy.boss||scale===1)return enemy;
 const effect=(e:CombatantDefinition['abilities'][number]['effects'][number])=>e.kind==='shield'&&typeof e.flat==='number'?{...e,flat:e.flat*scale}:e;
 return {...enemy,abilities:enemy.abilities.map(a=>({...a,effects:a.effects.map(effect)})),
  ...(enemy.phases?{phases:enemy.phases.map(p=>({...p,effects:p.effects.map(effect)}))}:{})};
}

export function buildExpeditionEncounter(input:BuildExpeditionEncounterInput):CombatantDefinition[] {
  const factory=EXPEDITION_ENCOUNTERS[input.encounterId]; if(!factory) throw new Error(`unknown_encounter:${input.encounterId}`);
  const shieldScale=input.enemyShieldMultiplier??1;
  if(!Number.isFinite(shieldScale)||shieldScale<0||shieldScale>1)throw new Error('invalid_enemy_shield_multiplier');
  const tuning=input.bossTuning,removed=new Set(tuning?.removeAbilityIds??[]);
  return factory().map((enemy,index)=>{
    // Frostfall's five accessible tiers span levels 10–30; do not clamp its level-10 enemies to 65% of level-35 stats.
    const minimumRatio=input.encounterId.startsWith('EVENT_FROSTFALL_')?.25:.65;
    const levelRatio=input.enemyLevel===undefined?1:Math.max(minimumRatio,Math.min(1.2,input.enemyLevel/Math.max(1,enemy.level)));
    const base={...enemy,level:input.enemyLevel??enemy.level,stats:{...enemy.stats,maxHp:enemy.stats.maxHp*levelRatio*(input.enemyHpMultiplier??1),attackPower:enemy.stats.attackPower*levelRatio*(input.enemyAttackMultiplier??1),defense:enemy.stats.defense*levelRatio*(input.enemyDefenseMultiplier??1)}};
    if(!base.boss||!tuning)return withScaledBossShields(applyCoopRoomModifier(base,input.roomModifierId,index,input.roomModifierElite),shieldScale);
    const abilities=base.abilities.filter(ability=>!removed.has(ability.id)).map(ability=>{
      const damageMultiplier=tuning.abilityDamageMultipliers?.[ability.id]??1,cooldownMultiplier=tuning.abilityCooldownMultipliers?.[ability.id]??1;
      return {...ability,cooldownMs:Math.max(500,Math.round(ability.cooldownMs*cooldownMultiplier)),effects:ability.effects.map(effect=>(effect.kind==='damage'||effect.kind==='dot')&&effect.coeff!==undefined?{...effect,coeff:effect.coeff*damageMultiplier}:effect)};
    });
    for(const added of tuning.addAbilities??[])if(!abilities.some(ability=>ability.id===added.id))abilities.push(structuredClone(added));
    const phases=[...(base.phases??[])];for(const added of tuning.addPhases??[])if(!phases.some(phase=>phase.id===added.id))phases.push(structuredClone(added));
    return withScaledBossShields(applyCoopRoomModifier({...base,abilities,phases},input.roomModifierId,index,input.roomModifierElite),shieldScale);
  });
}

function publicReplay(result:CombatResult,initialPlayerState?:Record<string,PersistentActorState>):{combatants:ExpeditionCombatReplayCombatant[];statuses:ExpeditionCombatReplayStatus[];gemStates:ExpeditionCombatReplayGemSnapshot[];cues:ExpeditionCombatReplayCue[]}{
  const definitions=[...result.players,...result.enemies].map(state=>state.definition);
  const byId=new Map(definitions.map(definition=>[definition.id,definition]));
  const playerIds=new Set(result.players.map(player=>player.definition.id));
  const combatants:ExpeditionCombatReplayCombatant[]=definitions.map(definition=>{
    const carried=playerIds.has(definition.id)?initialPlayerState?.[definition.id]:undefined;
    const startHp=Math.max(0,Math.min(definition.stats.maxHp,carried?.hp??definition.stats.maxHp));
    return {id:definition.id,name:definition.name,team:definition.team,maxHp:Number(definition.stats.maxHp.toFixed(2)),startHp:Number(startHp.toFixed(2)),startShield:0,boss:Boolean(definition.boss)};
  });
  const maxHpById=new Map(combatants.map(item=>[item.id,item.maxHp]));
  const tracked=new Map(combatants.map(item=>[item.id,{hp:item.startHp,shield:item.startShield}]));
  const snapshot=():ExpeditionCombatReplayState[]=>combatants.map(item=>{const state=tracked.get(item.id)!;return{id:item.id,hp:Number(state.hp.toFixed(2)),shield:Number(state.shield.toFixed(2))};});
  const applyEventState=(event:CombatResult['events'][number])=>{
    if(!event.targetId)return;
    const state=tracked.get(event.targetId),maxHp=maxHpById.get(event.targetId);if(!state||maxHp===undefined)return;
    const amount=Math.max(0,event.amount??0),absorbed=Math.max(0,event.absorbed??0);
    if(event.type==='damage'||event.type==='dot_tick'){state.shield=Math.max(0,state.shield-absorbed);state.hp=Math.max(0,state.hp-amount);return;}
    if(event.type==='heal'||event.type==='hot_tick'){state.hp=Math.min(maxHp,state.hp+amount);return;}
    if(event.type==='shield'){state.shield=Math.max(0,state.shield+amount);}
    if(event.type==='status_remove'&&event.detail==='wardlight_expired')state.shield=Math.max(0,state.shield-amount);
  };
  const abilityNames=new Map<string,string>(),castDurations=new Map<string,number>(),companionAbilities=new Set<string>(),bossIds=new Set(result.enemies.filter(enemy=>enemy.definition.boss).map(enemy=>enemy.definition.id));
  for(const definition of definitions){
    for(const ability of definition.abilities){
      abilityNames.set(ability.id,ability.name);
      castDurations.set(ability.id,ability.castTimeMs);
      if(ability.tags?.includes('combat_companion')||ability.id.includes(':assist'))companionAbilities.add(ability.id);
    }
    for(const phase of definition.phases??[])abilityNames.set(phase.id,phase.name?.trim()||phase.id.replace(/_/g,' '));
  }
  const humanize=(value:string)=>value.replace(/^gem:/,'').replace(/[_:-]+/g,' ').replace(/\b\w/g,char=>char.toUpperCase());
  const statuses:ExpeditionCombatReplayStatus[]=result.events.filter(event=>event.type==='status_apply'&&event.targetId&&event.statusKind&&event.expiresAtMs!==undefined&&event.expiresAtMs>event.atMs).map(event=>({
    targetId:event.targetId!,
    sourceId:event.actorId,
    kind:event.statusKind!,
    tag:event.statusTag?.trim()||event.statusKind!,
    label:(event.abilityId?abilityNames.get(event.abilityId):undefined)?.trim()||humanize(event.statusTag?.trim()||event.statusKind!),
    abilityId:event.abilityId,
    startsAtMs:event.atMs,
    expiresAtMs:event.expiresAtMs!,
  }));
  const gemStates:ExpeditionCombatReplayGemSnapshot[]=result.events.filter(event=>event.type==='gem_state'&&Array.isArray(event.gemStates)).map(event=>({
    atMs:event.atMs,
    states:(event.gemStates??[]).map(state=>({targetId:state.targetId,tag:state.tag,expiriesAtMs:[...state.expiriesAtMs]})),
  }));
  const cues:ExpeditionCombatReplayCue[]=[],assistSeen=new Set<string>(),actionSeen=new Set<string>();
  let lastBasicBeatAt=-Infinity;
  const names=(id:string|undefined)=>id?byId.get(id)?.name:undefined;
  const push=(cue:Omit<ExpeditionCombatReplayCue,'states'>)=>cues.push({...cue,states:snapshot()});
  for(const event of result.events){
    applyEventState(event);
    if(event.type==='phase'&&event.actorId&&bossIds.has(event.actorId)){
      push({atMs:event.atMs,type:'phase',actorId:event.actorId,actorName:names(event.actorId),abilityId:event.abilityId,abilityName:event.abilityId?abilityNames.get(event.abilityId):undefined});
      continue;
    }
    if(event.type==='cast_start'&&event.actorId&&bossIds.has(event.actorId)){
      const duration=event.abilityId?castDurations.get(event.abilityId):undefined;
      push({atMs:event.atMs,type:'cast',actorId:event.actorId,actorName:names(event.actorId),targetId:event.targetId,targetName:names(event.targetId),abilityId:event.abilityId,abilityName:event.abilityId?abilityNames.get(event.abilityId):undefined,...(duration!==undefined?{durationMs:duration}:{})});
      continue;
    }
    if(event.actorId&&event.abilityId&&companionAbilities.has(event.abilityId)&&['damage','heal','shield','interrupt'].includes(event.type)){
      const key=`${event.atMs}:${event.actorId}:${event.abilityId}`;
      if(!assistSeen.has(key)){
        assistSeen.add(key);
        push({atMs:event.atMs,type:'assist',actorId:event.actorId,actorName:names(event.actorId),targetId:event.targetId,targetName:names(event.targetId),abilityId:event.abilityId,abilityName:abilityNames.get(event.abilityId)});
      }
      continue;
    }
    if(event.type==='interrupt'&&event.actorId){
      push({atMs:event.atMs,type:'interrupt',actorId:event.actorId,actorName:names(event.actorId),targetId:event.targetId,targetName:names(event.targetId),abilityId:event.abilityId,abilityName:event.abilityId?abilityNames.get(event.abilityId):undefined});
      continue;
    }
    if(event.type==='down'&&event.targetId&&result.players.some(player=>player.definition.id===event.targetId)){
      push({atMs:event.atMs,type:'down',actorId:event.actorId,actorName:names(event.actorId),targetId:event.targetId,targetName:names(event.targetId)});
      continue;
    }
    if((event.type==='damage'||event.type==='miss'||event.type==='heal'||event.type==='shield')&&event.actorId&&event.targetId&&event.abilityId){
      const basic=event.abilityId==='BASIC',key=`${event.atMs}:${event.actorId}:${event.targetId}:${event.abilityId}:${event.type}`;
      if(!actionSeen.has(key)&&(!basic||event.atMs-lastBasicBeatAt>=900)){
        actionSeen.add(key);if(basic)lastBasicBeatAt=event.atMs;
        const actionKind=event.type==='heal'?'heal':event.type==='shield'?'shield':'damage';
        push({atMs:event.atMs,type:'action',actorId:event.actorId,actorName:names(event.actorId),targetId:event.targetId,targetName:names(event.targetId),abilityId:event.abilityId,abilityName:basic?'Basic Attack':abilityNames.get(event.abilityId),actionKind,...(event.type==='miss'?{outcome:'miss' as const}:event.critical?{outcome:'critical' as const}:{}),...(event.absorbed!==undefined&&event.absorbed>0?{absorbed:event.absorbed}:{}),...(event.abilityId.startsWith('GEM_')?{gemProc:true}:{}),amount:event.type==='miss'?0:event.amount});
      }
      continue;
    }
    if(event.type==='combat_end')push({atMs:event.atMs,type:result.reason});
  }
  if(cues.length<=48)return{combatants,statuses,gemStates,cues};
  const terminal=cues[cues.length-1],source=cues.slice(0,-1);
  const sample=(items:ExpeditionCombatReplayCue[],limit:number)=>{if(items.length<=limit)return items;if(limit<=0)return[];const picked:ExpeditionCombatReplayCue[]=[];for(let i=0;i<limit;i++)picked.push(items[Math.min(items.length-1,Math.floor(i*items.length/limit))]);return picked;};
  const important=source.filter(cue=>cue.type!=='action'),keptImportant=sample(important,47),actionBudget=Math.max(0,47-keptImportant.length),keptActions=sample(source.filter(cue=>cue.type==='action'),actionBudget);
  return{combatants,statuses,gemStates,cues:[...keptImportant,...keptActions].sort((a,b)=>a.atMs-b.atMs).concat(terminal)};
}

/** Issue one grant per member that has keystones and combine them, so a party
 * executes all of its saved builds rather than one member's.
 *
 * Returns undefined — never throws — when there is nothing to grant or the
 * grant's release gate is unset, which is every deployment today. A member
 * whose actor is not in this encounter is dropped rather than refused: a
 * downed or substituted member must not fail the room for everyone else. */
export function expeditionKeystoneGrantV2(input:Parameters<typeof simulateCombat>[0],
  grants:readonly ExpeditionStatTreeGrantV2[]|undefined){
  if(!grants?.length||!statTreeEffectGemAuthorityEnabledV2())return undefined;
  const present=grants.filter(grant=>grant.families.length&&
    input.players.some(player=>player.id===grant.actorId&&player.combatV2?.version===2&&!player.effectGems?.length));
  if(!present.length)return undefined;
  const issued=present.map(grant=>{
    const authority=issueFrozenStatTreeGrantV2(input,grant,buildDigest=>buildDigest===grant.buildDigest);
    if(!authority)throw new Error('expedition_keystone_grant_refused');
    return authority;
  });
  return issued.length===1?issued[0]:combineStatTreeGrantsV2(input,issued);
}
export function resolveExpeditionCombat(input:ResolveExpeditionCombatInput, includeDebugTrace=false):ExpeditionCombatCommitPayload {
  const enemies=buildExpeditionEncounter(input);
  const safetyAiIds=new Set(input.safetyAiPlayerIds??[]);
  const players=input.players.map(player=>{
    if(!safetyAiIds.has(player.id))return player;
    const defensiveAbilities=player.abilities.filter(ability=>ability.effects.length>0&&ability.effects.every(effect=>effect.kind==='heal'||effect.kind==='shield'));
    return {...player,stats:{...player.stats,attackPower:player.stats.attackPower*.70,healingPower:player.stats.healingPower*.70},abilities:defensiveAbilities};
  });
  const matched=applyDungeonCompanionCounters(players,enemies,safetyAiIds);
  const combatInput={seed:`${input.serverSeed}:${input.runId}:${input.nodeIndex}:${input.encounterId}`,players:matched.players,enemies,initialPlayerState:input.initialPlayerState,maxDurationMs:input.maxDurationMs??180000,enemyDamageProfile:input.enemyDamageProfile};
  const keystones=expeditionKeystoneGrantV2(combatInput,input.statTreeGrants);
  // Only the gem runtime is added. The AI policy, RNG and every other
  // authority stay exactly as they are, so opening the keystone lane changes
  // the keystones and nothing else about how a room plays out.
  const result=keystones
    ?simulateCombatWithServerAuthoritiesV2(combatInput,{privateDamageGem:keystones})
    :simulateCombat(combatInput);
  const eventDigest=createHash('sha256').update(JSON.stringify(result.events)).digest().toString('hex');
  const rec=(xs:CombatResult['players'],pick:(x:CombatResult['players'][number])=>number)=>Object.fromEntries(xs.map(x=>[x.definition.id,Number(pick(x).toFixed(2))]));
  const bossIds=new Set(result.enemies.filter(enemy=>enemy.definition.boss).map(enemy=>enemy.definition.id));
  const unique=(values:Array<string|undefined>)=>[...new Set(values.filter((value):value is string=>Boolean(value)))];
  const bossPhaseIds=unique(result.events.filter(event=>event.type==='phase'&&event.actorId&&bossIds.has(event.actorId)).map(event=>event.abilityId));
  const bossCastAbilityIds=unique(result.events.filter(event=>event.type==='cast_start'&&event.actorId&&bossIds.has(event.actorId)).map(event=>event.abilityId));
  const replay=publicReplay(result,input.initialPlayerState),encounterIdentity=pveEncounterPreview(enemies),pveTelemetry=buildPveSimulationTelemetry(result,input.encounterId);
  return {success:result.victory,resultJson:{reason:result.reason,durationMs:result.durationMs,downs:result.players.filter(p=>p.downed).map(p=>p.definition.id),playerHp:rec(result.players,x=>x.hp),enemyHp:rec(result.enemies,x=>x.hp),damage:rec(result.players,x=>x.damageDone),healing:rec(result.players,x=>x.healingDone),damageTaken:rec(result.players,x=>x.damageTaken),interrupts:rec(result.players,x=>x.interrupts),eventDigest,eventCount:result.events.length,bossPhaseIds,bossCastAbilityIds,...(safetyAiIds.size?{safetyAiPlayerIds:[...safetyAiIds],safetyAiPolicy:{outputMultiplier:.70,allowedActions:['basic_attack','basic_defensive']}}:{}),...(encounterIdentity?{encounterIdentity}:{}),...(matched.matchups.length?{companionCounters:matched.matchups}:{}),pveTelemetry,replayCombatants:replay.combatants,replayStatuses:replay.statuses,replayGemStates:replay.gemStates,replayCues:replay.cues},endingPlayerState:persistentPlayerState(result),...(includeDebugTrace?{debugEvents:result.events}:{})};
}
