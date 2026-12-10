/** Versioned, server-compiled subset of authored Skills 2.0 for the compact
 * idle and story engines. Direct strikes only in this candidate. No claim
 * that timed effects, resource spends, reactive passives or capstones run
 * here; production activation remains off until those mechanics are ready. */
import {treeDamageMultiplierV2,type TreeDamageChannelsV2,type TreeDamageChannelV2} from './stat-tree-stat-projection-v2';
import type {ClassId} from './types';
const VERSION='compact-direct-skills-v2-20261210' as const;
export type CompactSkillV2={id:string;name:string;cooldownMs:number;priority:number;damage:readonly {coeff:number;channel:TreeDamageChannelV2}[]};
export type CompactSkillProfileV2={version:typeof VERSION;classId:ClassId;direct:readonly CompactSkillV2[];selectedIds:readonly string[];unresolved:readonly string[]};
export const COMPACT_SKILL_VERSION_V2=VERSION;
const channels=new Set(['physical','fire','ice','shadow','arcane','nature']);
const safeId=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(v)&&!['constructor','prototype','__proto__'].includes(v);
export function assertCompactSkillsV2(profile:CompactSkillProfileV2,classId:string){
 if(!profile||profile.version!==VERSION||profile.classId!==classId||!Array.isArray(profile.direct)||profile.direct.length>3||!Array.isArray(profile.selectedIds)||profile.selectedIds.length>3||new Set(profile.selectedIds).size!==profile.selectedIds.length||!profile.selectedIds.every(safeId)||!Array.isArray(profile.unresolved)||profile.unresolved.length>32||!profile.unresolved.every(x=>typeof x==='string'&&x.length<=160))throw Error('invalid_compact_skill_profile');
 if(new Set(profile.direct.map(x=>x.id)).size!==profile.direct.length)throw Error('invalid_compact_skill_profile');
 for(const s of profile.direct){
  if(!safeId(s.id)||!profile.selectedIds.includes(s.id)||typeof s.name!=='string'||s.name.length>100||!Number.isSafeInteger(s.cooldownMs)||s.cooldownMs<1200||s.cooldownMs>60000||!Number.isFinite(s.priority)||!Array.isArray(s.damage)||!s.damage.length||s.damage.length>8||s.damage.some(e=>!Number.isFinite(e.coeff)||e.coeff<=0||e.coeff>10||!channels.has(e.channel)))throw Error('invalid_compact_skill_profile');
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
