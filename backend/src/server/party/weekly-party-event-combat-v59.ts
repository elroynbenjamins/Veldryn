/**
 * Hidden Party Events V59 -> Combat / Equipment 2.0 integration contract.
 *
 * These are authoritative EQUIPPED-item modifiers, never a bonus for owning
 * gear or for opening a chest. A future combat adapter must first validate
 * character ownership, slot/level restrictions, encounter build version,
 * equipment provenance and final stat caps against the v2 item ledger.
 *
 * No live combat engine imports this file; it does not grant items or stats.
 */
import {
 PARTY_EVENT_GEAR_SETS_V51,partyEventGearPieceV51,
 type PartyGearEffectV51,type PartyGearSlotV51,
} from './weekly-party-event-gear-v51';

import type {CombatantDefinition,CombatV2EquipmentEffects} from '../combat/types';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {SIMPLIFIED_STAT_TAG_V2,simplifiedSpeedProjectionQA} from '../combat/v2/simplified-speed-policy';

import {isPartyGearPieceTierOffered23} from './weekly-party-gear-tier-policy-23';
export const PARTY_EVENT_COMBAT_V59_RELEASED=false;
export const PARTY_EVENT_COMBAT_V59_VERSION='party-event-combat-v59' as const;
export type PartyEventCombatStatV59=
 'haste'|'critChance'|'critMultiplier'|'maxHp'|'healingPower'|
 'penetrationPp'|'abilityDamagePct';
