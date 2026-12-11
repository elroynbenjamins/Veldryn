import {findStatGemV2,type GemGradeV2} from './gem-catalog-v2';
import {simplifiedSpeedProjectionQA} from '../../combat/v2/simplified-speed-policy';

/** Native merged-gem stat contract. Legacy sockets keep their original runtime.
 * The caller must supply verified equipped physical copies, never client stats.
 * This module is pure arithmetic, not a custody or release authority.
 */
export type NativeGemStatLaneV2='attack_pct'|'max_hp_pct'|'defense_pct'|'ward_pp'|'crit_rate_pp'|'crit_damage_pct'|'accuracy_pp'|'penetration_pp'|'speed_pp'|'ability_power_pct';
export type NativeGemStatTotalsV2=Partial<Record<NativeGemStatLaneV2,number>>;
export interface NativeStatSocketV2{instanceId:string;gemId:string;rollPercent?:number;}
const round=(n:number)=>Math.round(n*1e9)/1e9;
const lanes:Readonly<Record<string,readonly NativeGemStatLaneV2[]>>={
 stat2_might:['attack_pct'],
 stat2_vitality:['max_hp_pct'],
 stat2_fortitude:['defense_pct','ward_pp'],
 stat2_ferocity:['crit_rate_pp','crit_damage_pct'],
 stat2_sharpness:['accuracy_pp','penetration_pp'],
 stat2_swift:['speed_pp'],
 stat2_potent:['ability_power_pct'],
};
export function nativeGemStatSourcesV2(gemId:string,rollPercent=100){
 const match=/^gem:(stat2_[a-z_]+):g([1-5])$/.exec(gemId);
 if(!match)throw Error('invalid_native_stat_gem');
 if(!Number.isInteger(rollPercent)||rollPercent<80||rollPercent>120||(rollPercent-80)%5!==0)throw Error('invalid_native_gem_roll');
 const def=findStatGemV2(match[1]),keys=lanes[match[1]];
 if(!def||!keys)throw Error('unknown_native_stat_gem');
 const grade=Number(match[2]) as GemGradeV2;
 // Potent has one simplified ability-output lane. Its historical candidate
 // secondary Tenacity is retired; never silently add it to Ability Power.
 return keys.map((stat,index)=>{
  const channel=index===0?def.primary:def.secondary;
  if(!channel)throw Error('missing_native_gem_stat_channel');
  return {stat,value:round(channel.values[grade]*rollPercent/100),
   unit:stat.endsWith('_pp')?'percentage_points' as const:'relative_percent' as const};
 });
}
export function summarizeNativeStatSocketsV2(sockets:readonly NativeStatSocketV2[]){
 const seen=new Set<string>(),totals:NativeGemStatTotalsV2={};
 for(const socket of sockets){
  if(typeof socket.instanceId!=='string'||!socket.instanceId||seen.has(socket.instanceId))throw Error('duplicate_or_invalid_stat_socket');
  seen.add(socket.instanceId);
  for(const row of nativeGemStatSourcesV2(socket.gemId,socket.rollPercent)){
   totals[row.stat]=round((totals[row.stat]??0)+row.value);
  }
 }
 return totals;
}
/** Apply Speed once, on the combined nominal equipment/skill/gem source.
 * Do not turn a gem into independent Haste and Evasion buffs. The existing
 * engine curve is reused; release caps must be reconciled in the assembler.
 * Potent has one authored-output channel, not Attack, Power or Tenacity.
 */
export function projectNativeGemUtilityV2(base:{speed:number;abilityPower:number},totals:NativeGemStatTotalsV2){
 if(![base.speed,base.abilityPower].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('invalid_native_gem_utility_base');
 const gemSpeed=totals.speed_pp??0,gemAbilityPower=totals.ability_power_pct??0;
 if(![gemSpeed,gemAbilityPower].every(v=>Number.isFinite(v)&&v>=0))throw Error('invalid_native_gem_utility_total');
 const speed=round(base.speed+gemSpeed),abilityPower=round(base.abilityPower+gemAbilityPower);
 if(speed>1||abilityPower>1)throw Error('native_gem_utility_out_of_range');
 return {speed,abilityPower,...simplifiedSpeedProjectionQA(speed),
  abilityDamagePct:abilityPower,forgeHealingPowerPct:abilityPower,
  releaseEnabled:false as const};
}
