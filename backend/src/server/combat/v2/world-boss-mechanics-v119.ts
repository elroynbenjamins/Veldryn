/** Hidden scheduled World Boss mechanics, versioned for deterministic retries.
 * No global health changes, no client-controlled combat tuning. */
import type {WorldBossReviewId,WorldBossReviewPhase} from './world-boss-authored-review';
import type {AbilityDefinition,AbilityEffect} from '../types';
export const WORLD_BOSS_MECHANICS_VERSION_V119='wb_mechanics_v119' as const;
export type WorldBossMechanicsVersionV119=typeof WORLD_BOSS_MECHANICS_VERSION_V119;
export const WORLD_BOSS_GUARD_REFORM_TAG_V119='wb_guard_reform_v119';
const policy={
 hollowroot:{id:'REGROWTH',name:'Ancient Regrowth',cooldown:22000,cast:2200,share:[.40,.32,.20]},
 sunscar:{id:'SOLAR_PLATE',name:'Solar Plate',cooldown:29000,cast:3000,share:[.55,.40,.25]},
 frostmarch:{id:'ICEBOUND_AEGIS',name:'Icebound Aegis',cooldown:24000,cast:2400,share:[.45,.35,.30]},
} as const;
/** Restore part of the local Guard, never heal realm HP. The engine allows
 * these casts only when enough Guard is missing and exposure has ended. */
export function worldBossGuardReformV119(boss:WorldBossReviewId,phase:WorldBossReviewPhase,guardMax:number):AbilityDefinition{
 const p=policy[boss],i=['armored','exposed','enraged'].indexOf(phase);
 if(!p||i<0||!Number.isFinite(guardMax)||guardMax<0||guardMax>1e12)throw Error('world_boss_v110_invalid_mechanics');
 return {id:'WB2_'+p.id,name:p.name,target:'self',effects:[{kind:'shield',flat:Math.round(guardMax*p.share[i])}],
  cooldownMs:p.cooldown,castTimeMs:p.cast,priority:100,interruptible:true,tags:[WORLD_BOSS_GUARD_REFORM_TAG_V119]};
}
const slow=(value:number,durationMs:number):AbilityEffect=>({kind:'debuff',tag:'haste',value,durationMs,removable:true});
const dot=(coeff:number,type:AbilityEffect['damageType'],tag:string,durationMs:number):AbilityEffect=>
 ({kind:'dot',damageType:type,coeff,tag,durationMs,tickMs:1000,removable:true});
/** Extend existing signatures, rather than adding an independent attack
 * scheduler or forced damage. All actions use shared targeting and AI. */
export function refineWorldBossCastsV119(boss:WorldBossReviewId,phase:WorldBossReviewPhase,abilities:readonly AbilityDefinition[]):AbilityDefinition[]{
 return abilities.map(a=>{
  const id=a.id;
  if(boss==='hollowroot'){
   // Poison is the sustained threat, removable by real cleanses.
   if(id==='WB2_THORN_SWEEP'||id==='WB2_SPOREBURST'||id==='WB2_SPLINTERSTORM')
    return {...a,effects:a.effects.map(e=>e.kind==='dot'?{...e,durationMs:6000,coeff:(e.coeff??0)*.8}:e)};
   if(id==='WB2_VINES')return {...a,effects:a.effects.map(e=>e.kind==='debuff'?slow(-.20,6000):e)};
  }
  if(boss==='sunscar'){
   // Longer interrupt windows; completed casts are the burst threat.
   if(id==='WB2_BURNING_TEMPEST')return {...a,castTimeMs:2400,cooldownMs:10000};
   if(id==='WB2_SOLAR_COLLAPSE')return {...a,castTimeMs:3000,cooldownMs:12000,
    effects:a.effects.map(e=>e.kind==='damage'?{...e,coeff:1.35}:e)};
   if(id==='WB2_SCORCH_MARK')return {...a,effects:a.effects.map(e=>e.kind==='debuff'?{...e,durationMs:6000}:e)};
  }
  if(boss==='frostmarch'){
   // Rime slows action cadence; sustain and cleansing matter more than burst.
   if(id==='WB2_ICE_SPEAR')return {...a,effects:a.effects.map(e=>e.kind==='debuff'?slow(-.15,5000):e)};
   if(id==='WB2_FREEZING_CHAINS')return {...a,effects:a.effects.map(e=>e.kind==='debuff'?slow(-.22,6000):e)};
   if(id==='WB2_FROSTBITE')return {...a,effects:[dot(.16,'ice','frostbite',6000),slow(-.10,4000)]};
   if(id==='WB2_WHITEOUT')return {...a,effects:a.effects.map(e=>e.kind==='debuff'&&e.tag==='haste'?slow(-.22,6000):e)};
  }
  return {...a,effects:a.effects.map(e=>({...e}))};
 });
}
