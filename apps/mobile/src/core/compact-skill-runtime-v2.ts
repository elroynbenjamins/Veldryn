/** Versioned, server-compiled subset of authored Skills 2.0 for the compact
 * idle and story engines. Direct strikes and reactive direct support in this candidate.
 * No claim that timed effects, resource spends, reactive passives or capstones run
 * here; production activation remains off until those mechanics are ready. */
import {treeDamageMultiplierV2,type TreeDamageChannelsV2,type TreeDamageChannelV2} from './stat-tree-stat-projection-v2';
import type {ClassId} from './types';
const VERSION='compact-direct-skills-v2-20261210' as const;
export type CompactDamageV2={coeff:number;channel:TreeDamageChannelV2};
export type CompactSkillV2={id:string;name:string;cooldownMs:number;priority:number;damage:readonly CompactDamageV2[]};
export type CompactSupportEffectV2={kind:'heal'|'shield';coeff:number;belowHpPct?:number;bonus?:number};
export type CompactSupportSkillV2={id:string;name:string;cooldownMs:number;priority:number;condition:'always'|'below50'|'below80'|'threatened';effects:readonly CompactSupportEffectV2[]};
export type CompactSkillProfileV2={version:typeof VERSION;classId:ClassId;direct:readonly CompactSkillV2[];support?:readonly CompactSupportSkillV2[];selectedIds:readonly string[];unresolved:readonly string[]};
export const COMPACT_SKILL_VERSION_V2=VERSION;
const channels=new Set(['physical','fire','ice','shadow','arcane','nature']);
const safeId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
export function assertCompactSkillsV2(profile:CompactSkillProfileV2,classId:string){
 if(!profile||profile.version!==VERSION||profile.classId!==classId||!Array.isArray(profile.direct)||profile.direct.length>3||!Array.isArray(profile.selectedIds)||profile.selectedIds.length>3||new Set(profile.selectedIds).size!==profile.selectedIds.length||!profile.selectedIds.every(safeId)||!Array.isArray(profile.unresolved)||profile.unresolved.length>32||!profile.unresolved.every(x=>typeof x==='string'&&x.length<=160))throw Error('invalid_compact_skill_profile');
 if(new Set(profile.direct.map(x=>x.id)).size!==profile.direct.length)throw Error('invalid_compact_skill_profile');
 for(const s of profile.direct){
  if(!safeId(s.id)||!profile.selectedIds.includes(s.id)||typeof s.name!=='string'||s.name.length>100||!Number.isSafeInteger(s.cooldownMs)||s.cooldownMs<1200||s.cooldownMs>60000||!Number.isFinite(s.priority)||!Array.isArray(s.damage)||!s.damage.length||s.damage.length>8||s.damage.some((e:CompactDamageV2)=>!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||!channels.has(e.channel)))throw Error('invalid_compact_skill_profile');
 }
 if(profile.support!==undefined){
  if(!Array.isArray(profile.support)||profile.support.length+profile.direct.length>3||new Set([...profile.direct,...profile.support].map(s=>s.id)).size!==profile.direct.length+profile.support.length)throw Error('invalid_compact_support_profile');
  for(const s of profile.support){
   if(!safeId(s.id)||!profile.selectedIds.includes(s.id)||typeof s.name!=='string'||s.name.length>100||!Number.isSafeInteger(s.cooldownMs)||s.cooldownMs<1200||s.cooldownMs>60000||!Number.isFinite(s.priority)||!['always','below50','below80','threatened'].includes(s.condition)||!Array.isArray(s.effects)||!s.effects.length||s.effects.length>8||s.effects.some((e:CompactSupportEffectV2)=>!['heal','shield'].includes(e.kind)||!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||e.belowHpPct!==undefined&&(!Number.isFinite(e.belowHpPct)||e.belowHpPct<0||e.belowHpPct>.75)||e.bonus!==undefined&&(!Number.isFinite(e.bonus)||e.bonus<0||e.bonus>.4)))throw Error('invalid_compact_support_profile');
  }
 }
 return profile;
}
/** Pick only selected, ready skills; stable ordering even after JSON reload.
 * Hunt callers use the elapsed encounter clock, story callers the fight clock. */
