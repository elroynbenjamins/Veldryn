import {effectiveStats} from '../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import type {ConfirmedTreeEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import {createHash} from 'node:crypto';
import type {GameState,GearSlot,GearEnhancementState} from '../../apps/mobile/src/core/types';
import {itemDef} from '../../apps/mobile/src/content/items';
import {normalizeGemRollPercentV1} from '../../apps/mobile/src/content/gems-v1';
import {normalizeEnhancementGemSlots} from '../../apps/mobile/src/core/equipment-enhancement';
import {canonicalGemMetaV1,gemProgressionMeta} from '../../apps/mobile/src/core/gem-progression-v1';
import {assertEquippedCopyCustody} from './equipped-copy-custody';
import {summarizeNativeStatSocketsV2} from '../src/server/equipment/gems/gem-stat-runtime-v2';
import {validateMixedEffectWornSetV2,type EffectSocketSourceV2} from '../src/server/equipment/gems/gem-effect-runtime-v2';
import {nativeEffectGemChannelsV2,mixedEffectGemChannelsV2,type NativeEffectGemCopyV2} from '../src/server/combat/v2/native-effect-gem-channels';

export const NATIVE_GEM_LOADOUT_PREVIEW_V2='native-gem-persisted-loadout-preview-v2' as const;
const isNative=(id:unknown):id is string=>typeof id==='string'&&/^gem:(stat2_|effect2_)/.test(id);
function fail(reason:string):never{throw Error('native_gem_loadout_'+reason);}
const canonical=(v:unknown):string=>Array.isArray(v)?'['+v.map(canonical).join(',')+']':v!==null&&typeof v==='object'?'{'+Object.keys(v).filter(k=>(v as Record<string,unknown>)[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical((v as Record<string,unknown>)[k])).join(',')+'}':JSON.stringify(v)??'null';
/**
 * Server-only, read-only candidate for the real persisted GameState path.
 * The caller must supply the state loaded by the account/revision repository.
 * Never accept a state, account, revision or socket list from client input.
 * This is not a production combat token, CP calculation or reward authority.
 * Exact copy custody is checked against every account location. Original
 * crafter is provenance, not necessarily the current holder after transfer.
 */
export function projectPersistedNativeGemLoadoutV2(accountId:string,state:GameState,revision:number){
 const character=state.character;
 if(!character||typeof accountId!=='string'||!accountId||!Number.isSafeInteger(revision)||revision<1)throw Error('native_gem_loadout_scope');
 assertEquippedCopyCustody(state);
 const wornIds:string[]=[],statCopies:NativeEffectGemCopyV2[]=[],effectCopies:NativeEffectGemCopyV2[]=[],mixedEffects:EffectSocketSourceV2[]=[];
 const equipmentRows:Array<{slot:string;itemId:string;instanceId?:string;record?:unknown;statGemId?:string;effectGemId?:string;statGemRollPercent?:number;effectGemRollPercent?:number}>=[];
 const records=state.account.craftedGearInstances??[];
 const selectedNative=(raw:Partial<GearEnhancementState>|undefined,instanceId:string|undefined)=>{
  // The new system requires a named socket with an explicit valid roll.
  // Do not infer native custody from old gemIds mirrors or default a bad roll.
  const selected=normalizeEnhancementGemSlots(raw);
  for(const id of [raw?.statGemId,raw?.effectGemId,...(raw?.gemIds??[])]){
   if(!isNative(id))continue;
   if(!instanceId)fail('native_requires_exact_copy');
   const meta=gemProgressionMeta(id);
   if(!meta||canonicalGemMetaV1(id))fail('unknown_native_identity');
   const named=meta!.kind==='stat'?raw?.statGemId:raw?.effectGemId;
   const roll=meta!.kind==='stat'?raw?.statGemRollPercent:raw?.effectGemRollPercent;
   if(id!==named||normalizeGemRollPercentV1(roll)===undefined)fail('invalid_native_socket');
  }
  return selected;
 };
 for(const [slot,itemId] of Object.entries(character.equipment).sort(([a],[b])=>a.localeCompare(b))){
  if(!itemId)continue;
  const item=itemDef(itemId);
  if(item.type!=='gear'||item.slot!==slot||(item.classRestriction&&item.classRestriction!==character.classId))fail('illegal_equipment');
  const instanceId=character.equipmentInstanceIds?.[slot as GearSlot];
  let raw:Partial<GearEnhancementState>|undefined,record:unknown;
  if(instanceId){
   const matches=records.filter(r=>r.id===instanceId&&r.itemId===itemId);
   if(matches.length!==1||!matches[0].enhancement)fail('missing_exact_copy');
   record=matches[0];raw=matches[0].enhancement;wornIds.push(instanceId);
  }else raw=character.gearEnhancements?.[itemId];
  const selected=selectedNative(raw,instanceId);
  equipmentRows.push({slot,itemId,instanceId,record,...selected});
  const stat=selected.statGemId,effect=selected.effectGemId;
  if(isNative(stat))statCopies.push({instanceId:instanceId!,gemId:stat,rollPercent:selected.statGemRollPercent!});
  if(isNative(effect)){
   const row={instanceId:instanceId!,gemId:effect,rollPercent:selected.effectGemRollPercent!};
   effectCopies.push(row);mixedEffects.push(row);
  }else if(effect&&canonicalGemMetaV1(effect)?.kind==='effect'){
   mixedEffects.push({instanceId:instanceId??'legacy-slot:'+slot,gemId:effect,rollPercent:selected.effectGemRollPercent});
  }
 }
 if(equipmentRows.length>10||new Set(wornIds).size!==wornIds.length)fail('invalid_worn_set');
 const mixed=validateMixedEffectWornSetV2(mixedEffects);
 const identity={policy:NATIVE_GEM_LOADOUT_PREVIEW_V2,accountId,characterId:character.id,revision,equipment:equipmentRows};
 const digest=createHash('sha256').update(canonical(identity)).digest('hex');
 return {policy:NATIVE_GEM_LOADOUT_PREVIEW_V2,accountId,characterId:character.id,revision,digest,wornIds,statCopies,effectCopies,
  nativeStats:summarizeNativeStatSocketsV2(statCopies),nativeEffects:nativeEffectGemChannelsV2(effectCopies,wornIds).groups,
  // Legacy unmarked slots use a scoped slot identity for preview only;
  // they cannot be promoted to an exact-copy live authority.
  mixedEffects:mixed,mixedChannels:mixedEffectGemChannelsV2(mixedEffects.map(row=>({...row,rollPercent:row.rollPercent??100})),[...wornIds,...mixedEffects.filter(row=>!wornIds.includes(row.instanceId)).map(row=>row.instanceId)]),
  combatReady:false as const,cpApproved:false as const,releaseEnabled:false as const};
}

/** Candidate actual shared stat and CP calculation from fresh verified custody.
 * Never publish as a live co-op loadout or use to settle combat. Conditional
 * effect procs deliberately do not receive invented CP weights. */
export function projectPersistedNativeGemStatsAndRatingV2(accountId:string,state:GameState,revision:number,confirmedTree?:ConfirmedTreeEffectsV2){
 const projection=projectPersistedNativeGemLoadoutV2(accountId,state,revision);
 const baseline=effectiveStats(state,confirmedTree,undefined,{}),stats=effectiveStats(state,confirmedTree,undefined,projection.nativeStats);
 const baselineRating=combatPowerRating(state,confirmedTree,{}),rating=combatPowerRating(state,confirmedTree,projection.nativeStats);
 return {projection,baseline,stats,baselineRating,rating,combatPowerDelta:rating.total-baselineRating.total,
  combatReady:false as const,cpApproved:false as const,releaseEnabled:false as const};
}