export interface TrustedEquippedPartyPieceV59 {
 readonly instanceId:string;
 readonly ownerCharacterId:string;
 readonly pieceId:string;
 readonly slot:PartyGearSlotV51;
 readonly tier:number;
 /** Supplied ONLY by server-persisted current combat loadout, not inventory. */
 readonly equipped:true;
}
export interface PartyEventCombatStatEffectV59 {
 readonly setId:string;
 readonly threshold:2|3;
 readonly stat:PartyEventCombatStatV59;
 readonly mode:'points'|'relative';
 /** A fraction: 150 basis points = 0.015. */
 readonly value:number;
}
export type PartyEventCombatHookV59=Exclude<PartyGearEffectV51,{kind:'stat'}>;
export interface PartyEventActiveHookV59 {
 readonly id:string;
 readonly setId:string;
 readonly threshold:3;
 readonly tier:number;
 readonly effect:PartyEventCombatHookV59;
}
export interface PartyEventCompiledSetsV59 {
 readonly version:typeof PARTY_EVENT_COMBAT_V59_VERSION;
 readonly activeThresholdIds:readonly string[];
 readonly statEffects:readonly PartyEventCombatStatEffectV59[];
 readonly hooks:readonly PartyEventActiveHookV59[];
 readonly activeItemCount:number;
}
const empty=():PartyEventCompiledSetsV59=>({
 version:PARTY_EVENT_COMBAT_V59_VERSION,activeThresholdIds:[],statEffects:[],
 hooks:[],activeItemCount:0,
});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const knownStat:Readonly<Record<string,{stat:PartyEventCombatStatV59;mode:'points'|'relative'}>>={
 haste:{stat:'haste',mode:'points'},
 critical_rate:{stat:'critChance',mode:'points'},
 critical_damage:{stat:'critMultiplier',mode:'relative'},
 maximum_hp:{stat:'maxHp',mode:'relative'},
 healing_power:{stat:'healingPower',mode:'relative'},
 penetration:{stat:'penetrationPp',mode:'points'},
 ability_damage:{stat:'abilityDamagePct',mode:'relative'},
};
function assertPiece(row:TrustedEquippedPartyPieceV59,characterId:string):void{
 const piece=partyEventGearPieceV51(row?.pieceId);
 if(!piece||!UUID.test(row.instanceId)||row.ownerCharacterId!==characterId||
  row.equipped!==true||piece.slot!==row.slot||
  !Number.isSafeInteger(row.tier)||row.tier<1||row.tier>9)
  throw Error('party_event_v59_unverified_equipped_item');
}
/** An explicit server-only opt in; the currently released game always returns empty. */
export function compileEquippedPartyEventSetsV59(input:{
 readonly characterId:string;
 readonly verifiedEquipped:readonly TrustedEquippedPartyPieceV59[];
 readonly combatV2Enabled:boolean;
},serverEnabled=false):PartyEventCompiledSetsV59{
 if(!serverEnabled)return empty();
 if(!input?.combatV2Enabled||!UUID.test(input.characterId)||
  !Array.isArray(input.verifiedEquipped)||input.verifiedEquipped.length>5)
  throw Error('party_event_v59_unverified_v2_build');
 const slots=new Set<string>(),instances=new Set<string>();
 const groups=new Map<string,Set<string>>();
 for(const row of input.verifiedEquipped){
  assertPiece(row,input.characterId);
  if(slots.has(row.slot)||instances.has(row.instanceId))
   throw Error('party_event_v59_duplicate_equipment');
  slots.add(row.slot);instances.add(row.instanceId);
  const piece=partyEventGearPieceV51(row.pieceId)!;
  // Different tiers of one set never unlock a combined set bonus.
  const key=piece.setId+':T'+row.tier;
  if(!groups.has(key))groups.set(key,new Set());
  groups.get(key)!.add(row.pieceId);
 }
 const activeThresholdIds:string[]=[],statEffects:PartyEventCombatStatEffectV59[]=[];
 const hooks:PartyEventActiveHookV59[]=[];
 for(const set of PARTY_EVENT_GEAR_SETS_V51){
  for(let tier=1;tier<=9;tier++){
   const worn=groups.get(set.id+':T'+tier);
   if(!worn)continue;
   for(const bonus of set.bonuses){
    if(worn.size<bonus.threshold)continue;
    const thresholdId=set.id+':T'+tier+':'+bonus.threshold;
    activeThresholdIds.push(thresholdId);
    for(const effect of bonus.effects){
     if(effect.kind==='stat'){
      const mapping=knownStat[effect.stat];
      if(!mapping||!Number.isSafeInteger(effect.valueBps)||
       effect.valueBps<0||effect.valueBps>10000)
       throw Error('party_event_v59_unapproved_stat_mapping');
      statEffects.push({setId:set.id,threshold:bonus.threshold,
       ...mapping,value:effect.valueBps/10000});
     }else{
      if(bonus.threshold!==3)throw Error('party_event_v59_unapproved_hook_threshold');
      hooks.push({id:thresholdId+':'+effect.kind,setId:set.id,
       threshold:3,tier,effect});
     }
    }
   }
  }
 }
 return {version:PARTY_EVENT_COMBAT_V59_VERSION,
  activeThresholdIds,statEffects,hooks,activeItemCount:instances.size};
}
export type PartyEventHookTriggerV59='ability_cast'|'direct_damage'|'low_hp_cross';
export interface PartyEventHookStateV59{
 readonly lastProcAtMs:number|null;
 readonly activeUntilMs:number;
}
export interface PartyEventHookContextV59{
 readonly trigger:PartyEventHookTriggerV59;
 readonly nowMs:number;
 readonly targetIsElite?:boolean;
 readonly targetHpBps?:number;
 readonly previousHpBps?:number;
 readonly currentHpBps?:number;
 /** A server RNG value only; never supplied by a client. */
 readonly serverRoll?:number;
}
export interface PartyEventHookResolutionV59{
 readonly state:PartyEventHookStateV59;
 readonly activated:boolean;
 readonly kind:PartyEventCombatHookV59['kind'];
 readonly bonusBps:number;
 readonly durationMs:number;
}
/**
 * Pure deterministic event projection. The combined v2 engine must persist
 * cooldown state per encounter and apply these results at the verified
 * skill/damage boundary, once only. Does not execute skills or change HP.
 */
