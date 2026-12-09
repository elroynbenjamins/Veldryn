import {findStatGem,findEffectGem,type GemGrade} from './gem-catalog-v1';
import {findStatGemV2,findEffectGemV2} from './gem-catalog-v2';
import type {SimplifiedGemStatV2} from './gem-catalog-v2-review';

/** Read-only exact identity and stat projection for the mixed-generation cutover.
 * This module is deliberately not a socket authorization, combat or grant entrypoint.
 * Legacy socket receipts must keep their original family, grade and roll. */
export const MIXED_GEM_RUNTIME_RELEASE_ENABLED=false as const;
export type MixedGemIdentity={itemId:string;generation:1|2;kind:'stat'|'effect';familyId:string;grade:GemGrade;raw:boolean};
export function resolveMixedGemIdentity(itemId:unknown):MixedGemIdentity|undefined{
 if(typeof itemId!=='string')return;
 const match=/^(raw_gem|gem):(stat2?_[a-z_]+|effect2?_[a-z_]+):g([1-5])$/.exec(itemId);
 if(!match)return;
 const familyId=match[2],kind=familyId.startsWith('stat')?'stat':'effect';
 const generation=familyId.startsWith('stat2_')||familyId.startsWith('effect2_')?2:1;
 const def=generation===1?(kind==='stat'?findStatGem(familyId):findEffectGem(familyId)):
 (kind==='stat'?findStatGemV2(familyId):findEffectGemV2(familyId));
 if(!def)return;
 return {itemId,generation,kind,familyId,grade:Number(match[3]) as GemGrade,raw:match[1]==='raw_gem'};
}
type NewContribution={stat:SimplifiedGemStatV2;unit:'relative_percent'|'percentage_points';value:number};
type LegacyContribution={stat:NonNullable<ReturnType<typeof findStatGem>>['stat'];unit:'percent'|'percentage_point';value:number};
export type MixedStatProjection=
 | {identity:MixedGemIdentity;rollPercent:number;legacy:readonly LegacyContribution[];modern:readonly [];releaseEnabled:false}
 | {identity:MixedGemIdentity;rollPercent:number;legacy:readonly [];modern:readonly NewContribution[];releaseEnabled:false};
const simplified:Readonly<Record<string,SimplifiedGemStatV2>>={
 attack:'attack_pct',maxHp:'max_hp_pct',armor:'defense_pct',ward:'ward_pp',
 accuracy:'accuracy_pp',critRate:'crit_rate_pp',critDamage:'crit_damage_pct',
 penetration:'penetration_pp',haste:'speed_pp',potency:'ability_power_pct'
};
/** A candidate for the simplified stat contract, not a balance change.
 * Potent has no Tenacity channel in that contract. Ward and Speed use
 * percentage points in the candidate. Do not reinterpret legacy units. */
export function projectMixedStatGem(itemId:string,rollPercent=100):MixedStatProjection{
 const identity=resolveMixedGemIdentity(itemId);
 if(!identity||identity.raw||identity.kind!=='stat')throw Error('invalid_mixed_stat_gem');
 if(!Number.isInteger(rollPercent)||rollPercent<80||rollPercent>120||(rollPercent-80)%5!==0)
  throw Error('invalid_mixed_gem_roll');
 const value=(n:number)=>Math.round(n*rollPercent/100*1e9)/1e9;
 if(identity.generation===1){
  const def=findStatGem(identity.familyId)!;
  return {identity,rollPercent,legacy:[{stat:def.stat,unit:def.unit,value:value(def.values[identity.grade])}],modern:[],releaseEnabled:false};
 }
 const def=findStatGemV2(identity.familyId)!;
 const modern:NewContribution[]=[];
 for(const component of [def.primary,def.secondary]){
  if(!component||component.stat==='tenacity')continue;
  const stat=simplified[component.stat];
  if(!stat)throw Error('unmapped_merged_stat');
  modern.push({stat,unit:stat.endsWith('_pp')?'percentage_points':'relative_percent',value:value(component.values[identity.grade])});
 }
 if(!modern.length)throw Error('empty_merged_stat');
 return {identity,rollPercent,legacy:[],modern,releaseEnabled:false};
}
