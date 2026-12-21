import {nativeGemStatDisplayV2,normalizeGemRollPercentV2,type GemGradeV2} from '../content/gems-v2';
import {itemDef} from '../content/items';
import {auditCraftedGearOwnership} from './crafted-gear-ownership';
import type {GameState,GearSlot} from './types';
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

const statLanes:Readonly<Record<string,readonly (keyof NativeGemStatPreviewV2)[]>>={
 stat2_might:['attack_pct'],stat2_vitality:['max_hp_pct'],stat2_fortitude:['defense_pct','ward_pp'],
 stat2_ferocity:['crit_rate_pp','crit_damage_pct'],stat2_sharpness:['accuracy_pp','penetration_pp'],
 stat2_swift:['speed_pp'],stat2_potent:['ability_power_pct'],
};
export function nativeStatGemItemV2(id:unknown):id is string{
 return typeof id==='string'&&/^gem:stat2_/.test(id);
}
export function nativeStatGemSourcesSharedV2(gemId:string,rollPercent:number){
 const match=/^gem:(stat2_[a-z_]+):g([1-5])$/.exec(gemId);
 if(!match||normalizeGemRollPercentV2(rollPercent)===undefined)throw Error('invalid_native_stat_socket');
 const lanes=statLanes[match[1]],rows=nativeGemStatDisplayV2(match[1],Number(match[2]) as GemGradeV2);
 if(!lanes||rows.length!==lanes.length)throw Error('unknown_native_stat_socket');
 return lanes.map((stat,i)=>({stat,value:Math.round(rows[i].value*rollPercent/100*1e9)/1e9}));
}
/** Verify the current physical holder, not the original crafter. Never
 * mutate or select an unmarked legacy enhancement for a native install. */
export function requireNativeStatSocketCopyV2(state:GameState,itemId:string){
 const character=state.character;
 if(!character)throw Error('native_stat_requires_character');
 const slots=Object.entries(character.equipment).filter(([,id])=>id===itemId);
 if(slots.length!==1)throw Error('native_stat_requires_exact_copy');
 const slot=slots[0][0] as GearSlot,instanceId=character.equipmentInstanceIds?.[slot];
 if(!instanceId)throw Error('native_stat_requires_exact_copy');
 const records=(state.account.craftedGearInstances??[]).filter(r=>r.id===instanceId&&r.itemId===itemId);
 const item=itemDef(itemId);
 if(records.length!==1||!records[0].enhancement||item.type!=='gear'||item.slot!==slot||(item.classRestriction&&item.classRestriction!==character.classId))throw Error('native_stat_requires_exact_copy');
 const audit=auditCraftedGearOwnership(state),matches=audit.linked.filter(r=>r.instanceId===instanceId);
 if(audit.problems.length||matches.length!==1||matches[0].place!=='equipped'||matches[0].holderCharacterId!==character.id||matches[0].slot!==slot)throw Error('native_stat_copy_custody_conflict');
 return records[0];
}
/** State-derived shared stat lane for ordinary combat, story snapshots and
 * CP. Caller must use the authoritative saved state for reward-bearing runs.
 * A stale legacy mirror is ignored when the exact copy exists. */
export function projectWornNativeStatGemsV2(state:GameState):NativeGemStatPreviewV2{
 const totals:Partial<Record<keyof NativeGemStatPreviewV2,number>>={},character=state.character;
 if(!character)return totals;
 for(const [slot,itemId] of Object.entries(character.equipment)){
  if(!itemId)continue;
  const marker=character.equipmentInstanceIds?.[slot as GearSlot];
  const exact=marker?(state.account.craftedGearInstances??[]).find(r=>r.id===marker&&r.itemId===itemId):undefined;
  const raw=exact?.enhancement??character.gearEnhancements?.[itemId];
  const candidates=[raw?.statGemId,raw?.effectGemId,...(raw?.gemIds??[])].filter(nativeStatGemItemV2);
  if(!candidates.length)continue;
  const record=requireNativeStatSocketCopyV2(state,itemId);
  const named=record.enhancement.statGemId,roll=record.enhancement.statGemRollPercent;
  if(!nativeStatGemItemV2(named)||record.enhancement.effectGemId===named||candidates.some(id=>id!==named)||roll===undefined)throw Error('invalid_native_stat_socket');
  for(const row of nativeStatGemSourcesSharedV2(named,roll))totals[row.stat]=Math.round(((totals[row.stat]??0)+row.value)*1e9)/1e9;
 }
 return validateNativeGemStatPreviewV2(totals);
}
/** Display-only projection for a SAVED build the character is not wearing.
 * Each socket is resolved from the copy the build itself names, so a loadout
 * preview reads that build's gems instead of the worn one's. It deliberately
 * omits requireNativeStatSocketCopyV2's equipped-custody check: a saved
 * build's copies legitimately sit in Inventory or the Bank. This grants no
 * socket, combat, CP or reward authority, and never throws: a slot whose copy
 * cannot be resolved contributes nothing rather than failing the preview. */
export function projectSavedLoadoutNativeStatGemsV2(state:GameState,classId:string,equipment:Partial<Record<GearSlot,string>>,instanceIds?:Partial<Record<GearSlot,string>>):NativeGemStatPreviewV2{
 const totals:Partial<Record<keyof NativeGemStatPreviewV2,number>>={};
 for(const [slot,itemId] of Object.entries(equipment)){
  const marker=instanceIds?.[slot as GearSlot];
  if(!itemId||!marker)continue;
  try{
   const records=(state.account.craftedGearInstances??[]).filter(r=>r?.id===marker&&r?.itemId===itemId);
   const item=itemDef(itemId),enhancement=records[0]?.enhancement;
   if(records.length!==1||!enhancement||item.type!=='gear'||item.slot!==slot||(item.classRestriction&&item.classRestriction!==classId))continue;
   const named=enhancement.statGemId,roll=enhancement.statGemRollPercent;
   const candidates=[enhancement.statGemId,enhancement.effectGemId,...(enhancement.gemIds??[])].filter(nativeStatGemItemV2);
   if(!candidates.length)continue;
   if(!nativeStatGemItemV2(named)||enhancement.effectGemId===named||candidates.some(id=>id!==named)||roll===undefined)continue;
   for(const row of nativeStatGemSourcesSharedV2(named,roll))totals[row.stat]=Math.round(((totals[row.stat]??0)+row.value)*1e9)/1e9;
  }catch{/* an unreadable copy contributes no gem stats to the preview */}
 }
 return validateNativeGemStatPreviewV2(totals);
}
