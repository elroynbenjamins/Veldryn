/** One combat build is attached to the existing activity-loadout system;
 * gathering and manual gear presets retain their original identities and slots.
 * This is a migration plan only, not a grant or an equipment operation. */
import {lockedChoiceCharacterV2,type LockedChoiceGameV2,type ChoiceLoadoutScopeV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import {ACTIVITY_LOADOUT_ROUTE_CATEGORIES,resolveActivityLoadoutRoute,type ActivityLoadoutBinding} from '../../apps/mobile/src/core/activity-loadout-routing';
const fail=():never=>{throw Error('choice_activity_mapping_invalid');};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function planExistingCombatActivityMappingV2(game:LockedChoiceGameV2,scope:ChoiceLoadoutScopeV2,slotCount:number){
 const selected=lockedChoiceCharacterV2(game,scope.characterId,scope.classId);
 const raw=selected.savedLoadouts===undefined?[]:selected.savedLoadouts;
 const bindings=selected.activityLoadoutBindings===undefined?[]:selected.activityLoadoutBindings;
 // Saved presets remain capped at five legacy slots; bindings are capped by the
 // released activity categories (one each) and may legitimately share a preset.
 if(!Array.isArray(raw)||!Array.isArray(bindings)||raw.length>5||bindings.length>ACTIVITY_LOADOUT_ROUTE_CATEGORIES.length)return fail();
 const presets=raw.map((p,i)=>{
  if(!obj(p)||typeof p.id!=='string'||p.classId!==scope.classId)return fail();
  return {id:p.id,slotIndex:p.slotIndex===undefined?i:p.slotIndex as number};
 });
 // Ignore the auto-switch toggle for migration discovery only: a manual
 // selection still retains its explicit combat mapping. Never infer by name.
 const route=resolveActivityLoadoutRoute({slotCount,autoSwitch:true,activity:'combat',bindings:bindings as ActivityLoadoutBinding[],availablePresets:presets});
 const binding=(bindings as ActivityLoadoutBinding[]).find(b=>b.category==='combat');
 const source=route.decision==='candidate'?{presetId:route.presetId!,slotIndex:binding!.slotIndex}:null;
 return {combatBuildSlot:0 as const,source,decision:route.decision,
  preservedActivityPresets:presets.map(p=>({...p})),existingActivitySlotCount:slotCount,
  automaticSwitch: selected.activityLoadoutAutoSwitch===true,
  additionalSlotsGranted:0 as const,mayEquip:false as const,migrationApplied:false as const};
}
