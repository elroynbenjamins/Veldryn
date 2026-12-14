/** Explicit internal calculation argument, never a saved or client-supplied
 * stat bonus. The online candidate must derive it from verified worn copies.
 * This module grants no socket, combat, CP or reward authority. */
const max={attack_pct:.42,max_hp_pct:.60,defense_pct:.30,ward_pp:.132,crit_rate_pp:.0672,crit_damage_pct:.42,accuracy_pp:.096,penetration_pp:.084,speed_pp:.18,ability_power_pct:.168} as const;
export type NativeGemStatPreviewV2=Readonly<Partial<Record<keyof typeof max,number>>>;
export function validateNativeGemStatPreviewV2(source?:NativeGemStatPreviewV2):NativeGemStatPreviewV2{
 if(source===undefined)return {};
 if(!source||typeof source!=='object'||Array.isArray(source))throw Error('invalid_native_gem_stat_preview');
 for(const [key,value] of Object.entries(source)){
  if(!Object.prototype.hasOwnProperty.call(max,key)||typeof value!=='number'||!Number.isFinite(value)||value<0||value>max[key as keyof typeof max]+1e-9)
   throw Error('invalid_native_gem_stat_preview');
 }
 return source;
}

// Grandfather the existing value, cap only the marginal native contribution.
// In particular an unrelated native socket cannot lower a legacy statistic.
export function addCappedNativeGemGainV2(baseline:number,gain:number,cap:number){
 if(gain===0)return baseline;
 if(![baseline,gain,cap].every(Number.isFinite)||gain<0||cap<0)throw Error('invalid_native_gem_stat_gain');
 if(baseline>=cap)return baseline;
 return Math.min(cap,baseline+gain);
}