export function compactReadySkillV2(profile:CompactSkillProfileV2,readyAt:ReadonlyMap<string,number>,nowMs:number){
 return [...profile.direct].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id)).find(s=>nowMs+1e-6>=(readyAt.get(s.id)??0));
}
/** Replace one basic swing, do not append another free attack. The existing
 * compact baseline corresponds to the launch kit's .70 basic coefficient.
 * Apply typed tree damage only to the appropriate authored portion. */
export function compactStrikeScaleV2(skill:CompactSkillV2|undefined,channels:TreeDamageChannelsV2|undefined,abilityPower:number){
 if(!skill)return treeDamageMultiplierV2(channels,'physical');
 return skill.damage.reduce((sum,e)=>sum+e.coeff/.70*treeDamageMultiplierV2(channels,e.channel),0)*Math.max(1,Math.min(1.5,1+abilityPower));
}

/** A support cast answers a real incoming strike. Cooldowns use the persisted
 * absolute activity clock; only an applied benefit consumes a cooldown.
 * Shields here absorb this strike only, not a future multi-hit shield pool.
 * Support skills with mixed damage effects remain explicitly unresolved. */
export type CompactSupportCooldownsV2=Record<string,number>;
export function compactSupportCooldownsV2(profile:CompactSkillProfileV2,raw:CompactSupportCooldownsV2|undefined,atMs:number):CompactSupportCooldownsV2{
 const out:CompactSupportCooldownsV2={};
 if(raw===undefined)return out;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid_compact_support_cooldowns');
 for(const [id,ready] of Object.entries(raw)){
  if(!profile.support?.some(s=>s.id===id)||!Number.isFinite(ready)||ready<0||ready>atMs+60001)throw Error('invalid_compact_support_cooldowns');
  if(ready>atMs)out[id]=ready;
 }
 return out;
}
export function resolveCompactSupportV2(profile:CompactSkillProfileV2,readyAt:Readonly<CompactSupportCooldownsV2>,input:{atMs:number;hp:number;maxHp:number;incoming:number;baseHealing:number;healingBase:number;healingMultiplier:number;shieldBase:number;shieldMultiplier:number}){
 const {atMs,hp,maxHp,incoming}=input;
 if(![atMs,hp,maxHp,incoming,input.baseHealing,input.healingBase,input.healingMultiplier,input.shieldBase,input.shieldMultiplier].every(Number.isFinite)||hp<=0||maxHp<=0||incoming<=0)return undefined;
 const before=Math.max(0,Math.min(1,hp/maxHp)),prospective=Math.max(0,(hp-incoming)/maxHp);
 for(const skill of [...(profile.support??[])].sort((a,b)=>b.priority-a.priority||a.id.localeCompare(b.id))){
  if(atMs+1e-5<(readyAt[skill.id]??0))continue;
  if(skill.condition==='below50'&&prospective>=.5||skill.condition==='below80'&&prospective>=.8)continue;
  const bonus=(e:CompactSupportEffectV2,fraction:number)=>1+(e.belowHpPct!==undefined&&fraction<e.belowHpPct?e.bonus??0:0);
  // One-hit reactive shield, with a bounded compact-HP conversion. A future
  // persistent shield pool and duration engine must replace this approximation.
  const shieldBudget=skill.effects.filter(e=>e.kind==='shield').reduce((n,e)=>n+Math.max(0,input.shieldBase)*e.coeff*bonus(e,before)*Math.max(0,input.shieldMultiplier),0);
  const blocked=Math.min(incoming,maxHp*.35,shieldBudget);
  const damage=incoming-blocked,after=hp-damage;
  const healBudget=skill.effects.filter(e=>e.kind==='heal').reduce((n,e)=>n+Math.max(0,input.healingBase)*e.coeff*bonus(e,Math.max(0,after/maxHp))*Math.max(0,input.healingMultiplier),0);
  // Base companion/other restoration is credited first. No revival, over-heal,
  // or healing from an attack that never happened.
  const healing=after>0?Math.max(0,Math.min(maxHp-after-Math.max(0,input.baseHealing),maxHp*.35,healBudget)):0;
  if(blocked>1e-6||healing>1e-6)return {skill,blocked,damage,healing,readyAtMs:atMs+skill.cooldownMs};
 }
 return undefined;
}
