import {findEffectGemV2,type GemGradeV2} from '../../equipment/gems/gem-catalog-v2';
import {findEffectGem} from '../../equipment/gems/gem-catalog-v1';
import type {EffectTriggerChannelV2} from './effect-gem-trigger-review';

export const NATIVE_EFFECT_GEM_POLICY_V2='native-merged-effect-gem-qa-v1' as const;
export interface NativeEffectGemCopyV2{instanceId:string;gemId:string;rollPercent:number;}
/** Mechanic channels are internal trigger names, NOT additional items or
 * independently equipped families. A merged socket grants one resonance rank.
 * Secondary channels retain their distinct units; scale the old coefficient
 * by the native/legacy primary ratio, capped at 100% of the old coefficient.
 * Candidate balance choice: no secondary mechanic receives an accidental
 * increase just because the primary uses a different magnitude/unit.
 */
const channels:Readonly<Record<string,readonly string[]>>=Object.freeze({
 effect2_momentum:['effect_momentum','effect_critical_surge'],
 effect2_execution:['effect_execution'],
 effect2_predator:['effect_predator','effect_opening_strike'],
 effect2_ruin:['effect_ruin'],
 effect2_bulwark:['effect_bulwark','effect_unyielding'],
 effect2_aegis:['effect_aegis'],
 effect2_last_stand:['effect_last_stand'],
 effect2_retaliation:['effect_retaliation'],
 effect2_mercy:['effect_mercy','effect_renewal'],
 effect2_benediction:['effect_benediction','effect_shared_resolve'],
 effect2_guardians_gift:['effect_guardians_gift'],
 effect2_sustenance:['effect_sustenance'],
 effect2_cadence:['effect_battle_rhythm','effect_flow'],
 effect2_opportunist:['effect_opportunist'],
});
const round=(n:number)=>Math.round(n*1e9)/1e9;
export function nativeEffectGemChannelsV2(copies:readonly NativeEffectGemCopyV2[],wornIds:readonly string[]){
 if(!Array.isArray(copies)||!Array.isArray(wornIds)||wornIds.length>10||new Set(wornIds).size!==wornIds.length||
  wornIds.some(id=>typeof id!=='string'||!id)||copies.length>wornIds.length)throw Error('native_effect_scope');
 const worn=new Set(wornIds),seen=new Set<string>(),groups=new Map<string,{grade:GemGradeV2;rollPercent:number;instanceId:string;gemId:string}[]>();
 for(const copy of copies){
  if(!copy||!worn.has(copy.instanceId)||seen.has(copy.instanceId)||!Number.isInteger(copy.rollPercent)||copy.rollPercent<80||copy.rollPercent>120||copy.rollPercent%5!==0)
   throw Error('native_effect_invalid_copy');
  const m=/^gem:(effect2_[a-z_]+):g([1-5])$/.exec(copy.gemId);
  if(!m||!findEffectGemV2(m[1])||!channels[m[1]])throw Error('native_effect_unknown_family');
  const rows=groups.get(m[1])??[];
  rows.push({...copy,grade:Number(m[2]) as GemGradeV2});
  if(rows.length>3)throw Error('native_effect_family_cap');
  groups.set(m[1],rows);seen.add(copy.instanceId);
 }
 const result:EffectTriggerChannelV2[]=[];
 for(const [familyId,rows] of [...groups.entries()].sort(([a],[b])=>a.localeCompare(b))){
  const def=findEffectGemV2(familyId)!,keys=channels[familyId],primary=findEffectGem(keys[0])!;
  const resonance=rows.length as 1|2|3;
  const ordered=[...rows].sort((a,b)=>a.instanceId.localeCompare(b.instanceId));
  for(const [index,key] of keys.entries()){
   const legacy=findEffectGem(key)!;
   const totalValue=round(ordered.reduce((sum,row)=>{
    const base=def.values[row.grade];
    const value=index===0?base:legacy.values[row.grade]*Math.min(1,base/primary.values[row.grade]);
    return sum+round(value*row.rollPercent/100);
   },0));
   result.push({familyId:key,nativeFamilyId:familyId,copies:resonance,resonance,totalValue,runtimeEnabled:false});
  }
 }
 return {policy:NATIVE_EFFECT_GEM_POLICY_V2,groups:result,copyCount:copies.length,releaseEnabled:false as const};
}