export function previewPartyEventHookV59(
 hook:PartyEventActiveHookV59,
 state:PartyEventHookStateV59,
 context:PartyEventHookContextV59,
):PartyEventHookResolutionV59{
 const set=PARTY_EVENT_GEAR_SETS_V51.find(x=>x.id===hook?.setId);
 const canonical=set?.bonuses.find(x=>x.threshold===3)?.effects.find(
  e=>e===hook?.effect);
 if(!set||!canonical||!Number.isSafeInteger(hook.tier)||hook.tier<1||
  hook.tier>9||hook.threshold!==3||
  hook.id!==set.id+':T'+hook.tier+':3:'+hook.effect.kind)
  throw Error('party_event_v59_unapproved_hook');
 if(!state||!Number.isSafeInteger(context?.nowMs)||context.nowMs<0||
  (state.lastProcAtMs!==null&&(
   !Number.isSafeInteger(state.lastProcAtMs)||state.lastProcAtMs<0||
   state.lastProcAtMs>context.nowMs))||
  !Number.isSafeInteger(state.activeUntilMs)||state.activeUntilMs<0)
  throw Error('party_event_v59_invalid_proc_state');
 const effect=hook.effect;
 let activated=false,bonusBps=0,durationMs=0;
 let next=state;
 const ready=(cooldownMs:number)=>state.lastProcAtMs===null||
  context.nowMs-state.lastProcAtMs>=cooldownMs;
 const spend=(cooldownMs:number,duration:number,bps:number)=>{
  if(!ready(cooldownMs))return;
  activated=true;durationMs=duration;bonusBps=bps;
  next={lastProcAtMs:context.nowMs,activeUntilMs:context.nowMs+duration};
 };
 if(effect.kind==='ability_momentum'&&context.trigger==='ability_cast')
  spend(effect.internalCooldownMs,effect.durationMs,effect.abilityDamageBps);
 if(effect.kind==='elite_execute'&&context.trigger==='direct_damage'&&
   context.targetIsElite===true&&Number.isInteger(context.targetHpBps)&&
   context.targetHpBps!>=0&&context.targetHpBps!<=10000&&
   context.targetHpBps!<effect.enemyHpBelowBps){
  activated=true;bonusBps=effect.damageBps;
 }
 if(effect.kind==='defensive_barrier'&&context.trigger==='low_hp_cross'&&
   Number.isInteger(context.previousHpBps)&&Number.isInteger(context.currentHpBps)&&
   context.previousHpBps!<=10000&&context.currentHpBps!>=0&&
   Number.isSafeInteger(effect.hpBelowBps)&&effect.hpBelowBps>=1&&
   effect.hpBelowBps<=10000&&context.previousHpBps!>=effect.hpBelowBps&&
   context.currentHpBps!<effect.hpBelowBps){
  spend(effect.internalCooldownMs,effect.durationMs,effect.maxHpBps);
 }
 if(effect.kind==='echo_cooldown'&&context.trigger==='ability_cast'){
  if(!Number.isInteger(context.serverRoll)||context.serverRoll!<0||
    context.serverRoll!>=10000)
   throw Error('party_event_v59_unverified_proc_roll');
  if(context.serverRoll!<effect.procChanceBps)
   spend(effect.internalCooldownMs,0,effect.cooldownRefundBps);
 }
 return {state:next,activated,kind:effect.kind,bonusBps,durationMs};
}

/** 2.3 static bonus integration for an independently verified, fully
 * compiled QA actor. Does not confer item ownership, register PE_ gear,
 * enable reactive hooks or participate in a live combat entrypoint.
 * Post-affix stacking is a provisional review policy, not release balance. */
