import type {CombatantDefinition} from './types';
import {projectMixedStatGem,resolveMixedGemIdentity} from '../equipment/gems/gem-mixed-runtime-candidate';
import type {SimplifiedGemStatV2} from '../equipment/gems/gem-catalog-v2-review';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from './v2/simplified-speed-policy';

export const MERGED_STAT_ENGINE_RELEASE_ENABLED=false as const;
const appliedTag='merged-stat-gem-rehearsal-v1';
const round=(n:number)=>Math.round(n*1e9)/1e9;
export type MergedStatSocket={instanceId:string;itemId:string;rollPercent?:number};
/** Rehearse modern stat gems on a server-assembled simplified actor.
 * The baseline must already include ALL legacy stats and non-gem equipment,
 * and must NOT contain merged stat gems. This is not a trusted source issuer.
 * Legacy sources are ignored here, never recalculated or silently retired. */
export function applyMergedStatGemsForRehearsal(actor:CombatantDefinition,sockets:readonly MergedStatSocket[]){
 if(actor.team!=='players'||!actor.tags?.includes(SIMPLIFIED_STAT_TAG_V2)||actor.tags.includes(appliedTag))
  throw Error('merged_stat_rehearsal_scope');
 const meta=actor.combatV2,base=meta?.simplifiedStatTotalsQA,effects=meta?.equipmentEffects;
 if(!meta||!base||!effects||!Number.isFinite(base.speed)||base.speed<0||base.speed>1||
  !Number.isFinite(base.abilityPower)||base.abilityPower<0||base.abilityPower>1||
  effects.abilityDamagePct!==base.abilityPower||effects.forgeHealingPowerPct!==base.abilityPower||
  effects.evasionPp!==simplifiedSpeedProjectionQA(base.speed).evasionPp)
  throw Error('merged_stat_rehearsal_base');
 if(!Array.isArray(sockets)||sockets.length>10)throw Error('merged_stat_socket_limit');
 const seen=new Set<string>(),totals:Partial<Record<SimplifiedGemStatV2,number>>={};
 for(const socket of sockets){
  const id=resolveMixedGemIdentity(socket.itemId);
  if(!id||id.raw||id.kind!=='stat'||!socket.instanceId||seen.has(socket.instanceId))
   throw Error('merged_stat_invalid_socket');
  seen.add(socket.instanceId);
  if(id.generation===1)continue;
  for(const entry of projectMixedStatGem(socket.itemId,socket.rollPercent).modern)
   totals[entry.stat]=round((totals[entry.stat]??0)+entry.value);
 }
 if(Object.keys(totals).length===0)return {actor,totals,releaseEnabled:false as const};
 const add=(stat:SimplifiedGemStatV2)=>totals[stat]??0;
 // The proposed cap applies to NEW Speed only: never reduce an existing
 // actor's earned speed. Existing simplified curve reaches 50% at raw .8.
 const speed=round(Math.min(Math.max(.8,base.speed),base.speed+add('speed_pp')));
 const oldSpeed=simplifiedSpeedProjectionQA(base.speed),newSpeed=simplifiedSpeedProjectionQA(speed);
 const abilityPower=round(Math.min(Math.max(.5,base.abilityPower),base.abilityPower+add('ability_power_pct')));
 const plus=(existing:number,delta:number,cap:number)=>round(Math.min(Math.max(cap,existing),existing+delta));
 const stats=actor.stats;
 return {actor:{...actor,tags:[...actor.tags,appliedTag],stats:{...stats,
   attackPower:round(stats.attackPower*(1+add('attack_pct'))),
   maxHp:round(stats.maxHp*(1+add('max_hp_pct'))),
   defense:round(stats.defense*(1+add('defense_pct'))),
   critChance:plus(stats.critChance,add('crit_rate_pp'),.75),
   critMultiplier:round(stats.critMultiplier*(1+add('crit_damage_pct'))),
   haste:round(stats.haste+newSpeed.haste-oldSpeed.haste)},
  combatV2:{...meta,simplifiedStatTotalsQA:{speed,abilityPower},equipmentEffects:{...effects,
   accuracyPp:plus(effects.accuracyPp,add('accuracy_pp'),1),
   penetrationPp:plus(effects.penetrationPp,add('penetration_pp'),1),
   wardPp:plus(effects.wardPp,add('ward_pp'),1),
   evasionPp:newSpeed.evasionPp,abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower}}},
  totals,releaseEnabled:false as const};
}
