import type {GameState} from '../../apps/mobile/src/core/types';
import {equippedGemSocketsForCutoverV2} from '../../apps/mobile/src/core/gem-progression-v1';
import {isMergedGemItemId} from '../../apps/mobile/src/content/items';
import {projectMixedStatGem,resolveMixedGemIdentity} from '../src/server/equipment/gems/gem-mixed-runtime-candidate';
import {buildMixedTriggerChannels} from '../src/server/combat/gem-merged-trigger-candidate';
import {summarizeGemLoadoutV1} from '../src/server/equipment/gems/gem-runtime-v1';
import {applyMergedStatGemsForRehearsal} from '../src/server/combat/gem-merged-stat-rehearsal';
import type {CombatantDefinition,CombatGemEffect} from '../src/server/combat/types';

/** Server-side rehearsal only. Input must be a server-loaded character,
 * never an HTTP body. No mint, equip, settlement or publication capability. */
export function prepareMixedGemCombatFromSavedState(state:GameState){
 const rows=equippedGemSocketsForCutoverV2(state);
 const statProjections=rows.flatMap(row=>row.statGemId?[projectMixedStatGem(row.statGemId,row.statGemRollPercent)]:[]);
 const effects=rows.flatMap((row,index)=>row.effectGemId?[{instanceId:'worn_'+index,itemId:row.effectGemId,rollPercent:row.effectGemRollPercent}]:[]);
 const channels=buildMixedTriggerChannels(effects);
 // Preserve exact legacy aggregation and rounding rather than using the
 // modern review's higher precision or changing old snapshot hashes.
 const legacy:readonly CombatGemEffect[]=summarizeGemLoadoutV1(effects.flatMap(copy=>{
  const id=resolveMixedGemIdentity(copy.itemId);
  if(!id||id.generation!==1)return [];
  return [{equipmentItemId:copy.instanceId,sockets:{effect:{familyId:id.familyId,grade:id.grade,...(copy.rollPercent===undefined?{}:{rollPercent:copy.rollPercent})}}}];
 })).effects;
 const modern:CombatGemEffect[]=channels.filter(c=>c.generation===2).map(c=>({
  familyId:c.familyId,sourceFamilyId:c.sourceFamilyId,copies:c.copies,resonance:c.resonance,totalValue:c.totalValue,
  grades:effects.flatMap(copy=>{const id=resolveMixedGemIdentity(copy.itemId);return id?.familyId===c.sourceFamilyId?[id.grade]:[]}).sort()
 }));
 return {statProjections,effectGems:[...legacy,...modern],releaseEnabled:false as const};
}
/** A mixed save must not silently publish an incomplete combat snapshot.
 * Legacy-only publication remains byte-for-byte unchanged. */
export function assertNoUnreleasedEquippedGems(state:GameState){
 if(equippedGemSocketsForCutoverV2(state).some(row=>[row.statGemId,row.effectGemId].some(id=>id!==undefined&&isMergedGemItemId(id))))
  throw Error('merged_gem_combat_not_released');
}


/** Apply only the new stat contribution to an already legacy-inclusive
 * simplified actor, then attach the separately aggregated effect channels.
 * The caller must assemble the baseline from the same trusted saved state. */
export function rehearseMixedGemActorFromSavedState(state:GameState,legacyInclusiveActor:CombatantDefinition){
 if(!state.character||legacyInclusiveActor.id!==state.character.id)throw Error('merged_gem_actor_mismatch');
 const rows=equippedGemSocketsForCutoverV2(state);
 const statSockets=rows.flatMap((row,index)=>row.statGemId?[{instanceId:'worn_'+index,itemId:row.statGemId,rollPercent:row.statGemRollPercent}]:[]);
 const projection=applyMergedStatGemsForRehearsal(legacyInclusiveActor,statSockets);
 const {effectGems}=prepareMixedGemCombatFromSavedState(state);
 return {...projection,actor:{...projection.actor,effectGems}};
}