export interface PartyEventSetCaps23 {
 readonly maxHp:number;
 readonly healingPower:number;
 readonly haste:number;
 readonly criticalRate:number;
 readonly criticalMultiplier:number;
 readonly nominalSpeed:number;
 readonly abilityPower:number;
 readonly penetration:number;
 readonly evasion:number;
}
export function applyVerifiedPartySetStats23(input:{
 readonly actor:CombatantDefinition;
 readonly accountId:string;
 readonly characterId:string;
 readonly verifiedEquipped:readonly TrustedEquippedPartyPieceV59[];
 readonly exactCopyDigests:readonly string[];
 readonly caps:PartyEventSetCaps23;
 /** Must verify the real frozen actor, exact equipment copies and cap
  * policy from the independently loaded QA build. Never a client flag. */
 readonly verifyPersistedBuild:(digest:string)=>boolean;
},qaEnabled=false){
 if(!qaEnabled||PARTY_EVENT_COMBAT_V59_RELEASED||process.env.NODE_ENV==='production')
  throw Error('party_event_set_23_unreleased');
 const {actor,accountId,characterId,verifiedEquipped,exactCopyDigests,caps}=input;
 const tag='party-event-set-stats-23-review';
 if(!actor||actor.team!=='players'||!actor.combatV2||
  !actor.tags?.includes('combat-v2-gear-base-resolved')||
  !actor.tags.includes('combat-v2-affixes-applied')||actor.tags.includes(tag)||
  !actor.tags.includes(SIMPLIFIED_STAT_TAG_V2)||
  !actor.combatV2.simplifiedStatTotalsQA||!actor.combatV2.equipmentEffects||
  !UUID.test(accountId)||!UUID.test(characterId)||!Array.isArray(verifiedEquipped)||
  !Array.isArray(exactCopyDigests)||exactCopyDigests.length!==verifiedEquipped.length||
  new Set(exactCopyDigests).size!==exactCopyDigests.length||
  exactCopyDigests.some(d=>typeof d!=='string'||!(/^[a-f0-9]{64}$/).test(d))||
  verifiedEquipped.some(e=>!isPartyGearPieceTierOffered23(e.pieceId,e.tier))||
  !caps||typeof input.verifyPersistedBuild!=='function')
  throw Error('party_event_set_23_invalid_build');
 for(const k of ['maxHp','healingPower','haste','criticalRate','criticalMultiplier',
  'nominalSpeed','abilityPower','penetration','evasion'] as const){
  if(!Number.isFinite(caps[k])||caps[k]<=0)throw Error('party_event_set_23_missing_cap:'+k);
 }
 if(caps.nominalSpeed>1||caps.abilityPower>1||caps.penetration>1||
  caps.evasion>1||caps.criticalRate>1||caps.haste>1)
  throw Error('party_event_set_23_invalid_cap_units');
 const source={actor,accountId,characterId,verifiedEquipped,exactCopyDigests,caps};
 const digest=enemyV2SnapshotDigest(source);
 if(input.verifyPersistedBuild(digest)!==true||enemyV2SnapshotDigest(source)!==digest)
  throw Error('party_event_set_23_unverified_build');
 const compiled=compileEquippedPartyEventSetsV59({characterId,verifiedEquipped,combatV2Enabled:true},true);
 const sums=(stat:PartyEventCombatStatV59)=>compiled.statEffects.filter(e=>e.stat===stat).reduce((n,e)=>n+e.value,0);
 const old=actor.combatV2.simplifiedStatTotalsQA;
 const effects:CombatV2EquipmentEffects={...actor.combatV2.equipmentEffects};
 const previousSpeed=simplifiedSpeedProjectionQA(old.speed);
 // Existing V51 Haste and Ability Damage set bonuses use the simplified
 // Speed / Ability Power channels. Warden's Seal keeps its authored
 // healing-specific base healing bonus. No separate old haste roll.
 const speed=old.speed+sums('haste');
 const abilityPower=old.abilityPower+sums('abilityDamagePct');
 const projected=simplifiedSpeedProjectionQA(speed);
 const round=(n:number)=>Math.round(n*1e6)/1e6;
 const stats={...actor.stats,
  maxHp:round(actor.stats.maxHp*(1+sums('maxHp'))),
  healingPower:round(actor.stats.healingPower*(1+sums('healingPower'))),
  critChance:round(actor.stats.critChance+sums('critChance')),
  critMultiplier:round(actor.stats.critMultiplier*(1+sums('critMultiplier'))),
  haste:round(actor.stats.haste+projected.haste-previousSpeed.haste),
 };
 // Preserve the pre-existing non-Speed/Ability-Power components (e.g.
 // other approved sources) rather than replacing them or applying twice.
 effects.evasionPp=round(effects.evasionPp+projected.evasionPp-previousSpeed.evasionPp);
 effects.penetrationPp=round(effects.penetrationPp+sums('penetrationPp'));
 effects.abilityDamagePct=round((effects.abilityDamagePct??0)+sums('abilityDamagePct'));
 effects.forgeHealingPowerPct=round((effects.forgeHealingPowerPct??0)+sums('abilityDamagePct'));
 const checks:readonly [number,number][]=[
  [stats.maxHp,caps.maxHp],[stats.healingPower,caps.healingPower],[stats.haste,caps.haste],
  [stats.critChance,caps.criticalRate],[stats.critMultiplier,caps.criticalMultiplier],
  [speed,caps.nominalSpeed],[abilityPower,caps.abilityPower],
  [effects.abilityDamagePct,caps.abilityPower],[effects.forgeHealingPowerPct,caps.abilityPower],
  [effects.penetrationPp,caps.penetration],[effects.evasionPp,caps.evasion],
 ];
 if(checks.some(([value,cap])=>!Number.isFinite(value)||value<0||value>cap+1e-9)||
  stats.maxHp<=0||stats.critMultiplier<1)
  throw Error('party_event_set_23_stat_cap_exceeded');
 const projectedActor:CombatantDefinition={...actor,stats,tags:[...actor.tags,tag],
  combatV2:{...actor.combatV2,equipmentEffects:effects,
   simplifiedStatTotalsQA:{speed:round(speed),abilityPower:round(abilityPower)}}};
 return {actor:projectedActor,sourceDigest:digest,compiled,
  pendingReactiveHooks:compiled.hooks.map(h=>h.id),
  reactiveEffectsEnabled:false as const,readyForLiveCombat:false as const};
}
